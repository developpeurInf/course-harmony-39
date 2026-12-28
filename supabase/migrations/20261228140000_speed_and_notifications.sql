-- 1. La carte « Aujourd'hui » des professeurs échouait à chaque ouverture du tableau de bord : elle lisait
--    exams.available_until, une colonne absente de la base. La date limite d'un quiz est enregistrée dans
--    sa description : on la lit avec quiz_available_until(), comme à l'envoi d'un quiz.
create or replace function public.teacher_today_core()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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

-- 2. Ordre des chapitres : l'identifiant de l'utilisateur est lu une fois par requête, pas une fois par ligne.
alter policy "chapter order: own rows" on public.teacher_chapter_order
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 3. Notifications : quand un utilisateur efface ses notifications, l'application les supprime, mais la base
--    refusait en silence (aucune règle DELETE) et la table grossissait sans fin.
--    Chacun ne peut supprimer que les siennes.
drop policy if exists "Users can delete their own notifications" on public.notifications;
create policy "Users can delete their own notifications" on public.notifications
  for delete to authenticated
  using ((select auth.uid()) = user_id);
