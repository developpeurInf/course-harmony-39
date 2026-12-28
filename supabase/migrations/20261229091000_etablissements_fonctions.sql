-- =====================================================================
-- Espace établissement (2/2) : fonctions appelées par les écrans.
--   dir_*    : espace direction (chaque fonction vérifie le droit demandé et ne
--              travaille que sur l'établissement de l'appelant) ;
--   admin_*  : administration de l'application (admin.establishments.manage) ;
--   my_*     : professeurs et élèves de l'établissement ;
--   establishment_brand : identité publique, pour la page de connexion.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Identité (nom, logo, couleur, adresse de connexion)
-- ---------------------------------------------------------------------
create or replace function public.est_brand_json(p_est uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'slug', e.slug, 'name', e.name, 'short_name', e.short_name,
    'tagline', e.tagline, 'logo_url', e.logo_url, 'primary_color', e.primary_color)
  from public.establishments e where e.id = p_est;
$$;

-- Page de connexion /e/<slug> : lue sans être connecté, donc rien d'autre que l'identité
create or replace function public.establishment_brand(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.est_brand_json(e.id) from public.establishments e
  where e.slug = lower(trim(p_slug)) and e.status = 'active';
$$;

-- Identité à afficher pour la personne connectée (null : application d'origine)
create or replace function public.my_establishment_brand()
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.est_brand_json(coalesce(
    (select m.establishment_id from public.establishment_members m where m.user_id = auth.uid()),
    (select s.establishment_id from public.establishment_students s where s.student_id = auth.uid())));
$$;

create or replace function public.est_make_slug(p_name text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_base text; v_slug text; i int := 1;
begin
  v_base := translate(lower(coalesce(p_name, '')), 'àâäáãéèêëíìîïóòôöõúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
  v_base := trim(both '-' from left(regexp_replace(v_base, '[^a-z0-9]+', '-', 'g'), 40));
  if length(v_base) < 3 then v_base := 'etablissement'; end if;
  v_slug := v_base;
  while exists (select 1 from public.establishments e where e.slug = v_slug) loop
    i := i + 1;
    v_slug := v_base || '-' || i;
  end loop;
  return v_slug;
end;
$$;

-- Contrôle d'une adresse choisie à la main
create or replace function public.est_check_slug(p_slug text, p_est uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text := lower(trim(p_slug));
begin
  if v !~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$' then
    raise exception 'Adresse invalide : 3 à 50 lettres minuscules, chiffres ou tirets' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.establishments e where e.slug = v and e.id <> p_est) then
    raise exception 'Cette adresse est déjà utilisée par un autre établissement' using errcode = 'P0001';
  end if;
  return v;
end;
$$;

-- Logo : la direction écrit seulement dans le dossier de son établissement (branding/est/<id>/)
create or replace function public.dir_can_brand(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_path))[1] = 'est'
    and ((public.dir_can('dir.settings.manage') and (storage.foldername(p_path))[2] =
            (select m.establishment_id::text from public.establishment_members m where m.user_id = auth.uid()))
         or public.has_admin_permission('admin.establishments.manage'));
$$;
drop policy if exists "branding etablissement ajout" on storage.objects;
create policy "branding etablissement ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.dir_can_brand(name));
drop policy if exists "branding etablissement modification" on storage.objects;
create policy "branding etablissement modification" on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.dir_can_brand(name));
drop policy if exists "branding etablissement suppression" on storage.objects;
create policy "branding etablissement suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.dir_can_brand(name));

-- ---------------------------------------------------------------------
-- 2. Aides internes (jamais appelables directement)
-- ---------------------------------------------------------------------

-- Fonctions (kind = feature) que l'administration accorde aux professeurs de l'établissement
create or replace function public.est_features(p_est uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.key order by p.sort_order), '{}')
  from public.establishments e
  join public.plan_permissions pp on pp.plan_id = e.plan_id
  join public.permissions p on p.key = pp.permission_key and p.kind = 'feature'
  where e.id = p_est;
$$;

-- Dernière tentative de chaque élève à chaque quiz / examen (même règle que les tableaux du professeur)
create or replace function public.est_quiz_marks(p_est uuid)
returns table (student_id uuid, room_id uuid, exam_id uuid, title text, type text, mark numeric, submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (qs.student_id, qs.exam_id) qs.student_id, r.id, x.id, x.title, x.type::text,
    round(20.0 * qs.score / qs.total_points, 2), qs.submitted_at
  from public.rooms r
  join public.courses c on c.room_id = r.id
  join public.exams x on x.course_id = c.id
  join public.quiz_submissions qs on qs.exam_id = x.id
  join public.establishment_students s on s.student_id = qs.student_id and s.establishment_id = p_est
  where r.establishment_id = p_est and r.archived_at is null
    and qs.is_completed and qs.score is not null and qs.total_points > 0
  order by qs.student_id, qs.exam_id, qs.submitted_at desc;
$$;

-- Modules fermés : réglage de l'établissement + réglage de la classe (un seul « false » suffit)
create or replace function public.est_merge_modules(a jsonb, b jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, false), '{}'::jsonb) from (
    select key as k from jsonb_each(coalesce(a, '{}'::jsonb)) where value = 'false'::jsonb
    union select key from jsonb_each(coalesce(b, '{}'::jsonb)) where value = 'false'::jsonb) x;
$$;
create or replace function public.est_apply_modules(p_est uuid)
returns void language sql security definer set search_path = '' as $$
  update public.rooms r
  set direction_modules = m.merged
  from (
    select r2.id, public.est_merge_modules(e.student_modules, c.student_modules) as merged
    from public.rooms r2 join public.establishments e on e.id = r2.establishment_id
    left join public.establishment_classes c on c.id = r2.establishment_class_id
    where r2.establishment_id = p_est) m
  where r.id = m.id and r.direction_modules is distinct from m.merged;
$$;

create or replace function public.est_room_name(p_class text, p_subject text)
returns text language sql immutable set search_path = '' as $$
  select trim(p_class) || case when nullif(trim(p_subject), '') is null then '' else ' · ' || trim(p_subject) end;
$$;

-- Élément de l'établissement de l'appelant, sinon erreur (aucune information sur les autres établissements)
create or replace function public.est_require(p_kind text, p_id uuid, p_est uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_ok boolean;
begin
  v_ok := case p_kind
    when 'class' then exists (select 1 from public.establishment_classes c where c.id = p_id and c.establishment_id = p_est)
    when 'room' then exists (select 1 from public.rooms r where r.id = p_id and r.establishment_id = p_est)
    when 'student' then exists (select 1 from public.establishment_students s where s.student_id = p_id and s.establishment_id = p_est)
    when 'teacher' then exists (select 1 from public.establishment_members m where m.user_id = p_id and m.establishment_id = p_est and m.role = 'teacher')
    else false end;
  if not v_ok then
    raise exception '%', case p_kind when 'class' then 'Classe introuvable dans votre établissement'
      when 'room' then 'Affectation introuvable dans votre établissement'
      when 'student' then 'Élève introuvable dans votre établissement'
      else 'Professeur introuvable dans votre établissement' end using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Direction : tableau de bord et paramètres
-- ---------------------------------------------------------------------
create or replace function public.dir_establishment()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m
  where m.user_id = auth.uid() and m.role in ('director', 'vice_director');
  if v_est is null then raise exception 'Réservé à la direction' using errcode = '42501'; end if;
  return (select public.est_brand_json(e.id) || jsonb_build_object(
      'kind', e.kind, 'city', e.city, 'address', e.address, 'phone', e.phone, 'email', e.email,
      'school_year', e.school_year, 'status', public.est_status(e.id), 'suspended_reason', e.suspended_reason,
      'starts_at', e.starts_at, 'ends_at', e.ends_at, 'grace_days', e.grace_days, 'sub_kind', e.sub_kind,
      'default_denied', e.default_denied, 'student_modules', e.student_modules, 'features', public.est_features(e.id),
      'limits', jsonb_build_object('teachers', e.max_teachers, 'students', e.max_students, 'classes', e.max_classes),
      'used', jsonb_build_object(
        'teachers', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
                     where m.establishment_id = e.id and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted'),
        'students', (select count(*) from public.establishment_students s where s.establishment_id = e.id),
        'classes', public.est_class_count(e.id)))
    from public.establishments e where e.id = v_est);
end;
$$;

create or replace function public.dir_update_settings(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.settings.manage'); v_color text; v_logo text;
begin
  if p ? 'name' and nullif(trim(p ->> 'name'), '') is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  v_color := nullif(trim(p ->> 'primary_color'), '');
  if v_color is not null and v_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Couleur invalide' using errcode = 'P0001'; end if;
  v_logo := nullif(trim(p ->> 'logo_url'), '');
  if v_logo is not null and v_logo !~ '^https://' then raise exception 'Logo invalide' using errcode = 'P0001'; end if;
  update public.establishments e set
    name = case when p ? 'name' then left(trim(p ->> 'name'), 120) else e.name end,
    short_name = case when p ? 'short_name' then left(nullif(trim(p ->> 'short_name'), ''), 40) else e.short_name end,
    tagline = case when p ? 'tagline' then left(nullif(trim(p ->> 'tagline'), ''), 160) else e.tagline end,
    primary_color = case when p ? 'primary_color' then v_color else e.primary_color end,
    logo_url = case when p ? 'logo_url' then v_logo else e.logo_url end,
    slug = case when nullif(trim(p ->> 'slug'), '') is not null then public.est_check_slug(p ->> 'slug', e.id) else e.slug end,
    city = case when p ? 'city' then left(nullif(trim(p ->> 'city'), ''), 80) else e.city end,
    address = case when p ? 'address' then left(nullif(trim(p ->> 'address'), ''), 200) else e.address end,
    phone = case when p ? 'phone' then left(nullif(trim(p ->> 'phone'), ''), 40) else e.phone end,
    email = case when p ? 'email' then left(nullif(trim(p ->> 'email'), ''), 120) else e.email end,
    school_year = case when p ? 'school_year' then left(nullif(trim(p ->> 'school_year'), ''), 20) else e.school_year end,
    default_denied = case when jsonb_typeof(p -> 'default_denied') = 'array' then (
        select coalesce(array_agg(k), '{}') from jsonb_array_elements_text(p -> 'default_denied') k
        where k in (select pr.key from public.permissions pr where pr.kind = 'feature')) else e.default_denied end
  where e.id = v_est;
  perform public.est_log_add(v_est, 'settings.update', null, p - 'default_denied');
  return public.dir_establishment();
end;
$$;

create or replace function public.dir_dashboard()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_est uuid; v_out jsonb; v_today date := (now() at time zone 'Africa/Casablanca')::date;
begin
  v_out := public.dir_establishment();   -- vérifie que l'appelant est de la direction
  if not exists (select 1 from unnest(public.dir_keys()) k where k like '%.view' and public.dir_can(k)) then return v_out; end if;
  v_est := (v_out ->> 'id')::uuid;

  v_out := v_out || jsonb_build_object('counts', jsonb_build_object(
    'courses', (select count(*) from public.courses c join public.rooms r on r.id = c.room_id where r.establishment_id = v_est and r.archived_at is null),
    'exercises', (select count(*) from public.exercises x join public.courses c on c.id = x.course_id join public.rooms r on r.id = c.room_id where r.establishment_id = v_est and r.archived_at is null),
    'quizzes', (select count(*) from public.exams x join public.courses c on c.id = x.course_id join public.rooms r on r.id = c.room_id where r.establishment_id = v_est and r.archived_at is null),
    'documents', (select count(*) from public.class_documents d join public.rooms r on r.id = d.room_id where r.establishment_id = v_est and r.archived_at is null)));

  if public.dir_can('dir.students.view') then
    v_out := v_out || jsonb_build_object(
      'active_students', (select count(distinct ss.student_id) from public.student_sessions ss
        join public.establishment_students s on s.student_id = ss.student_id where s.establishment_id = v_est and ss.last_activity > now() - interval '7 days'),
      'activity', (select jsonb_agg(jsonb_build_object('day', d.day, 'students', (
            select count(distinct ss.student_id) from public.student_sessions ss
            join public.establishment_students s on s.student_id = ss.student_id
            where s.establishment_id = v_est and (ss.session_start at time zone 'Africa/Casablanca')::date = d.day)) order by d.day)
        from (select v_today - g as day from generate_series(0, 13) g) d),
      'students_without_class', (select count(*) from public.establishment_students s where s.establishment_id = v_est and s.class_id is null
        and not exists (select 1 from public.profiles p where p.id = s.student_id and p.room_id is not null)),
      'students_never_connected', (select count(*) from public.establishment_students s join auth.users u on u.id = s.student_id
        where s.establishment_id = v_est and u.last_sign_in_at is null));
  end if;

  if public.dir_can('dir.teachers.view') then
    v_out := v_out || jsonb_build_object(
      'teachers', (select coalesce(jsonb_agg(t order by (t ->> 'recent')::int desc, t ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'name', p.name, 'avatar_url', p.avatar_url, 'last_sign_in_at', u.last_sign_in_at,
          'rooms', (select count(*) from public.rooms r where r.professor_id = p.id and r.archived_at is null),
          'recent', (select count(*) from public.courses c where c.professor_id = p.id and c.created_at > now() - interval '30 days')
            + (select count(*) from public.exercises x join public.courses c on c.id = x.course_id where c.professor_id = p.id and x.created_at > now() - interval '30 days')
            + (select count(*) from public.exams x join public.courses c on c.id = x.course_id where c.professor_id = p.id and x.created_at > now() - interval '30 days')
            + (select count(*) from public.class_documents d where d.owner_id = p.id and d.created_at > now() - interval '30 days')) as t
        from public.establishment_members m join public.profiles p on p.id = m.user_id
        left join auth.users u on u.id = p.id left join public.teacher_accounts ta on ta.user_id = p.id
        where m.establishment_id = v_est and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted') q),
      'rooms_to_reassign', (select count(*) from public.rooms r join public.teacher_accounts ta on ta.user_id = r.professor_id
        where r.establishment_id = v_est and r.archived_at is null and ta.status = 'deleted'));
  end if;

  if public.dir_can('dir.classes.view') then
    v_out := v_out || jsonb_build_object('classes_without_teacher', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name), '[]'::jsonb)
      from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null
        and not exists (select 1 from public.rooms r where r.establishment_class_id = c.id and r.archived_at is null)));
  end if;

  if public.dir_can('dir.results.view') then
    v_out := v_out || jsonb_build_object(
      'average', (select round(avg(q.mark), 2) from public.est_quiz_marks(v_est) q),
      'class_averages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'average', x.a, 'marks', x.n) order by x.a desc), '[]'::jsonb)
        from (select c.id, c.name, round(avg(q.mark), 2) as a, count(*) as n
              from public.est_quiz_marks(v_est) q join public.rooms r on r.id = q.room_id
              join public.establishment_classes c on c.id = r.establishment_class_id group by c.id, c.name) x));
  end if;

  if public.dir_can('dir.attendance.view') then
    v_out := v_out || jsonb_build_object('absences_week', (
      select jsonb_build_object('absent', count(*) filter (where a.status = 'absent'), 'late', count(*) filter (where a.status = 'late'), 'total', count(*))
      from public.attendance a join public.rooms r on r.id = a.room_id where r.establishment_id = v_est and a.session_date > v_today - 7));
  end if;

  if public.dir_can('dir.content.view') then
    v_out := v_out || jsonb_build_object('recent', (public.dir_contents(null, null, null, null, 6, 0) -> 'rows'));
  end if;
  return v_out;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Direction : professeurs et habilitations
-- ---------------------------------------------------------------------
create or replace function public.dir_teachers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.teachers.view');
begin
  return (select coalesce(jsonb_agg(t order by t ->> 'name'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', p.id, 'name', p.name, 'email', coalesce(u.email, p.email), 'avatar_url', p.avatar_url,
      'phone', ta.phone, 'subject', ta.subject, 'status', coalesce(ta.status, 'active'), 'suspended_reason', ta.suspended_reason,
      'last_sign_in_at', u.last_sign_in_at, 'created_at', m.created_at,
      'denied', (select count(*) from public.teacher_permission_overrides o where o.teacher_id = p.id and o.source = 'direction' and o.effect = 'deny'),
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'class_id', r.establishment_class_id,
                  'subject', r.subject_label, 'archived', r.archived_at is not null) order by r.name), '[]'::jsonb)
                from public.rooms r where r.professor_id = p.id and r.establishment_id = v_est),
      'students', (select count(distinct s.student_id) from public.establishment_students s
                   where s.establishment_id = v_est and (
                     s.class_id in (select r.establishment_class_id from public.rooms r where r.professor_id = p.id and r.archived_at is null)
                     or exists (select 1 from public.profiles sp join public.rooms r on r.id = sp.room_id
                                where sp.id = s.student_id and r.professor_id = p.id and r.archived_at is null))),
      'courses', (select count(*) from public.courses c where c.professor_id = p.id),
      'exercises', (select count(*) from public.exercises x join public.courses c on c.id = x.course_id where c.professor_id = p.id),
      'quizzes', (select count(*) from public.exams x join public.courses c on c.id = x.course_id where c.professor_id = p.id),
      'documents', (select count(*) from public.class_documents d join public.rooms r on r.id = d.room_id where r.professor_id = p.id),
      'to_grade', (select count(*) from public.exercise_submissions es join public.exercises x on x.id = es.exercise_id
                   join public.courses c on c.id = x.course_id where c.professor_id = p.id and es.status = 'submitted')) as t
    from public.establishment_members m join public.profiles p on p.id = m.user_id
    left join auth.users u on u.id = p.id left join public.teacher_accounts ta on ta.user_id = p.id
    where m.establishment_id = v_est and m.role = 'teacher'
      -- professeur supprimé : gardé seulement tant que des classes restent à réaffecter
      and (coalesce(ta.status, 'active') <> 'deleted'
           or exists (select 1 from public.rooms r where r.professor_id = p.id and r.establishment_id = v_est and r.archived_at is null))) q);
end;
$$;

create or replace function public.dir_teacher_permissions(p_teacher uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.teachers.view');
begin
  perform public.est_require('teacher', p_teacher, v_est);
  return jsonb_build_object(
    'available', to_jsonb(public.est_features(v_est)),
    'denied', (select coalesce(jsonb_agg(o.permission_key), '[]'::jsonb) from public.teacher_permission_overrides o
               where o.teacher_id = p_teacher and o.source = 'direction' and o.effect = 'deny'),
    -- fixé par l'administration : affiché, non modifiable par la direction
    'locked', (select coalesce(jsonb_object_agg(o.permission_key, o.effect), '{}'::jsonb) from public.teacher_permission_overrides o
               join public.permissions p on p.key = o.permission_key and p.kind = 'feature'
               where o.teacher_id = p_teacher and o.source = 'admin' and (o.expires_at is null or o.expires_at > now())));
end;
$$;

create or replace function public.dir_set_teacher_permissions(p_teachers uuid[], p_denied text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.teachers.permissions'); t uuid; v_keys text[] := public.est_features(v_est);
begin
  foreach t in array coalesce(p_teachers, '{}') loop
    perform public.est_require('teacher', t, v_est);
    delete from public.teacher_permission_overrides o
    where o.teacher_id = t and o.source = 'direction' and not (o.permission_key = any (coalesce(p_denied, '{}')));
    insert into public.teacher_permission_overrides (teacher_id, permission_key, effect, source, created_by, reason)
    select t, k, 'deny', 'direction', auth.uid(), 'Direction de l''établissement'
    from unnest(coalesce(p_denied, '{}')) k where k = any (v_keys)
    on conflict (teacher_id, permission_key) do nothing;
    perform public.est_log_add(v_est, 'teacher.permissions', (select p.name from public.profiles p where p.id = t),
      jsonb_build_object('denied', cardinality(coalesce(p_denied, '{}'))));
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Direction : classes et affectations
-- ---------------------------------------------------------------------
create or replace function public.dir_classes()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.view');
begin
  return jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'level', c.level, 'branch', c.branch, 'capacity', c.capacity,
        'archived', c.archived_at is not null, 'student_modules', c.student_modules,
        'students', (select count(*) from public.establishment_students s where s.class_id = c.id),
        'rooms', (select coalesce(jsonb_agg(jsonb_build_object(
            'id', r.id, 'subject', r.subject_label, 'archived', r.archived_at is not null,
            'teacher_id', p.id, 'teacher', p.name, 'teacher_status', coalesce(ta.status, 'active'),
            'courses', (select count(*) from public.courses k where k.room_id = r.id),
            'exercises', (select count(*) from public.exercises x join public.courses k on k.id = x.course_id where k.room_id = r.id),
            'quizzes', (select count(*) from public.exams x join public.courses k on k.id = x.course_id where k.room_id = r.id)
          ) order by r.subject_label, p.name), '[]'::jsonb)
          from public.rooms r left join public.profiles p on p.id = r.professor_id left join public.teacher_accounts ta on ta.user_id = p.id
          where r.establishment_class_id = c.id)) order by c.name), '[]'::jsonb)
      from public.establishment_classes c where c.establishment_id = v_est),
    -- classes créées par les professeurs eux-mêmes, pas encore rattachées
    'free_rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'teacher_id', p.id, 'teacher', p.name,
          'students', (select count(*) from public.profiles s where s.room_id = r.id and s.role = 'student')) order by r.name), '[]'::jsonb)
      from public.rooms r left join public.profiles p on p.id = r.professor_id
      where r.establishment_id = v_est and r.establishment_class_id is null and r.archived_at is null));
end;
$$;

create or replace function public.dir_save_class(p_id uuid, p_name text, p_level text default null, p_branch text default null, p_capacity int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); v_id uuid := p_id; v_name text := left(trim(coalesce(p_name, '')), 80);
begin
  if v_name = '' then raise exception 'Nom de la classe obligatoire' using errcode = 'P0001'; end if;
  if exists (select 1 from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null
             and lower(trim(c.name)) = lower(v_name) and c.id is distinct from p_id) then
    raise exception 'Une classe « % » existe déjà', v_name using errcode = 'P0001';
  end if;
  if p_id is null then
    perform 1 from public.establishments e where e.id = v_est for update;  -- une création à la fois : limite exacte
    perform public.est_check_class_quota(v_est);
    insert into public.establishment_classes (establishment_id, name, level, branch, capacity, created_by)
    values (v_est, v_name, nullif(trim(p_level), ''), nullif(trim(p_branch), ''), p_capacity, auth.uid()) returning id into v_id;
    perform public.est_log_add(v_est, 'class.create', v_name);
  else
    perform public.est_require('class', p_id, v_est);
    update public.establishment_classes set name = v_name, level = nullif(trim(p_level), ''), branch = nullif(trim(p_branch), ''), capacity = p_capacity
    where id = p_id;
    update public.rooms r set name = public.est_room_name(v_name, r.subject_label),
      level = case when p_level in ('tc', '1bac', '2bac') then p_level else null end
    where r.establishment_class_id = p_id;
    perform public.est_log_add(v_est, 'class.update', v_name);
  end if;
  return v_id;
end;
$$;

create or replace function public.dir_archive_class(p_id uuid, p_archive boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); c record;
begin
  perform public.est_require('class', p_id, v_est);
  select * into c from public.establishment_classes where id = p_id;
  if p_archive then
    update public.establishment_classes set archived_at = now() where id = p_id and archived_at is null;
    update public.rooms set archived_at = now() where establishment_class_id = p_id and archived_at is null;
  elsif c.archived_at is not null then
    perform 1 from public.establishments e where e.id = v_est for update;
    perform public.est_check_class_quota(v_est);
    if exists (select 1 from public.establishment_classes x where x.establishment_id = v_est and x.archived_at is null and lower(trim(x.name)) = lower(trim(c.name))) then
      raise exception 'Une classe « % » existe déjà', c.name using errcode = 'P0001';
    end if;
    -- seules les affectations archivées avec la classe reviennent
    update public.rooms set archived_at = null where establishment_class_id = p_id and archived_at >= c.archived_at;
    update public.establishment_classes set archived_at = null where id = p_id;
    perform public.est_sync_class(p_id);
  end if;
  perform public.est_log_add(v_est, case when p_archive then 'class.archive' else 'class.restore' end, c.name);
end;
$$;

create or replace function public.dir_delete_class(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); v_name text;
begin
  perform public.est_require('class', p_id, v_est);
  select name into v_name from public.establishment_classes where id = p_id;
  if exists (select 1 from public.rooms r where r.establishment_class_id = p_id)
     or exists (select 1 from public.establishment_students s where s.class_id = p_id) then
    raise exception 'Cette classe a des professeurs ou des élèves : archivez-la plutôt' using errcode = 'P0001';
  end if;
  delete from public.establishment_classes where id = p_id;
  perform public.est_log_add(v_est, 'class.delete', v_name);
end;
$$;

-- Affecter un professeur à une classe pour une matière : crée sa classe et y inscrit les élèves
create or replace function public.dir_assign_teacher(p_class uuid, p_teacher uuid, p_subject text, p_subject_code text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); c record; v_room uuid; v_subject text := left(trim(coalesce(p_subject, '')), 60);
begin
  perform public.est_require('class', p_class, v_est);
  perform public.est_require('teacher', p_teacher, v_est);
  if exists (select 1 from public.teacher_accounts ta where ta.user_id = p_teacher and ta.status = 'deleted') then
    raise exception 'Ce professeur a été supprimé' using errcode = 'P0001';
  end if;
  if v_subject = '' then raise exception 'Matière obligatoire' using errcode = 'P0001'; end if;
  select * into c from public.establishment_classes where id = p_class;
  if c.archived_at is not null then raise exception 'Classe archivée' using errcode = 'P0001'; end if;
  if exists (select 1 from public.rooms r where r.establishment_class_id = p_class and r.professor_id = p_teacher
             and r.archived_at is null and lower(r.subject_label) = lower(v_subject)) then
    raise exception 'Ce professeur enseigne déjà cette matière dans cette classe' using errcode = 'P0001';
  end if;
  insert into public.rooms (name, professor_id, is_visible, establishment_id, establishment_class_id, subject_label, level, subject, direction_modules)
  values (public.est_room_name(c.name, v_subject), p_teacher, true, v_est, p_class, v_subject,
          case when c.level in ('tc', '1bac', '2bac') then c.level end,
          case when p_subject_code in ('pc', 'math', 'svt') then p_subject_code end,
          public.est_merge_modules(public.est_modules(v_est), c.student_modules))
  returning id into v_room;
  perform public.est_sync_class(p_class);
  perform public.est_log_add(v_est, 'class.assign', c.name, jsonb_build_object('teacher', (select name from public.profiles where id = p_teacher), 'subject', v_subject));
  return v_room;
end;
$$;

-- Retirer une affectation : supprimée si elle est vide, sinon archivée (rien n'est perdu)
create or replace function public.dir_unassign_room(p_room uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); r record; v_result text; v_flag text := coalesce(current_setting('est.sync', true), '');
begin
  perform public.est_require('room', p_room, v_est);
  select * into r from public.rooms where id = p_room;
  if r.establishment_class_id is null then raise exception 'Cette classe appartient au professeur' using errcode = 'P0001'; end if;
  if exists (select 1 from public.courses where room_id = p_room) or exists (select 1 from public.class_documents where room_id = p_room)
     or exists (select 1 from public.attendance where room_id = p_room) or exists (select 1 from public.gradebook_columns where room_id = p_room)
     or exists (select 1 from public.lesson_log where room_id = p_room) or exists (select 1 from public.class_whiteboards where room_id = p_room)
     or exists (select 1 from public.meetings where room_id = p_room) or exists (select 1 from public.paper_exams where room_id = p_room)
     or exists (select 1 from public.lab3d_scenes where room_id = p_room) then
    update public.rooms set archived_at = now() where id = p_room and archived_at is null;
    v_result := 'archived';
  else
    v_result := 'deleted';
  end if;
  delete from public.establishment_timetable where room_id = p_room;
  -- la classe principale des élèves passe à un autre professeur de la même classe
  perform set_config('est.sync', '1', true);
  update public.profiles p set room_id = (select r2.id from public.rooms r2 where r2.establishment_class_id = r.establishment_class_id
      and r2.id <> p_room and r2.archived_at is null order by r2.created_at, r2.id limit 1)
  where p.room_id = p_room;
  perform set_config('est.sync', v_flag, true);
  if v_result = 'deleted' then delete from public.rooms where id = p_room; end if;
  perform public.est_log_add(v_est, 'class.unassign', r.name, jsonb_build_object('result', v_result));
  return v_result;
end;
$$;

create or replace function public.dir_restore_room(p_room uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); r record;
begin
  perform public.est_require('room', p_room, v_est);
  select * into r from public.rooms where id = p_room;
  if exists (select 1 from public.establishment_classes c where c.id = r.establishment_class_id and c.archived_at is not null) then
    raise exception 'Classe archivée' using errcode = 'P0001';
  end if;
  update public.rooms set archived_at = null where id = p_room;
  if r.establishment_class_id is not null then perform public.est_sync_class(r.establishment_class_id); end if;
  perform public.est_log_add(v_est, 'class.assign', r.name);
end;
$$;

-- Remplacer le professeur d'une classe : cours, exercices et quiz passent au nouveau professeur
create or replace function public.dir_reassign_room(p_room uuid, p_teacher uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); r record;
begin
  perform public.est_require('room', p_room, v_est);
  perform public.est_require('teacher', p_teacher, v_est);
  if exists (select 1 from public.teacher_accounts ta where ta.user_id = p_teacher and ta.status = 'deleted') then
    raise exception 'Ce professeur a été supprimé' using errcode = 'P0001';
  end if;
  select * into r from public.rooms where id = p_room;
  if r.professor_id = p_teacher then return; end if;
  update public.rooms set professor_id = p_teacher where id = p_room;
  update public.courses set professor_id = p_teacher where room_id = p_room;
  update public.lab3d_scenes set professor_id = p_teacher where room_id = p_room;
  update public.meetings set host_id = p_teacher where room_id = p_room and status = 'scheduled';
  perform public.est_log_add(v_est, 'class.reassign', r.name, jsonb_build_object(
    'from', (select name from public.profiles where id = r.professor_id), 'to', (select name from public.profiles where id = p_teacher)));
end;
$$;

-- Rattacher la classe qu'un professeur avait créée lui-même à une classe de l'établissement
create or replace function public.dir_link_room(p_room uuid, p_class uuid, p_subject text, p_subject_code text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); c record; s record; v_subject text := left(trim(coalesce(p_subject, '')), 60);
begin
  perform public.est_require('room', p_room, v_est);
  perform public.est_require('class', p_class, v_est);
  if v_subject = '' then raise exception 'Matière obligatoire' using errcode = 'P0001'; end if;
  select * into c from public.establishment_classes where id = p_class;
  update public.rooms set establishment_class_id = p_class, subject_label = v_subject, name = public.est_room_name(c.name, v_subject),
    level = coalesce(level, case when c.level in ('tc', '1bac', '2bac') then c.level end),
    subject = coalesce(subject, case when p_subject_code in ('pc', 'math', 'svt') then p_subject_code end)
  where id = p_room and establishment_class_id is null;
  if not found then raise exception 'Cette classe est déjà rattachée' using errcode = 'P0001'; end if;
  -- ses élèves (sans autre classe) rejoignent la classe de l'établissement
  for s in select p.id from public.profiles p where p.room_id = p_room and p.role = 'student' loop
    perform public.est_place_student(v_est, s.id, p_class, auth.uid());
  end loop;
  perform public.est_sync_class(p_class);
  perform public.est_apply_modules(v_est);
  perform public.est_log_add(v_est, 'class.link', c.name, jsonb_build_object('subject', v_subject));
end;
$$;

-- Modules des élèves : pour tout l'établissement (p_class null) ou pour une classe
create or replace function public.dir_set_modules(p_class uuid, p_modules jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.students.modules'); v jsonb := public.est_merge_modules(p_modules, null);
begin
  if p_class is null then
    update public.establishments set student_modules = v where id = v_est;
  else
    perform public.est_require('class', p_class, v_est);
    update public.establishment_classes set student_modules = v where id = p_class;
  end if;
  perform public.est_apply_modules(v_est);
  perform public.est_log_add(v_est, 'students.modules', (select name from public.establishment_classes where id = p_class), v);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Direction : élèves
-- ---------------------------------------------------------------------
create or replace function public.dir_students()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.students.view'); v_results boolean := public.dir_can('dir.results.view'); v_att boolean := public.dir_can('dir.attendance.view');
begin
  return (
    with marks as (select q.student_id, round(avg(q.mark), 2) as a, count(*) as n from public.est_quiz_marks(v_est) q where v_results group by q.student_id),
    absences as (select a.student_id, count(*) filter (where a.status = 'absent') as n from public.attendance a
                 join public.rooms r on r.id = a.room_id where r.establishment_id = v_est and v_att group by a.student_id)
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'username', p.username, 'avatar_url', p.avatar_url,
        'class_id', s.class_id, 'class', c.name, 'room', case when s.class_id is null then r.name end,
        'last_sign_in_at', u.last_sign_in_at, 'pending', p.temporary_password is not null,
        'average', m.a, 'marks', coalesce(m.n, 0), 'absences', coalesce(ab.n, 0)) order by p.name), '[]'::jsonb)
    from public.establishment_students s join public.profiles p on p.id = s.student_id
    left join auth.users u on u.id = p.id
    left join public.establishment_classes c on c.id = s.class_id
    left join public.rooms r on r.id = p.room_id
    left join marks m on m.student_id = p.id
    left join absences ab on ab.student_id = p.id
    where s.establishment_id = v_est);
end;
$$;

-- Identifiants à imprimer (mot de passe provisoire, tant que l'élève ne l'a pas changé)
create or replace function public.dir_student_passwords(p_class uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.students.manage');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'username', p.username,
      'temporary_password', p.temporary_password, 'class', c.name) order by c.name, p.name), '[]'::jsonb)
    from public.establishment_students s join public.profiles p on p.id = s.student_id
    left join public.establishment_classes c on c.id = s.class_id
    where s.establishment_id = v_est and (p_class is null or s.class_id = p_class));
end;
$$;

create or replace function public.dir_move_students(p_students uuid[], p_class uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.students.manage'); s uuid;
begin
  if p_class is not null then
    perform public.est_require('class', p_class, v_est);
    if exists (select 1 from public.establishment_classes c where c.id = p_class and c.archived_at is not null) then
      raise exception 'Classe archivée' using errcode = 'P0001';
    end if;
  end if;
  foreach s in array coalesce(p_students, '{}') loop
    perform public.est_require('student', s, v_est);
    perform public.est_place_student(v_est, s, p_class, auth.uid());
  end loop;
  perform public.est_log_add(v_est, 'student.move', (select name from public.establishment_classes where id = p_class),
    jsonb_build_object('count', cardinality(coalesce(p_students, '{}'))));
end;
$$;

create or replace function public.dir_update_student(p_student uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.students.manage');
begin
  perform public.est_require('student', p_student, v_est);
  if nullif(trim(p_name), '') is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  update public.profiles set name = left(trim(p_name), 120) where id = p_student;
  perform public.est_log_add(v_est, 'student.update', left(trim(p_name), 120));
end;
$$;

create or replace function public.dir_student_detail(p_student uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.students.view'); v_out jsonb;
begin
  perform public.est_require('student', p_student, v_est);
  select jsonb_build_object('id', p.id, 'name', p.name, 'username', p.username, 'avatar_url', p.avatar_url, 'class_id', s.class_id,
      'class', c.name, 'last_sign_in_at', u.last_sign_in_at, 'created_at', p.created_at,
      'sessions_30d', (select count(*) from public.student_sessions ss where ss.student_id = p.id and ss.session_start > now() - interval '30 days'),
      'minutes_30d', (select coalesce(sum(ss.duration_minutes), 0) from public.student_sessions ss where ss.student_id = p.id and ss.session_start > now() - interval '30 days'))
    into v_out
  from public.establishment_students s join public.profiles p on p.id = s.student_id
  left join auth.users u on u.id = p.id left join public.establishment_classes c on c.id = s.class_id
  where s.student_id = p_student;
  if public.dir_can('dir.results.view') then
    v_out := v_out || jsonb_build_object(
      'subjects', (select coalesce(jsonb_agg(jsonb_build_object('subject', coalesce(x.subject_label, x.name), 'teacher', x.teacher, 'average', x.a, 'marks', x.n) order by x.a desc), '[]'::jsonb)
        from (select r.id, r.subject_label, r.name, t.name as teacher, round(avg(q.mark), 2) as a, count(*) as n
              from public.est_quiz_marks(v_est) q join public.rooms r on r.id = q.room_id left join public.profiles t on t.id = r.professor_id
              where q.student_id = p_student group by r.id, r.subject_label, r.name, t.name) x),
      'marks', (select coalesce(jsonb_agg(jsonb_build_object('title', x.title, 'type', x.type, 'mark', x.mark, 'at', x.submitted_at, 'subject', x.subject) order by x.submitted_at desc), '[]'::jsonb)
        from (select q.*, coalesce(r.subject_label, r.name) as subject from public.est_quiz_marks(v_est) q join public.rooms r on r.id = q.room_id
              where q.student_id = p_student order by q.submitted_at desc limit 30) x),
      'exercises', (select coalesce(jsonb_agg(jsonb_build_object('title', x.title, 'status', x.status, 'grade', x.grade, 'max', x.max_grade, 'late', x.is_late, 'at', x.submitted_at) order by x.submitted_at desc), '[]'::jsonb)
        from (select e.title, es.status, es.grade, es.max_grade, es.is_late, es.submitted_at from public.exercise_submissions es
              join public.exercises e on e.id = es.exercise_id join public.courses c on c.id = e.course_id join public.rooms r on r.id = c.room_id
              where es.student_id = p_student and r.establishment_id = v_est order by es.submitted_at desc limit 20) x));
  end if;
  if public.dir_can('dir.attendance.view') then
    v_out := v_out || jsonb_build_object('absences', (select coalesce(jsonb_agg(jsonb_build_object('date', x.session_date, 'slot', x.slot, 'status', x.status, 'note', x.note, 'subject', x.subject) order by x.session_date desc, x.slot desc), '[]'::jsonb)
      from (select a.session_date, a.slot, a.status, a.note, coalesce(r.subject_label, r.name) as subject from public.attendance a join public.rooms r on r.id = a.room_id
            where a.student_id = p_student and r.establishment_id = v_est and a.status <> 'present' order by a.session_date desc limit 60) x));
  end if;
  return v_out;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Direction : contenus (lecture seule), résultats, absences
-- ---------------------------------------------------------------------
create or replace function public.est_plain(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(trim(left(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '<!--.*?-->', '', 'g'), '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g'), 240)), '');
$$;

create or replace function public.dir_contents(p_kind text default null, p_teacher uuid default null, p_class uuid default null,
  p_search text default null, p_limit int default 30, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.content.view'); v_like text := '%' || replace(replace(replace(trim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  return (
    with rr as (
      select r.id, r.name, r.subject_label, r.establishment_class_id, r.professor_id, t.name as teacher
      from public.rooms r left join public.profiles t on t.id = r.professor_id
      where r.establishment_id = v_est and r.archived_at is null
        and (p_teacher is null or r.professor_id = p_teacher)
        and (p_class is null or r.establishment_class_id = p_class)),
    al as (
      select 'course' as kind, c.id, c.title, c.is_visible, c.created_at, rr.id as rid, null::timestamptz as due,
        (select count(*) from public.course_progress cp where cp.course_id = c.id)::int as n
      from public.courses c join rr on rr.id = c.room_id
      union all
      select 'exercise', x.id, x.title, x.is_visible, x.created_at, rr.id, x.due_date,
        (select count(*) from public.exercise_submissions es where es.exercise_id = x.id)::int
      from public.exercises x join public.courses c on c.id = x.course_id join rr on rr.id = c.room_id
      union all
      select case when x.type = 'quiz' then 'quiz' else 'exam' end, x.id, x.title, x.is_visible, x.created_at, rr.id, x.exam_date,
        (select count(distinct qs.student_id) from public.quiz_submissions qs where qs.exam_id = x.id and qs.is_completed)::int
      from public.exams x join public.courses c on c.id = x.course_id join rr on rr.id = c.room_id
      union all
      select d.kind, d.id, d.title, d.is_visible, d.created_at, rr.id, d.due_at, 0
      from public.class_documents d join rr on rr.id = d.room_id),
    f as (select * from al where (p_kind is null or al.kind = p_kind) and al.title ilike v_like)
    select jsonb_build_object(
      'total', (select count(*) from f),
      'counts', (select coalesce(jsonb_object_agg(k.kind, k.n), '{}'::jsonb) from (select al.kind, count(*) as n from al where al.title ilike v_like group by al.kind) k),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'id', x.id, 'title', x.title, 'visible', x.is_visible, 'created_at', x.created_at,
            'due', x.due, 'count', x.n, 'room', rr.name, 'subject', rr.subject_label, 'teacher_id', rr.professor_id, 'teacher', rr.teacher) order by x.created_at desc, x.id), '[]'::jsonb)
          from (select * from f order by f.created_at desc, f.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) x join rr on rr.id = x.rid)));
end;
$$;

create or replace function public.dir_content_detail(p_kind text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.content.view'); v_room uuid; v_out jsonb;
begin
  if p_kind = 'course' then
    select c.room_id, jsonb_build_object('title', c.title, 'description', c.description, 'visible', c.is_visible, 'created_at', c.created_at,
        'readers', (select count(*) from public.course_progress cp where cp.course_id = c.id),
        'files', (select coalesce(jsonb_agg(jsonb_build_object('name', m.file_name, 'path', m.file_path, 'size', m.file_size) order by m.uploaded_at), '[]'::jsonb) from public.course_materials m where m.course_id = c.id),
        'items', (select coalesce(jsonb_agg(i), '[]'::jsonb) from (
            select jsonb_build_object('kind', 'exercise', 'id', x.id, 'title', x.title, 'visible', x.is_visible) as i from public.exercises x where x.course_id = c.id
            union all select jsonb_build_object('kind', case when x.type = 'quiz' then 'quiz' else 'exam' end, 'id', x.id, 'title', x.title, 'visible', x.is_visible) from public.exams x where x.course_id = c.id) z))
      into v_room, v_out from public.courses c where c.id = p_id;
  elsif p_kind = 'exercise' then
    select c.room_id, jsonb_build_object('title', x.title, 'description', x.description, 'visible', x.is_visible, 'created_at', x.created_at, 'due', x.due_date, 'course', c.title,
        'files', (select coalesce(jsonb_agg(jsonb_build_object('name', m.file_name, 'path', m.file_path, 'size', m.file_size) order by m.uploaded_at), '[]'::jsonb) from public.exercise_materials m where m.exercise_id = x.id),
        'submitted', (select count(*) from public.exercise_submissions es where es.exercise_id = x.id),
        'graded', (select count(*) from public.exercise_submissions es where es.exercise_id = x.id and es.status = 'returned'),
        'average', (select round(avg(20.0 * es.grade / nullif(es.max_grade, 0)), 2) from public.exercise_submissions es where es.exercise_id = x.id and es.grade is not null))
      into v_room, v_out from public.exercises x join public.courses c on c.id = x.course_id where x.id = p_id;
  elsif p_kind in ('quiz', 'exam') then
    select c.room_id, jsonb_build_object('title', x.title, 'description', regexp_replace(coalesce(x.description, ''), '<!--.*?-->', '', 'g'), 'visible', x.is_visible,
        'created_at', x.created_at, 'due', x.exam_date, 'duration', x.duration_minutes, 'course', c.title, 'pdf_url', x.pdf_url,
        'submitted', (select count(distinct qs.student_id) from public.quiz_submissions qs where qs.exam_id = x.id and qs.is_completed),
        'average', (select round(avg(q.mark), 2) from public.est_quiz_marks(v_est) q where q.exam_id = x.id),
        'questions', (select coalesce(jsonb_agg(jsonb_build_object('question', qq.question, 'type', qq.question_type, 'points', qq.points,
            'success', (select round(100.0 * count(*) filter (where a.is_correct) / nullif(count(*), 0)) from public.quiz_answers a where a.question_id = qq.id),
            'options', (select coalesce(jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct) order by o.option_order), '[]'::jsonb) from public.quiz_options o where o.question_id = qq.id))
            order by qq.question_order), '[]'::jsonb) from public.quiz_questions qq where qq.exam_id = x.id))
      into v_room, v_out from public.exams x join public.courses c on c.id = x.course_id where x.id = p_id;
  elsif p_kind in ('homework', 'example') then
    select d.room_id, jsonb_build_object('title', d.title, 'description', d.description, 'visible', d.is_visible, 'created_at', d.created_at, 'due', d.due_at,
        'private_files', (select coalesce(jsonb_agg(jsonb_build_object('name', f.file_name, 'path', f.file_path, 'size', f.file_size, 'role', f.role) order by f.position), '[]'::jsonb) from public.class_document_files f where f.document_id = d.id))
      into v_room, v_out from public.class_documents d where d.id = p_id;
  end if;
  if v_out is null or not exists (select 1 from public.rooms r where r.id = v_room and r.establishment_id = v_est) then
    raise exception 'Contenu introuvable dans votre établissement' using errcode = 'P0001';
  end if;
  return v_out || (select jsonb_build_object('kind', p_kind, 'id', p_id, 'room', r.name, 'teacher', t.name) from public.rooms r left join public.profiles t on t.id = r.professor_id where r.id = v_room);
end;
$$;

create or replace function public.dir_results(p_class uuid default null, p_teacher uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.results.view');
begin
  return (
    with rr as (
      select r.id, r.name, r.subject_label, r.establishment_class_id, c.name as class, t.name as teacher
      from public.rooms r left join public.profiles t on t.id = r.professor_id left join public.establishment_classes c on c.id = r.establishment_class_id
      where r.establishment_id = v_est and r.archived_at is null
        and (p_class is null or r.establishment_class_id = p_class) and (p_teacher is null or r.professor_id = p_teacher)),
    q as (select m.* from public.est_quiz_marks(v_est) m join rr on rr.id = m.room_id),
    st as (select q.student_id, round(avg(q.mark), 2) as a, count(*) as n from q group by q.student_id),
    named as (select st.*, p.name, coalesce(c.name, r.name) as class from st join public.profiles p on p.id = st.student_id
              join public.establishment_students s on s.student_id = st.student_id
              left join public.establishment_classes c on c.id = s.class_id left join public.rooms r on r.id = p.room_id)
    select jsonb_build_object(
      'average', (select round(avg(st.a), 2) from st), 'students', (select count(*) from st), 'marks', (select count(*) from q),
      'success', (select round(100.0 * count(*) filter (where st.a >= 10) / nullif(count(*), 0)) from st),
      'distribution', (select jsonb_agg((select count(*) from st where st.a >= b * 4 and (st.a < b * 4 + 4 or (b = 4 and st.a = 20))) order by b) from generate_series(0, 4) b),
      'trend', (select coalesce(jsonb_agg(jsonb_build_object('month', x.m, 'average', x.a, 'marks', x.n) order by x.m), '[]'::jsonb)
                from (select to_char(q.submitted_at at time zone 'Africa/Casablanca', 'YYYY-MM') as m, round(avg(q.mark), 2) as a, count(*) as n from q
                      where q.submitted_at > now() - interval '12 months' group by 1) x),
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', rr.id, 'name', rr.name, 'class', rr.class, 'class_id', rr.establishment_class_id, 'subject', rr.subject_label, 'teacher', rr.teacher,
                  'average', x.a, 'success', x.s, 'students', coalesce(x.k, 0), 'marks', coalesce(x.n, 0)) order by rr.name), '[]'::jsonb)
                from rr left join (select q.room_id, round(avg(q.mark), 2) as a, round(100.0 * count(*) filter (where q.mark >= 10) / count(*)) as s,
                                     count(distinct q.student_id) as k, count(*) as n from q group by q.room_id) x on x.room_id = rr.id),
      'top', (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'name', x.name, 'class', x.class, 'average', x.a, 'marks', x.n) order by x.a desc, x.name), '[]'::jsonb)
              from (select * from named order by named.a desc, named.name limit 10) x),
      'support', (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'name', x.name, 'class', x.class, 'average', x.a, 'marks', x.n) order by x.a, x.name), '[]'::jsonb)
              from (select * from named where named.a < 10 order by named.a, named.name limit 20) x)));
end;
$$;

create or replace function public.dir_attendance(p_from date, p_to date, p_class uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.attendance.view');
begin
  return (
    with a as (
      select at.*, coalesce(c.name, r.name) as class, r.establishment_class_id, coalesce(r.subject_label, r.name) as subject, p.name as student, t.name as teacher
      from public.attendance at join public.rooms r on r.id = at.room_id
      join public.profiles p on p.id = at.student_id left join public.profiles t on t.id = r.professor_id
      left join public.establishment_classes c on c.id = r.establishment_class_id
      where r.establishment_id = v_est and at.session_date between p_from and p_to and (p_class is null or r.establishment_class_id = p_class))
    select jsonb_build_object(
      'total', (select count(*) from a), 'absent', (select count(*) from a where a.status = 'absent'),
      'late', (select count(*) from a where a.status = 'late'), 'excused', (select count(*) from a where a.status = 'excused'),
      'days', (select coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'absent', x.n, 'late', x.l) order by x.d), '[]'::jsonb)
               from (select a.session_date as d, count(*) filter (where a.status = 'absent') as n, count(*) filter (where a.status = 'late') as l from a group by 1) x),
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('class', x.class, 'total', x.t, 'absent', x.n, 'late', x.l) order by x.n desc, x.class), '[]'::jsonb)
               from (select a.class, count(*) as t, count(*) filter (where a.status = 'absent') as n, count(*) filter (where a.status = 'late') as l from a group by 1) x),
      'students', (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'name', x.student, 'class', x.class, 'absent', x.n, 'late', x.l) order by x.n desc, x.l desc, x.student), '[]'::jsonb)
               from (select a.student_id, a.student, a.class, count(*) filter (where a.status = 'absent') as n, count(*) filter (where a.status = 'late') as l
                     from a where a.status in ('absent', 'late') group by 1, 2, 3 order by 4 desc, 5 desc limit 50) x),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('student_id', x.student_id, 'name', x.student, 'class', x.class, 'subject', x.subject, 'teacher', x.teacher,
                  'date', x.session_date, 'slot', x.slot, 'status', x.status, 'note', x.note) order by x.session_date desc, x.class, x.student), '[]'::jsonb)
               from (select * from a where a.status <> 'present' order by a.session_date desc limit 500) x)));
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Emploi du temps
-- ---------------------------------------------------------------------
create or replace function public.est_slot_json(p_est uuid, p_class uuid, p_teacher uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'class_id', t.class_id, 'class', c.name, 'room_id', t.room_id, 'subject', r.subject_label,
      'teacher_id', r.professor_id, 'teacher', p.name, 'weekday', t.weekday, 'start', to_char(t.start_time, 'HH24:MI'), 'end', to_char(t.end_time, 'HH24:MI'),
      'place', t.place) order by t.weekday, t.start_time), '[]'::jsonb)
  from public.establishment_timetable t join public.establishment_classes c on c.id = t.class_id
  join public.rooms r on r.id = t.room_id left join public.profiles p on p.id = r.professor_id
  where t.establishment_id = p_est and c.archived_at is null and r.archived_at is null
    and (p_class is null or t.class_id = p_class) and (p_teacher is null or r.professor_id = p_teacher);
$$;

-- Toute la direction peut le consulter ; dir.timetable.manage pour le modifier
create or replace function public.dir_timetable()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid;
begin
  if not (public.dir_can('dir.classes.view') or public.dir_can('dir.timetable.manage')) then
    raise exception 'Action non autorisée pour votre compte' using errcode = '42501';
  end if;
  select m.establishment_id into v_est from public.establishment_members m where m.user_id = auth.uid();
  return jsonb_build_object('slots', public.est_slot_json(v_est, null, null),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name,
        'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'subject', r.subject_label, 'teacher_id', p.id, 'teacher', p.name) order by r.subject_label), '[]'::jsonb)
                  from public.rooms r left join public.profiles p on p.id = r.professor_id where r.establishment_class_id = c.id and r.archived_at is null)) order by c.name), '[]'::jsonb)
      from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null));
end;
$$;

create or replace function public.dir_save_slot(p_id uuid, p_room uuid, p_weekday int, p_start time, p_end time, p_place text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage'); r record; x record; v_id uuid := p_id; v_place text := left(nullif(trim(p_place), ''), 60);
begin
  perform public.est_require('room', p_room, v_est);
  select * into r from public.rooms where id = p_room;
  if r.establishment_class_id is null or r.archived_at is not null then raise exception 'Affectation introuvable dans votre établissement' using errcode = 'P0001'; end if;
  if p_weekday not between 1 and 7 or p_end <= p_start then raise exception 'L''heure de fin doit être après l''heure de début' using errcode = 'P0001'; end if;
  perform 1 from public.establishments e where e.id = v_est for update;  -- deux saisies en même temps ne peuvent pas se chevaucher
  -- conflit : même classe, même professeur ou même salle sur la même plage
  select c.name as class, r2.subject_label as subject, p.name as teacher, t.place, to_char(t.start_time, 'HH24:MI') as s, to_char(t.end_time, 'HH24:MI') as e,
         case when t.class_id = r.establishment_class_id then 'class' when r2.professor_id = r.professor_id then 'teacher' else 'place' end as why
    into x
  from public.establishment_timetable t join public.rooms r2 on r2.id = t.room_id and r2.archived_at is null
  join public.establishment_classes c on c.id = t.class_id and c.archived_at is null left join public.profiles p on p.id = r2.professor_id
  where t.establishment_id = v_est and t.weekday = p_weekday and t.id is distinct from p_id
    and t.start_time < p_end and t.end_time > p_start
    and (t.class_id = r.establishment_class_id or r2.professor_id = r.professor_id or (v_place is not null and lower(t.place) = lower(v_place)))
  limit 1;
  if found then
    raise exception '%', case x.why
      when 'class' then format('Conflit : %s a déjà %s de %s à %s', x.class, coalesce(x.subject, 'un cours'), x.s, x.e)
      when 'teacher' then format('Conflit : %s enseigne déjà à %s de %s à %s', x.teacher, x.class, x.s, x.e)
      else format('Conflit : la salle %s est occupée par %s de %s à %s', x.place, x.class, x.s, x.e) end using errcode = 'P0001';
  end if;
  if p_id is null then
    insert into public.establishment_timetable (establishment_id, class_id, room_id, weekday, start_time, end_time, place)
    values (v_est, r.establishment_class_id, p_room, p_weekday, p_start, p_end, v_place) returning id into v_id;
  else
    update public.establishment_timetable set class_id = r.establishment_class_id, room_id = p_room, weekday = p_weekday, start_time = p_start, end_time = p_end, place = v_place
    where id = p_id and establishment_id = v_est;
    if not found then raise exception 'Séance introuvable' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.dir_delete_slot(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.timetable.manage');
begin
  delete from public.establishment_timetable where id = p_id and establishment_id = v_est;
end;
$$;

-- Emploi du temps du professeur ou de l'élève connecté
create or replace function public.my_timetable()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid; v_class uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m where m.user_id = auth.uid() and m.role = 'teacher';
  if v_est is not null then return public.est_slot_json(v_est, null, auth.uid()); end if;
  select s.establishment_id, s.class_id into v_est, v_class from public.establishment_students s where s.student_id = auth.uid();
  if v_class is null then return '[]'::jsonb; end if;
  return public.est_slot_json(v_est, v_class, null);
end;
$$;

-- ---------------------------------------------------------------------
-- 9. Annonces, équipe de direction, journal
-- ---------------------------------------------------------------------
create or replace function public.dir_announce(p_title text, p_body text, p_audience text, p_class uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.announce.send'); v_n int; v_title text := left(trim(coalesce(p_title, '')), 160);
begin
  if v_title = '' then raise exception 'Titre obligatoire' using errcode = 'P0001'; end if;
  if p_audience not in ('all', 'teachers', 'students', 'class') then raise exception 'Destinataires invalides' using errcode = 'P0001'; end if;
  if p_audience = 'class' then perform public.est_require('class', p_class, v_est); end if;
  insert into public.notifications (user_id, title, message, type)
  select x.uid, v_title, left(coalesce(p_body, ''), 4000), 'info' from (
    select m.user_id as uid from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
    where m.establishment_id = v_est and m.role = 'teacher' and p_audience in ('all', 'teachers') and coalesce(ta.status, 'active') = 'active'
    union
    select r.professor_id from public.rooms r where p_audience = 'class' and r.establishment_class_id = p_class and r.archived_at is null
    union
    select s.student_id from public.establishment_students s where s.establishment_id = v_est
      and (p_audience in ('all', 'students') or (p_audience = 'class' and s.class_id = p_class))) x
  where x.uid is not null;
  get diagnostics v_n = row_count;
  insert into public.establishment_announcements (establishment_id, title, body, audience, class_id, recipients, sent_by)
  values (v_est, v_title, left(coalesce(p_body, ''), 4000), p_audience, case when p_audience = 'class' then p_class end, v_n, auth.uid());
  perform public.est_log_add(v_est, 'announce.send', v_title, jsonb_build_object('recipients', v_n));
  return v_n;
end;
$$;

create or replace function public.dir_announcements()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.announce.send');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'body', x.body, 'audience', x.audience, 'class', c.name,
      'recipients', x.recipients, 'by', p.name, 'created_at', x.created_at) order by x.created_at desc), '[]'::jsonb)
    from (select * from public.establishment_announcements a where a.establishment_id = v_est order by a.created_at desc limit 100) x
    left join public.establishment_classes c on c.id = x.class_id left join public.profiles p on p.id = x.sent_by);
end;
$$;

create or replace function public.dir_team()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.team.manage');
begin
  return jsonb_build_object(
    -- droits que l'administration accorde à la direction : on ne peut rien donner au-delà
    'grantable', (select coalesce(jsonb_agg(k), '[]'::jsonb) from unnest(public.dir_keys()) k where public.dir_can(k)),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', coalesce(u.email, p.email), 'role', m.role,
        'phone', ta.phone, 'status', coalesce(ta.status, 'active'), 'last_sign_in_at', u.last_sign_in_at, 'permissions', m.permissions) order by m.role, p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join auth.users u on u.id = p.id
      left join public.teacher_accounts ta on ta.user_id = p.id
      where m.establishment_id = v_est and m.role <> 'teacher' and coalesce(ta.status, 'active') <> 'deleted'));
end;
$$;

create or replace function public.dir_set_member_permissions(p_user uuid, p_permissions text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.team.manage'); v text[];
begin
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas modifier vos propres droits' using errcode = 'P0001'; end if;
  -- jamais plus que ses propres droits
  select coalesce(array_agg(k), '{}') into v from unnest(coalesce(p_permissions, '{}')) k where public.dir_can(k);
  update public.establishment_members set permissions = v
  where user_id = p_user and establishment_id = v_est and role = 'vice_director';
  if not found then raise exception 'Vice-directeur introuvable' using errcode = 'P0001'; end if;
  perform public.est_log_add(v_est, 'team.permissions', (select name from public.profiles where id = p_user), to_jsonb(v));
end;
$$;

create or replace function public.dir_log(p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.log.view');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'action', x.action, 'target', x.target, 'details', x.details, 'at', x.created_at, 'by', p.name) order by x.id desc), '[]'::jsonb)
    from (select * from public.establishment_log l where l.establishment_id = v_est and (p_before is null or l.id < p_before) order by l.id desc limit 60) x
    left join public.profiles p on p.id = x.actor_id);
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Administration de l'application
-- ---------------------------------------------------------------------
create or replace function public.admin_est_guard()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_admin_permission('admin.establishments.manage') then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.admin_est_json(e public.establishments)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(e) || jsonb_build_object('live_status', public.est_status(e.id),
    'teachers', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
                 where m.establishment_id = e.id and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted'),
    'students', (select count(*) from public.establishment_students s where s.establishment_id = e.id),
    'classes', public.est_class_count(e.id),
    'directors', (select coalesce(jsonb_agg(p.name order by p.name), '[]'::jsonb) from public.establishment_members m join public.profiles p on p.id = m.user_id
                  where m.establishment_id = e.id and m.role = 'director'));
$$;

create or replace function public.admin_establishments()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_est_guard();
  return (select coalesce(jsonb_agg(public.admin_est_json(e) order by e.created_at desc), '[]'::jsonb) from public.establishments e);
end;
$$;

create or replace function public.admin_establishment(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform public.admin_est_guard();
  select public.admin_est_json(e) || jsonb_build_object(
    'features', public.est_features(e.id),
    'quotas', (select coalesce(jsonb_object_agg(p.key, pp.limit_value), '{}'::jsonb) from public.plan_permissions pp
               join public.permissions p on p.key = pp.permission_key and p.kind = 'quota' where pp.plan_id = e.plan_id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', coalesce(u.email, p.email), 'role', m.role, 'phone', ta.phone,
        'status', coalesce(ta.status, 'active'), 'last_sign_in_at', u.last_sign_in_at, 'permissions', m.permissions) order by m.role, p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join auth.users u on u.id = p.id
      left join public.teacher_accounts ta on ta.user_id = p.id where m.establishment_id = e.id and coalesce(ta.status, 'active') <> 'deleted'))
    into v from public.establishments e where e.id = p_id;
  if v is null then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  return v;
end;
$$;

-- Fonctions accordées aux professeurs + quotas individuels (stockage, taille des vidéos, quiz par mois)
create or replace function public.admin_set_establishment_features(p_id uuid, p_features text[], p_quotas jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_plan uuid;
begin
  perform public.admin_est_guard();
  select plan_id into v_plan from public.establishments where id = p_id;
  if v_plan is null then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  delete from public.plan_modules where plan_id = v_plan;
  delete from public.plan_permissions pp using public.permissions p
    where pp.plan_id = v_plan and p.key = pp.permission_key and p.kind = 'feature' and not (p.key = any (coalesce(p_features, '{}')));
  insert into public.plan_permissions (plan_id, permission_key)
    select v_plan, p.key from public.permissions p where p.kind = 'feature' and p.key = any (coalesce(p_features, '{}'))
    on conflict (plan_id, permission_key) do nothing;
  -- module complet : les futures fonctions du module seront incluses automatiquement (comme pour les offres)
  insert into public.plan_modules (plan_id, module)
    select v_plan, p.module from public.permissions p where p.kind = 'feature'
    group by p.module having bool_and(p.key = any (coalesce(p_features, '{}')))
    on conflict do nothing;
  if p_quotas is not null then
    insert into public.plan_permissions (plan_id, permission_key, limit_value)
      select v_plan, p.key, case when p.key in ('classes.max', 'students.max') then null else (p_quotas ->> p.key)::int end
      from public.permissions p where p.kind = 'quota'
      on conflict (plan_id, permission_key) do update set limit_value = excluded.limit_value;
  end if;
end;
$$;

create or replace function public.admin_save_establishment(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_est_guard();
  update public.establishments e set
    name = coalesce(nullif(trim(p ->> 'name'), ''), e.name),
    short_name = case when p ? 'short_name' then nullif(trim(p ->> 'short_name'), '') else e.short_name end,
    slug = case when nullif(trim(p ->> 'slug'), '') is not null then public.est_check_slug(p ->> 'slug', e.id) else e.slug end,
    tagline = case when p ? 'tagline' then nullif(trim(p ->> 'tagline'), '') else e.tagline end,
    primary_color = case when p ? 'primary_color' then nullif(p ->> 'primary_color', '') else e.primary_color end,
    logo_url = case when p ? 'logo_url' then nullif(p ->> 'logo_url', '') else e.logo_url end,
    kind = coalesce(nullif(p ->> 'kind', ''), e.kind),
    city = case when p ? 'city' then nullif(trim(p ->> 'city'), '') else e.city end,
    address = case when p ? 'address' then nullif(trim(p ->> 'address'), '') else e.address end,
    phone = case when p ? 'phone' then nullif(trim(p ->> 'phone'), '') else e.phone end,
    email = case when p ? 'email' then nullif(trim(p ->> 'email'), '') else e.email end,
    school_year = case when p ? 'school_year' then nullif(trim(p ->> 'school_year'), '') else e.school_year end,
    notes = case when p ? 'notes' then nullif(trim(p ->> 'notes'), '') else e.notes end,
    status = coalesce(nullif(p ->> 'status', ''), e.status),
    suspended_reason = case when p ? 'suspended_reason' then nullif(trim(p ->> 'suspended_reason'), '') else e.suspended_reason end,
    sub_kind = coalesce(nullif(p ->> 'sub_kind', ''), e.sub_kind),
    starts_at = coalesce((p ->> 'starts_at')::timestamptz, e.starts_at),
    ends_at = case when p ? 'ends_at' then (p ->> 'ends_at')::timestamptz else e.ends_at end,
    grace_days = coalesce((p ->> 'grace_days')::int, e.grace_days),
    price_mad = case when p ? 'price_mad' then (p ->> 'price_mad')::numeric else e.price_mad end,
    max_teachers = case when p ? 'max_teachers' then (p ->> 'max_teachers')::int else e.max_teachers end,
    max_students = case when p ? 'max_students' then (p ->> 'max_students')::int else e.max_students end,
    max_classes = case when p ? 'max_classes' then (p ->> 'max_classes')::int else e.max_classes end,
    -- droits de direction : null = tous
    direction_permissions = case when not (p ? 'direction_permissions') then e.direction_permissions
      when jsonb_typeof(p -> 'direction_permissions') = 'array' then (select coalesce(array_agg(k), '{}') from jsonb_array_elements_text(p -> 'direction_permissions') k where k = any (public.dir_keys()))
      else null end
  where e.id = p_id;
  if not found then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  update public.plans pl set name = e.name from public.establishments e where e.id = p_id and pl.id = e.plan_id and pl.name <> e.name;
  perform public.est_log_add(p_id, 'admin.update', null, p - 'notes');
end;
$$;

create or replace function public.admin_create_establishment(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_plan uuid; v_name text := trim(coalesce(p ->> 'name', '')); v_features text[];
begin
  perform public.admin_est_guard();
  if v_name = '' then raise exception 'Nom de l''établissement obligatoire' using errcode = 'P0001'; end if;
  insert into public.establishments (name, slug, created_by, default_denied)
  values (v_name, case when nullif(trim(p ->> 'slug'), '') is null then public.est_make_slug(v_name) else public.est_check_slug(p ->> 'slug', gen_random_uuid()) end, auth.uid(),
          -- classes et élèves sont gérés par la direction ; elle peut rouvrir ces fonctions
          array['class.create', 'class.delete', 'class.duplicate', 'class.archive', 'class.clear', 'student.create', 'student.import_excel', 'student.delete'])
  returning id into v_id;
  insert into public.plans (name, description, price_mad, billing_period, trial_days, grace_days, is_active, is_trial_plan, is_public, color, sort_order, establishment_id)
  select v_name, 'Offre privée de l''établissement', 0, 'custom', 0, 0, false, false, false, 'slate', 999, v_id
  returning id into v_plan;
  update public.establishments set plan_id = v_plan where id = v_id;
  perform public.admin_save_establishment(v_id, p - 'slug');
  if jsonb_typeof(p -> 'features') = 'array' then
    select array_agg(k) into v_features from jsonb_array_elements_text(p -> 'features') k;
  else
    select array_agg(k.key) into v_features from public.permissions k where k.kind = 'feature';
  end if;
  perform public.admin_set_establishment_features(v_id, v_features, coalesce(p -> 'quotas', '{}'::jsonb));
  perform public.est_log_add(v_id, 'admin.create', v_name);
  return v_id;
end;
$$;

-- Suppression : seulement un établissement vide (sinon, le suspendre)
create or replace function public.admin_delete_establishment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_est_guard();
  if exists (select 1 from public.establishment_students where establishment_id = p_id)
     or exists (select 1 from public.establishment_members where establishment_id = p_id and role = 'teacher')
     or exists (select 1 from public.rooms where establishment_id = p_id) then
    raise exception 'Cet établissement a des professeurs, des élèves ou des classes : suspendez-le plutôt' using errcode = 'P0001';
  end if;
  update public.establishments set plan_id = null where id = p_id;
  delete from public.establishments where id = p_id;
end;
$$;

-- Rattacher un professeur indépendant déjà inscrit : ses classes, cours et élèves le suivent
create or replace function public.admin_attach_teacher(p_id uuid, p_teacher uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_est_guard();
  if not exists (select 1 from public.establishments where id = p_id) then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  if not public.is_professor(p_teacher) or exists (select 1 from public.user_roles r where r.user_id = p_teacher)
     or exists (select 1 from public.teacher_accounts ta where ta.user_id = p_teacher and ta.status = 'deleted') then
    raise exception 'Ce compte n''est pas un compte professeur' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.establishment_members where user_id = p_teacher) then raise exception 'Ce professeur est déjà dans un établissement' using errcode = 'P0001'; end if;
  insert into public.establishment_members (user_id, establishment_id, role, created_by) values (p_teacher, p_id, 'teacher', auth.uid());
  update public.rooms set establishment_id = p_id where professor_id = p_teacher;
  insert into public.establishment_students (student_id, establishment_id, created_by)
    select p.id, p_id, auth.uid() from public.profiles p join public.rooms r on r.id = p.room_id
    where r.professor_id = p_teacher and p.role = 'student' on conflict (student_id) do nothing;
  perform public.est_apply_modules(p_id);
  perform public.est_log_add(p_id, 'teacher.attach', (select name from public.profiles where id = p_teacher));
end;
$$;

-- Le professeur redevient indépendant, avec les classes qui n'appartiennent qu'à lui
create or replace function public.admin_detach_teacher(p_teacher uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid;
begin
  perform public.admin_est_guard();
  select establishment_id into v_est from public.establishment_members where user_id = p_teacher and role = 'teacher';
  if v_est is null then raise exception 'Professeur introuvable' using errcode = 'P0001'; end if;
  if exists (select 1 from public.rooms where professor_id = p_teacher and establishment_id = v_est and establishment_class_id is not null and archived_at is null) then
    raise exception 'Réaffectez d''abord ses classes de l''établissement à un autre professeur' using errcode = 'P0001';
  end if;
  delete from public.establishment_students s using public.profiles p, public.rooms r
    where s.student_id = p.id and s.class_id is null and r.id = p.room_id and r.professor_id = p_teacher and s.establishment_id = v_est;
  update public.rooms set establishment_id = null, direction_modules = '{}'::jsonb
    where professor_id = p_teacher and establishment_id = v_est and establishment_class_id is null;
  delete from public.teacher_permission_overrides where teacher_id = p_teacher and source = 'direction';
  delete from public.establishment_members where user_id = p_teacher;
  perform public.est_log_add(v_est, 'teacher.detach', (select name from public.profiles where id = p_teacher));
end;
$$;

-- ---------------------------------------------------------------------
-- 11. Élève avec plusieurs professeurs : une fonction est ouverte si l'un d'eux l'a
--     (élève d'un professeur indépendant : résultat inchangé)
-- ---------------------------------------------------------------------
create or replace function public.student_teacher_can(p_key text, p_student uuid DEFAULT auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select public.has_permission(p_key, r.professor_id)
    from public.profiles p join public.rooms r on r.id = p.room_id
    where p.id = p_student
  ), false)
  or exists (
    select 1 from public.establishment_students s join public.rooms r on r.establishment_class_id = s.class_id and r.archived_at is null
    where s.student_id = p_student and public.has_permission(p_key, r.professor_id));
$$;

-- ---------------------------------------------------------------------
-- 12. Qui peut appeler quoi
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname::text as name
    from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and (p.proname like 'dir\_%' or p.proname like 'est\_%' or p.proname like 'establishment\_%'
           or p.proname like 'admin\_est%' or p.proname in ('admin_create_establishment', 'admin_save_establishment', 'admin_set_establishment_features',
             'admin_delete_establishment', 'admin_attach_teacher', 'admin_detach_teacher', 'my_timetable', 'my_establishment_brand',
             'override_source_guard', 'rooms_establishment_guard', 'profile_room_to_establishment', 'course_enroll_establishment'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.name = 'establishment_brand' then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif (f.name like 'dir\_%' and f.name <> 'dir_guard') or f.name in ('my_timetable', 'my_establishment_brand', 'admin_establishments', 'admin_establishment',
        'admin_create_establishment', 'admin_save_establishment', 'admin_set_establishment_features', 'admin_delete_establishment',
        'admin_attach_teacher', 'admin_detach_teacher',
        -- appelées par le déclencheur rooms_establishment_guard avec les droits de l'utilisateur
        'est_of_teacher', 'est_check_class_quota', 'est_modules') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

insert into public.applied_migrations (name) values ('20261229091000_etablissements_fonctions') on conflict do nothing;

notify pgrst, 'reload schema';
