-- =====================================================================
-- Espace établissement : un compte « établissement » dirigé par un directeur
-- et des vice-directeurs, qui créent et gèrent leurs professeurs et élèves.
-- ---------------------------------------------------------------------
-- * RIEN NE CHANGE pour les professeurs indépendants : leurs abonnements,
--   offres et habilitations suivent exactement les mêmes règles qu'avant.
-- * Trois niveaux d'habilitations, du plus haut au plus bas :
--     1. administrateur -> établissement : droits de la direction
--        (establishments.direction_permissions) et fonctions des professeurs
--        (offre privée de l'établissement, plans.establishment_id) ;
--     2. direction -> professeurs : fonctions retirées à un professeur
--        (teacher_permission_overrides, effect = 'deny', source = 'direction') ;
--     3. direction -> élèves : modules fermés (rooms.direction_modules), en plus
--        de ceux que le professeur ferme lui-même (rooms.student_modules).
--   Un niveau ne peut jamais donner plus que le niveau au-dessus.
-- * Une classe de l'établissement (« 1BAC SE-1 ») est partagée par plusieurs
--   professeurs : chaque affectation professeur + matière crée une classe
--   (rooms) habituelle, et les élèves sont inscrits dans toutes.
-- * Toutes les lectures et écritures de la direction passent par les fonctions
--   dir_* ci-dessous, qui vérifient les droits dans la base.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables et colonnes
-- ---------------------------------------------------------------------
create table if not exists public.establishments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  kind text not null default 'private' check (kind in ('public', 'private', 'center')),
  city text,
  address text,
  phone text,
  email text,
  logo_url text,
  school_year text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  suspended_reason text,
  plan_id uuid references public.plans(id),
  sub_kind text not null default 'paid' check (sub_kind in ('trial', 'paid', 'free')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,                    -- null = sans date de fin
  grace_days int not null default 15,
  price_mad numeric(10, 2),
  max_teachers int,                       -- null = illimité
  max_students int,
  max_classes int,
  direction_permissions text[],           -- null = tous les droits de direction
  default_denied text[] not null default '{}', -- fonctions retirées d'office aux nouveaux professeurs
  student_modules jsonb not null default '{}'::jsonb,
  notes text,                             -- notes internes de l'administration
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Identité propre à l'établissement : adresse de connexion /e/<slug>, nom court, couleur, devise
alter table public.establishments add column if not exists slug text;
alter table public.establishments add column if not exists short_name text;
alter table public.establishments add column if not exists tagline text;
alter table public.establishments add column if not exists primary_color text;
create unique index if not exists establishments_slug_idx on public.establishments (slug);
do $$ begin
  alter table public.establishments add constraint establishments_slug_check
    check (slug ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.establishments add constraint establishments_brand_check
    check ((primary_color is null or primary_color ~ '^#[0-9a-fA-F]{6}$')
       and (logo_url is null or logo_url ~ '^https://'));
exception when duplicate_object then null; end $$;

create table if not exists public.establishment_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  role text not null check (role in ('director', 'vice_director', 'teacher')),
  permissions text[],                     -- direction : null = tous les droits accordés à l'établissement
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists establishment_members_est_idx on public.establishment_members (establishment_id, role);

create table if not exists public.establishment_classes (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  level text,
  branch text,
  capacity int,
  student_modules jsonb not null default '{}'::jsonb,
  archived_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists establishment_classes_name_idx
  on public.establishment_classes (establishment_id, lower(trim(name))) where archived_at is null;

create table if not exists public.establishment_students (
  student_id uuid primary key references auth.users(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  class_id uuid references public.establishment_classes(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists establishment_students_est_idx on public.establishment_students (establishment_id, class_id);
create index if not exists establishment_students_class_idx on public.establishment_students (class_id);

create table if not exists public.establishment_timetable (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  class_id uuid not null references public.establishment_classes(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),   -- 1 = lundi
  start_time time not null,
  end_time time not null,
  place text,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists establishment_timetable_est_idx on public.establishment_timetable (establishment_id, weekday);
create index if not exists establishment_timetable_class_idx on public.establishment_timetable (class_id);
create index if not exists establishment_timetable_room_idx on public.establishment_timetable (room_id);

create table if not exists public.establishment_announcements (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  title text not null,
  body text not null default '',
  audience text not null check (audience in ('all', 'teachers', 'students', 'class')),
  class_id uuid references public.establishment_classes(id) on delete set null,
  recipients int not null default 0,
  sent_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists establishment_announcements_est_idx on public.establishment_announcements (establishment_id, created_at desc);

create table if not exists public.establishment_log (
  id bigserial primary key,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  actor_id uuid,
  action text not null,
  target text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index if not exists establishment_log_est_idx on public.establishment_log (establishment_id, created_at desc);

-- Offre privée d'un établissement (jamais proposée aux professeurs indépendants)
alter table public.plans add column if not exists establishment_id uuid references public.establishments(id) on delete cascade;

-- Qui a posé l'exception : l'administration ou la direction de l'établissement
alter table public.teacher_permission_overrides add column if not exists source text not null default 'admin';
do $$ begin
  alter table public.teacher_permission_overrides
    add constraint teacher_permission_overrides_source_check check (source in ('admin', 'direction'));
exception when duplicate_object then null; end $$;

alter table public.rooms add column if not exists establishment_id uuid references public.establishments(id) on delete set null;
alter table public.rooms add column if not exists establishment_class_id uuid references public.establishment_classes(id) on delete set null;
alter table public.rooms add column if not exists subject_label text;
alter table public.rooms add column if not exists direction_modules jsonb not null default '{}'::jsonb;
create index if not exists rooms_establishment_idx on public.rooms (establishment_id) where establishment_id is not null;
create index if not exists rooms_establishment_class_idx on public.rooms (establishment_class_id) where establishment_class_id is not null;

comment on column public.rooms.direction_modules is
  'Modules fermés aux élèves par la direction : {"module": false}. S''ajoute à student_modules (professeur).';

-- Une inscription sans cours = « l'élève appartient à cette classe » (classe partagée par plusieurs professeurs)
alter table public.enrollments alter column course_id drop not null;
create unique index if not exists enrollments_room_member_idx on public.enrollments (student_id, room_id) where course_id is null;

-- Nouveau rôle de compte : direction d'un établissement
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('professor', 'student', 'director'));

-- Droit d'administration correspondant
insert into public.permissions (key, module, label_fr, label_ar, label_en, kind, is_write, sort_order)
values ('admin.establishments.manage', 'admin', 'Gérer les établissements', 'تدبير المؤسسات', 'Manage establishments', 'admin', true, 445)
on conflict (key) do update set label_fr = excluded.label_fr, label_ar = excluded.label_ar, label_en = excluded.label_en;

-- ---------------------------------------------------------------------
-- 2. Règles : statut de l'établissement et droits de la direction
-- ---------------------------------------------------------------------

-- Catalogue des droits de la direction (à garder identique à src/lib/establishment.ts)
create or replace function public.dir_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'dir.teachers.view', 'dir.teachers.manage', 'dir.teachers.permissions',
    'dir.classes.view', 'dir.classes.manage',
    'dir.students.view', 'dir.students.manage', 'dir.students.modules',
    'dir.content.view', 'dir.results.view', 'dir.attendance.view',
    'dir.timetable.manage', 'dir.announce.send',
    'dir.team.manage', 'dir.settings.manage', 'dir.log.view'
  ];
$$;

create or replace function public.est_status(p_est uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when e.status = 'suspended' then 'suspended'
    when e.starts_at > now() then 'none'
    when e.ends_at is null or now() <= e.ends_at then case when e.sub_kind = 'trial' then 'trial' else 'active' end
    when now() <= e.ends_at + make_interval(days => e.grace_days) then 'grace'
    else 'expired'
  end
  from public.establishments e where e.id = p_est;
$$;

-- Droit d'un membre de la direction. Établissement expiré : consultation seulement.
create or replace function public.dir_can(p_key text, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select uid is not null and p_key = any (public.dir_keys()) and exists (
    select 1
    from public.establishment_members m
    join public.establishments e on e.id = m.establishment_id
    cross join lateral (select public.est_status(e.id) as s) st
    where m.user_id = uid
      and m.role in ('director', 'vice_director')
      and (st.s in ('active', 'trial', 'grace') or (st.s = 'expired' and p_key like '%.view'))
      and (e.direction_permissions is null or p_key = any (e.direction_permissions))
      and (m.permissions is null or p_key = any (m.permissions))
      and not exists (select 1 from public.teacher_accounts ta where ta.user_id = uid and ta.status in ('suspended', 'deleted'))
  );
$$;

-- Établissement de l'appelant s'il a ce droit, sinon erreur
create or replace function public.dir_guard(p_key text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dir_can(p_key) then
    raise exception 'Action non autorisée pour votre compte (%)', p_key using errcode = '42501';
  end if;
  return (select m.establishment_id from public.establishment_members m where m.user_id = auth.uid());
end;
$$;

create or replace function public.est_log_add(p_est uuid, p_action text, p_target text, p_details jsonb default null, p_actor uuid default auth.uid())
returns void language sql security definer set search_path = '' as $$
  insert into public.establishment_log (establishment_id, actor_id, action, target, details)
  values (p_est, p_actor, p_action, p_target, p_details);
$$;

-- ---------------------------------------------------------------------
-- 3. Fonctions existantes complétées pour les professeurs d'établissement
--    (aucun changement de résultat pour un professeur indépendant)
-- ---------------------------------------------------------------------
create or replace function public.subscription_status(uid uuid default auth.uid())
returns table (
  status text, subscription_id uuid, plan_id uuid, plan_name text, kind text,
  starts_at timestamptz, ends_at timestamptz, grace_ends_at timestamptz, days_left int
)
language plpgsql stable security definer set search_path = '' as $$
declare
  s record;
  e record;
  v_account text;
  v_status text;
  v_grace_end timestamptz;
begin
  if uid is null then
    return;
  end if;
  select ta.status into v_account from public.teacher_accounts ta where ta.user_id = uid;

  -- professeur d'un établissement : l'abonnement est celui de l'établissement
  select es.* into e
  from public.establishment_members m join public.establishments es on es.id = m.establishment_id
  where m.user_id = uid and m.role = 'teacher';
  if found then
    v_status := public.est_status(e.id);
    if v_account in ('suspended', 'deleted') then v_status := 'suspended'; end if;
    return query select v_status, null::uuid, e.plan_id, e.name::text, e.sub_kind::text, e.starts_at, e.ends_at,
      case when e.ends_at is null then null else e.ends_at + make_interval(days => e.grace_days) end,
      case when e.ends_at is null then null
           else greatest(0, ceil(extract(epoch from (e.ends_at - now())) / 86400.0))::int end;
    return;
  end if;

  -- abonnement courant : commencé, non annulé, la date de fin la plus lointaine
  select sub.*, pl.name as pname into s
  from public.subscriptions sub
  join public.plans pl on pl.id = sub.plan_id
  where sub.teacher_id = uid and sub.starts_at <= now() and sub.canceled_at is null
  order by (sub.ends_at is null) desc, sub.ends_at desc
  limit 1;

  if not found then
    -- aucun abonnement en cours : expiré s'il y en a eu un, sinon aucun
    if exists (select 1 from public.subscriptions x where x.teacher_id = uid and x.starts_at <= now()) then
      v_status := 'expired';
    else
      v_status := 'none';
    end if;
    if v_account in ('suspended', 'deleted') then v_status := 'suspended'; end if;
    return query select v_status, null::uuid, null::uuid, null::text, null::text,
      null::timestamptz, null::timestamptz, null::timestamptz, null::int;
    return;
  end if;

  v_grace_end := case when s.ends_at is null then null else s.ends_at + make_interval(days => s.grace_days) end;
  if s.ends_at is null or now() <= s.ends_at then
    v_status := case when s.kind = 'trial' then 'trial' else 'active' end;
  elsif now() <= v_grace_end then
    v_status := 'grace';
  else
    v_status := 'expired';
  end if;
  if v_account in ('suspended', 'deleted') then v_status := 'suspended'; end if;

  return query select v_status, s.id, s.plan_id, s.pname::text, s.kind, s.starts_at, s.ends_at, v_grace_end,
    case when s.ends_at is null then null
         else greatest(0, ceil(extract(epoch from (s.ends_at - now())) / 86400.0))::int end;
end;
$$;

create or replace function public.has_permission(p_key text, uid uuid default auth.uid())
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_effect text;
  v_status text;
  v_plan uuid;
  v_write boolean;
begin
  if uid is null then
    return false;
  end if;
  if public.is_admin(uid) then
    return true;
  end if;
  if exists (select 1 from public.teacher_accounts ta where ta.user_id = uid and ta.status in ('suspended', 'deleted')) then
    return false;
  end if;

  select o.effect into v_effect
  from public.teacher_permission_overrides o
  where o.teacher_id = uid and o.permission_key = p_key and (o.expires_at is null or o.expires_at > now());
  if v_effect = 'deny' then return false; end if;

  select st.status, st.plan_id into v_status, v_plan from public.subscription_status(uid) st;
  -- établissement suspendu : une exception « Autoriser » ne rouvre pas l'accès
  if v_effect = 'allow' and v_status is distinct from 'suspended' then return true; end if;
  if v_status is null or v_status in ('none', 'suspended') then
    return false;
  end if;
  select p.is_write into v_write from public.permissions p where p.key = p_key;
  if v_status = 'expired' then
    -- lecture seule : uniquement les consultations / exports que l'offre contenait
    if coalesce(v_write, true) then
      return false;
    end if;
    return exists (
      select 1 from public.plan_permissions pp
      where pp.permission_key = p_key
        and (pp.plan_id = v_plan
             or pp.plan_id in (select sub.plan_id from public.subscriptions sub where sub.teacher_id = uid)));
  end if;
  return exists (select 1 from public.plan_permissions pp where pp.plan_id = v_plan and pp.permission_key = p_key);
end;
$$;

create or replace function public.my_access()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_role record;
  v_sub record;
  v_account record;
  v_is_admin boolean;
  v_blocked boolean;
  v_perms jsonb;
  v_quotas jsonb;
  v_est jsonb;
begin
  if uid is null then
    return null;
  end if;
  select r.role, r.admin_permissions into v_role from public.user_roles r where r.user_id = uid;
  select * into v_sub from public.subscription_status(uid);
  select ta.status, ta.must_change_password into v_account from public.teacher_accounts ta where ta.user_id = uid;
  v_is_admin := public.is_admin(uid);
  v_blocked := coalesce(v_account.status in ('suspended', 'deleted'), false) or coalesce(v_sub.status = 'suspended', false);

  -- Même logique que has_permission(), mais lue une seule fois pour toutes les fonctions
  select coalesce(jsonb_agg(p.key order by p.sort_order), '[]'::jsonb) into v_perms
  from public.permissions p
  left join public.teacher_permission_overrides o
    on o.teacher_id = uid and o.permission_key = p.key and (o.expires_at is null or o.expires_at > now())
  where p.kind = 'feature'
    and (
      v_is_admin
      or (
        not v_blocked
        and o.effect is distinct from 'deny'
        and (
          o.effect = 'allow'
          or (
            v_sub.status is not null and v_sub.status not in ('none', 'suspended')
            and case
              when v_sub.status = 'expired' then
                not coalesce(p.is_write, true)
                and exists (
                  select 1 from public.plan_permissions pp
                  where pp.permission_key = p.key
                    and (pp.plan_id = v_sub.plan_id
                         or pp.plan_id in (select sub.plan_id from public.subscriptions sub where sub.teacher_id = uid)))
              else
                exists (select 1 from public.plan_permissions pp where pp.plan_id = v_sub.plan_id and pp.permission_key = p.key)
            end
          )
        )
      )
    );

  -- Même logique que quota_limit() / quota_usage()
  select coalesce(jsonb_object_agg(p.key, jsonb_build_object(
           'limit', case
              when v_is_admin then null
              when o.permission_key is not null then o.limit_value
              when v_sub.plan_id is null then null
              else (select pp.limit_value from public.plan_permissions pp where pp.plan_id = v_sub.plan_id and pp.permission_key = p.key)
            end,
           'used', public.quota_usage(p.key, uid))), '{}'::jsonb) into v_quotas
  from public.permissions p
  left join public.teacher_permission_overrides o
    on o.teacher_id = uid and o.permission_key = p.key and o.effect = 'allow'
   and (o.expires_at is null or o.expires_at > now())
  where p.kind = 'quota';

  -- Établissement de l'utilisateur (null pour un professeur indépendant)
  select jsonb_build_object(
      'id', e.id, 'name', e.name, 'logo_url', e.logo_url, 'slug', e.slug,
      'short_name', e.short_name, 'tagline', e.tagline, 'primary_color', e.primary_color, 'role', m.role, 'suspended_reason', case when m.role <> 'teacher' and e.status = 'suspended' then e.suspended_reason end, 'status', public.est_status(e.id),
      'ends_at', e.ends_at,
      'permissions', case when m.role = 'teacher' then '[]'::jsonb else (
        select coalesce(jsonb_agg(k), '[]'::jsonb) from unnest(public.dir_keys()) k where public.dir_can(k, uid)) end)
    into v_est
  from public.establishment_members m join public.establishments e on e.id = m.establishment_id
  where m.user_id = uid;

  return jsonb_build_object(
    'is_admin', v_role.role is not null,
    'admin_role', v_role.role,
    'admin_permissions', case when v_role.role is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(p.key), '[]'::jsonb) from public.permissions p
      where p.kind = 'admin' and public.has_admin_permission(p.key, uid)) end,
    'account_status', coalesce(v_account.status, 'active'),
    'must_change_password', coalesce(v_account.must_change_password, false),
    'subscription', jsonb_build_object(
      'status', v_sub.status,
      'plan_id', v_sub.plan_id,
      'plan_name', v_sub.plan_name,
      'kind', v_sub.kind,
      'starts_at', v_sub.starts_at,
      'ends_at', v_sub.ends_at,
      'grace_ends_at', v_sub.grace_ends_at,
      'days_left', v_sub.days_left),
    'permissions', v_perms,
    'quotas', v_quotas,
    'establishment', v_est
  );
end;
$$;

-- Modules des élèves : fermés par le professeur OU par la direction
create or replace function public.class_module_off(p_room uuid, p_module text, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select uid is not null and p_room is not null
    and not public.is_professor(uid)
    and not exists (select 1 from public.user_roles r where r.user_id = uid)
    and exists (
      select 1 from public.rooms r
      where r.id = p_room
        and (coalesce(r.student_modules ->> p_module, 'true') = 'false'
             or coalesce(r.direction_modules ->> p_module, 'true') = 'false')
    )
    and not exists (select 1 from public.establishment_members m where m.user_id = uid);
$$;

create or replace function public.chat_class_off(p_teacher uuid, p_student uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.rooms r
      where r.professor_id = p_teacher and public.in_room(r.id, p_student)
        and (coalesce(r.student_modules ->> 'chat', 'true') = 'false' or coalesce(r.direction_modules ->> 'chat', 'true') = 'false')
    )
    and not exists (
      select 1 from public.rooms r
      where r.professor_id = p_teacher and public.in_room(r.id, p_student)
        and coalesce(r.student_modules ->> 'chat', 'true') <> 'false' and coalesce(r.direction_modules ->> 'chat', 'true') <> 'false'
    );
$$;

-- La classe d'une inscription vient du cours ; sans cours, elle est donnée directement
create or replace function public.set_enrollment_room_id()
returns trigger language plpgsql security definer set search_path = 'public' as $$
begin
  if new.course_id is not null then
    select room_id into new.room_id from public.courses where id = new.course_id;
  end if;
  return new;
end;
$$;

-- Archivage : le professeur a besoin de l'habilitation ; la direction, de son droit sur les classes
create or replace function public.rooms_archive_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.archived_at is distinct from old.archived_at
     and not (old.establishment_id is not null
              and old.establishment_id = (select m.establishment_id from public.establishment_members m where m.user_id = auth.uid())
              and public.dir_can('dir.classes.manage')) then
    perform public.require_permission('class.archive');
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Déclencheurs propres aux établissements
-- ---------------------------------------------------------------------

-- Exception écrite par l'administration : la direction ne peut plus la modifier
create or replace function public.override_source_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- (est.sync = 1 : fonctions retirées d'office au rattachement d'un professeur)
  if auth.uid() is not null and public.is_admin(auth.uid())
     and coalesce(current_setting('est.sync', true), '') <> '1' then
    new.source := 'admin';
  end if;
  return new;
end;
$$;
drop trigger if exists override_source_guard on public.teacher_permission_overrides;
create trigger override_source_guard before insert or update on public.teacher_permission_overrides
  for each row execute function public.override_source_guard();

-- Classes (rooms) : rattachement automatique, et colonnes de l'établissement protégées.
-- current_user vaut « authenticated » pour un appel direct, le propriétaire dans une fonction dir_*.
create or replace function public.rooms_establishment_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      new.establishment_class_id := null;
      new.direction_modules := '{}'::jsonb;
      new.subject_label := null;
      new.establishment_id := null;
    end if;
    if new.establishment_id is null then
      new.establishment_id := public.est_of_teacher(new.professor_id);
      if new.establishment_id is not null then
        perform public.est_check_class_quota(new.establishment_id);
        new.direction_modules := public.est_modules(new.establishment_id);
      end if;
    end if;
  elsif current_user in ('authenticated', 'anon') then
    new.establishment_id := old.establishment_id;
    new.establishment_class_id := old.establishment_class_id;
    new.direction_modules := old.direction_modules;
    new.subject_label := old.subject_label;
    if old.establishment_id is not null then new.professor_id := old.professor_id; end if;
  end if;
  return new;
end;
$$;

create or replace function public.est_of_teacher(uid uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.establishment_id from public.establishment_members m where m.user_id = uid and m.role = 'teacher';
$$;
create or replace function public.est_modules(p_est uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select e.student_modules from public.establishments e where e.id = p_est;
$$;

-- Classes comptées dans la limite : classes de l'établissement + classes créées librement par ses professeurs
create or replace function public.est_class_count(p_est uuid)
returns int language sql stable security definer set search_path = '' as $$
  select ((select count(*) from public.establishment_classes c where c.establishment_id = p_est and c.archived_at is null)
        + (select count(*) from public.rooms r where r.establishment_id = p_est and r.establishment_class_id is null and r.archived_at is null))::int;
$$;
create or replace function public.est_check_class_quota(p_est uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_max int;
begin
  select e.max_classes into v_max from public.establishments e where e.id = p_est;
  if v_max is not null and public.est_class_count(p_est) >= v_max then
    raise exception 'Limite de l''établissement atteinte : % classes', v_max using errcode = 'P0001';
  end if;
end;
$$;
drop trigger if exists rooms_establishment_guard on public.rooms;
create trigger rooms_establishment_guard before insert or update on public.rooms
  for each row execute function public.rooms_establishment_guard();

create or replace function public.establishment_quota_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_max int; v_n int;
begin
  -- une seule création à la fois par établissement : la limite ne peut pas être dépassée en parallèle
  if tg_table_name = 'establishment_members' then
    if new.role <> 'teacher' then return new; end if;
    select e.max_teachers into v_max from public.establishments e where e.id = new.establishment_id for update;
    if v_max is null then return new; end if;
    select count(*) into v_n from public.establishment_members m
      left join public.teacher_accounts ta on ta.user_id = m.user_id
      where m.establishment_id = new.establishment_id and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted';
    if v_n >= v_max then raise exception 'Limite de l''établissement atteinte : % professeurs', v_max using errcode = 'P0001'; end if;
  else
    select e.max_students into v_max from public.establishments e where e.id = new.establishment_id for update;
    if v_max is null then return new; end if;
    select count(*) into v_n from public.establishment_students s where s.establishment_id = new.establishment_id;
    if v_n >= v_max and not exists (select 1 from public.establishment_students s where s.student_id = new.student_id) then
      raise exception 'Limite de l''établissement atteinte : % élèves', v_max using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists establishment_teacher_quota on public.establishment_members;
create trigger establishment_teacher_quota before insert on public.establishment_members
  for each row execute function public.establishment_quota_guard();
drop trigger if exists establishment_student_quota on public.establishment_students;
create trigger establishment_student_quota before insert on public.establishment_students
  for each row execute function public.establishment_quota_guard();

drop trigger if exists touch_establishments on public.establishments;
create trigger touch_establishments before update on public.establishments
  for each row execute function public.touch_updated_at();

-- Inscrit les élèves d'une classe (ou un seul) chez tous les professeurs de cette classe
create or replace function public.est_sync_class(p_class uuid, p_student uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_flag text := coalesce(current_setting('est.sync', true), '');
begin
  perform set_config('est.sync', '1', true);
  -- appartenance à la classe de chaque professeur, même sans aucun cours
  insert into public.enrollments (student_id, course_id, room_id)
  select s.student_id, null, r.id
  from public.establishment_students s
  join public.rooms r on r.establishment_class_id = s.class_id and r.archived_at is null
  where s.class_id = p_class and (p_student is null or s.student_id = p_student)
  on conflict do nothing;
  insert into public.enrollments (student_id, course_id, room_id)
  select s.student_id, c.id, r.id
  from public.establishment_students s
  join public.rooms r on r.establishment_class_id = s.class_id and r.archived_at is null
  join public.courses c on c.room_id = r.id
  where s.class_id = p_class and (p_student is null or s.student_id = p_student)
  on conflict do nothing;
  -- classe principale du profil : gardée si elle est déjà dans cette classe
  update public.profiles p
  set room_id = (select r.id from public.rooms r where r.establishment_class_id = p_class and r.archived_at is null order by r.created_at, r.id limit 1)
  from public.establishment_students s
  where s.student_id = p.id and s.class_id = p_class and (p_student is null or s.student_id = p_student)
    and not exists (select 1 from public.rooms r where r.id = p.room_id and r.establishment_class_id = p_class and r.archived_at is null);
  perform set_config('est.sync', v_flag, true);
end;
$$;

-- Place un élève dans une classe de l'établissement (null = sans classe)
create or replace function public.est_place_student(p_est uuid, p_student uuid, p_class uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_flag text := coalesce(current_setting('est.sync', true), '');
begin
  insert into public.establishment_students (student_id, establishment_id, class_id, created_by)
  values (p_student, p_est, p_class, p_actor)
  on conflict (student_id) do update set class_id = excluded.class_id, establishment_id = excluded.establishment_id;
  perform set_config('est.sync', '1', true);
  delete from public.enrollments e using public.rooms r
  where e.student_id = p_student and r.id = e.room_id and r.establishment_id = p_est
    and r.establishment_class_id is not null and r.establishment_class_id is distinct from p_class;
  update public.profiles p set room_id = null
  from public.rooms r
  where p.id = p_student and r.id = p.room_id and r.establishment_id = p_est and r.establishment_class_id is distinct from p_class
    and r.establishment_class_id is not null;
  perform set_config('est.sync', v_flag, true);
  if p_class is not null then perform public.est_sync_class(p_class, p_student); end if;
end;
$$;

-- Élève ajouté ou déplacé par un professeur : l'établissement suit
create or replace function public.profile_room_to_establishment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_room record;
begin
  if coalesce(current_setting('est.sync', true), '') = '1' or new.role <> 'student' or new.room_id is null then return new; end if;
  select r.establishment_id, r.establishment_class_id into v_room from public.rooms r where r.id = new.room_id;
  if v_room.establishment_id is null then return new; end if;
  if v_room.establishment_class_id is not null then
    perform public.est_place_student(v_room.establishment_id, new.id, v_room.establishment_class_id, auth.uid());
  else
    insert into public.establishment_students (student_id, establishment_id, class_id, created_by)
    values (new.id, v_room.establishment_id, null, auth.uid())
    on conflict (student_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists profile_room_to_establishment on public.profiles;
create trigger profile_room_to_establishment after insert or update of room_id on public.profiles
  for each row execute function public.profile_room_to_establishment();

-- Nouveau cours dans une classe partagée : tous ses élèves y sont inscrits
create or replace function public.course_enroll_establishment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.room_id is null then return new; end if;
  insert into public.enrollments (student_id, course_id, room_id)
  select s.student_id, new.id, r.id
  from public.rooms r join public.establishment_students s on s.class_id = r.establishment_class_id
  where r.id = new.room_id
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists course_enroll_establishment on public.courses;
create trigger course_enroll_establishment after insert or update of room_id on public.courses
  for each row execute function public.course_enroll_establishment();

-- Nouveau professeur : fonctions retirées d'office par la direction (réglage de l'établissement)
create or replace function public.establishment_member_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_flag text := coalesce(current_setting('est.sync', true), '');
begin
  if new.role <> 'teacher' then return new; end if;
  perform set_config('est.sync', '1', true);
  insert into public.teacher_permission_overrides (teacher_id, permission_key, effect, source, created_by, reason)
  select new.user_id, p.key, 'deny', 'direction', new.created_by, 'Réglage par défaut de l''établissement'
  from public.permissions p
  join public.establishments e on e.id = new.establishment_id and p.key = any (e.default_denied)
  where p.kind = 'feature'
  on conflict (teacher_id, permission_key) do nothing;
  perform set_config('est.sync', v_flag, true);
  return new;
end;
$$;
drop trigger if exists establishment_member_defaults on public.establishment_members;
create trigger establishment_member_defaults after insert on public.establishment_members
  for each row execute function public.establishment_member_defaults();

-- Compte élève de l'établissement : suppression directe seulement avec l'habilitation
drop policy if exists "hab: supprimer eleve etablissement" on public.profiles;
create policy "hab: supprimer eleve etablissement" on public.profiles as restrictive for delete to authenticated
  using (not exists (select 1 from public.rooms r where r.id = profiles.room_id and r.establishment_id is not null)
         or (select public.has_permission('student.delete')));

-- ---------------------------------------------------------------------
-- 5. RLS : aucune lecture directe, sauf pour l'administration
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['establishments', 'establishment_members', 'establishment_classes', 'establishment_students',
                           'establishment_timetable', 'establishment_announcements', 'establishment_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin etablissements lecture" on public.%I', t);
    execute format('create policy "admin etablissements lecture" on public.%I for select to authenticated using ((select public.has_admin_permission(''admin.establishments.manage'')))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on sequence public.establishment_log_id_seq to service_role;

-- La direction peut ouvrir les fichiers des devoirs (stockage privé) de ses classes
create or replace function public.dir_can_read_room(p_room text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.dir_can('dir.content.view') and exists (
    select 1 from public.rooms r join public.establishment_members m on m.establishment_id = r.establishment_id
    where m.user_id = auth.uid() and r.id::text = p_room);
$$;
drop policy if exists "direction lecture devoirs" on storage.objects;
create policy "direction lecture devoirs" on storage.objects for select to authenticated
  using (bucket_id = 'class-documents' and public.dir_can_read_room((storage.foldername(name))[1]));

insert into public.applied_migrations (name) values ('20261229090000_etablissements') on conflict do nothing;
