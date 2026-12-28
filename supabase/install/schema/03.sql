set local check_function_bodies = off;
set local client_min_messages = warning;
set local row_security = off;
set local search_path = '';
-- Name: publish_scheduled_content(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.publish_scheduled_content() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n int; m int;
begin
  update public.courses set is_visible = true, publish_at = null, updated_at = now()
  where publish_at is not null and publish_at <= now();
  get diagnostics n = row_count;
  update public.exercises set is_visible = true, publish_at = null, updated_at = now()
  where publish_at is not null and publish_at <= now();
  get diagnostics m = row_count;
  return n + m;
end;
$$;

-- Name: quiz_available_until(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quiz_available_until(p_description text) RETURNS timestamp with time zone
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
declare
  v_raw text;
begin
  v_raw := substring(coalesce(p_description, '') from '<!--AVAIL_UNTIL:([^\n]+?)-->');
  if v_raw is null or btrim(v_raw) = '' then
    return null;
  end if;
  begin
    return btrim(v_raw)::timestamptz;
  exception when others then
    return null;
  end;
end $$;

-- Name: quiz_options_for_student(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quiz_options_for_student(p_exam_id uuid) RETURNS TABLE(id uuid, question_id uuid, option_text text, option_order integer, is_multi boolean)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_exam_date timestamptz;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if not public.quiz_student_can_access(p_exam_id, v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;

  -- Avant l'ouverture (5 min de tolérance d'horloge), seulement si l'élève a déjà une copie
  select e.exam_date into v_exam_date from public.exams e where e.id = p_exam_id;
  if v_exam_date is not null
     and now() < v_exam_date - interval '5 minutes'
     and not exists (
       select 1 from public.quiz_submissions s
       where s.exam_id = p_exam_id and s.student_id = v_uid
     ) then
    raise exception 'QUIZ_NOT_OPEN' using errcode = '42501';
  end if;

  return query
    select o.id,
           o.question_id,
           o.option_text,
           o.option_order,
           (q.question_type = 'multiple_choice'
             and (select count(*) from public.quiz_options o2
                  where o2.question_id = q.id and o2.is_correct is true) > 1) as is_multi
    from public.quiz_options o
    join public.quiz_questions q on q.id = o.question_id
    where q.exam_id = p_exam_id
    order by q.question_order nulls last, o.option_order nulls last, o.id;
end $$;

-- Name: quiz_review_for_student(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quiz_review_for_student(p_submission_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_sub record;
  v_settings jsonb;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select s.id, s.exam_id, s.student_id, s.score, s.total_points, s.submitted_at
    into v_sub
  from public.quiz_submissions s
  where s.id = p_submission_id;
  if v_sub.id is null or v_sub.student_id is distinct from v_uid then
    raise exception 'NOT_FOUND' using errcode = '42501';
  end if;

  select public.quiz_settings_from_description(e.description) into v_settings
  from public.exams e
  where e.id = v_sub.exam_id;
  if not (coalesce(public.quiz_setting_flag(v_settings, 'showResultsImmediately'), true)
          and coalesce(public.quiz_setting_flag(v_settings, 'allowReview'), true)) then
    raise exception 'REVIEW_NOT_ALLOWED' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'submission_id', v_sub.id,
    'exam_id', v_sub.exam_id,
    'score', v_sub.score,
    'total_points', v_sub.total_points,
    'submitted_at', v_sub.submitted_at,
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'question_id', a.question_id,
               'selected_option_id', a.selected_option_id,
               'text_answer', a.text_answer,
               'is_correct', a.is_correct,
               'points_earned', a.points_earned,
               'graded_at', a.graded_at,
               'teacher_comment', a.teacher_comment))
      from public.quiz_answers a
      where a.submission_id = v_sub.id
    ), '[]'::jsonb),
    'correct_option_ids', coalesce((
      select jsonb_agg(o.id)
      from public.quiz_options o
      join public.quiz_questions q on q.id = o.question_id
      where q.exam_id = v_sub.exam_id and o.is_correct is true
    ), '[]'::jsonb)
  );
end $$;

-- Name: quiz_setting_flag(jsonb, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quiz_setting_flag(p_settings jsonb, p_key text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case jsonb_typeof(p_settings -> p_key)
    when 'boolean' then (p_settings ->> p_key)::boolean
    when 'null'    then false
    when 'number'  then (p_settings ->> p_key)::numeric <> 0
    when 'string'  then (p_settings ->> p_key) <> ''
    when 'object'  then true
    when 'array'   then true
    else null
  end
$$;

-- Name: quiz_settings_from_description(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quiz_settings_from_description(p_description text) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare
  v_settings jsonb := '{"allowMultipleAttempts": false, "showResultsImmediately": true, "allowReview": true}'::jsonb;
  v_raw text;
  v_parsed jsonb;
begin
  v_raw := substring(coalesce(p_description, '') from '<!--QUIZ_SETTINGS:(.+?)-->');
  if v_raw is not null then
    begin
      v_parsed := btrim(v_raw)::jsonb;
      if jsonb_typeof(v_parsed) = 'object' then
        v_settings := v_settings || v_parsed;
      end if;
    exception when others then
      null; -- JSON invalide : valeurs par défaut (comme le client)
    end;
  end if;
  return v_settings;
end $$;

-- Name: quiz_student_can_access(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quiz_student_can_access(p_exam_id uuid, p_uid uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p_uid is not null
    and not public.is_professor(p_uid)
    and exists (
      select 1
      from public.exams e
      join public.courses c on c.id = e.course_id
      where e.id = p_exam_id
        and e.is_visible is true
        and c.is_visible is not false
        and (
          exists (
            select 1 from public.profiles p
            where p.id = p_uid and p.room_id is not null and p.room_id = c.room_id
          )
          or exists (
            select 1 from public.enrollments en
            where en.student_id = p_uid and en.course_id = c.id
          )
        )
    )
$$;

-- Name: quota_limit(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quota_limit(p_key text, uid uuid DEFAULT auth.uid()) RETURNS integer
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_plan uuid;
  v_found boolean;
  v_limit int;
begin
  if uid is null or public.is_admin(uid) then
    return null;
  end if;
  select true, o.limit_value into v_found, v_limit
  from public.teacher_permission_overrides o
  where o.teacher_id = uid and o.permission_key = p_key and o.effect = 'allow'
    and (o.expires_at is null or o.expires_at > now());
  if v_found then
    return v_limit;
  end if;
  select st.plan_id into v_plan from public.subscription_status(uid) st;
  if v_plan is null then
    return null;
  end if;
  select true, pp.limit_value into v_found, v_limit
  from public.plan_permissions pp where pp.plan_id = v_plan and pp.permission_key = p_key;
  return case when v_found then v_limit else null end;
end;
$$;

-- Name: quota_usage(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.quota_usage(p_key text, uid uuid DEFAULT auth.uid()) RETURNS integer
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v int := 0;
begin
  if uid is null then
    return 0;
  end if;
  if p_key = 'classes.max' then
    select count(*) into v from public.rooms r where r.professor_id = uid;
  elsif p_key = 'students.max' then
    select count(*) into v from public.profiles p
    where p.role = 'student' and p.room_id in (select r.id from public.rooms r where r.professor_id = uid);
  elsif p_key = 'storage.max_mb' then
    select coalesce(ceil((
        coalesce((select sum(coalesce(cm.file_size, 0)) from public.course_materials cm
                  join public.courses c on c.id = cm.course_id where c.professor_id = uid), 0)
      + coalesce((select sum(f.file_size) from public.class_document_files f
                  join public.class_documents d on d.id = f.document_id
                  join public.rooms r on r.id = d.room_id where r.professor_id = uid), 0)
      ) / 1048576.0), 0)::int into v;
  elsif p_key = 'quiz.max_per_month' then
    select count(*) into v from public.exams e
    join public.courses c on c.id = e.course_id
    where c.professor_id = uid and e.created_at >= date_trunc('month', now());
  end if;
  return coalesce(v, 0);
end;
$$;

-- Name: raise_access_error(text, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.raise_access_error(p_key text, p_quota boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_label text;
begin
  select p.label_fr into v_label from public.permissions p where p.key = p_key;
  if p_quota then
    raise exception 'QUOTA:% — Limite de votre offre atteinte : %', p_key, coalesce(v_label, p_key)
      using errcode = 'P0001';
  end if;
  raise exception 'PERMISSION:% — Non inclus dans votre offre : %', p_key, coalesce(v_label, p_key)
    using errcode = '42501';
end;
$$;

-- Name: record_paper_submission(uuid, uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.record_paper_submission(p_exam_id uuid, p_student_id uuid, p_answers jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_room uuid;
  v_prof uuid;
  q record;
  v_ans jsonb;
  v_sel uuid[];
  v_correct uuid[];
  v_points int;
  v_ok boolean;
  v_score numeric := 0;
  v_total int := 0;
  v_sub uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  select c.room_id, c.professor_id into v_room, v_prof
  from public.exams e join public.courses c on c.id = e.course_id
  where e.id = p_exam_id;
  if v_prof is null or (v_prof <> v_uid and not public.is_admin(v_uid)) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if public.is_professor(v_uid) and not public.has_permission('ai.omr', v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if not public.in_room(v_room, p_student_id) then
    raise exception 'STUDENT_NOT_IN_CLASS' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_answers, '[]'::jsonb)) <> 'array' then
    raise exception 'INVALID_ANSWERS' using errcode = '22023';
  end if;

  delete from public.quiz_submissions s
  where s.exam_id = p_exam_id and s.student_id = p_student_id
    and s.anti_cheat_log @> '[{"type": "paper"}]'::jsonb;

  insert into public.quiz_submissions (exam_id, student_id, score, total_points, is_completed, submitted_at, time_taken_minutes, anti_cheat_events, anti_cheat_log)
  values (p_exam_id, p_student_id, 0, 0, true, now(), null, 0, '[{"type": "paper"}]'::jsonb)
  returning id into v_sub;

  for q in
    select qq.id, qq.question_type, qq.points from public.quiz_questions qq
    where qq.exam_id = p_exam_id order by qq.question_order nulls last, qq.id
  loop
    v_points := coalesce(nullif(q.points, 0), 1);
    v_total := v_total + v_points;
    if q.question_type = 'short_answer' then
      insert into public.quiz_answers (submission_id, question_id, is_correct, points_earned) values (v_sub, q.id, false, 0);
      continue;
    end if;
    select a.value into v_ans from jsonb_array_elements(p_answers) a
    where jsonb_typeof(a.value) = 'object' and a.value ->> 'question_id' = q.id::text limit 1;
    select coalesce(array_agg(o.id order by o.option_order), '{}') into v_sel
    from public.quiz_options o
    where o.question_id = q.id
      and o.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(v_ans -> 'selected_option_ids') = 'array' then v_ans -> 'selected_option_ids' else '[]'::jsonb end));
    select coalesce(array_agg(o.id), '{}') into v_correct from public.quiz_options o where o.question_id = q.id and o.is_correct is true;
    v_ok := cardinality(v_correct) > 0 and cardinality(v_sel) = cardinality(v_correct) and v_correct <@ v_sel;
    if v_ok then v_score := v_score + v_points; end if;
    insert into public.quiz_answers (submission_id, question_id, selected_option_id, is_correct, points_earned)
    values (v_sub, q.id, v_sel[1], v_ok, case when v_ok then v_points else 0 end);
  end loop;

  update public.quiz_submissions set score = v_score, total_points = v_total where id = v_sub;
  return jsonb_build_object('submission_id', v_sub, 'score', v_score, 'total_points', v_total);
end $$;

-- Name: reorder_courses(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.reorder_courses(p_room uuid, p_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.owns_room(p_room) then raise exception 'Accès refusé'; end if;
  perform public.require_permission('course.schedule');
  update public.courses c set position = x.ord
  from unnest(p_ids) with ordinality as x(id, ord)
  where c.id = x.id and c.room_id = p_room;
end;
$$;

-- Name: require_permission(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.require_permission(p_key text) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if auth.uid() is null or public.is_admin(auth.uid()) then return; end if;
  if not public.has_permission(p_key) then
    raise exception 'Fonction non incluse dans votre offre (%)', p_key using errcode = '42501';
  end if;
end;
$$;

-- Name: review_exercise_submission(uuid, numeric, numeric, text, jsonb, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.review_exercise_submission(p_submission_id uuid, p_grade numeric, p_max_grade numeric DEFAULT 20, p_feedback text DEFAULT NULL::text, p_correction_files jsonb DEFAULT '[]'::jsonb, p_return boolean DEFAULT true) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_sub public.exercise_submissions;
  v_title text;
  v_course uuid;
  v_prefix text;
  f jsonb;
  v_files jsonb := '[]'::jsonb;
  v_max numeric;
  v_grade numeric;
  v_row public.exercise_submissions;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_sub from public.exercise_submissions where id = p_submission_id;
  if v_sub.id is null then
    raise exception 'NOT_FOUND' using errcode = '42501';
  end if;
  if not public.can_access_exercise(v_sub.exercise_id, true) and not public.is_admin(v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if public.is_professor(v_uid) and not public.has_permission('exercise.review', v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  v_max := greatest(1, least(100, coalesce(p_max_grade, 20)));
  v_grade := case when p_grade is null then null else greatest(0, least(v_max, round(p_grade * 4) / 4)) end;

  if jsonb_typeof(coalesce(p_correction_files, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_correction_files, '[]'::jsonb)) > 15 then
    raise exception 'INVALID_FILES' using errcode = '22023';
  end if;
  v_prefix := v_sub.exercise_id::text || '/' || v_sub.student_id::text || '/correction/';
  for f in select value from jsonb_array_elements(coalesce(p_correction_files, '[]'::jsonb))
  loop
    if jsonb_typeof(f) <> 'object'
       or left(coalesce(f ->> 'path', ''), length(v_prefix)) <> v_prefix
       or position('..' in (f ->> 'path')) > 0 then
      raise exception 'INVALID_FILE_PATH' using errcode = '22023';
    end if;
    v_files := v_files || jsonb_build_object(
      'path', f ->> 'path',
      'name', left(coalesce(nullif(f ->> 'name', ''), 'correction'), 200),
      'size', case when jsonb_typeof(f -> 'size') = 'number' then f -> 'size' else 'null'::jsonb end,
      'mime', left(coalesce(f ->> 'mime', ''), 100));
  end loop;

  update public.exercise_submissions
     set grade = v_grade,
         max_grade = v_max,
         feedback = nullif(left(btrim(coalesce(p_feedback, '')), 4000), ''),
         correction_files = v_files,
         status = case when p_return then 'returned' else 'submitted' end,
         returned_at = case when p_return then now() else null end,
         returned_by = case when p_return then v_uid else null end
   where id = v_sub.id
  returning * into v_row;

  -- Notification à l'élève quand la copie lui est rendue (première fois ou mise à jour)
  if p_return then
    select e.title, e.course_id into v_title, v_course from public.exercises e where e.id = v_sub.exercise_id;
    begin
      insert into public.notifications (user_id, title, message, type, course_id, exercise_id)
      values (v_sub.student_id,
              'Copie corrigée · تم تصحيح الورقة',
              coalesce(v_title, 'Exercice')
                || case when v_grade is not null
                        then ' : ' || public.short_number(v_grade) || '/' || public.short_number(v_max)
                        else '' end,
              'info', v_course, v_sub.exercise_id);
    exception when others then
      null; -- la correction reste enregistrée même si la notification échoue
    end;
  end if;

  return to_jsonb(v_row);
end $$;

-- Name: room_student_passwords(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.room_student_passwords(p_room uuid) RETURNS TABLE(id uuid, username text, temporary_password text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p.id, p.username, p.temporary_password
  from public.profiles p
  where p.role = 'student'
    and (public.is_admin() or public.owns_room(p_room))
    and (p.room_id = p_room
         or exists (select 1 from public.enrollments e where e.student_id = p.id and e.room_id = p_room));
$$;

-- Name: rooms_archive_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.rooms_archive_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: rooms_establishment_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.rooms_establishment_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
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

-- Name: send_renewal_reminders(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.send_renewal_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  s record;
  n int := 0;
  v_kind text;
  v_title text;
  v_msg text;
begin
  -- appel manuel : admin ; appel planifié (pg_cron) : pas d'utilisateur
  if auth.uid() is not null and not public.has_admin_permission('admin.subscriptions.manage') then
    raise exception 'Permission refusée' using errcode = '42501';
  end if;
  for s in
    select sub.id, sub.teacher_id, sub.ends_at, sub.grace_days, pl.name as plan_name
    from public.subscriptions sub join public.plans pl on pl.id = sub.plan_id
    where sub.canceled_at is null and sub.ends_at is not null
      and sub.ends_at between now() - make_interval(days => sub.grace_days) - interval '1 day' and now() + interval '7 days'
      -- pas de relance si un abonnement suivant est déjà prévu
      and not exists (select 1 from public.subscriptions nx where nx.teacher_id = sub.teacher_id and nx.canceled_at is null
                      and nx.id <> sub.id and nx.starts_at >= sub.ends_at - interval '1 day')
  loop
    v_kind := case
      when s.ends_at <= now() and s.ends_at + make_interval(days => s.grace_days) <= now() + interval '1 day' then 'grace_end'
      when s.ends_at > now() and s.ends_at <= now() + interval '1 day' then 'd1'
      when s.ends_at > now() + interval '1 day' and s.ends_at <= now() + interval '7 days' then 'd7'
      else null end;
    continue when v_kind is null;
    continue when exists (select 1 from public.renewal_reminders rr where rr.subscription_id = s.id and rr.kind = v_kind);
    v_title := case v_kind when 'd7' then 'Votre abonnement se termine bientôt'
                           when 'd1' then 'Votre abonnement se termine demain'
                           else 'Dernier jour de la période de grâce' end;
    v_msg := 'Offre ' || s.plan_name || ' : fin le ' || to_char(s.ends_at at time zone 'Africa/Casablanca', 'DD/MM/YYYY')
             || '. Renouvelez depuis « Mon abonnement » pour garder l''accès à toutes vos fonctions.';
    insert into public.notifications (user_id, title, message, type) values (s.teacher_id, v_title, v_msg, 'warning');
    insert into public.renewal_reminders (subscription_id, kind) values (s.id, v_kind);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Name: send_student_reminders(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.send_student_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  n int := 0; k int;
  v_tomorrow date := (now() at time zone 'Africa/Casablanca')::date + 1;
begin
  with targets as (
    select p.id as student_id, 'exercise'::text as kind, e.id as ref_id, e.title, c.id as course_id
    from public.exercises e
    join public.courses c on c.id = e.course_id and c.is_visible
    join public.rooms r on r.id = c.room_id
    join public.profiles p on p.room_id = c.room_id and p.role = 'student'
    where e.is_visible and (e.due_date at time zone 'Africa/Casablanca')::date = v_tomorrow
      and public.has_permission('student.reminders', r.professor_id)
      and not exists (select 1 from public.exercise_submissions s where s.exercise_id = e.id and s.student_id = p.id)
    union all
    select p.id, 'exam', x.id, x.title, c.id
    from public.exams x
    join public.courses c on c.id = x.course_id and c.is_visible
    join public.rooms r on r.id = c.room_id
    join public.profiles p on p.room_id = c.room_id and p.role = 'student'
    where x.is_visible
      and (coalesce(x.available_until, x.exam_date) at time zone 'Africa/Casablanca')::date = v_tomorrow
      and public.has_permission('student.reminders', r.professor_id)
      and not exists (select 1 from public.quiz_submissions s where s.exam_id = x.id and s.student_id = p.id and s.is_completed)
  ), fresh as (
    insert into public.student_reminders (student_id, kind, ref_id)
    select t.student_id, t.kind, t.ref_id from targets t
    where coalesce((select (u.data -> 'notify' ->> 'reminders')::boolean from public.user_prefs u where u.user_id = t.student_id), true)
    on conflict do nothing
    returning student_id, kind, ref_id
  )
  insert into public.notifications (user_id, title, message, type, exercise_id, exam_id, course_id)
  select f.student_id,
         case when f.kind = 'exercise' then 'Exercice à rendre demain' else 'Évaluation demain' end,
         t.title, 'reminder',
         case when f.kind = 'exercise' then f.ref_id end,
         case when f.kind = 'exam' then f.ref_id end,
         t.course_id
  from fresh f join targets t on t.student_id = f.student_id and t.kind = f.kind and t.ref_id = f.ref_id;
  get diagnostics k = row_count;
  n := n + k;
  return n;
end;
$$;

-- Name: send_subscription_reminders(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.send_subscription_reminders() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r record;
  n int := 0;
  v_title text;
  v_msg text;
begin
  for r in
    select t.user_id, t.plan_name, t.ends_at, t.sub_status, t.days_left
    from public.profiles p
    cross join lateral (
      select p.id as user_id, st.plan_name, st.ends_at, st.status as sub_status, st.days_left
      from public.subscription_status(p.id) st
    ) t
    where p.role = 'professor'
  loop
    v_title := null;
    if r.sub_status in ('active', 'trial') and r.days_left in (7, 1) then
      v_title := 'Votre abonnement expire bientôt';
      v_msg := format('Votre offre %s expire dans %s jour(s), le %s. Contactez l''administration pour la renouveler.',
                      r.plan_name, r.days_left, to_char(r.ends_at, 'DD/MM/YYYY'));
    elsif r.sub_status = 'grace' and r.ends_at::date = (now() - interval '1 day')::date then
      v_title := 'Abonnement expiré : période de grâce';
      v_msg := format('Votre offre %s a expiré le %s. Vous gardez l''accès complet quelques jours, puis votre compte passera en lecture seule.',
                      r.plan_name, to_char(r.ends_at, 'DD/MM/YYYY'));
    end if;
    if v_title is not null then
      begin
        insert into public.notifications (user_id, title, message, type, read)
        values (r.user_id, v_title, v_msg, 'warning', false);
        n := n + 1;
      exception when others then
        null;
      end;
    end if;
  end loop;
  return n;
end;
$$;

-- Name: set_enrollment_room_id(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.set_enrollment_room_id() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.course_id is not null then
    select room_id into new.room_id from public.courses where id = new.course_id;
  end if;
  return new;
end;
$$;

-- Name: short_number(numeric); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.short_number(p numeric) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case when p = trunc(p) then trunc(p)::text else rtrim(p::text, '0') end
$$;

-- Name: student_features(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.student_features() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'student') then
    return jsonb_build_object('progress', true, 'badges', true, 'remediation', true, 'reminders', true);
  end if;
  return jsonb_build_object(
    'progress',    public.student_teacher_can('student.progress'),
    'badges',      public.student_teacher_can('student.badges'),
    'remediation', public.student_teacher_can('student.remediation_ai'),
    'reminders',   public.student_teacher_can('student.reminders')
  );
end;
$$;

-- Name: student_login_email(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.student_login_email(p_username text) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p.email from public.profiles p
  where p.role = 'student' and lower(p.username) = lower(trim(p_username))
  order by (p.username = trim(p_username)) desc
  limit 1;
$$;

-- Name: student_notes_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.student_notes_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.require_permission('student.notes');
  return new;
end;
$$;

-- Name: student_teacher_can(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.student_teacher_can(p_key text, p_student uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((
    select public.has_permission(p_key, r.professor_id)
    from public.profiles p join public.rooms r on r.id = p.room_id
    where p.id = p_student
  ), false)
  or exists (
    select 1 from public.establishment_students s join public.rooms r on r.establishment_class_id = s.class_id and r.archived_at is null
    where s.student_id = p_student and public.has_permission(p_key, r.professor_id));
$$;

-- Name: submit_exercise(uuid, jsonb, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.submit_exercise(p_exercise_id uuid, p_files jsonb, p_note text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_due timestamptz;
  v_prefix text;
  f jsonb;
  v_files jsonb := '[]'::jsonb;
  v_status text;
  v_row public.exercise_submissions;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if public.is_professor(v_uid) or not public.can_access_exercise(p_exercise_id, false) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if jsonb_typeof(p_files) is distinct from 'array'
     or jsonb_array_length(p_files) = 0
     or jsonb_array_length(p_files) > 15 then
    raise exception 'INVALID_FILES' using errcode = '22023';
  end if;

  v_prefix := p_exercise_id::text || '/' || v_uid::text || '/';
  for f in select value from jsonb_array_elements(p_files)
  loop
    if jsonb_typeof(f) <> 'object'
       or left(coalesce(f ->> 'path', ''), length(v_prefix)) <> v_prefix
       or position('/correction/' in (f ->> 'path')) > 0
       or position('..' in (f ->> 'path')) > 0 then
      raise exception 'INVALID_FILE_PATH' using errcode = '22023';
    end if;
    v_files := v_files || jsonb_build_object(
      'path', f ->> 'path',
      'name', left(coalesce(nullif(f ->> 'name', ''), 'copie'), 200),
      'size', case when jsonb_typeof(f -> 'size') = 'number' then f -> 'size' else 'null'::jsonb end,
      'mime', left(coalesce(f ->> 'mime', ''), 100));
  end loop;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_exercise_id::text, 1));

  select s.status into v_status
  from public.exercise_submissions s
  where s.exercise_id = p_exercise_id and s.student_id = v_uid;
  if v_status = 'returned' then
    raise exception 'ALREADY_RETURNED' using errcode = 'P0001';
  end if;

  select e.due_date into v_due from public.exercises e where e.id = p_exercise_id;

  insert into public.exercise_submissions (exercise_id, student_id, files, student_note, submitted_at, is_late, status)
  values (p_exercise_id, v_uid, v_files, nullif(left(btrim(coalesce(p_note, '')), 2000), ''), now(),
          v_due is not null and now() > v_due, 'submitted')
  on conflict (exercise_id, student_id) do update
    set files = excluded.files,
        student_note = excluded.student_note,
        submitted_at = excluded.submitted_at,
        is_late = excluded.is_late
  returning * into v_row;

  return to_jsonb(v_row);
end $$;

-- Name: submit_quiz_attempt(uuid, jsonb, integer, integer, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.submit_quiz_attempt(p_exam_id uuid, p_answers jsonb, p_time_taken_minutes integer DEFAULT NULL::integer, p_anti_cheat_events integer DEFAULT 0, p_anti_cheat_log jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_exam record;
  v_settings jsonb;
  v_until timestamptz;
  v_duration integer;
  v_answers jsonb;
  q record;
  v_ans jsonb;
  v_sel uuid[];
  v_correct uuid[];
  v_correct_all uuid[] := '{}';
  v_points integer;
  v_ok boolean;
  v_gradable boolean;
  v_earned numeric;
  v_text text;
  v_score numeric := 0;
  v_total integer := 0;
  v_count integer := 0;
  v_results jsonb := '[]'::jsonb;
  a_qid uuid[] := '{}';
  a_opt uuid[] := '{}';
  a_text text[] := '{}';
  a_ok boolean[] := '{}';
  a_pts numeric[] := '{}';
  v_log jsonb;
  v_events integer;
  v_minutes integer;
  v_sub_id uuid;
  v_show boolean;
  v_review boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if p_answers is not null and jsonb_typeof(p_answers) <> 'array' then
    raise exception 'INVALID_ANSWERS' using errcode = '22023';
  end if;
  v_answers := coalesce(p_answers, '[]'::jsonb);

  if not public.quiz_student_can_access(p_exam_id, v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;

  select e.id, e.type::text as type, e.description, e.exam_date, e.duration_minutes
    into v_exam
  from public.exams e
  where e.id = p_exam_id;
  if coalesce(v_exam.type, 'quiz') <> 'quiz' then
    raise exception 'NOT_A_QUIZ' using errcode = '22023';
  end if;

  -- Fenêtre d'ouverture : exam_date → AVAIL_UNTIL (+ durée du quiz + 15 min pour
  -- un envoi en fin de temps ou un nouvel essai après une coupure réseau)
  v_settings := public.quiz_settings_from_description(v_exam.description);
  v_until := public.quiz_available_until(v_exam.description);
  v_duration := coalesce(nullif(v_exam.duration_minutes, 0), 30);
  if v_exam.exam_date is not null and now() < v_exam.exam_date - interval '5 minutes' then
    raise exception 'QUIZ_NOT_OPEN' using errcode = '42501';
  end if;
  if v_until is not null and now() > v_until + make_interval(mins => v_duration) + interval '15 minutes' then
    raise exception 'QUIZ_CLOSED' using errcode = '42501';
  end if;

  -- Deux envois simultanés du même élève pour le même quiz : l'un attend l'autre
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_exam_id::text, 0));

  if not coalesce(public.quiz_setting_flag(v_settings, 'allowMultipleAttempts'), false)
     and exists (
       select 1 from public.quiz_submissions s
       where s.exam_id = p_exam_id and s.student_id = v_uid and s.is_completed is true
     ) then
    raise exception 'ALREADY_SUBMITTED' using errcode = 'P0001';
  end if;

  for q in
    select qq.id, qq.question_type, qq.points
    from public.quiz_questions qq
    where qq.exam_id = p_exam_id
    order by qq.question_order nulls last, qq.id
  loop
    v_count := v_count + 1;
    v_points := coalesce(nullif(q.points, 0), 1);
    v_total := v_total + v_points;

    select a.value into v_ans
    from jsonb_array_elements(v_answers) a
    where jsonb_typeof(a.value) = 'object' and a.value ->> 'question_id' = q.id::text
    limit 1;

    if q.question_type = 'short_answer' then
      v_text := nullif(regexp_replace(coalesce(v_ans ->> 'text_answer', ''), '^\s+|\s+$', '', 'g'), '');
      v_text := left(v_text, 20000);
      a_qid := a_qid || q.id;
      a_opt := a_opt || null::uuid;
      a_text := a_text || v_text;
      a_ok := a_ok || false;
      a_pts := a_pts || 0::numeric;
      v_results := v_results || jsonb_build_object(
        'question_id', q.id, 'is_correct', false, 'points_earned', 0, 'gradable', false);
      continue;
    end if;

    -- Options choisies : uniquement des options de CETTE question, sans doublon,
    -- dans l'ordre d'envoi
    select coalesce(array_agg(x.oid order by x.ord), '{}') into v_sel
    from (
      select distinct on (o.id) o.id as oid, t.ord
      from jsonb_array_elements_text(
             case when jsonb_typeof(v_ans -> 'selected_option_ids') = 'array'
                  then v_ans -> 'selected_option_ids' else '[]'::jsonb end
           ) with ordinality as t(val, ord)
      join public.quiz_options o on o.question_id = q.id and o.id::text = lower(btrim(t.val))
      order by o.id, t.ord
    ) x;

    select coalesce(array_agg(o.id), '{}') into v_correct
    from public.quiz_options o
    where o.question_id = q.id and o.is_correct is true;

    v_text := null;
    if q.question_type = 'multiple_choice' and cardinality(v_correct) > 1 and cardinality(v_sel) > 0 then
      select string_agg(o.option_text, ' ; ' order by o.option_order nulls last, o.id) into v_text
      from public.quiz_options o
      where o.id = any (v_sel);
    end if;

    if cardinality(v_correct) = 0 then
      v_gradable := false;
      v_ok := false;
      v_earned := 0;
    else
      v_gradable := true;
      v_ok := cardinality(v_sel) = cardinality(v_correct) and v_correct <@ v_sel;
      v_earned := case when v_ok then v_points else 0 end;
    end if;
    v_correct_all := v_correct_all || v_correct;
    v_score := v_score + v_earned;

    a_qid := a_qid || q.id;
    a_opt := a_opt || v_sel[1];
    a_text := a_text || v_text;
    a_ok := a_ok || v_ok;
    a_pts := a_pts || v_earned;
    v_results := v_results || jsonb_build_object(
      'question_id', q.id, 'is_correct', v_ok, 'points_earned', v_earned, 'gradable', v_gradable);
  end loop;

  if v_count = 0 then
    raise exception 'NO_QUESTIONS' using errcode = '22023';
  end if;

  -- Journal anti-triche (fourni par le client, borné)
  v_log := case when jsonb_typeof(p_anti_cheat_log) = 'array' then p_anti_cheat_log else null end;
  if v_log is not null and jsonb_array_length(v_log) > 300 then
    select jsonb_agg(t.e order by t.i) into v_log
    from jsonb_array_elements(v_log) with ordinality as t(e, i)
    where t.i <= 300;
  end if;
  if v_log is not null and length(v_log::text) > 200000 then
    v_log := jsonb_build_array(jsonb_build_object('type', 'log_truncated', 'at', now()));
  end if;
  if v_log is not null and jsonb_array_length(v_log) = 0 then
    v_log := null;
  end if;
  v_events := greatest(coalesce(p_anti_cheat_events, 0), coalesce(jsonb_array_length(v_log), 0), 0);
  v_minutes := greatest(1, least(coalesce(p_time_taken_minutes, 1), 100000));

  insert into public.quiz_submissions
    (exam_id, student_id, score, total_points, is_completed, submitted_at,
     time_taken_minutes, anti_cheat_events, anti_cheat_log)
  values
    (p_exam_id, v_uid, v_score, v_total, true, now(),
     v_minutes, v_events, v_log)
  returning id into v_sub_id;

  insert into public.quiz_answers
    (submission_id, question_id, selected_option_id, text_answer, is_correct, points_earned)
  select v_sub_id, u.qid, u.opt, u.txt, u.ok, u.pts
  from unnest(a_qid, a_opt, a_text, a_ok, a_pts) as u(qid, opt, txt, ok, pts);

  v_show := coalesce(public.quiz_setting_flag(v_settings, 'showResultsImmediately'), true);
  v_review := coalesce(public.quiz_setting_flag(v_settings, 'allowReview'), true);

  return jsonb_build_object(
    'submission_id', v_sub_id,
    'score', v_score,
    'total_points', v_total,
    'submitted_at', now(),
    'results', case when v_show then v_results else '[]'::jsonb end,
    'correct_option_ids', case when v_show and v_review then to_jsonb(v_correct_all) else '[]'::jsonb end
  );
end $_$;

-- Name: subscription_status(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.subscription_status(uid uuid DEFAULT auth.uid()) RETURNS TABLE(status text, subscription_id uuid, plan_id uuid, plan_name text, kind text, starts_at timestamp with time zone, ends_at timestamp with time zone, grace_ends_at timestamp with time zone, days_left integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: support_admin_tickets(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_admin_tickets() RETURNS TABLE(id uuid, number bigint, author_id uuid, subject text, category text, status text, priority text, assigned_to uuid, created_at timestamp with time zone, updated_at timestamp with time zone, last_message_at timestamp with time zone, last_message_preview text, last_from_staff boolean, staff_read_at timestamp with time zone, author_read_at timestamp with time zone, closed_at timestamp with time zone, rating smallint, rating_comment text, author_name text, author_email text, messages integer, author_tickets integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_admin_permission('admin.support.manage') then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
  return query
  select t.id, t.number, t.author_id, t.subject, t.category, t.status, t.priority,
         t.assigned_to, t.created_at, t.updated_at, t.last_message_at,
         t.last_message_preview, t.last_from_staff, t.staff_read_at, t.author_read_at,
         t.closed_at, t.rating, t.rating_comment,
         coalesce(p.name, u.email)::text, u.email::text,
         (select count(*)::int from public.support_messages m where m.ticket_id = t.id and not m.internal),
         (select count(*)::int from public.support_tickets t2 where t2.author_id = t.author_id)
  from public.support_tickets t
  left join auth.users u on u.id = t.author_id
  left join public.profiles p on p.id = t.author_id
  order by coalesce(t.last_message_at, t.updated_at) desc
  limit 2000;
end;
$$;

-- Name: support_attachments_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_attachments_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if (jsonb_array_length(coalesce(new.attachments, '[]'::jsonb)) > 0 or new.location is not null)
     and not public.has_admin_permission('admin.support.manage') then
    perform public.require_permission('support.attachments');
  end if;
  return new;
end;
$$;

-- Name: support_can_access_ticket(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_can_access_ticket(p_ticket text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_admin_permission('admin.support.manage')
    or exists (select 1 from public.support_tickets t where t.id::text = p_ticket and t.author_id = auth.uid());
$$;

-- Name: support_tickets; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.support_tickets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    author_id uuid DEFAULT auth.uid() NOT NULL,
    subject text NOT NULL,
    category text DEFAULT 'question'::text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    number bigint NOT NULL,
    priority text DEFAULT 'normal'::text NOT NULL,
    assigned_to uuid,
    last_message_at timestamp with time zone,
    last_message_preview text,
    last_from_staff boolean DEFAULT false NOT NULL,
    staff_read_at timestamp with time zone,
    author_read_at timestamp with time zone,
    closed_at timestamp with time zone,
    rating smallint,
    rating_comment text,
    CONSTRAINT support_tickets_category_check CHECK ((category = ANY (ARRAY['question'::text, 'bug'::text, 'payment'::text, 'idea'::text]))),
    CONSTRAINT support_tickets_priority_check CHECK ((priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text]))),
    CONSTRAINT support_tickets_rating_check CHECK (((rating IS NULL) OR ((rating >= 1) AND (rating <= 5)))),
    CONSTRAINT support_tickets_status_check CHECK ((status = ANY (ARRAY['open'::text, 'in_progress'::text, 'answered'::text, 'closed'::text]))),
    CONSTRAINT support_tickets_subject_check CHECK (((char_length(subject) >= 2) AND (char_length(subject) <= 200)))
);

-- Name: support_create_ticket(text, text, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_create_ticket(p_subject text, p_category text, p_body text, p_priority text DEFAULT 'normal'::text) RETURNS public.support_tickets
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.support_tickets;
begin
  if auth.uid() is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  if public.is_professor(auth.uid()) then perform public.require_permission('support.tickets'); end if;
  if char_length(coalesce(trim(p_body), '')) = 0 then raise exception 'Message vide'; end if;
  if (select count(*) from public.support_tickets where author_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Trop de demandes aujourd''hui, réessayez demain.';
  end if;
  insert into public.support_tickets (author_id, subject, category, priority)
  values (auth.uid(), trim(p_subject), coalesce(p_category, 'question'),
          case when p_priority in ('low', 'normal', 'high', 'urgent') then p_priority else 'normal' end)
  returning * into t;
  insert into public.support_messages (ticket_id, author_id, body) values (t.id, auth.uid(), trim(p_body));
  select * into t from public.support_tickets where id = t.id;
  return t;
end;
$$;

-- Name: support_mark_read(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_mark_read(p_ticket uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.has_admin_permission('admin.support.manage') then
    update public.support_tickets set staff_read_at = now() where id = p_ticket;
  else
    update public.support_tickets set author_read_at = now() where id = p_ticket and author_id = auth.uid();
  end if;
end;
$$;

-- Name: support_message_after(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_message_after() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.support_tickets; v_staff boolean;
begin
  select * into t from public.support_tickets where id = new.ticket_id;
  v_staff := new.author_id <> t.author_id and public.has_admin_permission('admin.support.manage', new.author_id);
  if v_staff and not new.is_staff then
    update public.support_messages set is_staff = true where id = new.id;
  end if;

  -- Note interne : rien ne change pour le professeur
  if new.internal then
    update public.support_tickets set staff_read_at = now() where id = t.id;
    return new;
  end if;

  update public.support_tickets set
    updated_at = now(),
    last_message_at = now(),
    last_message_preview = public.support_preview(new.body, new.attachments, new.location),
    last_from_staff = v_staff,
    status = case
      when v_staff then 'answered'
      when t.status in ('answered', 'closed') then 'open'
      else t.status end,
    closed_at = case when v_staff or t.status <> 'closed' then t.closed_at else null end,
    assigned_to = case when v_staff then coalesce(t.assigned_to, new.author_id) else t.assigned_to end,
    staff_read_at = case when v_staff then now() else t.staff_read_at end,
    author_read_at = case when v_staff then t.author_read_at else now() end
  where id = t.id;

  if v_staff then
    insert into public.notifications (user_id, title, message, type)
    values (t.author_id, 'Réponse du support', '#' || t.number || ' · ' || t.subject, 'info');
  elsif t.assigned_to is not null and t.assigned_to <> new.author_id then
    insert into public.notifications (user_id, title, message, type)
    values (t.assigned_to, 'Nouveau message de support', '#' || t.number || ' · ' || t.subject, 'info');
  end if;
  return new;
end;
$$;

-- Name: support_preview(text, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_preview(p_body text, p_att jsonb, p_loc jsonb) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case
    when char_length(coalesce(p_body, '')) > 0 then left(p_body, 160)
    when p_loc is not null then '📍 Position'
    when jsonb_array_length(coalesce(p_att, '[]'::jsonb)) > 0 then '📎 ' || coalesce(p_att->0->>'name', 'Pièce jointe')
    else '' end;
$$;

-- Name: support_ticket_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_ticket_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if pg_trigger_depth() > 1 then return new; end if;

  if not public.has_admin_permission('admin.support.manage') then
    new.number := old.number;
    new.author_id := old.author_id;
    new.priority := old.priority;
    new.assigned_to := old.assigned_to;
    new.staff_read_at := old.staff_read_at;
    new.last_message_at := old.last_message_at;
    new.last_message_preview := old.last_message_preview;
    new.last_from_staff := old.last_from_staff;
    new.created_at := old.created_at;
    if new.status is distinct from old.status and new.status not in ('open', 'closed') then
      new.status := old.status;
    end if;
    if new.rating is distinct from old.rating and new.status <> 'closed' then
      new.rating := old.rating;
      new.rating_comment := old.rating_comment;
    end if;
  elsif not public.has_admin_permission('admin.support.assign') then
    -- membre de l'équipe sans droit d'assignation : peut seulement se l'attribuer
    if new.priority is distinct from old.priority then new.priority := old.priority; end if;
    if new.assigned_to is distinct from old.assigned_to and new.assigned_to is distinct from auth.uid() then
      new.assigned_to := old.assigned_to;
    end if;
  end if;

  if new.status = 'closed' and old.status <> 'closed' then
    new.closed_at := now();
  elsif new.status <> 'closed' then
    new.closed_at := null;
  end if;
  return new;
end;
$$;

-- Name: support_unread_count(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.support_unread_count() RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.has_admin_permission('admin.support.manage') then (
    select count(*)::int from public.support_tickets
    where status in ('open', 'in_progress') and not last_from_staff
      and coalesce(last_message_at, created_at) > coalesce(staff_read_at, '-infinity'::timestamptz)
  ) else (
    select count(*)::int from public.support_tickets
    where author_id = auth.uid() and last_from_staff
      and last_message_at > coalesce(author_read_at, '-infinity'::timestamptz)
  ) end;
$$;

-- Name: teacher_today(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.teacher_today() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if auth.uid() is not null and not public.is_admin(auth.uid()) and not public.has_permission('dashboard.today') then
    return null;
  end if;
  return public.teacher_today_core();
end;
$$;

-- Name: teacher_today_core(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.teacher_today_core() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  uid uuid := auth.uid();
  prefs jsonb := coalesce((select data -> 'alerts' from public.user_prefs where user_id = auth.uid()), '{}'::jsonb);
  v_days int := greatest(1, coalesce((prefs ->> 'inactiveDays')::int, 7));
  v_min numeric := coalesce((prefs ->> 'minAverage')::numeric, 8);
  v_dow int := extract(isodow from now() at time zone 'Africa/Casablanca')::int;
  v_today date := (now() at time zone 'Africa/Casablanca')::date;
begin
  if uid is null or not (public.is_professor(uid) or public.is_admin(uid)) then return '{}'::jsonb; end if;
  return jsonb_build_object(
    'copies', (
      select count(*) from public.exercise_submissions s
      join public.exercises e on e.id = s.exercise_id
      join public.courses c on c.id = e.course_id
      where c.professor_id = uid and s.status = 'submitted'
    ),
    'short_answers', coalesce((public.teacher_week_counts(uid) ->> 'short_answers')::int, 0),
    'closing', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'until', x.available_until, 'course_id', x.course_id) order by x.available_until), '[]'::jsonb)
      from (select e.id, e.title, d.until as available_until, e.course_id from public.exams e
            join public.courses c on c.id = e.course_id
            cross join lateral (select public.quiz_available_until(e.description) as until) d
            where c.professor_id = uid and e.is_visible
              and d.until between now() and now() + interval '48 hours'
            order by d.until limit 8) x
    ),
    -- appel non fait : classe dont l'appel a déjà été fait ce jour de la semaine ces 3 dernières semaines
    'attendance', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name) order by r.name), '[]'::jsonb)
      from public.rooms r
      where r.professor_id = uid and r.archived_at is null
        and exists (select 1 from public.attendance a where a.room_id = r.id
                    and a.session_date between v_today - 21 and v_today - 1
                    and extract(isodow from a.session_date)::int = v_dow)
        and not exists (select 1 from public.attendance a where a.room_id = r.id and a.session_date = v_today)
    ),
    'inactive', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'room', x.room) order by x.name), '[]'::jsonb)
      from (select p.id, p.name, r.name as room from public.profiles p
            join public.rooms r on r.id = p.room_id and r.professor_id = uid and r.archived_at is null
            where p.role = 'student'
              and not exists (select 1 from public.student_sessions ss where ss.student_id = p.id
                              and ss.last_activity > now() - make_interval(days => v_days))
            order by p.name limit 30) x
    ),
    'low', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'avg', x.avg) order by x.avg), '[]'::jsonb)
      from (select p.id, p.name, round(avg(20.0 * qs.score / nullif(qs.total_points, 0)), 1) as avg
            from public.profiles p
            join public.rooms r on r.id = p.room_id and r.professor_id = uid and r.archived_at is null
            join public.quiz_submissions qs on qs.student_id = p.id and qs.is_completed and qs.submitted_at > now() - interval '60 days'
            where p.role = 'student'
            group by p.id, p.name
            having avg(20.0 * qs.score / nullif(qs.total_points, 0)) < v_min
            order by 3 limit 30) x
    ),
    'thresholds', jsonb_build_object('inactiveDays', v_days, 'minAverage', v_min)
  );
end;
$$;

-- Name: teacher_week_counts(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.teacher_week_counts(p_prof uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_short int := 0;
  v_copies int := 0;
  v_inactive int := 0;
  v_absences int := 0;
  v_late int := 0;
begin
  -- Réponses rédigées pas encore corrigées
  if exists (select 1 from pg_catalog.pg_attribute where attrelid = to_regclass('public.quiz_answers') and attname = 'graded_at' and not attisdropped) then
    execute $q$
      select count(*)
      from public.quiz_answers a
      join public.quiz_questions q on q.id = a.question_id and q.question_type = 'short_answer'
      join public.exams e on e.id = q.exam_id
      join public.courses c on c.id = e.course_id
      where c.professor_id = $1 and a.graded_at is null and nullif(btrim(coalesce(a.text_answer, '')), '') is not null
    $q$ into v_short using p_prof;
  end if;

  -- Copies d'exercices rendues, pas encore corrigées
  if to_regclass('public.exercise_submissions') is not null then
    execute $q$
      select count(*)
      from public.exercise_submissions s
      join public.exercises x on x.id = s.exercise_id
      join public.courses c on c.id = x.course_id
      where c.professor_id = $1 and s.status = 'submitted'
    $q$ into v_copies using p_prof;
  end if;

  -- Élèves sans connexion depuis 7 jours
  select count(*) into v_inactive
  from public.profiles st
  join public.rooms r on r.id = st.room_id and r.professor_id = p_prof
  where st.role = 'student'
    and not exists (
      select 1 from public.student_sessions ss
      where ss.student_id = st.id and ss.last_activity > now() - interval '7 days'
    );

  -- Absences et retards des 7 derniers jours
  select count(*) filter (where a.status = 'absent'), count(*) filter (where a.status = 'late')
    into v_absences, v_late
  from public.attendance a
  join public.rooms r on r.id = a.room_id and r.professor_id = p_prof
  where a.session_date > current_date - 7;

  return jsonb_build_object(
    'short_answers', v_short,
    'exercise_copies', v_copies,
    'inactive_students', v_inactive,
    'absences', v_absences,
    'lates', v_late
  );
end $_$;

-- Name: teacher_weekly_digest(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.teacher_weekly_digest() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  p record;
  c jsonb;
  v_todo int;
  v_parts text[];
  v_parts_ar text[];
  n int := 0;
begin
  for p in
    select distinct r.professor_id as id
    from public.rooms r
    join public.profiles pr on pr.id = r.professor_id and pr.role = 'professor'
  loop
    c := public.teacher_week_counts(p.id);
    v_todo := (c ->> 'short_answers')::int + (c ->> 'exercise_copies')::int;
    v_parts := '{}';
    v_parts_ar := '{}';
    if v_todo > 0 then
      v_parts := v_parts || (v_todo::text || ' copie(s) ou réponse(s) à corriger');
      v_parts_ar := v_parts_ar || (v_todo::text || ' ورقة أو إجابة للتصحيح');
    end if;
    if (c ->> 'inactive_students')::int > 0 then
      v_parts := v_parts || ((c ->> 'inactive_students') || ' élève(s) sans connexion depuis 7 jours');
      v_parts_ar := v_parts_ar || ((c ->> 'inactive_students') || ' تلميذ بدون اتصال منذ 7 أيام');
    end if;
    if (c ->> 'absences')::int > 0 then
      v_parts := v_parts || ((c ->> 'absences') || ' absence(s) cette semaine');
      v_parts_ar := v_parts_ar || ((c ->> 'absences') || ' غياب هذا الأسبوع');
    end if;

    if cardinality(v_parts) > 0 then
      insert into public.notifications (user_id, title, message, type)
      values (p.id, 'Votre semaine · أسبوعك',
              array_to_string(v_parts, ' · ') || E'\n' || array_to_string(v_parts_ar, ' · '),
              'info');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- Name: touch_updated_at(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Name: transfer_student(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.transfer_student(p_student uuid, p_to_room uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_from uuid;
  v_role text;
  v_n_att int := 0;
  v_n_marks int := 0;
  v_n_enr int := 0;
  v_n_sess int := 0;
  v_n_act int := 0;
  v_n_appr int := 0;
  v_n_grp int := 0;
  c record;
  v_col uuid;
begin
  select p.room_id, p.role into v_from, v_role from public.profiles p where p.id = p_student;
  if not found or v_role <> 'student' then
    raise exception 'Élève introuvable';
  end if;
  if not exists (select 1 from public.rooms r where r.id = p_to_room) then
    raise exception 'Classe introuvable';
  end if;
  -- ancienne classe : profil, sinon inscription
  if v_from is null then
    select e.room_id into v_from from public.enrollments e
    where e.student_id = p_student and e.room_id is not null and e.room_id <> p_to_room limit 1;
  end if;
  if v_from = p_to_room then
    raise exception 'L''élève est déjà dans cette classe';
  end if;
  if not public.owns_room(p_to_room) or (v_from is not null and not public.owns_room(v_from)) then
    raise exception 'Permission refusée' using errcode = '42501';
  end if;
  if not public.is_admin(auth.uid()) and not public.has_permission('student.edit') then
    raise exception 'Habilitation « Modifier une fiche élève » requise' using errcode = '42501';
  end if;

  -- 1. Profil et inscriptions
  update public.profiles set room_id = p_to_room, updated_at = now() where id = p_student;
  delete from public.enrollments e
  where e.student_id = p_student
    and (e.room_id = v_from or e.course_id in (select co.id from public.courses co where co.room_id = v_from));
  insert into public.enrollments (student_id, course_id, room_id)
  select p_student, co.id, p_to_room from public.courses co
  where co.room_id = p_to_room
    and not exists (select 1 from public.enrollments e where e.student_id = p_student and e.course_id = co.id);
  get diagnostics v_n_enr = row_count;

  if v_from is not null then
    -- 2. Présences (une ligne déjà saisie dans la nouvelle classe le même jour / séance l'emporte)
    delete from public.attendance a
    where a.room_id = v_from and a.student_id = p_student
      and exists (select 1 from public.attendance b where b.room_id = p_to_room and b.student_id = p_student
                  and b.session_date = a.session_date and b.slot = a.slot);
    update public.attendance set room_id = p_to_room where room_id = v_from and student_id = p_student;
    get diagnostics v_n_att = row_count;

    -- 3. Groupe de besoin et appréciations (ce qui existe déjà dans la nouvelle classe est gardé)
    insert into public.student_need_groups (room_id, student_id, grp, updated_at)
    select p_to_room, g.student_id, g.grp, g.updated_at from public.student_need_groups g
    where g.room_id = v_from and g.student_id = p_student
    on conflict (room_id, student_id) do nothing;
    get diagnostics v_n_grp = row_count;
    delete from public.student_need_groups where room_id = v_from and student_id = p_student;

    insert into public.student_appreciations (room_id, student_id, term, text, updated_at)
    select p_to_room, a.student_id, a.term, a.text, a.updated_at from public.student_appreciations a
    where a.room_id = v_from and a.student_id = p_student
    on conflict (room_id, student_id, term) do nothing;
    get diagnostics v_n_appr = row_count;
    delete from public.student_appreciations where room_id = v_from and student_id = p_student;

    -- 4. Carnet de notes : même période, titre et type ; colonne créée si besoin
    for c in
      select gc.*, gm.value, gm.absent, gm.updated_at as mark_at
      from public.gradebook_marks gm
      join public.gradebook_columns gc on gc.id = gm.column_id
      where gc.room_id = v_from and gm.student_id = p_student
    loop
      select t.id into v_col from public.gradebook_columns t
      where t.room_id = p_to_room and t.term = c.term and t.kind = c.kind
        and lower(trim(t.title)) = lower(trim(c.title))
      order by t.position limit 1;
      if v_col is null then
        insert into public.gradebook_columns (room_id, term, title, kind, max_points, coef, position)
        values (p_to_room, c.term, c.title, c.kind, c.max_points, c.coef, c.position)
        returning id into v_col;
      end if;
      insert into public.gradebook_marks (column_id, student_id, value, absent, updated_at)
      values (v_col, p_student, c.value, c.absent, c.mark_at)
      on conflict (column_id, student_id) do nothing;
      delete from public.gradebook_marks where column_id = c.id and student_id = p_student;
      v_n_marks := v_n_marks + 1;
      v_col := null;
    end loop;

    -- 5. Suivi et classement
    update public.student_sessions set room_id = p_to_room where room_id = v_from and student_id = p_student;
    get diagnostics v_n_sess = row_count;
    update public.student_activities set room_id = p_to_room where room_id = v_from and student_id = p_student;
    get diagnostics v_n_act = row_count;
  end if;

  insert into public.student_transfers (student_id, from_room_id, to_room_id, transferred_by, moved)
  values (p_student, v_from, p_to_room, auth.uid(), jsonb_build_object(
    'attendance', v_n_att, 'gradebook_marks', v_n_marks, 'need_group', v_n_grp, 'appreciations', v_n_appr,
    'sessions', v_n_sess, 'activities', v_n_act, 'enrollments', v_n_enr));

  return jsonb_build_object('from_room_id', v_from, 'to_room_id', p_to_room,
    'attendance', v_n_att, 'gradebook_marks', v_n_marks, 'need_group', v_n_grp, 'appreciations', v_n_appr,
    'sessions', v_n_sess, 'activities', v_n_act, 'enrollments', v_n_enr);
end;
$$;

-- Name: try_uuid(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.try_uuid(p text) RETURNS uuid
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- Name: update_session_duration(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.update_session_duration() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF NEW.session_end IS NOT NULL AND OLD.session_end IS NULL THEN
    NEW.duration_minutes = EXTRACT(EPOCH FROM (NEW.session_end - NEW.session_start)) / 60;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Name: wb_before_update(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.wb_before_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not (old.owner_id = auth.uid() or public.wb_owns_room(old.room_id)) then
    new.title := old.title;
    new.share := old.share;
    new.room_id := old.room_id;
    new.owner_id := old.owner_id;
  else
    new.room_id := old.room_id;
    new.owner_id := old.owner_id;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- Name: wb_owns_room(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.wb_owns_room(p_room uuid, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (select 1 from public.rooms r where r.id = p_room and r.professor_id = uid);
$$;

-- Name: ai_exam_jobs; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ai_exam_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    room_id uuid,
    scope text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'running'::text NOT NULL,
    total integer DEFAULT 0 NOT NULL,
    rounds integer DEFAULT 0 NOT NULL,
    request jsonb DEFAULT '{}'::jsonb NOT NULL,
    setup jsonb,
    model jsonb,
    exercises jsonb DEFAULT '[]'::jsonb NOT NULL,
    failed jsonb DEFAULT '[]'::jsonb NOT NULL,
    error text,
    retry_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT ai_exam_jobs_status_check CHECK ((status = ANY (ARRAY['running'::text, 'waiting'::text, 'done'::text, 'failed'::text])))
);

-- Name: ai_jobs; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ai_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    kind text NOT NULL,
    scope text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'running'::text NOT NULL,
    total integer DEFAULT 1 NOT NULL,
    meta jsonb,
    payload jsonb,
    results jsonb DEFAULT '[]'::jsonb NOT NULL,
    tries jsonb DEFAULT '[]'::jsonb NOT NULL,
    error text,
    retry_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT ai_jobs_status_check CHECK ((status = ANY (ARRAY['running'::text, 'waiting'::text, 'done'::text, 'failed'::text])))
);

-- Name: ai_usage; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ai_usage (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    kind text NOT NULL,
    input_tokens integer,
    output_tokens integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: announcement_dismissals; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.announcement_dismissals (
    announcement_id uuid NOT NULL,
    user_id uuid DEFAULT auth.uid() NOT NULL,
    dismissed_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: app_settings; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.app_settings (
    id smallint DEFAULT 1 NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT app_settings_id_check CHECK ((id = 1))
);

-- Name: app_settings_history; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.app_settings_history (
    id bigint NOT NULL,
    data jsonb NOT NULL,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    saved_by uuid
);

-- Name: app_settings_history_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.app_settings_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: app_settings_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.app_settings_history_id_seq OWNED BY public.app_settings_history.id;

-- Name: applied_migrations; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.applied_migrations (
    name text NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: attendance; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.attendance (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    student_id uuid NOT NULL,
    session_date date NOT NULL,
    slot smallint DEFAULT 1 NOT NULL,
    status text NOT NULL,
    note text,
    recorded_by uuid,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT attendance_slot_check CHECK (((slot >= 1) AND (slot <= 12))),
    CONSTRAINT attendance_status_check CHECK ((status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text, 'excused'::text])))
);

-- Name: audit_log; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    actor_id uuid,
    action text NOT NULL,
    table_name text,
    target_id text,
    teacher_id uuid,
    old_data jsonb,
    new_data jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;

-- Name: chat_conversations; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.chat_conversations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    student_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_message_at timestamp with time zone,
    last_message_preview text,
    last_sender_id uuid,
    teacher_read_at timestamp with time zone,
    student_read_at timestamp with time zone,
    teacher_muted boolean DEFAULT false NOT NULL,
    student_muted boolean DEFAULT false NOT NULL,
    closed_by_teacher boolean DEFAULT false NOT NULL,
    CONSTRAINT chat_conversations_check CHECK ((teacher_id <> student_id))
);

-- Name: chat_messages; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.chat_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    sender_id uuid DEFAULT auth.uid() NOT NULL,
    kind text DEFAULT 'text'::text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    attachments jsonb DEFAULT '[]'::jsonb NOT NULL,
    location jsonb,
    contact jsonb,
    meta jsonb,
    reply_to uuid,
    client_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    edited_at timestamp with time zone,
    deleted_at timestamp with time zone,
    CONSTRAINT chat_messages_body_check CHECK ((char_length(body) <= 5000)),
    CONSTRAINT chat_messages_kind_check CHECK ((kind = ANY (ARRAY['text'::text, 'media'::text, 'voice'::text, 'file'::text, 'contact'::text, 'location'::text, 'call'::text])))
);

-- Name: chat_reactions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.chat_reactions (
    message_id uuid NOT NULL,
    user_id uuid DEFAULT auth.uid() NOT NULL,
    emoji text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chat_reactions_emoji_check CHECK (((char_length(emoji) >= 1) AND (char_length(emoji) <= 16)))
);

-- Name: chat_settings; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.chat_settings (
    user_id uuid DEFAULT auth.uid() NOT NULL,
    allow_calls boolean DEFAULT true NOT NULL,
    last_seen_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: class_document_files; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.class_document_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    role text DEFAULT 'subject'::text NOT NULL,
    file_name text NOT NULL,
    file_path text NOT NULL,
    file_size bigint DEFAULT 0 NOT NULL,
    mime_type text,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT class_document_files_file_name_check CHECK (((char_length(file_name) >= 1) AND (char_length(file_name) <= 255))),
    CONSTRAINT class_document_files_role_check CHECK ((role = ANY (ARRAY['subject'::text, 'correction'::text])))
);

-- Name: class_documents; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.class_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    description text,
    due_at timestamp with time zone,
    is_visible boolean DEFAULT true NOT NULL,
    correction_visible boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT class_documents_description_check CHECK (((description IS NULL) OR (char_length(description) <= 5000))),
    CONSTRAINT class_documents_kind_check CHECK ((kind = ANY (ARRAY['homework'::text, 'example'::text]))),
    CONSTRAINT class_documents_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 200)))
);

-- Name: class_whiteboards; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.class_whiteboards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    title text DEFAULT 'Tableau blanc'::text NOT NULL,
    share text DEFAULT 'view'::text NOT NULL,
    data jsonb DEFAULT '{"board": [], "state": {}}'::jsonb NOT NULL,
    thumb text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT class_whiteboards_share_check CHECK ((share = ANY (ARRAY['private'::text, 'view'::text, 'edit'::text]))),
    CONSTRAINT class_whiteboards_size CHECK ((octet_length((data)::text) <= 12000000)),
    CONSTRAINT class_whiteboards_thumb_check CHECK (((thumb IS NULL) OR (char_length(thumb) <= 200000))),
    CONSTRAINT class_whiteboards_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 120)))
);

-- Name: course_materials; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.course_materials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    course_id uuid NOT NULL,
    file_name text NOT NULL,
    file_path text NOT NULL,
    file_size bigint,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    uploaded_by uuid
);

-- Name: course_progress; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.course_progress (
    student_id uuid NOT NULL,
    course_id uuid NOT NULL,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    last_position jsonb
);

-- Name: courses; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.courses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    professor_id uuid NOT NULL,
    room_id uuid,
    is_visible boolean DEFAULT true NOT NULL,
    pdf_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    "position" integer,
    publish_at timestamp with time zone
);

-- Name: enrollments; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.enrollments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    course_id uuid,
    enrolled_at timestamp with time zone DEFAULT now() NOT NULL,
    room_id uuid
);

-- Name: establishment_announcements; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishment_announcements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    establishment_id uuid NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    audience text NOT NULL,
    class_id uuid,
    recipients integer DEFAULT 0 NOT NULL,
    sent_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT establishment_announcements_audience_check CHECK ((audience = ANY (ARRAY['all'::text, 'teachers'::text, 'students'::text, 'class'::text])))
);

-- Name: establishment_classes; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishment_classes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    establishment_id uuid NOT NULL,
    name text NOT NULL,
    level text,
    branch text,
    capacity integer,
    student_modules jsonb DEFAULT '{}'::jsonb NOT NULL,
    archived_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT establishment_classes_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0))
);

-- Name: establishment_log; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishment_log (
    id bigint NOT NULL,
    establishment_id uuid NOT NULL,
    actor_id uuid,
    action text NOT NULL,
    target text,
    details jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: establishment_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.establishment_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: establishment_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -

ALTER SEQUENCE public.establishment_log_id_seq OWNED BY public.establishment_log.id;

-- Name: establishment_members; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishment_members (
    user_id uuid NOT NULL,
    establishment_id uuid NOT NULL,
    role text NOT NULL,
    permissions text[],
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT establishment_members_role_check CHECK ((role = ANY (ARRAY['director'::text, 'vice_director'::text, 'teacher'::text])))
);

-- Name: establishment_students; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishment_students (
    student_id uuid NOT NULL,
    establishment_id uuid NOT NULL,
    class_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: establishment_timetable; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishment_timetable (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    establishment_id uuid NOT NULL,
    class_id uuid NOT NULL,
    room_id uuid NOT NULL,
    weekday smallint NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    place text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT establishment_timetable_check CHECK ((end_time > start_time)),
    CONSTRAINT establishment_timetable_weekday_check CHECK (((weekday >= 1) AND (weekday <= 7)))
);

-- Name: exams; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.exams (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    course_id uuid NOT NULL,
    title text NOT NULL,
    description text,
    exam_date timestamp with time zone NOT NULL,
    duration_minutes integer NOT NULL,
    is_visible boolean DEFAULT true NOT NULL,
    pdf_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    type public.exam_type DEFAULT 'exam'::public.exam_type NOT NULL,
    available_from timestamp with time zone,
    available_until timestamp with time zone
);

-- Name: COLUMN exams.available_from; Type: COMMENT; Schema: public; Owner: -

COMMENT ON COLUMN public.exams.available_from IS 'Quiz becomes accessible to students from this datetime (null = always accessible if visible)';

-- Name: COLUMN exams.available_until; Type: COMMENT; Schema: public; Owner: -

COMMENT ON COLUMN public.exams.available_until IS 'Quiz is hidden from students after this datetime (null = no expiry)';

-- Name: exercise_materials; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.exercise_materials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    exercise_id uuid,
    file_name text,
    file_path text,
    file_size bigint,
    mime_type text,
    uploaded_at timestamp with time zone DEFAULT now(),
    uploaded_by uuid
);

-- Name: exercise_submissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.exercise_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    exercise_id uuid NOT NULL,
    student_id uuid NOT NULL,
    files jsonb DEFAULT '[]'::jsonb NOT NULL,
    student_note text,
    submitted_at timestamp with time zone DEFAULT now() NOT NULL,
    is_late boolean DEFAULT false NOT NULL,
    status text DEFAULT 'submitted'::text NOT NULL,
    grade numeric(5,2),
    max_grade numeric(5,2) DEFAULT 20 NOT NULL,
    feedback text,
    correction_files jsonb DEFAULT '[]'::jsonb NOT NULL,
    returned_at timestamp with time zone,
    returned_by uuid,
    CONSTRAINT exercise_submissions_status_check CHECK ((status = ANY (ARRAY['submitted'::text, 'returned'::text])))
);

-- Name: exercises; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.exercises (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    course_id uuid NOT NULL,
    title text NOT NULL,
    description text,
    due_date timestamp with time zone NOT NULL,
    is_visible boolean DEFAULT true NOT NULL,
    pdf_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    publish_at timestamp with time zone
);

-- Name: gradebook_columns; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.gradebook_columns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    term text DEFAULT 'S1'::text NOT NULL,
    title text NOT NULL,
    kind text DEFAULT 'devoir'::text NOT NULL,
    max_points numeric DEFAULT 20 NOT NULL,
    coef numeric DEFAULT 1 NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT gradebook_columns_coef_check CHECK ((coef >= (0)::numeric)),
    CONSTRAINT gradebook_columns_kind_check CHECK ((kind = ANY (ARRAY['devoir'::text, 'controle'::text, 'activite'::text, 'autre'::text]))),
    CONSTRAINT gradebook_columns_max_points_check CHECK ((max_points > (0)::numeric))
);

-- Name: gradebook_marks; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.gradebook_marks (
    column_id uuid NOT NULL,
    student_id uuid NOT NULL,
    value numeric,
    absent boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT gradebook_marks_value_check CHECK ((value >= (0)::numeric))
);

-- Name: lab3d_scenes; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.lab3d_scenes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    professor_id uuid DEFAULT auth.uid() NOT NULL,
    title text NOT NULL,
    description text,
    template text NOT NULL,
    params jsonb DEFAULT '{}'::jsonb NOT NULL,
    room_id uuid,
    course_id uuid,
    is_visible boolean DEFAULT false NOT NULL,
    views integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    lab_id text,
    CONSTRAINT lab3d_scenes_description_check CHECK (((description IS NULL) OR (char_length(description) <= 4000))),
    CONSTRAINT lab3d_scenes_lab_id_check CHECK (((lab_id IS NULL) OR (char_length(lab_id) <= 80))),
    CONSTRAINT lab3d_scenes_template_check CHECK (((char_length(template) >= 1) AND (char_length(template) <= 40))),
    CONSTRAINT lab3d_scenes_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 160)))
);

-- Name: lesson_log; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.lesson_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    lesson_date date DEFAULT CURRENT_DATE NOT NULL,
    slot smallint DEFAULT 1 NOT NULL,
    course_id uuid,
    title text NOT NULL,
    content text,
    homework text,
    homework_due date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    exercise_id uuid,
    lesson_plan_id uuid,
    CONSTRAINT lesson_log_slot_check CHECK (((slot >= 1) AND (slot <= 12)))
);

-- Name: lesson_plans; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.lesson_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    title text NOT NULL,
    level text,
    language text DEFAULT 'fr'::text NOT NULL,
    content jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: library_items; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.library_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    description text,
    level text,
    payload jsonb NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    review_note text,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    imports integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT library_items_kind_check CHECK ((kind = ANY (ARRAY['course'::text, 'quiz'::text, 'lesson_plan'::text]))),
    CONSTRAINT library_items_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);

-- Name: live_answers; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.live_answers (
    session_id uuid NOT NULL,
    question_id uuid NOT NULL,
    student_id uuid NOT NULL,
    option_id uuid,
    is_correct boolean DEFAULT false NOT NULL,
    answer_ms integer,
    answered_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: live_sessions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.live_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    exam_id uuid NOT NULL,
    room_id uuid NOT NULL,
    professor_id uuid DEFAULT auth.uid() NOT NULL,
    state text DEFAULT 'lobby'::text NOT NULL,
    current_index integer DEFAULT '-1'::integer NOT NULL,
    question_started_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    anonymous boolean DEFAULT false NOT NULL,
    CONSTRAINT live_sessions_state_check CHECK ((state = ANY (ARRAY['lobby'::text, 'question'::text, 'reveal'::text, 'ended'::text])))
);

-- Name: meeting_attendance; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.meeting_attendance (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    meeting_id uuid NOT NULL,
    user_id uuid NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    left_at timestamp with time zone
);

-- Name: meeting_messages; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.meeting_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    meeting_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    body text NOT NULL,
    client_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT meeting_messages_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 4000)))
);

-- Name: notifications; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    type text DEFAULT 'info'::text NOT NULL,
    read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    course_id uuid,
    exam_id uuid,
    exercise_id uuid
);

-- Name: paper_exam_marks; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.paper_exam_marks (
    exam_id uuid NOT NULL,
    student_id uuid NOT NULL,
    status text DEFAULT 'present'::text NOT NULL,
    points jsonb DEFAULT '[]'::jsonb NOT NULL,
    total numeric,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT paper_exam_marks_points_check CHECK ((jsonb_typeof(points) = 'array'::text)),
    CONSTRAINT paper_exam_marks_status_check CHECK ((status = ANY (ARRAY['present'::text, 'absent'::text, 'excused'::text, 'makeup'::text]))),
    CONSTRAINT paper_exam_marks_total_check CHECK ((total >= (0)::numeric))
);

-- Name: paper_exams; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.paper_exams (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    room_id uuid NOT NULL,
    column_id uuid,
    exam_job_id uuid,
    title text NOT NULL,
    term text DEFAULT 'S1'::text NOT NULL,
    exam_date date DEFAULT CURRENT_DATE NOT NULL,
    total numeric DEFAULT 20 NOT NULL,
    coef numeric DEFAULT 1 NOT NULL,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    zero_unjustified boolean DEFAULT true NOT NULL,
    report jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT paper_exams_coef_check CHECK ((coef >= (0)::numeric)),
    CONSTRAINT paper_exams_items_check CHECK ((jsonb_typeof(items) = 'array'::text)),
    CONSTRAINT paper_exams_term_check CHECK ((term = ANY (ARRAY['S1'::text, 'S2'::text]))),
    CONSTRAINT paper_exams_title_check CHECK ((length(btrim(title)) > 0)),
    CONSTRAINT paper_exams_total_check CHECK ((total > (0)::numeric))
);

-- Name: parent_links; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.parent_links (
    token text DEFAULT replace(((gen_random_uuid())::text || (gen_random_uuid())::text), '-'::text, ''::text) NOT NULL,
    student_id uuid NOT NULL,
    created_by uuid DEFAULT auth.uid() NOT NULL,
    label text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone,
    revoked_at timestamp with time zone,
    last_viewed_at timestamp with time zone,
    views integer DEFAULT 0 NOT NULL
);

-- Name: parent_messages; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.parent_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token text NOT NULL,
    student_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    parent_name text,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    CONSTRAINT parent_messages_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 2000)))
);

-- Name: password_reset_requests; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.password_reset_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    professor_id uuid NOT NULL,
    room_id uuid,
    status text DEFAULT 'pending'::text NOT NULL,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    resolved_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: payment_receipt_seq; Type: SEQUENCE; Schema: public; Owner: -

CREATE SEQUENCE public.payment_receipt_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- Name: payments; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    subscription_id uuid,
    amount_mad numeric(10,2) NOT NULL,
    paid_at date DEFAULT CURRENT_DATE NOT NULL,
    method text DEFAULT 'transfer'::text NOT NULL,
    reference text,
    receipt_number text,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    refunded_at timestamp with time zone,
    refund_reason text,
    discount_mad numeric(10,2),
    promo_code text,
    CONSTRAINT payments_method_check CHECK ((method = ANY (ARRAY['cash'::text, 'transfer'::text, 'card'::text, 'mobile'::text, 'agency'::text, 'check'::text, 'other'::text])))
);

-- Name: permissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.permissions (
    key text NOT NULL,
    module text NOT NULL,
    label_fr text NOT NULL,
    label_ar text NOT NULL,
    label_en text NOT NULL,
    kind text DEFAULT 'feature'::text NOT NULL,
    is_write boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    CONSTRAINT permissions_kind_check CHECK ((kind = ANY (ARRAY['feature'::text, 'quota'::text, 'admin'::text])))
);

-- Name: plan_modules; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.plan_modules (
    plan_id uuid NOT NULL,
    module text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: plan_permissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.plan_permissions (
    plan_id uuid NOT NULL,
    permission_key text NOT NULL,
    limit_value integer
);

-- Name: plans; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    price_mad numeric(10,2) DEFAULT 0 NOT NULL,
    billing_period text DEFAULT 'year'::text NOT NULL,
    duration_days integer,
    trial_days integer DEFAULT 0 NOT NULL,
    grace_days integer DEFAULT 7 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    is_trial_plan boolean DEFAULT false NOT NULL,
    color text DEFAULT 'indigo'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_public boolean DEFAULT true NOT NULL,
    compare_at_mad numeric(10,2),
    establishment_id uuid,
    CONSTRAINT plans_billing_period_check CHECK ((billing_period = ANY (ARRAY['month'::text, 'quarter'::text, 'semester'::text, 'year'::text, 'school_year'::text, 'custom'::text, 'unlimited'::text])))
);

-- Name: profiles; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    name text NOT NULL,
    email text,
    role text NOT NULL,
    avatar_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    username text,
    temporary_password text,
    room_id uuid,
    CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['professor'::text, 'student'::text, 'director'::text])))
);

-- Name: promo_codes; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.promo_codes (
    code text NOT NULL,
    kind text DEFAULT 'percent'::text NOT NULL,
    value numeric(10,2) NOT NULL,
    plan_id uuid,
    owner_id uuid,
    referral_bonus_days integer,
    max_uses integer,
    used_count integer DEFAULT 0 NOT NULL,
    expires_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    description text,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT promo_codes_code_check CHECK (((code = upper(code)) AND ((length(code) >= 3) AND (length(code) <= 32)))),
    CONSTRAINT promo_codes_kind_check CHECK ((kind = ANY (ARRAY['percent'::text, 'amount'::text, 'days'::text]))),
    CONSTRAINT promo_codes_value_check CHECK ((value > (0)::numeric))
);

-- Name: question_bank; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.question_bank (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    question text NOT NULL,
    question_type text DEFAULT 'multiple_choice'::text NOT NULL,
    points integer DEFAULT 1 NOT NULL,
    options jsonb DEFAULT '[]'::jsonb NOT NULL,
    chapter text,
    level text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    template jsonb,
    times_used integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    source text DEFAULT 'manual'::text NOT NULL,
    source_course_id uuid,
    last_used_at timestamp with time zone,
    CONSTRAINT question_bank_points_check CHECK (((points >= 0) AND (points <= 100))),
    CONSTRAINT question_bank_question_type_check CHECK ((question_type = ANY (ARRAY['multiple_choice'::text, 'true_false'::text, 'short_answer'::text])))
);

-- Name: quiz_answers; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.quiz_answers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    submission_id uuid NOT NULL,
    question_id uuid NOT NULL,
    selected_option_id uuid,
    text_answer text,
    is_correct boolean,
    points_earned numeric(5,2) DEFAULT 0,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    graded_at timestamp with time zone,
    graded_by uuid,
    teacher_comment text
);

-- Name: quiz_options; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.quiz_options (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    question_id uuid NOT NULL,
    option_text text NOT NULL,
    is_correct boolean DEFAULT false NOT NULL,
    option_order integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: quiz_questions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.quiz_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    exam_id uuid NOT NULL,
    question text NOT NULL,
    question_order integer NOT NULL,
    question_type text DEFAULT 'multiple_choice'::text NOT NULL,
    points integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: quiz_submissions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.quiz_submissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    exam_id uuid NOT NULL,
    student_id uuid NOT NULL,
    submitted_at timestamp with time zone DEFAULT now() NOT NULL,
    score numeric(5,2),
    total_points integer,
    is_completed boolean DEFAULT false NOT NULL,
    time_taken_minutes integer,
    anti_cheat_events integer DEFAULT 0 NOT NULL,
    anti_cheat_log jsonb
);

-- Name: renewal_reminders; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.renewal_reminders (
    subscription_id uuid NOT NULL,
    kind text NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT renewal_reminders_kind_check CHECK ((kind = ANY (ARRAY['d7'::text, 'd1'::text, 'grace_end'::text])))
);

-- Name: rooms; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.rooms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    professor_id uuid NOT NULL,
    is_visible boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    archived_at timestamp with time zone,
    student_modules jsonb DEFAULT '{}'::jsonb NOT NULL,
    level text,
    subject text,
    school_name text,
    establishment_id uuid,
    establishment_class_id uuid,
    subject_label text,
    direction_modules jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT rooms_level_check CHECK (((level IS NULL) OR (level = ANY (ARRAY['tc'::text, '1bac'::text, '2bac'::text])))),
    CONSTRAINT rooms_subject_check CHECK (((subject IS NULL) OR (subject = ANY (ARRAY['pc'::text, 'math'::text, 'svt'::text]))))
);

-- Name: COLUMN rooms.student_modules; Type: COMMENT; Schema: public; Owner: -

COMMENT ON COLUMN public.rooms.student_modules IS 'Habilitations des élèves de la classe : {"module": false} = module masqué aux élèves';

-- Name: COLUMN rooms.direction_modules; Type: COMMENT; Schema: public; Owner: -

COMMENT ON COLUMN public.rooms.direction_modules IS 'Modules fermés aux élèves par la direction : {"module": false}. S''ajoute à student_modules (professeur).';

-- Name: student_activities; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    room_id uuid,
    activity_type text NOT NULL,
    activity_data jsonb,
    ip_address text,
    user_agent text,
    session_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: student_appreciations; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_appreciations (
    room_id uuid NOT NULL,
    student_id uuid NOT NULL,
    term text DEFAULT 'S1'::text NOT NULL,
    text text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: student_need_groups; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_need_groups (
    room_id uuid NOT NULL,
    student_id uuid NOT NULL,
    grp text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT student_need_groups_grp_check CHECK ((grp = ANY (ARRAY['consolidate'::text, 'progress'::text, 'mastered'::text])))
);

-- Name: student_notes; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    author_id uuid DEFAULT auth.uid() NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT student_notes_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 4000)))
);

-- Name: student_reminders; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_reminders (
    student_id uuid NOT NULL,
    kind text NOT NULL,
    ref_id uuid NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: student_sessions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    room_id uuid,
    session_start timestamp with time zone DEFAULT now() NOT NULL,
    session_end timestamp with time zone,
    duration_minutes integer,
    ip_address text,
    user_agent text,
    is_active boolean DEFAULT true NOT NULL,
    last_activity timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.student_sessions REPLICA IDENTITY FULL;

-- Name: student_transfers; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.student_transfers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    from_room_id uuid,
    to_room_id uuid NOT NULL,
    transferred_by uuid,
    transferred_at timestamp with time zone DEFAULT now() NOT NULL,
    moved jsonb DEFAULT '{}'::jsonb NOT NULL
);

-- Name: subscription_requests; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.subscription_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    plan_id uuid,
    message text,
    status text DEFAULT 'pending'::text NOT NULL,
    handled_by uuid,
    handled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    amount_mad numeric(10,2),
    pay_method text,
    pay_reference text,
    paid_on date,
    receipt_path text,
    reject_reason text,
    subscription_id uuid,
    payment_id uuid,
    promo_code text,
    discount_mad numeric(10,2),
    CONSTRAINT subscription_requests_pay_method_check CHECK (((pay_method IS NULL) OR (pay_method = ANY (ARRAY['cash'::text, 'transfer'::text, 'card'::text, 'mobile'::text, 'agency'::text, 'check'::text, 'other'::text])))),
    CONSTRAINT subscription_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'done'::text, 'rejected'::text, 'canceled'::text])))
);

-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    kind text DEFAULT 'paid'::text NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone,
    grace_days integer DEFAULT 7 NOT NULL,
    canceled_at timestamp with time zone,
    price_mad numeric(10,2),
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT subscriptions_kind_check CHECK ((kind = ANY (ARRAY['trial'::text, 'paid'::text, 'free'::text])))
);

-- Name: support_macros; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.support_macros (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT support_macros_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 5000))),
    CONSTRAINT support_macros_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80)))
);

-- Name: support_messages; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.support_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ticket_id uuid NOT NULL,
    author_id uuid DEFAULT auth.uid() NOT NULL,
    is_staff boolean DEFAULT false NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    internal boolean DEFAULT false NOT NULL,
    attachments jsonb DEFAULT '[]'::jsonb NOT NULL,
    location jsonb,
    CONSTRAINT support_messages_body_check CHECK (((char_length(body) <= 5000) AND ((char_length(body) > 0) OR (jsonb_array_length(attachments) > 0) OR (location IS NOT NULL))))
);

-- Name: support_tickets_number_seq; Type: SEQUENCE; Schema: public; Owner: -

ALTER TABLE public.support_tickets ALTER COLUMN number ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.support_tickets_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Name: teacher_accounts; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.teacher_accounts (
    user_id uuid NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    must_change_password boolean DEFAULT false NOT NULL,
    phone text,
    school text,
    city text,
    subject text,
    notes text,
    suspended_reason text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT teacher_accounts_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text, 'deleted'::text])))
);

-- Name: teacher_chapter_order; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.teacher_chapter_order (
    user_id uuid NOT NULL,
    level text NOT NULL,
    subject text NOT NULL,
    chapter_ids text[] DEFAULT '{}'::text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: teacher_notes; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.teacher_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    body text NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: teacher_permission_overrides; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.teacher_permission_overrides (
    teacher_id uuid NOT NULL,
    permission_key text NOT NULL,
    effect text NOT NULL,
    limit_value integer,
    expires_at timestamp with time zone,
    reason text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    source text DEFAULT 'admin'::text NOT NULL,
    CONSTRAINT teacher_permission_overrides_effect_check CHECK ((effect = ANY (ARRAY['allow'::text, 'deny'::text]))),
    CONSTRAINT teacher_permission_overrides_source_check CHECK ((source = ANY (ARRAY['admin'::text, 'direction'::text])))
);

-- Name: user_prefs; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.user_prefs (
    user_id uuid NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

-- Name: user_roles; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role text NOT NULL,
    admin_permissions text[],
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid,
    CONSTRAINT user_roles_role_check CHECK ((role = ANY (ARRAY['super_admin'::text, 'admin'::text])))
);

-- Name: app_settings_history id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.app_settings_history ALTER COLUMN id SET DEFAULT nextval('public.app_settings_history_id_seq'::regclass);

-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);

-- Name: establishment_log id; Type: DEFAULT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_log ALTER COLUMN id SET DEFAULT nextval('public.establishment_log_id_seq'::regclass);

-- Data for Name: app_settings; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.app_settings VALUES
	(1, '{}', '2026-12-28 16:22:39.692354+00', NULL);

-- Data for Name: applied_migrations; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.applied_migrations VALUES
	('20261107090000_teacher_student_tools', '2026-12-28 16:22:40.115573+00'),
	('20261106090000_admin_tools', '2026-12-28 16:22:40.115573+00'),
	('20261105090000_security_hardening', '2026-12-28 16:22:40.115573+00'),
	('20261109090000_new_features_permissions', '2026-12-28 16:22:40.211372+00'),
	('20261110090000_lab3d', '2026-12-28 16:22:40.249835+00'),
	('20261111090000_lab3d_library', '2026-12-28 16:22:40.281224+00'),
	('20261112090000_copy_course_exercise', '2026-12-28 16:22:40.306701+00'),
	('20261112100000_copy_fix_dates', '2026-12-28 16:22:40.332142+00'),
	('20261114090000_student_teacher_chat', '2026-12-28 16:22:40.357152+00'),
	('20261115090000_chat_video_classes', '2026-12-28 16:22:40.406024+00'),
	('20261116090000_class_meetings', '2026-12-28 16:22:40.432604+00'),
	('20261116100000_class_meetings_perf', '2026-12-28 16:22:40.47055+00'),
	('20261229090000_etablissements', '2026-12-28 16:22:40.96961+00'),
	('20261229091000_etablissements_fonctions', '2026-12-28 16:22:41.019724+00'),
	('20261229092000_etablissements_installations', '2026-12-28 16:22:41.066304+00');
