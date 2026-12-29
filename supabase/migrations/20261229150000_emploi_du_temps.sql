-- =====================================================================
-- Générateur d'emploi du temps de l'espace direction
-- ---------------------------------------------------------------------
-- * establishment_tt_config   : réglages (grille horaire, salles, heures par matière, règles)
-- * establishment_tt_versions : brouillons, invisibles des professeurs et des élèves
-- * establishment_substitutions : remplacements d'un professeur absent
-- * establishment_timetable (existante) reste l'emploi du temps PUBLIÉ ; elle gagne le demi-groupe.
-- Lecture et écriture par les fonctions dir_tt_* seulement, avec le droit dir.timetable.manage.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================

alter table public.establishment_timetable add column if not exists grp smallint;  -- null = classe entière, 1 ou 2 = demi-groupe
do $$ begin
  alter table public.establishment_timetable add constraint establishment_timetable_grp_check check (grp in (1, 2));
exception when duplicate_object then null; end $$;

create table if not exists public.establishment_tt_config (
  establishment_id uuid primary key references public.establishments(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.establishment_tt_versions (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  slots jsonb not null default '[]'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists establishment_tt_versions_est_idx on public.establishment_tt_versions (establishment_id, updated_at desc);

create table if not exists public.establishment_substitutions (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  day date not null,
  start_time time not null,
  end_time time not null,
  class_id uuid not null references public.establishment_classes(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  grp smallint check (grp in (1, 2)),
  place text,
  absent_id uuid not null,
  substitute_id uuid references auth.users(id) on delete cascade,  -- null = séance annulée
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists establishment_substitutions_est_idx on public.establishment_substitutions (establishment_id, day);
create unique index if not exists establishment_substitutions_one_idx
  on public.establishment_substitutions (room_id, day, start_time, coalesce(grp, 0));

do $$
declare t text;
begin
  foreach t in array array['establishment_tt_config', 'establishment_tt_versions', 'establishment_substitutions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin etablissements lecture" on public.%I', t);
    execute format('create policy "admin etablissements lecture" on public.%I for select to authenticated using ((select public.has_admin_permission(''admin.establishments.manage'')))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 1. Emploi du temps publié : demi-groupes
-- ---------------------------------------------------------------------
create or replace function public.est_slot_json(p_est uuid, p_class uuid, p_teacher uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'class_id', t.class_id, 'class', c.name, 'room_id', t.room_id, 'subject', r.subject_label,
      'teacher_id', r.professor_id, 'teacher', p.name, 'weekday', t.weekday, 'start', to_char(t.start_time, 'HH24:MI'), 'end', to_char(t.end_time, 'HH24:MI'),
      'place', t.place, 'grp', t.grp) order by t.weekday, t.start_time, t.grp), '[]'::jsonb)
  from public.establishment_timetable t join public.establishment_classes c on c.id = t.class_id
  join public.rooms r on r.id = t.room_id left join public.profiles p on p.id = r.professor_id
  where t.establishment_id = p_est and c.archived_at is null and r.archived_at is null
    and (p_class is null or t.class_id = p_class) and (p_teacher is null or r.professor_id = p_teacher);
$$;

-- Même fonction qu'avant, avec le demi-groupe en plus (facultatif : les anciens écrans continuent de marcher)
drop function if exists public.dir_save_slot(uuid, uuid, int, time, time, text);
create or replace function public.dir_save_slot(p_id uuid, p_room uuid, p_weekday int, p_start time, p_end time, p_place text default null, p_grp int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); r record; x record; v_id uuid := p_id; v_place text := left(nullif(trim(p_place), ''), 60);
begin
  perform public.est_require('room', p_room, v_est);
  select * into r from public.rooms where id = p_room;
  if r.establishment_class_id is null or r.archived_at is not null then raise exception 'Affectation introuvable dans votre établissement' using errcode = 'P0001'; end if;
  if p_weekday not between 1 and 7 or p_end <= p_start then raise exception 'L''heure de fin doit être après l''heure de début' using errcode = 'P0001'; end if;
  if p_grp is not null and p_grp not in (1, 2) then raise exception 'Groupe invalide' using errcode = 'P0001'; end if;
  perform 1 from public.establishments e where e.id = v_est for update;  -- deux saisies en même temps ne peuvent pas se chevaucher
  -- conflit : même classe (sauf deux demi-groupes différents), même professeur ou même salle sur la même plage
  select c.name as class, r2.subject_label as subject, p.name as teacher, t.place, to_char(t.start_time, 'HH24:MI') as s, to_char(t.end_time, 'HH24:MI') as e,
         case when t.class_id = r.establishment_class_id and coalesce(t.grp, p_grp, 0) = coalesce(p_grp, t.grp, 0) then 'class' when r2.professor_id = r.professor_id then 'teacher' else 'place' end as why
    into x
  from public.establishment_timetable t join public.rooms r2 on r2.id = t.room_id and r2.archived_at is null
  join public.establishment_classes c on c.id = t.class_id and c.archived_at is null left join public.profiles p on p.id = r2.professor_id
  where t.establishment_id = v_est and t.weekday = p_weekday and t.id is distinct from p_id
    and t.start_time < p_end and t.end_time > p_start
    and ((t.class_id = r.establishment_class_id and coalesce(t.grp, p_grp, 0) = coalesce(p_grp, t.grp, 0))
         or r2.professor_id = r.professor_id or (v_place is not null and lower(t.place) = lower(v_place)))
  limit 1;
  if found then
    raise exception '%', case x.why
      when 'class' then format('Conflit : %s a déjà %s de %s à %s', x.class, coalesce(x.subject, 'un cours'), x.s, x.e)
      when 'teacher' then format('Conflit : %s enseigne déjà à %s de %s à %s', x.teacher, x.class, x.s, x.e)
      else format('Conflit : la salle %s est occupée par %s de %s à %s', x.place, x.class, x.s, x.e) end using errcode = 'P0001';
  end if;
  if p_id is null then
    insert into public.establishment_timetable (establishment_id, class_id, room_id, weekday, start_time, end_time, place, grp)
    values (v_est, r.establishment_class_id, p_room, p_weekday, p_start, p_end, v_place, p_grp) returning id into v_id;
  else
    update public.establishment_timetable set class_id = r.establishment_class_id, room_id = p_room, weekday = p_weekday, start_time = p_start, end_time = p_end, place = v_place, grp = p_grp
    where id = p_id and establishment_id = v_est;
    if not found then raise exception 'Séance introuvable' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Réglages et brouillons
-- ---------------------------------------------------------------------
create or replace function public.dir_tt_load()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage');
begin
  return jsonb_build_object(
    'config', (select k.config from public.establishment_tt_config k where k.establishment_id = v_est),
    'config_at', (select k.updated_at from public.establishment_tt_config k where k.establishment_id = v_est),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'level', c.level, 'branch', c.branch,
        'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'subject', r.subject_label, 'teacher_id', p.id, 'teacher', p.name) order by r.subject_label, p.name), '[]'::jsonb)
                  from public.rooms r left join public.profiles p on p.id = r.professor_id where r.establishment_class_id = c.id and r.archived_at is null)) order by c.name), '[]'::jsonb)
      from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null),
    'teachers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
        'subjects', (select coalesce(jsonb_agg(distinct r.subject_label), '[]'::jsonb) from public.rooms r where r.professor_id = p.id and r.establishment_id = v_est and r.archived_at is null and r.subject_label is not null)) order by p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join public.teacher_accounts ta on ta.user_id = p.id
      where m.establishment_id = v_est and m.role = 'teacher' and coalesce(ta.status, 'active') = 'active'),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'stats', v.stats, 'published_at', v.published_at, 'updated_at', v.updated_at) order by v.updated_at desc), '[]'::jsonb)
      from public.establishment_tt_versions v where v.establishment_id = v_est));
end;
$$;

-- p_seen : date de la version affichée ; refuse d'écraser le travail d'un autre membre de la direction
create or replace function public.dir_tt_save_config(p_config jsonb, p_seen timestamptz default null)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); v_at timestamptz;
begin
  if jsonb_typeof(p_config) is distinct from 'object' or length(p_config::text) > 1000000 then raise exception 'Réglages invalides' using errcode = 'P0001'; end if;
  perform 1 from public.establishments e where e.id = v_est for update;
  select k.updated_at into v_at from public.establishment_tt_config k where k.establishment_id = v_est;
  if v_at is distinct from p_seen then
    raise exception 'Les réglages ont été modifiés ailleurs. Rechargez la page.' using errcode = 'P0001';
  end if;
  insert into public.establishment_tt_config (establishment_id, config, updated_by, updated_at) values (v_est, p_config, auth.uid(), clock_timestamp())
  on conflict (establishment_id) do update set config = excluded.config, updated_by = excluded.updated_by, updated_at = excluded.updated_at
  returning updated_at into v_at;
  return v_at;
end;
$$;

create or replace function public.dir_tt_version(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); v jsonb;
begin
  select x.slots into v from public.establishment_tt_versions x where x.id = p_id and x.establishment_id = v_est;
  if v is null then raise exception 'Brouillon introuvable' using errcode = 'P0001'; end if;
  return v;
end;
$$;

create or replace function public.dir_tt_save_version(p_id uuid, p_name text, p_slots jsonb, p_stats jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); v_id uuid; v_name text := left(trim(coalesce(p_name, '')), 80);
begin
  if v_name = '' then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_slots) is distinct from 'array' or length(p_slots::text) > 3000000 then raise exception 'Brouillon invalide' using errcode = 'P0001'; end if;
  if p_id is null then
    perform 1 from public.establishments e where e.id = v_est for update;
    if (select count(*) from public.establishment_tt_versions v where v.establishment_id = v_est) >= 20 then
      raise exception 'Limite de 20 brouillons atteinte : supprimez-en un.' using errcode = 'P0001';
    end if;
    insert into public.establishment_tt_versions (establishment_id, name, slots, stats, created_by) values (v_est, v_name, p_slots, coalesce(p_stats, '{}'::jsonb), auth.uid()) returning id into v_id;
  else
    update public.establishment_tt_versions set name = v_name, slots = p_slots, stats = coalesce(p_stats, '{}'::jsonb), updated_at = now()
    where id = p_id and establishment_id = v_est returning id into v_id;
    if v_id is null then raise exception 'Brouillon introuvable' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.dir_tt_delete_version(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage');
begin
  delete from public.establishment_tt_versions where id = p_id and establishment_id = v_est;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Publication : remplace tout l'emploi du temps en une fois, ou rien du tout
--    p_slots : [{room_id, weekday, start, end, place, grp}]
-- ---------------------------------------------------------------------
create or replace function public.dir_tt_publish(p_slots jsonb, p_version uuid default null, p_notify boolean default false)
returns int language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); x record; v_n int;
begin
  if jsonb_typeof(p_slots) is distinct from 'array' or jsonb_array_length(p_slots) = 0 or jsonb_array_length(p_slots) > 6000 then
    raise exception 'Emploi du temps vide ou invalide' using errcode = 'P0001';
  end if;
  perform 1 from public.establishments e where e.id = v_est for update;
  delete from public.establishment_timetable where establishment_id = v_est;
  insert into public.establishment_timetable (establishment_id, class_id, room_id, weekday, start_time, end_time, place, grp)
  select v_est, r.establishment_class_id, r.id, s.weekday, s.start, s."end", left(nullif(trim(s.place), ''), 60), s.grp
  from jsonb_to_recordset(p_slots) as s(room_id uuid, weekday smallint, start time, "end" time, place text, grp smallint)
  join public.rooms r on r.id = s.room_id and r.establishment_id = v_est and r.archived_at is null
  join public.establishment_classes c on c.id = r.establishment_class_id and c.archived_at is null;
  get diagnostics v_n = row_count;
  if v_n <> jsonb_array_length(p_slots) then
    raise exception 'Une classe ou un professeur a changé depuis ce brouillon. Rechargez la page puis relancez la génération.' using errcode = 'P0001';
  end if;
  select ca.name as class_a, cb.name as class_b, a.weekday, to_char(a.start_time, 'HH24:MI') as s, a.place, p.name as teacher,
         case when ra.professor_id = rb.professor_id then 'teacher' when a.class_id = b.class_id and coalesce(a.grp, b.grp, 0) = coalesce(b.grp, a.grp, 0) then 'class' else 'place' end as why
    into x
  from public.establishment_timetable a
  join public.establishment_timetable b on b.establishment_id = a.establishment_id and b.weekday = a.weekday and b.id > a.id and b.start_time < a.end_time and b.end_time > a.start_time
  join public.rooms ra on ra.id = a.room_id join public.rooms rb on rb.id = b.room_id
  join public.establishment_classes ca on ca.id = a.class_id join public.establishment_classes cb on cb.id = b.class_id
  left join public.profiles p on p.id = ra.professor_id
  where a.establishment_id = v_est
    and (ra.professor_id = rb.professor_id or (a.class_id = b.class_id and coalesce(a.grp, b.grp, 0) = coalesce(b.grp, a.grp, 0)) or lower(a.place) = lower(b.place))
  limit 1;
  if found then
    raise exception '%', case x.why
      when 'teacher' then format('Conflit : %s a deux séances en même temps (%s et %s, %s)', x.teacher, x.class_a, x.class_b, x.s)
      when 'class' then format('Conflit : %s a deux séances en même temps (%s)', x.class_a, x.s)
      else format('Conflit : la salle %s est occupée par %s et %s (%s)', x.place, x.class_a, x.class_b, x.s) end using errcode = 'P0001';
  end if;
  if p_version is not null then
    update public.establishment_tt_versions set published_at = case when id = p_version then now() end where establishment_id = v_est;
  end if;
  if p_notify then
    insert into public.notifications (user_id, title, message, type)
    select u.uid, 'Emploi du temps', 'Le nouvel emploi du temps est publié. / تم نشر استعمال الزمن الجديد.', 'info' from (
      select distinct r.professor_id as uid from public.establishment_timetable t join public.rooms r on r.id = t.room_id where t.establishment_id = v_est
      union
      select s.student_id from public.establishment_students s where s.establishment_id = v_est and s.class_id in (select t.class_id from public.establishment_timetable t where t.establishment_id = v_est)) u
    where u.uid is not null;
  end if;
  perform public.est_log_add(v_est, 'timetable.publish', null, jsonb_build_object('lessons', v_n));
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Remplacements
-- ---------------------------------------------------------------------
create or replace function public.est_subs_json(p_est uuid, p_from date, p_to date, p_user uuid default null, p_class uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'start', to_char(s.start_time, 'HH24:MI'), 'end', to_char(s.end_time, 'HH24:MI'),
      'class_id', s.class_id, 'class', c.name, 'room_id', s.room_id, 'subject', r.subject_label, 'grp', s.grp, 'place', s.place,
      'absent_id', s.absent_id, 'absent', a.name, 'substitute_id', s.substitute_id, 'substitute', u.name, 'note', s.note,
      -- l'emploi du temps publié a changé depuis : cette séance n'existe plus à cette heure
      'stale', s.day >= current_date and not exists (select 1 from public.establishment_timetable t where t.room_id = s.room_id
        and t.weekday = extract(isodow from s.day) and t.start_time = s.start_time and t.grp is not distinct from s.grp)) order by s.day, s.start_time, c.name), '[]'::jsonb)
  from public.establishment_substitutions s join public.establishment_classes c on c.id = s.class_id join public.rooms r on r.id = s.room_id
  left join public.profiles a on a.id = s.absent_id left join public.profiles u on u.id = s.substitute_id
  where s.establishment_id = p_est and s.day between p_from and p_to
    and (p_user is null or s.substitute_id = p_user or s.absent_id = p_user) and (p_class is null or s.class_id = p_class);
$$;

create or replace function public.dir_tt_subs(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return public.est_subs_json(public.dir_guard('dir.timetable.manage'), p_from, p_to);
end;
$$;

-- p_slot : séance publiée ; p_substitute null = séance annulée
create or replace function public.dir_tt_save_sub(p_day date, p_slot uuid, p_substitute uuid default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); t record; x record; v_id uuid; v_old uuid; v_when text;
begin
  select s.*, r.professor_id, r.subject_label, c.name as class into t
  from public.establishment_timetable s join public.rooms r on r.id = s.room_id join public.establishment_classes c on c.id = s.class_id
  where s.id = p_slot and s.establishment_id = v_est;
  if not found then raise exception 'Séance introuvable' using errcode = 'P0001'; end if;
  if extract(isodow from p_day) <> t.weekday then raise exception 'Cette séance n''a pas lieu ce jour-là' using errcode = 'P0001'; end if;
  perform 1 from public.establishments e where e.id = v_est for update;
  if p_substitute is not null then
    perform public.est_require('teacher', p_substitute, v_est);
    if p_substitute = t.professor_id then raise exception 'Le remplaçant est le professeur absent' using errcode = 'P0001'; end if;
    -- le remplaçant ne doit ni enseigner, ni déjà remplacer un collègue à cette heure
    select c.name as class into x from public.establishment_timetable o join public.rooms r on r.id = o.room_id and r.archived_at is null
    join public.establishment_classes c on c.id = o.class_id and c.archived_at is null
    where o.establishment_id = v_est and o.weekday = t.weekday and r.professor_id = p_substitute and o.start_time < t.end_time and o.end_time > t.start_time
    limit 1;
    if found then raise exception 'Ce professeur enseigne déjà à % à cette heure', x.class using errcode = 'P0001'; end if;
    if exists (select 1 from public.establishment_substitutions s where s.establishment_id = v_est and s.day = p_day and s.substitute_id = p_substitute
               and s.start_time < t.end_time and s.end_time > t.start_time and not (s.room_id = t.room_id and s.start_time = t.start_time and s.grp is not distinct from t.grp)) then
      raise exception 'Ce professeur remplace déjà un collègue à cette heure' using errcode = 'P0001';
    end if;
  end if;
  select s.id, s.substitute_id into v_id, v_old from public.establishment_substitutions s
  where s.room_id = t.room_id and s.day = p_day and s.start_time = t.start_time and s.grp is not distinct from t.grp;
  if v_id is null then
    insert into public.establishment_substitutions (establishment_id, day, start_time, end_time, class_id, room_id, grp, place, absent_id, substitute_id, note, created_by)
    values (v_est, p_day, t.start_time, t.end_time, t.class_id, t.room_id, t.grp, t.place, t.professor_id, p_substitute, left(nullif(trim(p_note), ''), 300), auth.uid()) returning id into v_id;
  else
    update public.establishment_substitutions set substitute_id = p_substitute, end_time = t.end_time, place = t.place, absent_id = t.professor_id, note = left(nullif(trim(p_note), ''), 300) where id = v_id;
  end if;
  v_when := format('%s, %s-%s, %s (%s)', to_char(p_day, 'DD/MM/YYYY'), to_char(t.start_time, 'HH24:MI'), to_char(t.end_time, 'HH24:MI'), t.class, coalesce(t.subject_label, ''));
  if p_substitute is not null and p_substitute is distinct from v_old then
    insert into public.notifications (user_id, title, message, type) values (p_substitute, 'Remplacement / تعويض', v_when, 'info');
  end if;
  if v_old is not null and v_old is distinct from p_substitute then
    insert into public.notifications (user_id, title, message, type) values (v_old, 'Remplacement annulé / إلغاء التعويض', v_when, 'info');
  end if;
  return v_id;
end;
$$;

create or replace function public.dir_tt_delete_sub(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); s record;
begin
  delete from public.establishment_substitutions x where x.id = p_id and x.establishment_id = v_est
  returning x.*, (select c.name from public.establishment_classes c where c.id = x.class_id) as class into s;
  if s.substitute_id is not null and s.day >= current_date then
    insert into public.notifications (user_id, title, message, type) values (s.substitute_id, 'Remplacement annulé / إلغاء التعويض',
      format('%s, %s-%s, %s', to_char(s.day, 'DD/MM/YYYY'), to_char(s.start_time, 'HH24:MI'), to_char(s.end_time, 'HH24:MI'), s.class), 'info');
  end if;
end;
$$;

-- Remplacements à venir du professeur ou de la classe de l'élève connecté
create or replace function public.my_substitutions()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid; v_class uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m where m.user_id = auth.uid() and m.role = 'teacher';
  if v_est is not null then
    return (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(public.est_subs_json(v_est, current_date, current_date + 14, auth.uid())) e where not (e ->> 'stale')::boolean);
  end if;
  select s.establishment_id, s.class_id into v_est, v_class from public.establishment_students s where s.student_id = auth.uid();
  if v_class is null then return '[]'::jsonb; end if;
  -- l'élève voit qui remplace, pas la note de la direction
  return (select coalesce(jsonb_agg(e - 'note'), '[]'::jsonb) from jsonb_array_elements(public.est_subs_json(v_est, current_date, current_date + 14, null, v_class)) e where not (e ->> 'stale')::boolean);
end;
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname::text as name from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.proname like 'dir\_tt\_%' or p.proname in ('dir_save_slot', 'my_substitutions', 'est_subs_json', 'est_slot_json'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.name not like 'est\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

insert into public.applied_migrations (name) values ('20261229150000_emploi_du_temps') on conflict do nothing;
notify pgrst, 'reload schema';
