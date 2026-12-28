set local check_function_bodies = off;
set local client_min_messages = warning;
set local row_security = off;
set local search_path = '';
-- Name: dir_save_slot(uuid, uuid, integer, time without time zone, time without time zone, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_save_slot(p_id uuid, p_room uuid, p_weekday integer, p_start time without time zone, p_end time without time zone, p_place text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_set_member_permissions(uuid, text[]); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_set_member_permissions(p_user uuid, p_permissions text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_set_modules(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_set_modules(p_class uuid, p_modules jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_set_teacher_permissions(uuid[], text[]); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_set_teacher_permissions(p_teachers uuid[], p_denied text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_student_detail(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_student_detail(p_student uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_student_passwords(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_student_passwords(p_class uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.students.manage');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'username', p.username,
      'temporary_password', p.temporary_password, 'class', c.name) order by c.name, p.name), '[]'::jsonb)
    from public.establishment_students s join public.profiles p on p.id = s.student_id
    left join public.establishment_classes c on c.id = s.class_id
    where s.establishment_id = v_est and (p_class is null or s.class_id = p_class));
end;
$$;

-- Name: dir_students(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_students() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_teacher_permissions(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_teacher_permissions(p_teacher uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_teachers(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_teachers() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_team(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_team() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_timetable(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_timetable() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_unassign_room(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_unassign_room(p_room uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: dir_update_settings(jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_update_settings(p jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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
$_$;

-- Name: dir_update_student(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_update_student(p_student uuid, p_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.students.manage');
begin
  perform public.est_require('student', p_student, v_est);
  if nullif(trim(p_name), '') is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  update public.profiles set name = left(trim(p_name), 120) where id = p_student;
  perform public.est_log_add(v_est, 'student.update', left(trim(p_name), 120));
end;
$$;

-- Name: duplicate_course(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.duplicate_course(p_course_id uuid, p_target_room_id uuid, p_title text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_c public.courses;
  v_dst_prof uuid;
  v_new uuid := gen_random_uuid();
  v_pos int;
  e record; x record;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  select * into v_c from public.courses where id = p_course_id;
  if v_c.id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  select r.professor_id into v_dst_prof from public.rooms r where r.id = p_target_room_id;
  if v_dst_prof is null then raise exception 'TARGET_NOT_FOUND' using errcode = '42501'; end if;
  if not public.is_admin(v_uid) and (v_c.professor_id is distinct from v_uid or v_dst_prof is distinct from v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if public.is_professor(v_uid) and not public.has_permission('course.edit', v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  -- la copie se place à la fin des chapitres de la classe de destination
  select coalesce(max(position), 0) + 1 into v_pos from public.courses where room_id = p_target_room_id;

  insert into public.courses
  select (jsonb_populate_record(null::public.courses, to_jsonb(v_c) || jsonb_build_object(
    'id', v_new, 'room_id', p_target_room_id, 'professor_id', v_dst_prof,
    'title', coalesce(nullif(btrim(p_title), ''), v_c.title),
    'is_visible', false, 'publish_at', null, 'position', v_pos,
    'created_at', now(), 'updated_at', now()))).*;

  insert into public.course_materials
  select (jsonb_populate_record(null::public.course_materials, to_jsonb(m) || jsonb_build_object(
    'id', gen_random_uuid(), 'course_id', v_new, 'uploaded_at', now()))).*
  from public.course_materials m where m.course_id = p_course_id;

  for e in select id from public.exercises where course_id = p_course_id order by created_at loop
    perform public.duplicate_exercise(e.id, v_new, null);
  end loop;

  for x in select id from public.exams where course_id = p_course_id order by created_at loop
    perform public.duplicate_exam(x.id, v_new, null);
  end loop;

  if to_regclass('public.lab3d_scenes') is not null then
    insert into public.lab3d_scenes
    select (jsonb_populate_record(null::public.lab3d_scenes, to_jsonb(s) || jsonb_build_object(
      'id', gen_random_uuid(), 'room_id', p_target_room_id, 'course_id', v_new, 'professor_id', v_dst_prof,
      'is_visible', false, 'views', 0, 'created_at', now(), 'updated_at', now()))).*
    from public.lab3d_scenes s where s.course_id = p_course_id;
  end if;
  return v_new;
end $$;

-- Name: duplicate_exam(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.duplicate_exam(p_exam_id uuid, p_target_course_id uuid, p_title text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_exam public.exams;
  v_src_prof uuid;
  v_dst_prof uuid;
  v_new uuid := gen_random_uuid();
  v_q public.quiz_questions;
  v_new_q uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_exam from public.exams where id = p_exam_id;
  if v_exam.id is null then
    raise exception 'NOT_FOUND' using errcode = '42501';
  end if;
  select c.professor_id into v_src_prof from public.courses c where c.id = v_exam.course_id;
  select c.professor_id into v_dst_prof from public.courses c where c.id = p_target_course_id;
  if v_dst_prof is null then
    raise exception 'TARGET_NOT_FOUND' using errcode = '42501';
  end if;
  if not public.is_admin(v_uid) and (v_src_prof is distinct from v_uid or v_dst_prof is distinct from v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if public.is_professor(v_uid) and not public.has_permission(
       case when v_exam.type::text = 'quiz' then 'quiz.edit' else 'exam.edit' end, v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  insert into public.exams
  select (jsonb_populate_record(null::public.exams, to_jsonb(v_exam) || jsonb_build_object(
    'id', v_new,
    'course_id', p_target_course_id,
    'title', coalesce(nullif(btrim(p_title), ''), v_exam.title),
    'is_visible', false,
    'created_at', now(),
    'updated_at', now()))).*;

  for v_q in
    select * from public.quiz_questions where exam_id = p_exam_id order by question_order, id
  loop
    v_new_q := gen_random_uuid();
    insert into public.quiz_questions
    select (jsonb_populate_record(null::public.quiz_questions, to_jsonb(v_q) || jsonb_build_object(
      'id', v_new_q, 'exam_id', v_new, 'created_at', now(), 'updated_at', now()))).*;

    insert into public.quiz_options
    select (jsonb_populate_record(null::public.quiz_options, to_jsonb(o) || jsonb_build_object(
      'id', gen_random_uuid(), 'question_id', v_new_q, 'created_at', now()))).*
    from public.quiz_options o
    where o.question_id = v_q.id;
  end loop;

  return v_new;
end $$;

-- Name: duplicate_exercise(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.duplicate_exercise(p_exercise_id uuid, p_target_course_id uuid, p_title text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_ex public.exercises;
  v_src_prof uuid;
  v_dst_prof uuid;
  v_new uuid := gen_random_uuid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  select * into v_ex from public.exercises where id = p_exercise_id;
  if v_ex.id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  select c.professor_id into v_src_prof from public.courses c where c.id = v_ex.course_id;
  select c.professor_id into v_dst_prof from public.courses c where c.id = p_target_course_id;
  if v_dst_prof is null then raise exception 'TARGET_NOT_FOUND' using errcode = '42501'; end if;
  if not public.is_admin(v_uid) and (v_src_prof is distinct from v_uid or v_dst_prof is distinct from v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if public.is_professor(v_uid) and not public.has_permission('exercise.edit', v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  insert into public.exercises
  select (jsonb_populate_record(null::public.exercises, to_jsonb(v_ex) || jsonb_build_object(
    'id', v_new, 'course_id', p_target_course_id,
    'title', coalesce(nullif(btrim(p_title), ''), v_ex.title),
    'is_visible', false, 'publish_at', null,
    'created_at', now(), 'updated_at', now()))).*;

  if to_regclass('public.exercise_materials') is not null then
    insert into public.exercise_materials
    select (jsonb_populate_record(null::public.exercise_materials, to_jsonb(m) || jsonb_build_object(
      'id', gen_random_uuid(), 'exercise_id', v_new, 'uploaded_at', now()))).*
    from public.exercise_materials m where m.exercise_id = p_exercise_id;
  end if;
  return v_new;
end $$;

-- Name: duplicate_room(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.duplicate_room(p_room uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_room uuid;
  c record; e record; x record; q record;
  v_course uuid; v_exam uuid; v_q uuid; v_ex uuid;
begin
  if not public.owns_room(p_room) then raise exception 'Accès refusé'; end if;
  if not (public.has_permission('class.create') and public.has_permission('class.duplicate')) then
    raise exception 'Fonction non incluse dans votre offre';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Nom obligatoire'; end if;

  insert into public.rooms (name, description, professor_id, is_visible)
  select trim(p_name), r.description, r.professor_id, true from public.rooms r where r.id = p_room
  returning id into v_room;

  for c in select * from public.courses where room_id = p_room loop
    v_course := gen_random_uuid();
    insert into public.courses
    select (jsonb_populate_record(null::public.courses, to_jsonb(c) || jsonb_build_object(
      'id', v_course, 'room_id', v_room, 'is_visible', false, 'publish_at', null,
      'created_at', now(), 'updated_at', now()))).*;

    insert into public.course_materials
    select (jsonb_populate_record(null::public.course_materials, to_jsonb(m) || jsonb_build_object(
      'id', gen_random_uuid(), 'course_id', v_course, 'created_at', now()))).*
    from public.course_materials m where m.course_id = c.id;

    for e in select * from public.exercises where course_id = c.id loop
      v_ex := gen_random_uuid();
      insert into public.exercises
      select (jsonb_populate_record(null::public.exercises, to_jsonb(e) || jsonb_build_object(
        'id', v_ex, 'course_id', v_course, 'is_visible', false,
        'publish_at', null, 'created_at', now(), 'updated_at', now()))).*;
      if to_regclass('public.exercise_materials') is not null then
        insert into public.exercise_materials
        select (jsonb_populate_record(null::public.exercise_materials, to_jsonb(m) || jsonb_build_object(
          'id', gen_random_uuid(), 'exercise_id', v_ex, 'uploaded_at', now()))).*
        from public.exercise_materials m where m.exercise_id = e.id;
      end if;
    end loop;

    for x in select * from public.exams where course_id = c.id loop
      v_exam := gen_random_uuid();
      insert into public.exams
      select (jsonb_populate_record(null::public.exams, to_jsonb(x) || jsonb_build_object(
        'id', v_exam, 'course_id', v_course, 'is_visible', false,
        'available_from', null, 'available_until', null, 'created_at', now(), 'updated_at', now()))).*;
      for q in select * from public.quiz_questions where exam_id = x.id loop
        v_q := gen_random_uuid();
        insert into public.quiz_questions
        select (jsonb_populate_record(null::public.quiz_questions, to_jsonb(q) || jsonb_build_object(
          'id', v_q, 'exam_id', v_exam, 'created_at', now(), 'updated_at', now()))).*;
        insert into public.quiz_options
        select (jsonb_populate_record(null::public.quiz_options, to_jsonb(o) || jsonb_build_object(
          'id', gen_random_uuid(), 'question_id', v_q, 'created_at', now()))).*
        from public.quiz_options o where o.question_id = q.id;
      end loop;
    end loop;
  end loop;

  insert into public.gradebook_columns (room_id, term, title, kind, max_points, coef, position)
  select v_room, g.term, g.title, g.kind, g.max_points, g.coef, g.position
  from public.gradebook_columns g where g.room_id = p_room;

  return v_room;
end;
$$;

-- Name: effective_permissions(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.effective_permissions(uid uuid) RETURNS TABLE(key text, allowed boolean, source text, limit_value integer, used integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_plan uuid;
  v_status text;
begin
  if not (public.is_admin() or uid = auth.uid()) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select st.plan_id, st.status into v_plan, v_status from public.subscription_status(uid) st;
  return query
  select p.key,
         case when p.kind = 'quota' then true else public.has_permission(p.key, uid) end,
         case
           when exists (select 1 from public.teacher_permission_overrides o where o.teacher_id = uid
                          and o.permission_key = p.key and (o.expires_at is null or o.expires_at > now()))
             then 'override'
           when v_status in ('expired', 'suspended', 'none') then v_status
           when exists (select 1 from public.plan_permissions pp where pp.plan_id = v_plan and pp.permission_key = p.key)
             then 'plan'
           else 'not_in_plan'
         end,
         case when p.kind = 'quota' then public.quota_limit(p.key, uid) else null end,
         case when p.kind = 'quota' then public.quota_usage(p.key, uid) else null end
  from public.permissions p
  where p.kind <> 'admin'
  order by p.sort_order;
end;
$$;

-- Name: enforce_course_material(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.enforce_course_material() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_prof uuid;
  v_ext text;
  v_key text;
  v_limit int;
  v_used bigint;
  v_size bigint := coalesce(new.file_size, 0);
begin
  if auth.uid() is null or public.is_admin(auth.uid()) or not public.is_professor(auth.uid()) then
    return new;
  end if;
  select c.professor_id into v_prof from public.courses c where c.id = new.course_id;
  v_prof := coalesce(v_prof, auth.uid());
  v_ext := lower(substring(coalesce(new.file_name, new.file_path, '') from '\.([A-Za-z0-9]+)$'));

  if coalesce(new.file_path, '') ~* '^https?://' then
    v_key := 'course.edit';                       -- lien YouTube / Vimeo / web
  elsif v_ext in ('mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv', '3gp', 'ogv') then
    v_key := 'course.upload_video';
  elsif v_ext in ('jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'svg') then
    v_key := 'course.upload_image';
  else
    v_key := 'course.upload_pdf';
  end if;
  if not public.has_permission(v_key) then
    perform public.raise_access_error(v_key);
  end if;

  if v_key = 'course.upload_video' then
    v_limit := public.quota_limit('video.max_mb', v_prof);
    if v_limit is not null and v_size > v_limit::bigint * 1048576 then
      perform public.raise_access_error('video.max_mb', true);
    end if;
  end if;

  v_limit := public.quota_limit('storage.max_mb', v_prof);
  if v_limit is not null and v_size > 0 then
    select coalesce(sum(coalesce(cm.file_size, 0)), 0) into v_used
    from public.course_materials cm
    join public.courses c on c.id = cm.course_id
    where c.professor_id = v_prof;
    if v_used + v_size > v_limit::bigint * 1048576 then
      perform public.raise_access_error('storage.max_mb', true);
    end if;
  end if;
  return new;
end;
$_$;

-- Name: enforce_exam_quota(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.enforce_exam_quota() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_prof uuid;
  v_limit int;
begin
  if auth.uid() is null or public.is_admin(auth.uid()) then
    return new;
  end if;
  select c.professor_id into v_prof from public.courses c where c.id = new.course_id;
  if v_prof is null then
    return new;
  end if;
  v_limit := public.quota_limit('quiz.max_per_month', v_prof);
  if v_limit is not null and public.quota_usage('quiz.max_per_month', v_prof) >= v_limit then
    perform public.raise_access_error('quiz.max_per_month', true);
  end if;
  return new;
end;
$$;

-- Name: enforce_room_quota(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.enforce_room_quota() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_limit int;
begin
  if auth.uid() is null or public.is_admin(auth.uid()) or new.professor_id is null then
    return new;
  end if;
  v_limit := public.quota_limit('classes.max', new.professor_id);
  if v_limit is not null and public.quota_usage('classes.max', new.professor_id) >= v_limit then
    perform public.raise_access_error('classes.max', true);
  end if;
  return new;
end;
$$;

-- Name: est_apply_modules(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_apply_modules(p_est uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.rooms r
  set direction_modules = m.merged
  from (
    select r2.id, public.est_merge_modules(e.student_modules, c.student_modules) as merged
    from public.rooms r2 join public.establishments e on e.id = r2.establishment_id
    left join public.establishment_classes c on c.id = r2.establishment_class_id
    where r2.establishment_id = p_est) m
  where r.id = m.id and r.direction_modules is distinct from m.merged;
$$;

-- Name: est_brand_json(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_brand_json(p_est uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('id', e.id, 'slug', e.slug, 'name', e.name, 'short_name', e.short_name,
    'tagline', e.tagline, 'logo_url', e.logo_url, 'primary_color', e.primary_color)
  from public.establishments e where e.id = p_est;
$$;

-- Name: est_check_class_quota(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_check_class_quota(p_est uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_max int;
begin
  select e.max_classes into v_max from public.establishments e where e.id = p_est;
  if v_max is not null and public.est_class_count(p_est) >= v_max then
    raise exception 'Limite de l''établissement atteinte : % classes', v_max using errcode = 'P0001';
  end if;
end;
$$;

-- Name: est_check_slug(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_check_slug(p_slug text, p_est uuid) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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
$_$;

-- Name: est_class_count(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_class_count(p_est uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select ((select count(*) from public.establishment_classes c where c.establishment_id = p_est and c.archived_at is null)
        + (select count(*) from public.rooms r where r.establishment_id = p_est and r.establishment_class_id is null and r.archived_at is null))::int;
$$;

-- Name: est_features(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_features(p_est uuid) RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(p.key order by p.sort_order), '{}')
  from public.establishments e
  join public.plan_permissions pp on pp.plan_id = e.plan_id
  join public.permissions p on p.key = pp.permission_key and p.kind = 'feature'
  where e.id = p_est;
$$;

-- Name: est_log_add(uuid, text, text, jsonb, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_log_add(p_est uuid, p_action text, p_target text, p_details jsonb DEFAULT NULL::jsonb, p_actor uuid DEFAULT auth.uid()) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.establishment_log (establishment_id, actor_id, action, target, details)
  values (p_est, p_actor, p_action, p_target, p_details);
$$;

-- Name: est_make_slug(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_make_slug(p_name text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: est_merge_modules(jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_merge_modules(a jsonb, b jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_object_agg(k, false), '{}'::jsonb) from (
    select key as k from jsonb_each(coalesce(a, '{}'::jsonb)) where value = 'false'::jsonb
    union select key from jsonb_each(coalesce(b, '{}'::jsonb)) where value = 'false'::jsonb) x;
$$;

-- Name: est_modules(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_modules(p_est uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select e.student_modules from public.establishments e where e.id = p_est;
$$;

-- Name: est_of_teacher(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_of_teacher(uid uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select m.establishment_id from public.establishment_members m where m.user_id = uid and m.role = 'teacher';
$$;

-- Name: est_place_student(uuid, uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_place_student(p_est uuid, p_student uuid, p_class uuid, p_actor uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: est_plain(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_plain(p text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select nullif(trim(left(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '<!--.*?-->', '', 'g'), '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g'), 240)), '');
$$;

-- Name: est_quiz_marks(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_quiz_marks(p_est uuid) RETURNS TABLE(student_id uuid, room_id uuid, exam_id uuid, title text, type text, mark numeric, submitted_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: est_require(text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_require(p_kind text, p_id uuid, p_est uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: est_room_name(text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_room_name(p_class text, p_subject text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select trim(p_class) || case when nullif(trim(p_subject), '') is null then '' else ' · ' || trim(p_subject) end;
$$;

-- Name: est_slot_json(uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_slot_json(p_est uuid, p_class uuid, p_teacher uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'class_id', t.class_id, 'class', c.name, 'room_id', t.room_id, 'subject', r.subject_label,
      'teacher_id', r.professor_id, 'teacher', p.name, 'weekday', t.weekday, 'start', to_char(t.start_time, 'HH24:MI'), 'end', to_char(t.end_time, 'HH24:MI'),
      'place', t.place) order by t.weekday, t.start_time), '[]'::jsonb)
  from public.establishment_timetable t join public.establishment_classes c on c.id = t.class_id
  join public.rooms r on r.id = t.room_id left join public.profiles p on p.id = r.professor_id
  where t.establishment_id = p_est and c.archived_at is null and r.archived_at is null
    and (p_class is null or t.class_id = p_class) and (p_teacher is null or r.professor_id = p_teacher);
$$;

-- Name: est_status(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_status(p_est uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case
    when e.status = 'suspended' then 'suspended'
    when e.starts_at > now() then 'none'
    when e.ends_at is null or now() <= e.ends_at then case when e.sub_kind = 'trial' then 'trial' else 'active' end
    when now() <= e.ends_at + make_interval(days => e.grace_days) then 'grace'
    else 'expired'
  end
  from public.establishments e where e.id = p_est;
$$;

-- Name: est_sync_class(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.est_sync_class(p_class uuid, p_student uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: establishment_brand(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.establishment_brand(p_slug text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.est_brand_json(e.id) from public.establishments e
  where e.slug = lower(trim(p_slug)) and e.status = 'active';
$$;

-- Name: establishment_member_defaults(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.establishment_member_defaults() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: establishment_quota_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.establishment_quota_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: grade_quiz_answers(jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.grade_quiz_answers(p_grades jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  g jsonb;
  v_row record;
  v_max numeric;
  v_points numeric;
  v_subs uuid[] := '{}';
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if jsonb_typeof(p_grades) is distinct from 'array' or jsonb_array_length(p_grades) = 0 then
    raise exception 'INVALID_GRADES' using errcode = '22023';
  end if;
  if jsonb_array_length(p_grades) > 500 then
    raise exception 'TOO_MANY_GRADES' using errcode = '22023';
  end if;
  if public.is_professor(v_uid) and not public.has_permission('quiz.grade', v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  for g in select value from jsonb_array_elements(p_grades)
  loop
    select a.id, a.submission_id, q.question_type, q.points, c.professor_id
      into v_row
    from public.quiz_answers a
    join public.quiz_submissions s on s.id = a.submission_id
    join public.quiz_questions q on q.id = a.question_id
    join public.exams e on e.id = s.exam_id
    join public.courses c on c.id = e.course_id
    where a.id = public.try_uuid(g ->> 'answer_id');

    if v_row.id is null then
      raise exception 'ANSWER_NOT_FOUND' using errcode = '42501';
    end if;
    if v_row.professor_id is distinct from v_uid and not public.is_admin(v_uid) then
      raise exception 'ACCESS_DENIED' using errcode = '42501';
    end if;
    if v_row.question_type <> 'short_answer' then
      raise exception 'NOT_A_SHORT_ANSWER' using errcode = '22023';
    end if;

    v_max := coalesce(nullif(v_row.points, 0), 1);
    begin
      v_points := (g ->> 'points')::numeric;
    exception when others then
      raise exception 'INVALID_POINTS' using errcode = '22023';
    end;
    if v_points is null then
      raise exception 'INVALID_POINTS' using errcode = '22023';
    end if;
    -- demi-points au plus fin, entre 0 et le barème de la question
    v_points := greatest(0, least(v_max, round(v_points * 2) / 2));

    update public.quiz_answers
       set points_earned = v_points,
           is_correct = (v_points >= v_max),
           graded_at = now(),
           graded_by = v_uid,
           teacher_comment = nullif(left(btrim(coalesce(g ->> 'comment', '')), 2000), '')
     where id = v_row.id;

    if not (v_row.submission_id = any (v_subs)) then
      v_subs := v_subs || v_row.submission_id;
    end if;
  end loop;

  update public.quiz_submissions s
     set score = coalesce((select sum(a.points_earned) from public.quiz_answers a where a.submission_id = s.id), 0)
   where s.id = any (v_subs);

  return coalesce((
    select jsonb_agg(jsonb_build_object('submission_id', s.id, 'score', s.score))
    from public.quiz_submissions s
    where s.id = any (v_subs)
  ), '[]'::jsonb);
end $$;

-- Name: guard_profile_role(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.guard_profile_role() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin(auth.uid()) then
    raise exception 'Changement de rôle non autorisé' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email, role)
  VALUES (
    NEW.id, 
    COALESCE(NEW.raw_user_meta_data ->> 'name', 'New User'),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'role', 'student')
  );
  RETURN NEW;
END;
$$;

-- Name: has_admin_permission(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.has_admin_permission(p_key text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (
    select 1 from public.user_roles r
    where r.user_id = uid
      and (
        r.role = 'super_admin'
        or (p_key <> 'admin.roles.manage' and (r.admin_permissions is null or p_key = any (r.admin_permissions)))
      )
  ) and public.admin_session_ok(uid);
$$;

-- Name: has_permission(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.has_permission(p_key text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: homework_module_on(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.homework_module_on() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select (a.data -> 'features' ->> 'homework')::boolean from public.app_settings a where a.id = 1), true);
$$;

-- Name: in_room(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.in_room(p_room_id uuid, p_uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p_uid is not null and (
    exists (select 1 from public.profiles p where p.id = p_uid and p.room_id = p_room_id)
    or exists (select 1 from public.enrollments en where en.student_id = p_uid and en.room_id = p_room_id)
  )
$$;

-- Name: is_admin(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.is_admin(uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (select 1 from public.user_roles r where r.user_id = uid)
     and public.admin_session_ok(uid);
$$;

-- Name: is_my_temporary_password(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.is_my_temporary_password(p_password text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select p.temporary_password = p_password from public.profiles p where p.id = auth.uid()), false);
$$;

-- Name: is_professor(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.is_professor(uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (select 1 from public.profiles p where p.id = uid and p.role = 'professor');
$$;

-- Name: lab3d_features(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.lab3d_features() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.profiles where id = auth.uid() and role = 'student') then
    return jsonb_build_object(
      'use',     public.student_teacher_can('lab3d.use'),
      'ar',      public.student_teacher_can('lab3d.ar'),
      'vr',      public.student_teacher_can('lab3d.vr'),
      'measure', public.student_teacher_can('lab3d.measure'));
  end if;
  return jsonb_build_object(
    'use',     public.is_admin(auth.uid()) or public.has_permission('lab3d.use'),
    'ar',      public.is_admin(auth.uid()) or public.has_permission('lab3d.ar'),
    'vr',      public.is_admin(auth.uid()) or public.has_permission('lab3d.vr'),
    'measure', public.is_admin(auth.uid()) or public.has_permission('lab3d.measure'));
end;
$$;

-- Name: lab3d_viewed(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.lab3d_viewed(p_scene uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.lab3d_scenes set views = views + 1
  where id = p_scene and is_visible and room_id is not null and public.in_room(room_id);
$$;

-- Name: library_import(uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.library_import(p_item uuid, p_room uuid DEFAULT NULL::uuid, p_course uuid DEFAULT NULL::uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare i public.library_items; v_id uuid; q jsonb; o jsonb; v_q uuid; n int := 0; m int;
begin
  if not public.has_permission('library.import') then raise exception 'Fonction non incluse dans votre offre'; end if;
  select * into i from public.library_items where id = p_item and (status = 'approved' or owner_id = auth.uid());
  if i.id is null then raise exception 'Contenu introuvable'; end if;
  if i.kind = 'course' then
    if p_room is null or not exists (select 1 from public.rooms r where r.id = p_room and r.professor_id = auth.uid()) then raise exception 'Classe invalide'; end if;
    insert into public.courses (title, description, room_id, professor_id, is_visible)
    values (i.payload ->> 'title', i.payload ->> 'description', p_room, auth.uid(), false) returning id into v_id;
    insert into public.exercises (title, description, course_id, is_visible)
    select e ->> 'title', e ->> 'description', v_id, false from jsonb_array_elements(i.payload -> 'exercises') e;
  elsif i.kind = 'quiz' then
    if p_course is null or not exists (select 1 from public.courses c where c.id = p_course and c.professor_id = auth.uid()) then raise exception 'Cours invalide'; end if;
    insert into public.exams (title, description, course_id, type, duration_minutes, is_visible)
    values (i.payload ->> 'title', i.payload ->> 'description', p_course, coalesce(i.payload ->> 'type', 'quiz'),
            coalesce((i.payload ->> 'duration_minutes')::int, 30), false) returning id into v_id;
    for q in select * from jsonb_array_elements(i.payload -> 'questions') loop
      n := n + 1;
      insert into public.quiz_questions (exam_id, question, question_type, points, question_order)
      values (v_id, q ->> 'question', coalesce(q ->> 'question_type', 'multiple_choice'), coalesce((q ->> 'points')::int, 1), n)
      returning id into v_q;
      m := 0;
      for o in select * from jsonb_array_elements(q -> 'options') loop
        m := m + 1;
        insert into public.quiz_options (question_id, option_text, is_correct, option_order)
        values (v_q, o ->> 'text', coalesce((o ->> 'is_correct')::boolean, false), m);
      end loop;
    end loop;
  else
    insert into public.lesson_plans (title, level, language, content)
    values (i.payload ->> 'title', i.payload ->> 'level', coalesce(i.payload ->> 'language', 'fr'), i.payload -> 'content')
    returning id into v_id;
  end if;
  update public.library_items set imports = imports + 1 where id = i.id;
  return v_id;
end;
$$;

-- Name: library_publish(text, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.library_publish(p_kind text, p_source uuid, p_description text DEFAULT NULL::text, p_level text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_payload jsonb; v_title text; v_id uuid;
begin
  if not public.has_permission('library.publish') then raise exception 'Fonction non incluse dans votre offre'; end if;
  if p_kind = 'course' then
    select c.title, jsonb_build_object(
      'title', c.title, 'description', c.description,
      'exercises', coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'description', e.description) order by e.created_at)
                             from public.exercises e where e.course_id = c.id), '[]'::jsonb))
    into v_title, v_payload
    from public.courses c where c.id = p_source and c.professor_id = auth.uid();
  elsif p_kind = 'quiz' then
    select x.title, jsonb_build_object(
      'title', x.title, 'description', x.description, 'type', x.type, 'duration_minutes', x.duration_minutes,
      'questions', coalesce((select jsonb_agg(jsonb_build_object(
          'question', q.question, 'question_type', q.question_type, 'points', q.points,
          'options', coalesce((select jsonb_agg(jsonb_build_object('text', o.option_text, 'is_correct', o.is_correct) order by o.option_order)
                               from public.quiz_options o where o.question_id = q.id), '[]'::jsonb)) order by q.question_order)
        from public.quiz_questions q where q.exam_id = x.id), '[]'::jsonb))
    into v_title, v_payload
    from public.exams x join public.courses c on c.id = x.course_id
    where x.id = p_source and c.professor_id = auth.uid();
  elsif p_kind = 'lesson_plan' then
    select lp.title, jsonb_build_object('title', lp.title, 'level', lp.level, 'language', lp.language, 'content', lp.content)
    into v_title, v_payload
    from public.lesson_plans lp where lp.id = p_source and lp.owner_id = auth.uid();
  else
    raise exception 'Type inconnu';
  end if;
  if v_payload is null then raise exception 'Contenu introuvable'; end if;
  insert into public.library_items (kind, title, description, level, payload)
  values (p_kind, v_title, nullif(trim(coalesce(p_description, '')), ''), nullif(trim(coalesce(p_level, '')), ''), v_payload)
  returning id into v_id;
  return v_id;
end;
$$;

-- Name: library_review(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.library_review(p_item uuid, p_approve boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare i public.library_items;
begin
  if not public.has_admin_permission('admin.library.manage') then raise exception 'Accès refusé'; end if;
  update public.library_items set status = case when p_approve then 'approved' else 'rejected' end,
    review_note = nullif(trim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_item returning * into i;
  if i.id is not null then
    insert into public.notifications (user_id, title, message, type)
    values (i.owner_id, case when p_approve then 'Bibliothèque : contenu publié' else 'Bibliothèque : contenu refusé' end,
            i.title || coalesce(' — ' || i.review_note, ''), 'info');
  end if;
end;
$$;

-- Name: live_answer(uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.live_answer(p_session_id uuid, p_question_id uuid, p_option_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_s public.live_sessions;
  v_current uuid;
  v_ok boolean;
begin
  select * into v_s from public.live_sessions where id = p_session_id;
  if v_s.id is null or not public.in_room(v_s.room_id, v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if v_s.state <> 'question' then
    raise exception 'QUESTION_CLOSED' using errcode = 'P0001';
  end if;
  select id into v_current from public.quiz_questions
  where exam_id = v_s.exam_id order by question_order, id offset v_s.current_index limit 1;
  if v_current is distinct from p_question_id then
    raise exception 'QUESTION_CLOSED' using errcode = 'P0001';
  end if;
  select coalesce(o.is_correct, false) into v_ok
  from public.quiz_options o where o.id = p_option_id and o.question_id = p_question_id;
  if v_ok is null then
    raise exception 'INVALID_OPTION' using errcode = '22023';
  end if;
  insert into public.live_answers (session_id, question_id, student_id, option_id, is_correct, answer_ms)
  values (p_session_id, p_question_id, v_uid, p_option_id, v_ok,
          (extract(epoch from (now() - coalesce(v_s.question_started_at, now()))) * 1000)::int)
  on conflict (session_id, question_id, student_id) do nothing;
  return true;
end $$;

-- Name: live_open(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.live_open() RETURNS TABLE(id uuid, room_id uuid, title text, state text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select s.id, s.room_id, e.title, s.state
  from public.live_sessions s
  join public.exams e on e.id = s.exam_id
  where s.state <> 'ended'
    and s.created_at > now() - interval '6 hours'
    and public.in_room(s.room_id, auth.uid())
  order by s.created_at desc
$$;

-- Name: live_restart_question(uuid, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.live_restart_question(p_session uuid, p_index integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.live_sessions;
begin
  select * into s from public.live_sessions where id = p_session;
  if s.id is null or not (s.professor_id = auth.uid() or public.is_admin(auth.uid())) then raise exception 'Accès refusé'; end if;
  delete from public.live_answers a
  using public.quiz_questions q
  where a.session_id = p_session and q.id = a.question_id and q.exam_id = s.exam_id
    and q.id = (select q2.id from public.quiz_questions q2 where q2.exam_id = s.exam_id
                order by q2.question_order, q2.created_at offset p_index limit 1);
  update public.live_sessions set state = 'question', current_index = p_index, question_started_at = now(), ended_at = null
  where id = p_session;
end;
$$;

-- Name: live_state(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.live_state(p_session_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_s public.live_sessions;
  v_q public.quiz_questions;
  v_total int;
  v_mine jsonb;
begin
  select * into v_s from public.live_sessions where id = p_session_id;
  if v_s.id is null or not (public.in_room(v_s.room_id, v_uid) or public.owns_room(v_s.room_id)) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  select count(*) into v_total from public.quiz_questions where exam_id = v_s.exam_id;
  if v_s.current_index >= 0 then
    select * into v_q from public.quiz_questions
    where exam_id = v_s.exam_id
    order by question_order, id
    offset v_s.current_index limit 1;
  end if;
  if v_q.id is not null then
    select jsonb_build_object('option_id', a.option_id, 'is_correct', case when v_s.state = 'reveal' then a.is_correct end)
      into v_mine
    from public.live_answers a
    where a.session_id = v_s.id and a.question_id = v_q.id and a.student_id = v_uid;
  end if;

  return jsonb_build_object(
    'id', v_s.id,
    'state', v_s.state,
    'index', v_s.current_index,
    'total', v_total,
    'title', (select e.title from public.exams e where e.id = v_s.exam_id),
    'question', case when v_q.id is null or v_s.state not in ('question', 'reveal') then null else jsonb_build_object(
      'id', v_q.id,
      'text', v_q.question,
      'type', v_q.question_type,
      'options', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', o.id,
                 'text', o.option_text,
                 'correct', case when v_s.state = 'reveal' then o.is_correct end)
               order by o.option_order, o.id)
        from public.quiz_options o where o.question_id = v_q.id), '[]'::jsonb)
    ) end,
    'mine', v_mine,
    'score', (select count(*) filter (where a.is_correct) from public.live_answers a
              where a.session_id = v_s.id and a.student_id = v_uid and (v_s.state <> 'question' or v_q.id is null or a.question_id <> v_q.id))
  );
end $$;

-- Name: meet_can_host(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_can_host(p_room uuid, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and public.meet_module_on()
    and exists (select 1 from public.rooms r where r.id = p_room and r.professor_id = uid)
    and public.has_permission('meet.host', uid);
$$;

-- Name: meet_can_see(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_can_see(p_meeting uuid, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (
    select 1 from public.meetings m
    where m.id = p_meeting
      and (m.host_id = uid or (public.meet_module_on() and public.in_room(m.room_id, uid)
                               and not public.class_module_off(m.room_id, 'meet', uid)))
  );
$$;

-- Name: meetings; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.meetings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    host_id uuid NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'scheduled'::text NOT NULL,
    scheduled_at timestamp with time zone,
    duration_min integer DEFAULT 60 NOT NULL,
    started_at timestamp with time zone,
    ended_at timestamp with time zone,
    host_seen_at timestamp with time zone,
    settings jsonb DEFAULT '{"chat": true, "locked": false, "students_cam": true, "students_mic": true, "students_share": false}'::jsonb NOT NULL,
    kicked uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meetings_description_check CHECK ((char_length(description) <= 2000)),
    CONSTRAINT meetings_duration_min_check CHECK (((duration_min >= 5) AND (duration_min <= 600))),
    CONSTRAINT meetings_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'live'::text, 'ended'::text, 'cancelled'::text]))),
    CONSTRAINT meetings_title_check CHECK ((char_length(title) <= 160))
);

-- Name: meet_cancel(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_cancel(p_meeting uuid) RETURNS public.meetings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.meetings;
begin
  update public.meetings set status = 'cancelled', updated_at = now()
  where id = p_meeting and host_id = auth.uid() and status = 'scheduled' returning * into m;
  if m.id is null then raise exception 'Réunion introuvable ou déjà commencée' using errcode = 'P0001'; end if;
  perform public.meet_notify(m, 'Réunion annulée', m.title);
  return m;
end;
$$;

-- Name: meet_create(uuid, text, boolean, timestamp with time zone, integer, text, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_create(p_room uuid, p_title text, p_start_now boolean DEFAULT true, p_scheduled_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_duration integer DEFAULT 60, p_description text DEFAULT ''::text, p_settings jsonb DEFAULT NULL::jsonb) RETURNS public.meetings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); m public.meetings; v_room text;
begin
  perform public.meet_expire();
  if not public.meet_can_host(p_room, v_me) then
    raise exception 'Réunions non disponibles pour cette classe (meet.host)' using errcode = '42501';
  end if;
  if not coalesce(p_start_now, true) and p_scheduled_at is null then
    raise exception 'Choisissez la date de la réunion';
  end if;
  if coalesce(p_start_now, true) and exists (select 1 from public.meetings where room_id = p_room and status = 'live') then
    raise exception 'Une réunion est déjà en direct dans cette classe' using errcode = 'P0001';
  end if;
  if (select count(*) from public.meetings where host_id = v_me and created_at > now() - interval '10 minutes') >= 15 then
    raise exception 'Trop de réunions créées, patientez quelques minutes.';
  end if;
  select name into v_room from public.rooms where id = p_room;
  insert into public.meetings (room_id, host_id, title, description, status, scheduled_at, duration_min, started_at, host_seen_at, settings)
  values (
    p_room, v_me,
    coalesce(nullif(trim(p_title), ''), 'Réunion · ' || coalesce(v_room, '')),
    coalesce(p_description, ''),
    case when coalesce(p_start_now, true) then 'live' else 'scheduled' end,
    case when coalesce(p_start_now, true) then now() else p_scheduled_at end,
    greatest(5, least(600, coalesce(p_duration, 60))),
    case when coalesce(p_start_now, true) then now() end,
    case when coalesce(p_start_now, true) then now() end,
    '{"chat": true, "students_mic": true, "students_cam": true, "students_share": false, "locked": false}'::jsonb || coalesce(p_settings, '{}'::jsonb)
  ) returning * into m;
  if m.status = 'live' then
    perform public.meet_notify(m, 'Réunion en direct', m.title);
  else
    perform public.meet_notify(m, 'Réunion planifiée', m.title || ' · ' || to_char(m.scheduled_at at time zone 'Africa/Casablanca', 'DD/MM/YYYY HH24:MI'));
  end if;
  return m;
end;
$$;

-- Name: meet_delete(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_delete(p_meeting uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.meetings where id = p_meeting and host_id = auth.uid() and status in ('ended', 'cancelled');
  if not found then raise exception 'Seule une réunion terminée ou annulée peut être supprimée' using errcode = 'P0001'; end if;
end;
$$;

-- Name: meet_delete_message(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_delete_message(p_message uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.meeting_messages mm set deleted_at = now(), body = '·'
  where mm.id = p_message and mm.deleted_at is null
    and (mm.sender_id = auth.uid() or exists (select 1 from public.meetings m where m.id = mm.meeting_id and m.host_id = auth.uid()));
end;
$$;

-- Name: meet_end(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_end(p_meeting uuid) RETURNS public.meetings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.meetings;
begin
  update public.meetings set status = 'ended', ended_at = now(), updated_at = now()
  where id = p_meeting and host_id = auth.uid() and status = 'live' returning * into m;
  if m.id is null then
    select * into m from public.meetings where id = p_meeting and host_id = auth.uid();
    if m.id is null then raise exception 'Réunion introuvable' using errcode = '42501'; end if;
    return m;
  end if;
  update public.meeting_attendance set left_at = now() where meeting_id = p_meeting and left_at is null;
  return m;
end;
$$;

-- Name: meet_expire(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_expire() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.meeting_attendance a where a.left_at is null and a.last_seen_at < now() - interval '3 minutes') then
    update public.meeting_attendance a set left_at = a.last_seen_at
    where a.left_at is null and a.last_seen_at < now() - interval '3 minutes';
  end if;
  if exists (select 1 from public.meetings m where m.status = 'live' and coalesce(m.host_seen_at, m.started_at, m.created_at) < now() - interval '20 minutes') then
    update public.meetings m set status = 'ended', ended_at = coalesce(m.host_seen_at, now()), updated_at = now()
    where m.status = 'live' and coalesce(m.host_seen_at, m.started_at, m.created_at) < now() - interval '20 minutes';
  end if;
  -- présences restées ouvertes dans une réunion terminée (peu de lignes : seulement les présences ouvertes)
  update public.meeting_attendance a set left_at = coalesce(a.left_at, least(a.last_seen_at, m.ended_at))
  from public.meetings m
  where a.left_at is null and a.meeting_id = m.id and m.status = 'ended';
end;
$$;

-- Name: meet_heartbeat(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_heartbeat(p_meeting uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); v_status text;
begin
  update public.meeting_attendance set last_seen_at = now()
  where id = (select id from public.meeting_attendance where meeting_id = p_meeting and user_id = v_me and left_at is null order by joined_at desc limit 1);
  if not found then
    -- revenu après une coupure : nouvelle entrée si la réunion est toujours en direct
    if exists (select 1 from public.meetings where id = p_meeting and status = 'live' and public.meet_can_see(p_meeting, v_me) and not (v_me = any (kicked))) then
      insert into public.meeting_attendance (meeting_id, user_id) values (p_meeting, v_me);
    end if;
  end if;
  update public.meetings set host_seen_at = now() where id = p_meeting and host_id = v_me and status = 'live';
  select status into v_status from public.meetings where id = p_meeting;
  return v_status;
end;
$$;

-- Name: meet_join(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_join(p_meeting uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); m public.meetings; v_host boolean; p public.profiles; v_room text; v_host_name text;
begin
  if v_me is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  perform public.meet_expire();
  select * into m from public.meetings where id = p_meeting;
  if m.id is null or not public.meet_can_see(p_meeting, v_me) then
    raise exception 'Réunion introuvable ou réservée aux élèves de la classe' using errcode = '42501';
  end if;
  v_host := m.host_id = v_me;
  if v_host then
    if m.status = 'scheduled' then m := public.meet_start(p_meeting); end if;
    if not public.meet_can_host(m.room_id, v_me) then raise exception 'Réunions non disponibles (meet.host)' using errcode = '42501'; end if;
  else
    if not public.has_permission('meet.host', m.host_id) then
      raise exception 'Réunions non incluses dans l''offre du professeur' using errcode = '42501';
    end if;
    if v_me = any (m.kicked) then raise exception 'Le professeur vous a retiré de cette réunion' using errcode = '42501'; end if;
  end if;
  if m.status = 'scheduled' then raise exception 'La réunion n''a pas encore commencé' using errcode = 'P0001'; end if;
  if m.status <> 'live' then raise exception 'Cette réunion est terminée' using errcode = 'P0001'; end if;
  if not v_host and coalesce((m.settings ->> 'locked')::boolean, false)
     and not exists (select 1 from public.meeting_attendance where meeting_id = p_meeting and user_id = v_me) then
    raise exception 'Le professeur a verrouillé la réunion' using errcode = 'P0001';
  end if;

  update public.meeting_attendance set left_at = last_seen_at where meeting_id = p_meeting and user_id = v_me and left_at is null;
  insert into public.meeting_attendance (meeting_id, user_id) values (p_meeting, v_me);
  if v_host then update public.meetings set host_seen_at = now() where id = p_meeting; end if;

  select * into p from public.profiles where id = v_me;
  select name into v_room from public.rooms where id = m.room_id;
  select name into v_host_name from public.profiles where id = m.host_id;
  return jsonb_build_object(
    'meeting', to_jsonb(m) - 'kicked',
    'role', case when v_host then 'host' else 'student' end,
    'user_id', v_me,
    'name', coalesce(nullif(p.name, ''), 'Utilisateur'),
    'avatar_url', p.avatar_url,
    'room_name', v_room,
    'host_name', v_host_name
  );
end;
$$;

-- Name: meet_kick(uuid, uuid, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_kick(p_meeting uuid, p_user uuid, p_allow boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.meetings set
    kicked = case when coalesce(p_allow, false) then array_remove(kicked, p_user)
                  else array_append(array_remove(kicked, p_user), p_user) end,
    updated_at = now()
  where id = p_meeting and host_id = auth.uid() and p_user <> host_id;
  if not found then raise exception 'Réunion introuvable' using errcode = '42501'; end if;
  if not coalesce(p_allow, false) then
    update public.meeting_attendance set left_at = now() where meeting_id = p_meeting and user_id = p_user and left_at is null;
  end if;
end;
$$;

-- Name: meet_leave(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_leave(p_meeting uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.meeting_attendance set left_at = now(), last_seen_at = now()
  where meeting_id = p_meeting and user_id = auth.uid() and left_at is null;
$$;

-- Name: meet_list(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_list(p_room uuid DEFAULT NULL::uuid) RETURNS TABLE(id uuid, room_id uuid, room_name text, host_id uuid, host_name text, title text, description text, status text, scheduled_at timestamp with time zone, duration_min integer, started_at timestamp with time zone, ended_at timestamp with time zone, settings jsonb, attendees integer, online integer, messages integer, my_seconds integer)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then return; end if;
  perform public.meet_expire();
  return query
  select m.id, m.room_id, r.name::text, m.host_id, coalesce(hp.name, '')::text, m.title, m.description, m.status,
         m.scheduled_at, m.duration_min, m.started_at, m.ended_at, m.settings,
         (select count(distinct a.user_id)::int from public.meeting_attendance a where a.meeting_id = m.id and a.user_id <> m.host_id),
         (select count(distinct a.user_id)::int from public.meeting_attendance a where a.meeting_id = m.id and a.left_at is null and a.last_seen_at > now() - interval '2 minutes'),
         (select count(*)::int from public.meeting_messages mm where mm.meeting_id = m.id and mm.deleted_at is null),
         (select coalesce(sum(greatest(0, extract(epoch from (coalesce(a.left_at, a.last_seen_at) - a.joined_at)))), 0)::int
            from public.meeting_attendance a where a.meeting_id = m.id and a.user_id = v_me)
  from public.meetings m
  join public.rooms r on r.id = m.room_id
  left join public.profiles hp on hp.id = m.host_id
  where (p_room is null or m.room_id = p_room)
    and (m.host_id = v_me or (m.status <> 'cancelled' and public.meet_module_on() and public.in_room(m.room_id, v_me)))
  order by (m.status = 'live') desc, (m.status = 'scheduled') desc,
           case when m.status = 'scheduled' then m.scheduled_at end asc,
           coalesce(m.started_at, m.scheduled_at, m.created_at) desc
  limit 200;
end;
$$;

-- Name: meet_module_on(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_module_on() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select (a.data -> 'features' ->> 'meet')::boolean from public.app_settings a where a.id = 1), true);
$$;

-- Name: meet_notify(public.meetings, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_notify(m public.meetings, p_title text, p_message text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.notifications (user_id, title, message, type)
  select distinct s.id, p_title, p_message, 'info'
  from public.profiles s
  where s.role = 'student' and public.in_room(m.room_id, s.id);
end;
$$;

-- Name: meet_report(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_report(p_meeting uuid) RETURNS TABLE(user_id uuid, name text, avatar_url text, role text, first_join timestamp with time zone, last_leave timestamp with time zone, seconds integer, sessions integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.meetings;
begin
  select * into m from public.meetings where id = p_meeting and host_id = auth.uid();
  if m.id is null then return; end if;
  return query
  with people as (
    select s.id from public.profiles s where s.role = 'student' and public.in_room(m.room_id, s.id)
    union
    select a.user_id from public.meeting_attendance a where a.meeting_id = p_meeting
  ), att as (
    select a.user_id as uid, min(a.joined_at) as first_join, max(coalesce(a.left_at, a.last_seen_at)) as last_leave,
      sum(greatest(0, extract(epoch from (coalesce(a.left_at, case when m.status = 'live' then now() else a.last_seen_at end) - a.joined_at))))::int as seconds,
      count(*)::int as sessions
    from public.meeting_attendance a where a.meeting_id = p_meeting group by a.user_id
  )
  select p.id, coalesce(pr.name, '')::text, pr.avatar_url::text,
         case when p.id = m.host_id then 'host' else 'student' end::text,
         att.first_join, att.last_leave, coalesce(att.seconds, 0), coalesce(att.sessions, 0)
  from people p
  join public.profiles pr on pr.id = p.id
  left join att on att.uid = p.id
  order by (p.id = m.host_id) desc, coalesce(att.seconds, 0) desc, pr.name;
end;
$$;

-- Name: meet_start(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_start(p_meeting uuid) RETURNS public.meetings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.meetings;
begin
  perform public.meet_expire();
  select * into m from public.meetings where id = p_meeting and host_id = auth.uid();
  if m.id is null then raise exception 'Réunion introuvable' using errcode = '42501'; end if;
  if not public.meet_can_host(m.room_id) then raise exception 'Réunions non disponibles (meet.host)' using errcode = '42501'; end if;
  if m.status = 'live' then return m; end if;
  if m.status <> 'scheduled' then raise exception 'Cette réunion est terminée' using errcode = 'P0001'; end if;
  if exists (select 1 from public.meetings where room_id = m.room_id and status = 'live' and id <> m.id) then
    raise exception 'Une réunion est déjà en direct dans cette classe' using errcode = 'P0001';
  end if;
  update public.meetings set status = 'live', started_at = now(), host_seen_at = now(), updated_at = now()
  where id = p_meeting returning * into m;
  perform public.meet_notify(m, 'Réunion en direct', m.title);
  return m;
end;
$$;

-- Name: meet_update(uuid, text, timestamp with time zone, integer, text, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.meet_update(p_meeting uuid, p_title text DEFAULT NULL::text, p_scheduled_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_duration integer DEFAULT NULL::integer, p_description text DEFAULT NULL::text, p_settings jsonb DEFAULT NULL::jsonb) RETURNS public.meetings
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.meetings;
begin
  select * into m from public.meetings where id = p_meeting and host_id = auth.uid();
  if m.id is null then raise exception 'Réunion introuvable' using errcode = '42501'; end if;
  update public.meetings set
    title = coalesce(nullif(trim(p_title), ''), title),
    scheduled_at = case when status = 'scheduled' then coalesce(p_scheduled_at, scheduled_at) else scheduled_at end,
    duration_min = greatest(5, least(600, coalesce(p_duration, duration_min))),
    description = coalesce(p_description, description),
    settings = settings || coalesce(p_settings - 'kicked', '{}'::jsonb),
    updated_at = now()
  where id = p_meeting returning * into m;
  return m;
end;
$$;

-- Name: my_access(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_access() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: my_establishment_brand(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_establishment_brand() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.est_brand_json(coalesce(
    (select m.establishment_id from public.establishment_members m where m.user_id = auth.uid()),
    (select s.establishment_id from public.establishment_students s where s.student_id = auth.uid())));
$$;

-- Name: my_progress(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_progress() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  uid uuid := auth.uid();
  v_days date[];
  v_streak int := 0;
  v_d date := (now() at time zone 'Africa/Casablanca')::date;
begin
  if uid is null then return '{}'::jsonb; end if;
  select array_agg(distinct d order by d desc) into v_days from (
    select (ss.session_start at time zone 'Africa/Casablanca')::date as d from public.student_sessions ss where ss.student_id = uid
    union select (qs.submitted_at at time zone 'Africa/Casablanca')::date from public.quiz_submissions qs where qs.student_id = uid
    union select (es.submitted_at at time zone 'Africa/Casablanca')::date from public.exercise_submissions es where es.student_id = uid
  ) t where d is not null;
  -- série : jours consécutifs jusqu'à aujourd'hui (ou hier, si l'élève n'est pas encore venu aujourd'hui)
  if v_days is not null and array_length(v_days, 1) > 0 then
    if v_days[1] = v_d - 1 then v_d := v_d - 1; end if;
    while v_d = any (v_days) loop
      v_streak := v_streak + 1;
      v_d := v_d - 1;
    end loop;
  end if;

  return jsonb_build_object(
    'streak', v_streak,
    'active_days', coalesce(array_length(v_days, 1), 0),
    'quizzes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'exam_id', x.exam_id, 'title', x.title, 'course', x.course,
                    'score', x.score, 'total', x.total_points, 'at', x.submitted_at) order by x.submitted_at desc), '[]'::jsonb)
      from (select qs.id, qs.exam_id, e.title, c.title as course, qs.score, qs.total_points, qs.submitted_at
            from public.quiz_submissions qs
            join public.exams e on e.id = qs.exam_id
            left join public.courses c on c.id = e.course_id
            where qs.student_id = uid and qs.is_completed
            order by qs.submitted_at desc limit 60) x
    ),
    'exercises_submitted', (select count(*) from public.exercise_submissions es where es.student_id = uid),
    'exercises_returned', (
      select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'grade', es.grade, 'max', es.max_grade, 'at', es.returned_at) order by es.returned_at desc), '[]'::jsonb)
      from public.exercise_submissions es join public.exercises e on e.id = es.exercise_id
      where es.student_id = uid and es.status = 'returned' and es.grade is not null
    ),
    'courses_read', (select count(*) from public.course_progress cp where cp.student_id = uid and cp.read_at is not null),
    'perfect_quizzes', (select count(*) from public.quiz_submissions qs where qs.student_id = uid and qs.is_completed and qs.total_points > 0 and qs.score >= qs.total_points)
  );
end;
$$;

-- Name: my_referral_code(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_referral_code() RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_code text;
  v_days int := coalesce((select (s.data -> 'payments' ->> 'referralBonusDays')::int from public.app_settings s where s.id = 1), 30);
  v_off numeric := coalesce((select (s.data -> 'payments' ->> 'referralDiscountPct')::numeric from public.app_settings s where s.id = 1), 10);
begin
  if auth.uid() is null or not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'professor') then
    return null;
  end if;
  select code into v_code from public.promo_codes where owner_id = auth.uid() limit 1;
  if v_code is null then
    loop
      v_code := 'P' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 7));
      exit when not exists (select 1 from public.promo_codes where code = v_code);
    end loop;
    insert into public.promo_codes (code, kind, value, owner_id, referral_bonus_days, description, created_by)
    values (v_code, 'percent', greatest(v_off, 1), auth.uid(), v_days, 'Parrainage', auth.uid());
  end if;
  return v_code;
end;
$$;

-- Name: my_referrals(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_referrals() RETURNS TABLE(name text, created_at timestamp with time zone, rewarded boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(p.name, '—')::text, r.created_at, r.status = 'done'
  from public.subscription_requests r
  join public.promo_codes c on c.code = r.promo_code and c.owner_id = auth.uid()
  left join public.profiles p on p.id = r.teacher_id
  where r.status in ('pending', 'done')
  order by r.created_at desc;
$$;

-- Name: my_timetable(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_timetable() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid; v_class uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m where m.user_id = auth.uid() and m.role = 'teacher';
  if v_est is not null then return public.est_slot_json(v_est, null, auth.uid()); end if;
  select s.establishment_id, s.class_id into v_est, v_class from public.establishment_students s where s.student_id = auth.uid();
  if v_class is null then return '[]'::jsonb; end if;
  return public.est_slot_json(v_est, v_class, null);
end;
$$;

-- Name: my_week_summary(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.my_week_summary() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.is_professor(auth.uid()) or public.is_admin(auth.uid())
              then public.teacher_week_counts(auth.uid())
              else '{}'::jsonb end
$$;

-- Name: override_source_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.override_source_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  -- (est.sync = 1 : fonctions retirées d'office au rattachement d'un professeur)
  if auth.uid() is not null and public.is_admin(auth.uid())
     and coalesce(current_setting('est.sync', true), '') <> '1' then
    new.source := 'admin';
  end if;
  return new;
end;
$$;

-- Name: owns_room(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.owns_room(p_room_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.rooms r where r.id = p_room_id and r.professor_id = auth.uid())
      or public.is_admin(auth.uid())
$$;

-- Name: paper_exam_column(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.paper_exam_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' then
    if new.column_id is null then
      insert into public.gradebook_columns (room_id, term, title, kind, max_points, coef, position)
      values (new.room_id, new.term, new.title, 'devoir', new.total, new.coef,
              (select count(*) from public.gradebook_columns c where c.room_id = new.room_id))
      returning id into new.column_id;
    elsif not exists (select 1 from public.gradebook_columns c where c.id = new.column_id and c.room_id = new.room_id) then
      raise exception 'COLUMN_NOT_IN_ROOM';
    end if;
    return new;
  end if;
  new.updated_at := now();
  if new.column_id is not null
     and (new.title, new.term, new.total, new.coef) is distinct from (old.title, old.term, old.total, old.coef) then
    update public.gradebook_columns
       set title = new.title, term = new.term, max_points = new.total, coef = new.coef
     where id = new.column_id;
  end if;
  return new;
end $$;

-- Name: paper_exam_mark_to_gradebook(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.paper_exam_mark_to_gradebook() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare e record;
begin
  select column_id, zero_unjustified into e from public.paper_exams where id = new.exam_id;
  if e.column_id is null then return new; end if;
  insert into public.gradebook_marks (column_id, student_id, value, absent, updated_at)
  values (
    e.column_id, new.student_id,
    case when new.status in ('present', 'makeup') then new.total
         when new.status = 'absent' and e.zero_unjustified then 0 end,
    new.status = 'excused' or (new.status = 'absent' and not e.zero_unjustified),
    now())
  on conflict (column_id, student_id)
  do update set value = excluded.value, absent = excluded.absent, updated_at = excluded.updated_at;
  return new;
end $$;

-- Name: paper_exam_zero_rule(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.paper_exam_zero_rule() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  update public.paper_exam_marks set updated_at = now() where exam_id = new.id and status = 'absent';
  return new;
end $$;

-- Name: parent_can_message(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.parent_can_message(p_token text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((
    select public.has_permission('parents.messages', r.professor_id)
    from public.parent_links l
    join public.profiles p on p.id = l.student_id
    join public.rooms r on r.id = p.room_id
    where l.token = p_token and l.revoked_at is null and (l.expires_at is null or l.expires_at > now())
  ), false);
$$;

-- Name: parent_report(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.parent_report(p_token text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  l public.parent_links;
  s public.profiles;
  v_room public.rooms;
  v_today date := (now() at time zone 'Africa/Casablanca')::date;
begin
  select * into l from public.parent_links where token = p_token;
  if l.token is null or l.revoked_at is not null or (l.expires_at is not null and l.expires_at < now()) then
    return jsonb_build_object('error', 'invalid');
  end if;
  if coalesce((select (a.data -> 'features' ->> 'parents')::boolean from public.app_settings a where a.id = 1), true) = false then
    return jsonb_build_object('error', 'disabled');
  end if;
  select * into s from public.profiles where id = l.student_id;
  select * into v_room from public.rooms where id = s.room_id;
  update public.parent_links set views = views + 1, last_viewed_at = now() where token = p_token;

  return jsonb_build_object(
    'student', s.name,
    'room', v_room.name,
    'teacher', (select p.name from public.profiles p where p.id = v_room.professor_id),
    'quizzes', (
      select coalesce(jsonb_agg(jsonb_build_object('title', x.title, 'score', x.score, 'total', x.total_points, 'at', x.submitted_at) order by x.submitted_at desc), '[]'::jsonb)
      from (select e.title, qs.score, qs.total_points, qs.submitted_at from public.quiz_submissions qs
            join public.exams e on e.id = qs.exam_id
            where qs.student_id = s.id and qs.is_completed order by qs.submitted_at desc limit 30) x
    ),
    'exercises', (
      select coalesce(jsonb_agg(jsonb_build_object('title', e.title, 'grade', es.grade, 'max', es.max_grade, 'status', es.status, 'late', es.is_late, 'at', es.submitted_at) order by es.submitted_at desc), '[]'::jsonb)
      from public.exercise_submissions es join public.exercises e on e.id = es.exercise_id
      where es.student_id = s.id
    ),
    'marks', (
      select coalesce(jsonb_agg(jsonb_build_object('term', g.term, 'title', g.title, 'value', m.value, 'max', g.max_points, 'absent', m.absent) order by g.term, g.position), '[]'::jsonb)
      from public.gradebook_columns g join public.gradebook_marks m on m.column_id = g.id and m.student_id = s.id
      where g.room_id = s.room_id
    ),
    'attendance', jsonb_build_object(
      'absent', (select count(*) from public.attendance a where a.student_id = s.id and a.room_id = s.room_id and a.status = 'absent'),
      'late', (select count(*) from public.attendance a where a.student_id = s.id and a.room_id = s.room_id and a.status = 'late'),
      'excused', (select count(*) from public.attendance a where a.student_id = s.id and a.room_id = s.room_id and a.status = 'excused'),
      'recent', (select coalesce(jsonb_agg(jsonb_build_object('date', x.session_date, 'status', x.status) order by x.session_date desc), '[]'::jsonb)
                 from (select a.session_date, a.status from public.attendance a
                       where a.student_id = s.id and a.room_id = s.room_id and a.status <> 'present'
                       order by a.session_date desc limit 10) x)
    ),
    'homework', (
      select coalesce(jsonb_agg(jsonb_build_object('date', x.lesson_date, 'title', x.title, 'homework', x.homework, 'due', x.homework_due) order by x.homework_due nulls last), '[]'::jsonb)
      from (select ll.lesson_date, ll.title, ll.homework, ll.homework_due from public.lesson_log ll
            where ll.room_id = s.room_id and coalesce(ll.homework, '') <> ''
              and coalesce(ll.homework_due, ll.lesson_date) >= v_today - 7
            order by coalesce(ll.homework_due, ll.lesson_date) limit 15) x
    ),
    'appreciations', (
      select coalesce(jsonb_agg(jsonb_build_object('term', a.term, 'text', a.text) order by a.term), '[]'::jsonb)
      from public.student_appreciations a where a.student_id = s.id and a.room_id = s.room_id
    )
  );
end;
$$;

-- Name: parent_send_message(text, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.parent_send_message(p_token text, p_name text, p_body text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare l public.parent_links; v_teacher uuid; v_student text;
begin
  select * into l from public.parent_links where token = p_token;
  if l.token is null or l.revoked_at is not null or (l.expires_at is not null and l.expires_at < now()) then return false; end if;
  if coalesce(trim(p_body), '') = '' then return false; end if;
  if (select count(*) from public.parent_messages m where m.token = p_token and m.created_at > now() - interval '1 day') >= 5 then
    raise exception 'Trop de messages aujourd''hui';
  end if;
  select r.professor_id, p.name into v_teacher, v_student
  from public.profiles p join public.rooms r on r.id = p.room_id where p.id = l.student_id;
  if v_teacher is null or not public.has_permission('parents.messages', v_teacher) then return false; end if;
  insert into public.parent_messages (token, student_id, teacher_id, parent_name, body)
  values (p_token, l.student_id, v_teacher, left(nullif(trim(p_name), ''), 120), left(trim(p_body), 2000));
  insert into public.notifications (user_id, title, message, type)
  values (v_teacher, 'Message d''un parent', coalesce(v_student, '') || ' : ' || left(trim(p_body), 140), 'info');
  return true;
end;
$$;

-- Name: permission_follow_full_modules(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.permission_follow_full_modules() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.kind = 'feature' then
    insert into public.plan_permissions (plan_id, permission_key, limit_value)
    select pm.plan_id, new.key, null from public.plan_modules pm
    where pm.module = new.module
    on conflict (plan_id, permission_key) do nothing;
  end if;
  return new;
end;
$$;

-- Name: plan_module_fill(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.plan_module_fill() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.plan_permissions (plan_id, permission_key, limit_value)
  select new.plan_id, p.key, null from public.permissions p
  where p.module = new.module and p.kind = 'feature'
  on conflict (plan_id, permission_key) do nothing;
  return new;
end;
$$;

-- Name: plan_permission_unfull(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.plan_permission_unfull() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  delete from public.plan_modules pm
  using public.permissions p
  where p.key = old.permission_key and pm.plan_id = old.plan_id and pm.module = p.module;
  return old;
end;
$$;

-- Name: profile_protect_student_fields(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.profile_protect_student_fields() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if auth.uid() is not null and auth.uid() = old.id and old.role = 'student' and not public.is_admin() then
    if new.role is distinct from old.role
       or new.room_id is distinct from old.room_id
       or new.username is distinct from old.username then
      raise exception 'Modification non autorisée' using errcode = '42501';
    end if;
    -- l'élève peut effacer son mot de passe provisoire, pas en choisir un
    if new.temporary_password is not null and new.temporary_password is distinct from old.temporary_password then
      raise exception 'Modification non autorisée' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Name: profile_room_to_establishment(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.profile_room_to_establishment() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: publish_at_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.publish_at_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.publish_at is not null and (tg_op = 'INSERT' or new.publish_at is distinct from old.publish_at) then
    perform public.require_permission('course.schedule');
  end if;
  return new;
end;
$$;
