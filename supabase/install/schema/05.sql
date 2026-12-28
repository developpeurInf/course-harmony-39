set local check_function_bodies = off;
set local client_min_messages = warning;
set local row_security = off;
set local search_path = '';
-- Name: lab3d_scenes lab3d_scenes_professor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lab3d_scenes
    ADD CONSTRAINT lab3d_scenes_professor_id_fkey FOREIGN KEY (professor_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: lab3d_scenes lab3d_scenes_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lab3d_scenes
    ADD CONSTRAINT lab3d_scenes_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE SET NULL;

-- Name: lesson_log lesson_log_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_log
    ADD CONSTRAINT lesson_log_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE SET NULL;

-- Name: lesson_log lesson_log_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_log
    ADD CONSTRAINT lesson_log_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL;

-- Name: lesson_log lesson_log_lesson_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_log
    ADD CONSTRAINT lesson_log_lesson_plan_id_fkey FOREIGN KEY (lesson_plan_id) REFERENCES public.lesson_plans(id) ON DELETE SET NULL;

-- Name: lesson_log lesson_log_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_log
    ADD CONSTRAINT lesson_log_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: lesson_plans lesson_plans_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_plans
    ADD CONSTRAINT lesson_plans_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: library_items library_items_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.library_items
    ADD CONSTRAINT library_items_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: live_answers live_answers_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_answers
    ADD CONSTRAINT live_answers_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.quiz_questions(id) ON DELETE CASCADE;

-- Name: live_answers live_answers_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_answers
    ADD CONSTRAINT live_answers_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.live_sessions(id) ON DELETE CASCADE;

-- Name: live_answers live_answers_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_answers
    ADD CONSTRAINT live_answers_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: live_sessions live_sessions_exam_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_sessions
    ADD CONSTRAINT live_sessions_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES public.exams(id) ON DELETE CASCADE;

-- Name: live_sessions live_sessions_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_sessions
    ADD CONSTRAINT live_sessions_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: meeting_attendance meeting_attendance_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meeting_attendance
    ADD CONSTRAINT meeting_attendance_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(id) ON DELETE CASCADE;

-- Name: meeting_attendance meeting_attendance_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meeting_attendance
    ADD CONSTRAINT meeting_attendance_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: meeting_messages meeting_messages_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meeting_messages
    ADD CONSTRAINT meeting_messages_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(id) ON DELETE CASCADE;

-- Name: meeting_messages meeting_messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meeting_messages
    ADD CONSTRAINT meeting_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: meetings meetings_host_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_host_id_fkey FOREIGN KEY (host_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: meetings meetings_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: paper_exam_marks paper_exam_marks_exam_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exam_marks
    ADD CONSTRAINT paper_exam_marks_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES public.paper_exams(id) ON DELETE CASCADE;

-- Name: paper_exam_marks paper_exam_marks_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exam_marks
    ADD CONSTRAINT paper_exam_marks_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: paper_exams paper_exams_column_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exams
    ADD CONSTRAINT paper_exams_column_id_fkey FOREIGN KEY (column_id) REFERENCES public.gradebook_columns(id) ON DELETE SET NULL;

-- Name: paper_exams paper_exams_exam_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exams
    ADD CONSTRAINT paper_exams_exam_job_id_fkey FOREIGN KEY (exam_job_id) REFERENCES public.ai_exam_jobs(id) ON DELETE SET NULL;

-- Name: paper_exams paper_exams_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exams
    ADD CONSTRAINT paper_exams_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: parent_links parent_links_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.parent_links
    ADD CONSTRAINT parent_links_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: parent_messages parent_messages_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.parent_messages
    ADD CONSTRAINT parent_messages_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: parent_messages parent_messages_token_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.parent_messages
    ADD CONSTRAINT parent_messages_token_fkey FOREIGN KEY (token) REFERENCES public.parent_links(token) ON DELETE CASCADE;

-- Name: payments payments_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id) ON DELETE SET NULL;

-- Name: payments payments_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: plan_modules plan_modules_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plan_modules
    ADD CONSTRAINT plan_modules_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE CASCADE;

-- Name: plan_permissions plan_permissions_permission_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plan_permissions
    ADD CONSTRAINT plan_permissions_permission_key_fkey FOREIGN KEY (permission_key) REFERENCES public.permissions(key) ON UPDATE CASCADE ON DELETE CASCADE;

-- Name: plan_permissions plan_permissions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plan_permissions
    ADD CONSTRAINT plan_permissions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE CASCADE;

-- Name: plans plans_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT plans_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: profiles profiles_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);

-- Name: promo_codes promo_codes_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.promo_codes
    ADD CONSTRAINT promo_codes_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: promo_codes promo_codes_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.promo_codes
    ADD CONSTRAINT promo_codes_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE CASCADE;

-- Name: question_bank question_bank_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_bank
    ADD CONSTRAINT question_bank_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: question_bank question_bank_source_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_bank
    ADD CONSTRAINT question_bank_source_course_id_fkey FOREIGN KEY (source_course_id) REFERENCES public.courses(id) ON DELETE SET NULL;

-- Name: quiz_answers quiz_answers_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_answers
    ADD CONSTRAINT quiz_answers_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.quiz_questions(id) ON DELETE CASCADE;

-- Name: quiz_answers quiz_answers_submission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_answers
    ADD CONSTRAINT quiz_answers_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES public.quiz_submissions(id) ON DELETE CASCADE;

-- Name: quiz_options quiz_options_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_options
    ADD CONSTRAINT quiz_options_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.quiz_questions(id) ON DELETE CASCADE;

-- Name: quiz_questions quiz_questions_exam_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_questions
    ADD CONSTRAINT quiz_questions_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES public.exams(id) ON DELETE CASCADE;

-- Name: quiz_submissions quiz_submissions_exam_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_submissions
    ADD CONSTRAINT quiz_submissions_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES public.exams(id) ON DELETE CASCADE;

-- Name: renewal_reminders renewal_reminders_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.renewal_reminders
    ADD CONSTRAINT renewal_reminders_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id) ON DELETE CASCADE;

-- Name: rooms rooms_establishment_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_establishment_class_id_fkey FOREIGN KEY (establishment_class_id) REFERENCES public.establishment_classes(id) ON DELETE SET NULL;

-- Name: rooms rooms_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE SET NULL;

-- Name: rooms rooms_professor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_professor_id_fkey FOREIGN KEY (professor_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_appreciations student_appreciations_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_appreciations
    ADD CONSTRAINT student_appreciations_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: student_appreciations student_appreciations_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_appreciations
    ADD CONSTRAINT student_appreciations_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_need_groups student_need_groups_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_need_groups
    ADD CONSTRAINT student_need_groups_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: student_need_groups student_need_groups_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_need_groups
    ADD CONSTRAINT student_need_groups_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_notes student_notes_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_notes
    ADD CONSTRAINT student_notes_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_notes student_notes_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_notes
    ADD CONSTRAINT student_notes_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_reminders student_reminders_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_reminders
    ADD CONSTRAINT student_reminders_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_transfers student_transfers_from_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_from_room_id_fkey FOREIGN KEY (from_room_id) REFERENCES public.rooms(id) ON DELETE SET NULL;

-- Name: student_transfers student_transfers_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: student_transfers student_transfers_to_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_to_room_id_fkey FOREIGN KEY (to_room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: subscription_requests subscription_requests_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscription_requests
    ADD CONSTRAINT subscription_requests_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE SET NULL;

-- Name: subscription_requests subscription_requests_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscription_requests
    ADD CONSTRAINT subscription_requests_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE SET NULL;

-- Name: subscription_requests subscription_requests_subscription_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscription_requests
    ADD CONSTRAINT subscription_requests_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id) ON DELETE SET NULL;

-- Name: subscription_requests subscription_requests_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscription_requests
    ADD CONSTRAINT subscription_requests_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: subscriptions subscriptions_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id);

-- Name: subscriptions subscriptions_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: support_messages support_messages_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.support_tickets(id) ON DELETE CASCADE;

-- Name: support_tickets support_tickets_assigned_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Name: support_tickets support_tickets_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: teacher_accounts teacher_accounts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_accounts
    ADD CONSTRAINT teacher_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: teacher_chapter_order teacher_chapter_order_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_chapter_order
    ADD CONSTRAINT teacher_chapter_order_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: teacher_notes teacher_notes_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_notes
    ADD CONSTRAINT teacher_notes_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: teacher_permission_overrides teacher_permission_overrides_permission_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_permission_overrides
    ADD CONSTRAINT teacher_permission_overrides_permission_key_fkey FOREIGN KEY (permission_key) REFERENCES public.permissions(key) ON UPDATE CASCADE ON DELETE CASCADE;

-- Name: teacher_permission_overrides teacher_permission_overrides_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_permission_overrides
    ADD CONSTRAINT teacher_permission_overrides_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: user_prefs user_prefs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.user_prefs
    ADD CONSTRAINT user_prefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: ai_usage AI usage readable by owner; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "AI usage readable by owner" ON public.ai_usage FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid))));

-- Name: student_appreciations Appreciations managed by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Appreciations managed by room professor" ON public.student_appreciations TO authenticated USING (public.owns_room(room_id)) WITH CHECK (public.owns_room(room_id));

-- Name: attendance Attendance managed by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Attendance managed by room professor" ON public.attendance TO authenticated USING (public.owns_room(room_id)) WITH CHECK (public.owns_room(room_id));

-- Name: attendance Attendance readable; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Attendance readable" ON public.attendance FOR SELECT TO authenticated USING (((student_id = ( SELECT auth.uid() AS uid)) OR public.owns_room(room_id)));

-- Name: library_items Bibliothèque lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Bibliothèque lecture" ON public.library_items FOR SELECT TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.has_admin_permission('admin.library.manage'::text) OR ((status = 'approved'::text) AND public.is_professor(( SELECT auth.uid() AS uid)))));

-- Name: library_items Bibliothèque retrait; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Bibliothèque retrait" ON public.library_items FOR DELETE TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.has_admin_permission('admin.library.manage'::text)));

-- Name: courses Courses are viewable by everyone; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Courses are viewable by everyone" ON public.courses FOR SELECT USING (true);

-- Name: enrollments Enrollments are viewable by everyone; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Enrollments are viewable by everyone" ON public.enrollments FOR SELECT USING (true);

-- Name: exams Exams are viewable by everyone; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Exams are viewable by everyone" ON public.exams FOR SELECT USING (true);

-- Name: exercise_materials Exercise materials readable; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Exercise materials readable" ON public.exercise_materials FOR SELECT TO authenticated USING ((( SELECT public.is_admin() AS is_admin) OR public.can_access_exercise(exercise_id, false)));

-- Name: exercise_submissions Exercise submissions readable; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Exercise submissions readable" ON public.exercise_submissions FOR SELECT TO authenticated USING (((student_id = ( SELECT auth.uid() AS uid)) OR ( SELECT public.is_admin() AS is_admin) OR public.can_access_exercise(exercise_id, true)));

-- Name: exercises Exercises are viewable by everyone; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Exercises are viewable by everyone" ON public.exercises FOR SELECT USING (true);

-- Name: gradebook_columns Gradebook columns by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Gradebook columns by room professor" ON public.gradebook_columns TO authenticated USING (public.owns_room(room_id)) WITH CHECK (public.owns_room(room_id));

-- Name: gradebook_marks Gradebook marks by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Gradebook marks by room professor" ON public.gradebook_marks TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.gradebook_columns c
  WHERE ((c.id = gradebook_marks.column_id) AND public.owns_room(c.room_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.gradebook_columns c
  WHERE ((c.id = gradebook_marks.column_id) AND public.owns_room(c.room_id)))));

-- Name: lab3d_scenes Labo 3D : le professeur gère ses scènes; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Labo 3D : le professeur gère ses scènes" ON public.lab3d_scenes TO authenticated USING ((professor_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((professor_id = ( SELECT auth.uid() AS uid)) AND public.has_permission('lab3d.use'::text) AND ((room_id IS NULL) OR public.owns_room(room_id))));

-- Name: lab3d_scenes Labo 3D : lecture administration; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Labo 3D : lecture administration" ON public.lab3d_scenes FOR SELECT TO authenticated USING (public.is_admin(( SELECT auth.uid() AS uid)));

-- Name: lab3d_scenes Labo 3D : les élèves voient les scènes de leur classe; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Labo 3D : les élèves voient les scènes de leur classe" ON public.lab3d_scenes FOR SELECT TO authenticated USING ((is_visible AND (room_id IS NOT NULL) AND public.in_room(room_id) AND public.has_permission('lab3d.use'::text, professor_id)));

-- Name: lesson_log Lesson log managed by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Lesson log managed by room professor" ON public.lesson_log TO authenticated USING (public.owns_room(room_id)) WITH CHECK (public.owns_room(room_id));

-- Name: lesson_log Lesson log readable; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Lesson log readable" ON public.lesson_log FOR SELECT TO authenticated USING ((public.owns_room(room_id) OR public.in_room(room_id)));

-- Name: lesson_plans Lesson plans owner; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Lesson plans owner" ON public.lesson_plans TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid)))) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) AND public.is_professor(( SELECT auth.uid() AS uid))));

-- Name: parent_links Liens parents du professeur; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Liens parents du professeur" ON public.parent_links TO authenticated USING (((created_by = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid)))) WITH CHECK (((created_by = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid))));

-- Name: live_answers Live answers readable; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Live answers readable" ON public.live_answers FOR SELECT TO authenticated USING (((student_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.live_sessions s
  WHERE ((s.id = live_answers.session_id) AND public.owns_room(s.room_id))))));

-- Name: live_sessions Live sessions managed by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Live sessions managed by room professor" ON public.live_sessions TO authenticated USING (public.owns_room(room_id)) WITH CHECK ((public.owns_room(room_id) AND (EXISTS ( SELECT 1
   FROM (public.exams e
     JOIN public.courses c ON ((c.id = e.course_id)))
  WHERE ((e.id = live_sessions.exam_id) AND (c.room_id = live_sessions.room_id))))));

-- Name: live_sessions Live sessions readable; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Live sessions readable" ON public.live_sessions FOR SELECT TO authenticated USING ((public.owns_room(room_id) OR public.in_room(room_id)));

-- Name: parent_messages Messages des parents; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Messages des parents" ON public.parent_messages TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid)))) WITH CHECK (((teacher_id = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid))));

-- Name: support_messages Messages envoi; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Messages envoi" ON public.support_messages FOR INSERT TO authenticated WITH CHECK (((author_id = ( SELECT auth.uid() AS uid)) AND (public.has_admin_permission('admin.support.manage'::text) OR ((NOT internal) AND (EXISTS ( SELECT 1
   FROM public.support_tickets t
  WHERE ((t.id = support_messages.ticket_id) AND (t.author_id = ( SELECT auth.uid() AS uid)))))))));

-- Name: support_messages Messages lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Messages lecture" ON public.support_messages FOR SELECT TO authenticated USING ((public.has_admin_permission('admin.support.manage'::text) OR ((NOT internal) AND (EXISTS ( SELECT 1
   FROM public.support_tickets t
  WHERE ((t.id = support_messages.ticket_id) AND (t.author_id = ( SELECT auth.uid() AS uid))))))));

-- Name: applied_migrations Migrations lisibles par l'administration; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Migrations lisibles par l'administration" ON public.applied_migrations FOR SELECT TO authenticated USING (public.is_admin(( SELECT auth.uid() AS uid)));

-- Name: student_need_groups Need groups managed by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Need groups managed by room professor" ON public.student_need_groups TO authenticated USING (public.owns_room(room_id)) WITH CHECK (public.owns_room(room_id));

-- Name: student_notes Notes privées du professeur; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Notes privées du professeur" ON public.student_notes TO authenticated USING ((author_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((author_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = student_notes.student_id) AND public.owns_room(p.room_id))))));

-- Name: paper_exam_marks Paper exam marks by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Paper exam marks by room professor" ON public.paper_exam_marks TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.paper_exams e
  WHERE ((e.id = paper_exam_marks.exam_id) AND public.owns_room(e.room_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.paper_exams e
  WHERE ((e.id = paper_exam_marks.exam_id) AND public.owns_room(e.room_id)))));

-- Name: paper_exams Paper exams by room professor; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Paper exams by room professor" ON public.paper_exams TO authenticated USING (public.owns_room(room_id)) WITH CHECK (public.owns_room(room_id));

-- Name: user_prefs Prefs perso; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Prefs perso" ON public.user_prefs TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: notifications Professors can create notifications for their students; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can create notifications for their students" ON public.notifications FOR INSERT WITH CHECK (((( SELECT auth.uid() AS uid) IN ( SELECT courses.professor_id
   FROM public.courses
  WHERE (courses.id = notifications.course_id))) OR (( SELECT auth.uid() AS uid) IN ( SELECT courses.professor_id
   FROM (public.courses
     JOIN public.exams ON ((courses.id = exams.course_id)))
  WHERE (exams.id = notifications.exam_id))) OR (( SELECT auth.uid() AS uid) IN ( SELECT courses.professor_id
   FROM (public.courses
     JOIN public.exercises ON ((courses.id = exercises.course_id)))
  WHERE (exercises.id = notifications.exercise_id)))));

-- Name: course_materials Professors can manage course materials; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage course materials" ON public.course_materials USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'professor'::text))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'professor'::text)))));

-- Name: enrollments Professors can manage enrollments in their rooms; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage enrollments in their rooms" ON public.enrollments USING ((( SELECT auth.uid() AS uid) IN ( SELECT rooms.professor_id
   FROM public.rooms
  WHERE (rooms.id = enrollments.room_id))));

-- Name: exams Professors can manage exams for their courses; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage exams for their courses" ON public.exams USING ((( SELECT auth.uid() AS uid) IN ( SELECT courses.professor_id
   FROM public.courses
  WHERE (courses.id = exams.course_id))));

-- Name: exercises Professors can manage exercises for their courses; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage exercises for their courses" ON public.exercises USING ((( SELECT auth.uid() AS uid) IN ( SELECT courses.professor_id
   FROM public.courses
  WHERE (courses.id = exercises.course_id))));

-- Name: quiz_options Professors can manage quiz options for their questions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage quiz options for their questions" ON public.quiz_options USING ((( SELECT auth.uid() AS uid) IN ( SELECT c.professor_id
   FROM ((public.courses c
     JOIN public.exams e ON ((c.id = e.course_id)))
     JOIN public.quiz_questions qq ON ((e.id = qq.exam_id)))
  WHERE (qq.id = quiz_options.question_id))));

-- Name: quiz_questions Professors can manage quiz questions for their exams; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage quiz questions for their exams" ON public.quiz_questions USING ((( SELECT auth.uid() AS uid) IN ( SELECT c.professor_id
   FROM (public.courses c
     JOIN public.exams e ON ((c.id = e.course_id)))
  WHERE (e.id = quiz_questions.exam_id))));

-- Name: courses Professors can manage their own courses; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage their own courses" ON public.courses USING ((( SELECT auth.uid() AS uid) = professor_id));

-- Name: rooms Professors can manage their own rooms; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can manage their own rooms" ON public.rooms USING ((( SELECT auth.uid() AS uid) = professor_id));

-- Name: password_reset_requests Professors can update password reset requests for their student; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can update password reset requests for their student" ON public.password_reset_requests FOR UPDATE USING (((( SELECT auth.uid() AS uid) = professor_id) OR (( SELECT auth.uid() AS uid) IN ( SELECT rooms.professor_id
   FROM public.rooms
  WHERE (rooms.id = password_reset_requests.room_id)))));

-- Name: student_activities Professors can view activities for their room students; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can view activities for their room students" ON public.student_activities FOR SELECT USING ((( SELECT auth.uid() AS uid) IN ( SELECT r.professor_id
   FROM public.rooms r
  WHERE (r.id = student_activities.room_id))));

-- Name: password_reset_requests Professors can view password reset requests for their students; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can view password reset requests for their students" ON public.password_reset_requests FOR SELECT USING (((( SELECT auth.uid() AS uid) = professor_id) OR (( SELECT auth.uid() AS uid) IN ( SELECT rooms.professor_id
   FROM public.rooms
  WHERE (rooms.id = password_reset_requests.room_id)))));

-- Name: quiz_answers Professors can view quiz answers for their exams; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can view quiz answers for their exams" ON public.quiz_answers FOR SELECT USING ((( SELECT auth.uid() AS uid) IN ( SELECT c.professor_id
   FROM ((public.courses c
     JOIN public.exams e ON ((c.id = e.course_id)))
     JOIN public.quiz_submissions qs ON ((e.id = qs.exam_id)))
  WHERE (qs.id = quiz_answers.submission_id))));

-- Name: quiz_submissions Professors can view quiz submissions for their exams; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can view quiz submissions for their exams" ON public.quiz_submissions FOR SELECT USING ((( SELECT auth.uid() AS uid) IN ( SELECT c.professor_id
   FROM (public.courses c
     JOIN public.exams e ON ((c.id = e.course_id)))
  WHERE (e.id = quiz_submissions.exam_id))));

-- Name: student_sessions Professors can view sessions for their room students; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors can view sessions for their room students" ON public.student_sessions FOR SELECT USING ((( SELECT auth.uid() AS uid) IN ( SELECT r.professor_id
   FROM public.rooms r
  WHERE (r.id = student_sessions.room_id))));

-- Name: exercise_materials Professors delete exercise materials; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors delete exercise materials" ON public.exercise_materials FOR DELETE TO authenticated USING (public.can_access_exercise(exercise_id, true));

-- Name: exercise_materials Professors insert exercise materials; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors insert exercise materials" ON public.exercise_materials FOR INSERT TO authenticated WITH CHECK ((public.can_access_exercise(exercise_id, true) AND ((uploaded_by IS NULL) OR (uploaded_by = ( SELECT auth.uid() AS uid)))));

-- Name: exercise_materials Professors update exercise materials; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Professors update exercise materials" ON public.exercise_materials FOR UPDATE TO authenticated USING (public.can_access_exercise(exercise_id, true)) WITH CHECK (public.can_access_exercise(exercise_id, true));

-- Name: course_progress Progression lue par le professeur; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Progression lue par le professeur" ON public.course_progress FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.courses c
  WHERE ((c.id = course_progress.course_id) AND ((c.professor_id = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid)))))));

-- Name: course_progress Progression perso; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Progression perso" ON public.course_progress TO authenticated USING ((student_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((student_id = ( SELECT auth.uid() AS uid)));

-- Name: question_bank Question bank owner; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Question bank owner" ON public.question_bank TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin(( SELECT auth.uid() AS uid)))) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) AND public.is_professor(( SELECT auth.uid() AS uid))));

-- Name: quiz_options Quiz options readable by course professor or admin; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Quiz options readable by course professor or admin" ON public.quiz_options FOR SELECT TO authenticated USING ((( SELECT public.is_admin() AS is_admin) OR (EXISTS ( SELECT 1
   FROM ((public.quiz_questions q
     JOIN public.exams e ON ((e.id = q.exam_id)))
     JOIN public.courses c ON ((c.id = e.course_id)))
  WHERE ((q.id = quiz_options.question_id) AND (c.professor_id = ( SELECT auth.uid() AS uid)))))));

-- Name: quiz_questions Quiz questions viewable by everyone; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Quiz questions viewable by everyone" ON public.quiz_questions FOR SELECT USING (true);

-- Name: rooms Rooms are viewable by everyone; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Rooms are viewable by everyone" ON public.rooms FOR SELECT USING (true);

-- Name: app_settings Réglages lisibles par tous; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Réglages lisibles par tous" ON public.app_settings FOR SELECT TO anon, authenticated USING (true);

-- Name: app_settings Réglages modifiables par l'administration; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Réglages modifiables par l'administration" ON public.app_settings TO authenticated USING (( SELECT public.has_admin_permission('admin.settings.manage'::text) AS has_admin_permission)) WITH CHECK ((( SELECT public.has_admin_permission('admin.settings.manage'::text) AS has_admin_permission) AND (id = 1)));

-- Name: support_macros Réponses types gestion; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Réponses types gestion" ON public.support_macros TO authenticated USING (public.has_admin_permission('admin.support.macros'::text)) WITH CHECK (public.has_admin_permission('admin.support.macros'::text));

-- Name: support_macros Réponses types lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Réponses types lecture" ON public.support_macros FOR SELECT TO authenticated USING (public.has_admin_permission('admin.support.manage'::text));

-- Name: password_reset_requests Students can create their own password reset requests; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can create their own password reset requests" ON public.password_reset_requests FOR INSERT WITH CHECK ((( SELECT auth.uid() AS uid) = student_id));

-- Name: student_sessions Students can manage their own sessions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can manage their own sessions" ON public.student_sessions TO authenticated USING ((( SELECT auth.uid() AS uid) = student_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = student_id));

-- Name: course_materials Students can view course materials; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can view course materials" ON public.course_materials FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.role = 'student'::text)))));

-- Name: student_activities Students can view their own activities; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can view their own activities" ON public.student_activities FOR SELECT USING ((( SELECT auth.uid() AS uid) = student_id));

-- Name: enrollments Students can view their own enrollments; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can view their own enrollments" ON public.enrollments FOR SELECT USING ((( SELECT auth.uid() AS uid) = student_id));

-- Name: password_reset_requests Students can view their own password reset requests; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can view their own password reset requests" ON public.password_reset_requests FOR SELECT USING ((( SELECT auth.uid() AS uid) = student_id));

-- Name: quiz_answers Students can view their own quiz answers; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can view their own quiz answers" ON public.quiz_answers FOR SELECT USING ((( SELECT auth.uid() AS uid) IN ( SELECT qs.student_id
   FROM public.quiz_submissions qs
  WHERE (qs.id = quiz_answers.submission_id))));

-- Name: quiz_submissions Students can view their own quiz submissions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Students can view their own quiz submissions" ON public.quiz_submissions FOR SELECT USING ((( SELECT auth.uid() AS uid) = student_id));

-- Name: student_activities System can insert activities; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "System can insert activities" ON public.student_activities FOR INSERT TO authenticated WITH CHECK (true);

-- Name: student_sessions System can manage sessions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "System can manage sessions" ON public.student_sessions TO authenticated USING (true) WITH CHECK (true);

-- Name: support_tickets Tickets création; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Tickets création" ON public.support_tickets FOR INSERT TO authenticated WITH CHECK (((author_id = ( SELECT auth.uid() AS uid)) AND (status = 'open'::text) AND ((NOT public.is_professor(( SELECT auth.uid() AS uid))) OR public.has_permission('support.tickets'::text))));

-- Name: support_tickets Tickets lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Tickets lecture" ON public.support_tickets FOR SELECT TO authenticated USING (((author_id = ( SELECT auth.uid() AS uid)) OR public.has_admin_permission('admin.support.manage'::text)));

-- Name: support_tickets Tickets statut; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Tickets statut" ON public.support_tickets FOR UPDATE TO authenticated USING (((author_id = ( SELECT auth.uid() AS uid)) OR public.has_admin_permission('admin.support.manage'::text))) WITH CHECK (((author_id = ( SELECT auth.uid() AS uid)) OR public.has_admin_permission('admin.support.manage'::text)));

-- Name: student_transfers Transferts lisibles par le professeur; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Transferts lisibles par le professeur" ON public.student_transfers FOR SELECT TO authenticated USING (((student_id = ( SELECT auth.uid() AS uid)) OR ((from_room_id IS NOT NULL) AND public.owns_room(from_room_id)) OR public.owns_room(to_room_id)));

-- Name: notifications Users can delete their own notifications; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can delete their own notifications" ON public.notifications FOR DELETE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));

-- Name: profiles Users can insert their own profile; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK ((( SELECT auth.uid() AS uid) = id));

-- Name: notifications Users can update their own notifications; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can update their own notifications" ON public.notifications FOR UPDATE USING ((( SELECT auth.uid() AS uid) = user_id));

-- Name: profiles Users can update their own profile; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING ((( SELECT auth.uid() AS uid) = id));

-- Name: notifications Users can view their own notifications; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can view their own notifications" ON public.notifications FOR SELECT USING ((( SELECT auth.uid() AS uid) = user_id));

-- Name: establishment_announcements admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishment_announcements FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: establishment_classes admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishment_classes FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: establishment_log admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishment_log FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: establishment_members admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishment_members FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: establishment_students admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishment_students FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: establishment_timetable admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishment_timetable FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: establishments admin etablissements lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin etablissements lecture" ON public.establishments FOR SELECT TO authenticated USING (( SELECT public.has_admin_permission('admin.establishments.manage'::text) AS has_admin_permission));

-- Name: profiles admin lecture profils; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin lecture profils" ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());

-- Name: profiles admin modification profils; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "admin modification profils" ON public.profiles FOR UPDATE TO authenticated USING (public.has_admin_permission('admin.teachers.manage'::text)) WITH CHECK (public.has_admin_permission('admin.teachers.manage'::text));

-- Name: ai_exam_jobs; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.ai_exam_jobs ENABLE ROW LEVEL SECURITY;

-- Name: ai_exam_jobs ai_exam_jobs_delete_own; Type: POLICY; Schema: public; Owner: -

CREATE POLICY ai_exam_jobs_delete_own ON public.ai_exam_jobs FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: ai_exam_jobs ai_exam_jobs_select_own; Type: POLICY; Schema: public; Owner: -

CREATE POLICY ai_exam_jobs_select_own ON public.ai_exam_jobs FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: ai_exam_jobs ai_exam_jobs_update_own; Type: POLICY; Schema: public; Owner: -

CREATE POLICY ai_exam_jobs_update_own ON public.ai_exam_jobs FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: ai_jobs; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.ai_jobs ENABLE ROW LEVEL SECURITY;

-- Name: ai_jobs ai_jobs_delete_own; Type: POLICY; Schema: public; Owner: -

CREATE POLICY ai_jobs_delete_own ON public.ai_jobs FOR DELETE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: ai_jobs ai_jobs_select_own; Type: POLICY; Schema: public; Owner: -

CREATE POLICY ai_jobs_select_own ON public.ai_jobs FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: ai_jobs ai_jobs_update_own; Type: POLICY; Schema: public; Owner: -

CREATE POLICY ai_jobs_update_own ON public.ai_jobs FOR UPDATE TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: ai_usage; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

-- Name: announcements annonces gestion; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "annonces gestion" ON public.announcements TO authenticated USING (public.has_admin_permission('admin.settings.manage'::text)) WITH CHECK (public.has_admin_permission('admin.settings.manage'::text));

-- Name: announcements annonces lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "annonces lecture" ON public.announcements FOR SELECT TO authenticated USING ((public.announcement_visible(announcements.*) OR public.has_admin_permission('admin.settings.manage'::text)));

-- Name: announcement_dismissals annonces masquees; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "annonces masquees" ON public.announcement_dismissals TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: announcement_dismissals; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.announcement_dismissals ENABLE ROW LEVEL SECURITY;

-- Name: announcements; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Name: app_settings; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Name: app_settings_history; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.app_settings_history ENABLE ROW LEVEL SECURITY;

-- Name: applied_migrations; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.applied_migrations ENABLE ROW LEVEL SECURITY;

-- Name: attendance; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Name: teacher_chapter_order chapter order: own rows; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chapter order: own rows" ON public.teacher_chapter_order USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));

-- Name: chat_calls chat appels lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat appels lecture" ON public.chat_calls FOR SELECT TO authenticated USING (((caller_id = ( SELECT auth.uid() AS uid)) OR (callee_id = ( SELECT auth.uid() AS uid))));

-- Name: chat_conversations chat discussions lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat discussions lecture" ON public.chat_conversations FOR SELECT TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) OR (student_id = ( SELECT auth.uid() AS uid))));

-- Name: chat_messages chat messages envoi; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat messages envoi" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (((sender_id = ( SELECT auth.uid() AS uid)) AND (kind <> 'call'::text) AND (meta IS NULL) AND (deleted_at IS NULL) AND (edited_at IS NULL) AND public.chat_can_send(conversation_id)));

-- Name: chat_messages chat messages lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat messages lecture" ON public.chat_messages FOR SELECT TO authenticated USING (public.chat_is_member((conversation_id)::text));

-- Name: chat_reactions chat reactions ecriture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat reactions ecriture" ON public.chat_reactions TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM public.chat_messages m
  WHERE ((m.id = chat_reactions.message_id) AND (m.deleted_at IS NULL) AND public.chat_can_send(m.conversation_id))))));

-- Name: chat_reactions chat reactions lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat reactions lecture" ON public.chat_reactions FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.chat_messages m
  WHERE ((m.id = chat_reactions.message_id) AND public.chat_is_member((m.conversation_id)::text)))));

-- Name: chat_settings chat reglages lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "chat reglages lecture" ON public.chat_settings FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: chat_calls; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.chat_calls ENABLE ROW LEVEL SECURITY;

-- Name: chat_conversations; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;

-- Name: chat_messages; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Name: chat_reactions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.chat_reactions ENABLE ROW LEVEL SECURITY;

-- Name: chat_settings; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.chat_settings ENABLE ROW LEVEL SECURITY;

-- Name: class_document_files; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.class_document_files ENABLE ROW LEVEL SECURITY;

-- Name: class_documents; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.class_documents ENABLE ROW LEVEL SECURITY;

-- Name: class_whiteboards; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.class_whiteboards ENABLE ROW LEVEL SECURITY;

-- Name: course_materials; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.course_materials ENABLE ROW LEVEL SECURITY;

-- Name: course_progress; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.course_progress ENABLE ROW LEVEL SECURITY;

-- Name: courses; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

-- Name: subscription_requests demandes annulation; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "demandes annulation" ON public.subscription_requests FOR UPDATE TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text))) WITH CHECK (((teacher_id = ( SELECT auth.uid() AS uid)) AND (status = 'canceled'::text) AND (subscription_id IS NULL) AND (payment_id IS NULL)));

-- Name: subscription_requests demandes creation; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "demandes creation" ON public.subscription_requests FOR INSERT TO authenticated WITH CHECK (((teacher_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (handled_by IS NULL) AND (handled_at IS NULL) AND (reject_reason IS NULL) AND (subscription_id IS NULL) AND (payment_id IS NULL) AND ((receipt_path IS NULL) OR (split_part(receipt_path, '/'::text, 1) = (( SELECT auth.uid() AS uid))::text))));

-- Name: subscription_requests demandes lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "demandes lecture" ON public.subscription_requests FOR SELECT TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));

-- Name: subscription_requests demandes traitement; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "demandes traitement" ON public.subscription_requests FOR UPDATE TO authenticated USING (public.has_admin_permission('admin.subscriptions.manage'::text)) WITH CHECK (public.has_admin_permission('admin.subscriptions.manage'::text));

-- Name: class_documents devoirs creation; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs creation" ON public.class_documents FOR INSERT TO authenticated WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) AND public.wb_owns_room(room_id) AND public.has_permission('homework.manage'::text)));

-- Name: class_document_files devoirs fichiers creation; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs fichiers creation" ON public.class_document_files FOR INSERT TO authenticated WITH CHECK ((public.cdoc_is_teacher(document_id) AND public.has_permission('homework.manage'::text)));

-- Name: class_document_files devoirs fichiers lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs fichiers lecture" ON public.class_document_files FOR SELECT TO authenticated USING ((public.cdoc_is_teacher(document_id) OR public.is_admin(( SELECT auth.uid() AS uid)) OR (public.cdoc_can_see(document_id) AND ((role = 'subject'::text) OR public.cdoc_correction_open(document_id)))));

-- Name: class_document_files devoirs fichiers modification; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs fichiers modification" ON public.class_document_files FOR UPDATE TO authenticated USING (public.cdoc_is_teacher(document_id)) WITH CHECK (public.cdoc_is_teacher(document_id));

-- Name: class_document_files devoirs fichiers suppression; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs fichiers suppression" ON public.class_document_files FOR DELETE TO authenticated USING (public.cdoc_is_teacher(document_id));

-- Name: class_documents devoirs lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs lecture" ON public.class_documents FOR SELECT TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.wb_owns_room(room_id) OR public.is_admin(( SELECT auth.uid() AS uid)) OR (is_visible AND public.homework_module_on() AND public.in_room(room_id, ( SELECT auth.uid() AS uid)) AND (NOT public.class_module_off(room_id,
CASE
    WHEN (kind = 'homework'::text) THEN 'homework'::text
    ELSE 'examples'::text
END, ( SELECT auth.uid() AS uid))))));

-- Name: class_documents devoirs modification; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs modification" ON public.class_documents FOR UPDATE TO authenticated USING (public.wb_owns_room(room_id)) WITH CHECK ((public.wb_owns_room(room_id) AND public.has_permission('homework.manage'::text)));

-- Name: class_documents devoirs suppression; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "devoirs suppression" ON public.class_documents FOR DELETE TO authenticated USING (public.wb_owns_room(room_id));

-- Name: enrollments; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;

-- Name: establishment_announcements; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishment_announcements ENABLE ROW LEVEL SECURITY;

-- Name: establishment_classes; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishment_classes ENABLE ROW LEVEL SECURITY;

-- Name: establishment_log; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishment_log ENABLE ROW LEVEL SECURITY;

-- Name: establishment_members; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishment_members ENABLE ROW LEVEL SECURITY;

-- Name: establishment_students; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishment_students ENABLE ROW LEVEL SECURITY;

-- Name: establishment_timetable; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishment_timetable ENABLE ROW LEVEL SECURITY;

-- Name: establishments; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.establishments ENABLE ROW LEVEL SECURITY;

-- Name: exams; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;

-- Name: exercise_materials; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.exercise_materials ENABLE ROW LEVEL SECURITY;

-- Name: exercise_submissions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.exercise_submissions ENABLE ROW LEVEL SECURITY;

-- Name: exercises; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

-- Name: subscriptions gestion abonnements; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion abonnements" ON public.subscriptions TO authenticated USING (public.has_admin_permission('admin.subscriptions.manage'::text)) WITH CHECK (public.has_admin_permission('admin.subscriptions.manage'::text));

-- Name: teacher_accounts gestion comptes profs; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion comptes profs" ON public.teacher_accounts TO authenticated USING (public.has_admin_permission('admin.teachers.manage'::text)) WITH CHECK (public.has_admin_permission('admin.teachers.manage'::text));

-- Name: plan_permissions gestion contenu offres; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion contenu offres" ON public.plan_permissions TO authenticated USING (public.has_admin_permission('admin.plans.manage'::text)) WITH CHECK (public.has_admin_permission('admin.plans.manage'::text));

-- Name: user_roles gestion equipe; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion equipe" ON public.user_roles TO authenticated USING ((public.has_admin_permission('admin.roles.manage'::text) AND (user_id <> ( SELECT auth.uid() AS uid)))) WITH CHECK ((public.has_admin_permission('admin.roles.manage'::text) AND (user_id <> ( SELECT auth.uid() AS uid))));

-- Name: teacher_permission_overrides gestion exceptions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion exceptions" ON public.teacher_permission_overrides TO authenticated USING (public.has_admin_permission('admin.overrides.manage'::text)) WITH CHECK (public.has_admin_permission('admin.overrides.manage'::text));

-- Name: plans gestion offres; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion offres" ON public.plans TO authenticated USING (public.has_admin_permission('admin.plans.manage'::text)) WITH CHECK (public.has_admin_permission('admin.plans.manage'::text));

-- Name: payments gestion paiements; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "gestion paiements" ON public.payments TO authenticated USING (public.has_admin_permission('admin.payments.manage'::text)) WITH CHECK (public.has_admin_permission('admin.payments.manage'::text));

-- Name: gradebook_columns; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.gradebook_columns ENABLE ROW LEVEL SECURITY;

-- Name: gradebook_marks; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.gradebook_marks ENABLE ROW LEVEL SECURITY;

-- Name: lesson_log hab classe: cahier de textes; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab classe: cahier de textes" ON public.lesson_log AS RESTRICTIVE FOR SELECT USING ((NOT public.class_module_off(room_id, 'lessonLog'::text, ( SELECT auth.uid() AS uid))));

-- Name: exams hab classe: examens; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab classe: examens" ON public.exams AS RESTRICTIVE FOR SELECT USING ((NOT public.class_module_off_course(course_id, 'exams'::text, ( SELECT auth.uid() AS uid))));

-- Name: exercises hab classe: exercices; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab classe: exercices" ON public.exercises AS RESTRICTIVE FOR SELECT USING ((NOT public.class_module_off_course(course_id, 'exercises'::text, ( SELECT auth.uid() AS uid))));

-- Name: meetings hab classe: reunions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab classe: reunions" ON public.meetings AS RESTRICTIVE FOR SELECT USING ((NOT public.class_module_off(room_id, 'meet'::text, ( SELECT auth.uid() AS uid))));

-- Name: class_whiteboards hab classe: tableaux; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab classe: tableaux" ON public.class_whiteboards AS RESTRICTIVE FOR SELECT USING ((NOT public.class_module_off(room_id, 'whiteboard'::text, ( SELECT auth.uid() AS uid))));

-- Name: rooms hab: creer classe; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer classe" ON public.rooms AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('class.create'::text) AS has_permission)));

-- Name: courses hab: creer cours; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer cours" ON public.courses AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('course.edit'::text) AS has_permission)));

-- Name: exercises hab: creer exercice; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer exercice" ON public.exercises AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('exercise.edit'::text) AS has_permission)));

-- Name: quiz_options hab: creer option; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer option" ON public.quiz_options AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.edit'::text) AS has_permission) OR ( SELECT public.has_permission('exam.edit'::text) AS has_permission)));

-- Name: exercise_materials hab: creer piece exercice; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer piece exercice" ON public.exercise_materials AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('exercise.edit'::text) AS has_permission)));

-- Name: quiz_questions hab: creer question; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer question" ON public.quiz_questions AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.edit'::text) AS has_permission) OR ( SELECT public.has_permission('exam.edit'::text) AS has_permission)));

-- Name: exams hab: creer quiz examen; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: creer quiz examen" ON public.exams AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR
CASE
    WHEN ((type)::text = 'exam'::text) THEN ( SELECT public.has_permission('exam.edit'::text) AS has_permission)
    ELSE ( SELECT public.has_permission('quiz.edit'::text) AS has_permission)
END));

-- Name: attendance hab: ecrire attendance (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire attendance (delete)" ON public.attendance AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('attendance.manage'::text) AS has_permission)));

-- Name: attendance hab: ecrire attendance (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire attendance (insert)" ON public.attendance AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('attendance.manage'::text) AS has_permission)));

-- Name: attendance hab: ecrire attendance (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire attendance (update)" ON public.attendance AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('attendance.manage'::text) AS has_permission)));

-- Name: gradebook_columns hab: ecrire gradebook_columns (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire gradebook_columns (delete)" ON public.gradebook_columns AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: gradebook_columns hab: ecrire gradebook_columns (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire gradebook_columns (insert)" ON public.gradebook_columns AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: gradebook_columns hab: ecrire gradebook_columns (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire gradebook_columns (update)" ON public.gradebook_columns AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: gradebook_marks hab: ecrire gradebook_marks (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire gradebook_marks (delete)" ON public.gradebook_marks AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: gradebook_marks hab: ecrire gradebook_marks (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire gradebook_marks (insert)" ON public.gradebook_marks AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: gradebook_marks hab: ecrire gradebook_marks (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire gradebook_marks (update)" ON public.gradebook_marks AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: lesson_log hab: ecrire lesson_log (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire lesson_log (delete)" ON public.lesson_log AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('lesson_log.manage'::text) AS has_permission)));

-- Name: lesson_log hab: ecrire lesson_log (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire lesson_log (insert)" ON public.lesson_log AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('lesson_log.manage'::text) AS has_permission)));

-- Name: lesson_log hab: ecrire lesson_log (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire lesson_log (update)" ON public.lesson_log AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('lesson_log.manage'::text) AS has_permission)));

-- Name: live_sessions hab: ecrire live_sessions (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire live_sessions (delete)" ON public.live_sessions AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.live'::text) AS has_permission)));

-- Name: live_sessions hab: ecrire live_sessions (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire live_sessions (insert)" ON public.live_sessions AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.live'::text) AS has_permission)));

-- Name: live_sessions hab: ecrire live_sessions (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire live_sessions (update)" ON public.live_sessions AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.live'::text) AS has_permission)));

-- Name: paper_exam_marks hab: ecrire paper_exam_marks (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire paper_exam_marks (delete)" ON public.paper_exam_marks AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: paper_exam_marks hab: ecrire paper_exam_marks (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire paper_exam_marks (insert)" ON public.paper_exam_marks AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: paper_exam_marks hab: ecrire paper_exam_marks (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire paper_exam_marks (update)" ON public.paper_exam_marks AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: paper_exams hab: ecrire paper_exams (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire paper_exams (delete)" ON public.paper_exams AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: paper_exams hab: ecrire paper_exams (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire paper_exams (insert)" ON public.paper_exams AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: paper_exams hab: ecrire paper_exams (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire paper_exams (update)" ON public.paper_exams AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('gradebook.manage'::text) AS has_permission)));

-- Name: question_bank hab: ecrire question_bank (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire question_bank (delete)" ON public.question_bank AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.bank'::text) AS has_permission)));

-- Name: question_bank hab: ecrire question_bank (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire question_bank (insert)" ON public.question_bank AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.bank'::text) AS has_permission)));

-- Name: question_bank hab: ecrire question_bank (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire question_bank (update)" ON public.question_bank AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.bank'::text) AS has_permission)));

-- Name: student_appreciations hab: ecrire student_appreciations (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire student_appreciations (delete)" ON public.student_appreciations AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('student.appreciations'::text) AS has_permission)));

-- Name: student_appreciations hab: ecrire student_appreciations (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire student_appreciations (insert)" ON public.student_appreciations AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('student.appreciations'::text) AS has_permission)));

-- Name: student_appreciations hab: ecrire student_appreciations (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire student_appreciations (update)" ON public.student_appreciations AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('student.appreciations'::text) AS has_permission)));

-- Name: student_need_groups hab: ecrire student_need_groups (delete); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire student_need_groups (delete)" ON public.student_need_groups AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('student.groups'::text) AS has_permission)));

-- Name: student_need_groups hab: ecrire student_need_groups (insert); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire student_need_groups (insert)" ON public.student_need_groups AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('student.groups'::text) AS has_permission)));

-- Name: student_need_groups hab: ecrire student_need_groups (update); Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: ecrire student_need_groups (update)" ON public.student_need_groups AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('student.groups'::text) AS has_permission)));

-- Name: rooms hab: modifier classe; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier classe" ON public.rooms AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('class.edit'::text) AS has_permission)));

-- Name: courses hab: modifier cours; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier cours" ON public.courses AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('course.edit'::text) AS has_permission)));

-- Name: exercises hab: modifier exercice; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier exercice" ON public.exercises AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('exercise.edit'::text) AS has_permission)));

-- Name: quiz_options hab: modifier option; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier option" ON public.quiz_options AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.edit'::text) AS has_permission) OR ( SELECT public.has_permission('exam.edit'::text) AS has_permission)));

-- Name: exercise_materials hab: modifier piece exercice; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier piece exercice" ON public.exercise_materials AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('exercise.edit'::text) AS has_permission)));

-- Name: quiz_questions hab: modifier question; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier question" ON public.quiz_questions AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.edit'::text) AS has_permission) OR ( SELECT public.has_permission('exam.edit'::text) AS has_permission)));

-- Name: exams hab: modifier quiz examen; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: modifier quiz examen" ON public.exams AS RESTRICTIVE FOR UPDATE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR
CASE
    WHEN ((type)::text = 'exam'::text) THEN ( SELECT public.has_permission('exam.edit'::text) AS has_permission)
    ELSE ( SELECT public.has_permission('quiz.edit'::text) AS has_permission)
END));

-- Name: rooms hab: supprimer classe; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer classe" ON public.rooms AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('class.delete'::text) AS has_permission)));

-- Name: courses hab: supprimer cours; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer cours" ON public.courses AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('course.delete'::text) AS has_permission)));

-- Name: profiles hab: supprimer eleve etablissement; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer eleve etablissement" ON public.profiles AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT (EXISTS ( SELECT 1
   FROM public.rooms r
  WHERE ((r.id = profiles.room_id) AND (r.establishment_id IS NOT NULL))))) OR ( SELECT public.has_permission('student.delete'::text) AS has_permission)));

-- Name: exercises hab: supprimer exercice; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer exercice" ON public.exercises AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('exercise.edit'::text) AS has_permission)));

-- Name: quiz_options hab: supprimer option; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer option" ON public.quiz_options AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.edit'::text) AS has_permission) OR ( SELECT public.has_permission('exam.edit'::text) AS has_permission)));

-- Name: exercise_materials hab: supprimer piece exercice; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer piece exercice" ON public.exercise_materials AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('exercise.edit'::text) AS has_permission)));

-- Name: quiz_questions hab: supprimer question; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer question" ON public.quiz_questions AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('quiz.edit'::text) AS has_permission) OR ( SELECT public.has_permission('exam.edit'::text) AS has_permission)));

-- Name: exams hab: supprimer quiz examen; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer quiz examen" ON public.exams AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR
CASE
    WHEN ((type)::text = 'exam'::text) THEN ( SELECT public.has_permission('exam.edit'::text) AS has_permission)
    ELSE ( SELECT public.has_permission('quiz.edit'::text) AS has_permission)
END));

-- Name: course_materials hab: supprimer support; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: supprimer support" ON public.course_materials AS RESTRICTIVE FOR DELETE TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('course.edit'::text) AS has_permission)));

-- Name: rooms hab: voir classes; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: voir classes" ON public.rooms AS RESTRICTIVE FOR SELECT TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('class.view'::text) AS has_permission)));

-- Name: courses hab: voir cours; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "hab: voir cours" ON public.courses AS RESTRICTIVE FOR SELECT TO authenticated USING (((NOT ( SELECT public.is_professor() AS is_professor)) OR ( SELECT public.has_permission('course.view'::text) AS has_permission)));

-- Name: app_settings_history historique reglages; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "historique reglages" ON public.app_settings_history FOR SELECT TO authenticated USING (public.has_admin_permission('admin.settings.manage'::text));

-- Name: lab3d_scenes; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.lab3d_scenes ENABLE ROW LEVEL SECURITY;

-- Name: subscriptions lecture abonnements; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture abonnements" ON public.subscriptions FOR SELECT TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));

-- Name: permissions lecture catalogue; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture catalogue" ON public.permissions FOR SELECT TO authenticated USING (true);

-- Name: teacher_accounts lecture compte prof; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture compte prof" ON public.teacher_accounts FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));

-- Name: plan_permissions lecture contenu offres; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture contenu offres" ON public.plan_permissions FOR SELECT TO authenticated USING (true);

-- Name: teacher_permission_overrides lecture exceptions; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture exceptions" ON public.teacher_permission_overrides FOR SELECT TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));

-- Name: audit_log lecture journal; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture journal" ON public.audit_log FOR SELECT TO authenticated USING (public.has_admin_permission('admin.audit.view'::text));

-- Name: plans lecture offres; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture offres" ON public.plans FOR SELECT TO authenticated USING ((is_active OR public.is_admin()));

-- Name: payments lecture paiements; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture paiements" ON public.payments FOR SELECT TO authenticated USING (((teacher_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));

-- Name: user_roles lecture roles; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "lecture roles" ON public.user_roles FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));

-- Name: lesson_log; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.lesson_log ENABLE ROW LEVEL SECURITY;

-- Name: lesson_plans; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.lesson_plans ENABLE ROW LEVEL SECURITY;

-- Name: library_items; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.library_items ENABLE ROW LEVEL SECURITY;

-- Name: live_answers; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.live_answers ENABLE ROW LEVEL SECURITY;

-- Name: live_sessions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;

-- Name: meeting_messages meet chat envoi; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "meet chat envoi" ON public.meeting_messages FOR INSERT TO authenticated WITH CHECK (((sender_id = ( SELECT auth.uid() AS uid)) AND (deleted_at IS NULL) AND (EXISTS ( SELECT 1
   FROM public.meetings m
  WHERE ((m.id = meeting_messages.meeting_id) AND (m.status = 'live'::text) AND ((m.host_id = ( SELECT auth.uid() AS uid)) OR (public.meet_module_on() AND public.in_room(m.room_id, ( SELECT auth.uid() AS uid)) AND (NOT (( SELECT auth.uid() AS uid) = ANY (m.kicked))) AND COALESCE(((m.settings ->> 'chat'::text))::boolean, true))))))));

-- Name: meeting_messages meet chat lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "meet chat lecture" ON public.meeting_messages FOR SELECT TO authenticated USING (public.meet_can_see(meeting_id));

-- Name: meeting_attendance meet presence lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "meet presence lecture" ON public.meeting_attendance FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.meetings m
  WHERE ((m.id = meeting_attendance.meeting_id) AND (m.host_id = ( SELECT auth.uid() AS uid)))))));

-- Name: meetings meet reunions lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "meet reunions lecture" ON public.meetings FOR SELECT TO authenticated USING (((host_id = ( SELECT auth.uid() AS uid)) OR ((status <> 'cancelled'::text) AND public.meet_module_on() AND public.in_room(room_id, ( SELECT auth.uid() AS uid)))));

-- Name: meeting_attendance; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.meeting_attendance ENABLE ROW LEVEL SECURITY;

-- Name: meeting_messages; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.meeting_messages ENABLE ROW LEVEL SECURITY;

-- Name: meetings; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

-- Name: plan_modules modules gestion; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "modules gestion" ON public.plan_modules TO authenticated USING (public.has_admin_permission('admin.plans.manage'::text)) WITH CHECK (public.has_admin_permission('admin.plans.manage'::text));

-- Name: plan_modules modules lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "modules lecture" ON public.plan_modules FOR SELECT TO authenticated USING (true);

-- Name: teacher_notes notes admin; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "notes admin" ON public.teacher_notes TO authenticated USING (public.has_admin_permission('admin.teachers.manage'::text)) WITH CHECK (public.has_admin_permission('admin.teachers.manage'::text));

-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Name: paper_exam_marks; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.paper_exam_marks ENABLE ROW LEVEL SECURITY;

-- Name: paper_exams; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.paper_exams ENABLE ROW LEVEL SECURITY;

-- Name: parent_links; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.parent_links ENABLE ROW LEVEL SECURITY;

-- Name: parent_messages; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.parent_messages ENABLE ROW LEVEL SECURITY;

-- Name: password_reset_requests; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;

-- Name: payments; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Name: permissions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

-- Name: plan_modules; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.plan_modules ENABLE ROW LEVEL SECURITY;

-- Name: plan_permissions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.plan_permissions ENABLE ROW LEVEL SECURITY;

-- Name: plans; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Name: profiles profils lecture connectes; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "profils lecture connectes" ON public.profiles FOR SELECT TO authenticated USING (true);

-- Name: promo_codes promo admin; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "promo admin" ON public.promo_codes TO authenticated USING ((public.has_admin_permission('admin.plans.manage'::text) OR (owner_id = ( SELECT auth.uid() AS uid)))) WITH CHECK (public.has_admin_permission('admin.plans.manage'::text));

-- Name: promo_codes; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

-- Name: question_bank; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.question_bank ENABLE ROW LEVEL SECURITY;

-- Name: quiz_answers; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.quiz_answers ENABLE ROW LEVEL SECURITY;

-- Name: quiz_options; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;

-- Name: quiz_questions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;

-- Name: quiz_submissions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.quiz_submissions ENABLE ROW LEVEL SECURITY;

-- Name: renewal_reminders relances admin; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "relances admin" ON public.renewal_reminders FOR SELECT TO authenticated USING (public.has_admin_permission('admin.subscriptions.manage'::text));

-- Name: renewal_reminders; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.renewal_reminders ENABLE ROW LEVEL SECURITY;

-- Name: rooms; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

-- Name: student_activities; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_activities ENABLE ROW LEVEL SECURITY;

-- Name: student_appreciations; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_appreciations ENABLE ROW LEVEL SECURITY;

-- Name: student_need_groups; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_need_groups ENABLE ROW LEVEL SECURITY;

-- Name: student_notes; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_notes ENABLE ROW LEVEL SECURITY;

-- Name: student_reminders; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_reminders ENABLE ROW LEVEL SECURITY;

-- Name: student_sessions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_sessions ENABLE ROW LEVEL SECURITY;

-- Name: student_transfers; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.student_transfers ENABLE ROW LEVEL SECURITY;

-- Name: subscription_requests; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.subscription_requests ENABLE ROW LEVEL SECURITY;

-- Name: subscriptions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- Name: support_macros; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.support_macros ENABLE ROW LEVEL SECURITY;

-- Name: support_messages; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

-- Name: support_tickets; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- Name: class_whiteboards tableaux creation; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "tableaux creation" ON public.class_whiteboards FOR INSERT TO authenticated WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) AND public.wb_owns_room(room_id)));

-- Name: class_whiteboards tableaux lecture; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "tableaux lecture" ON public.class_whiteboards FOR SELECT TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.wb_owns_room(room_id) OR ((share <> 'private'::text) AND public.in_room(room_id, ( SELECT auth.uid() AS uid)))));

-- Name: class_whiteboards tableaux modification; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "tableaux modification" ON public.class_whiteboards FOR UPDATE TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.wb_owns_room(room_id) OR ((share = 'edit'::text) AND public.in_room(room_id, ( SELECT auth.uid() AS uid))))) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR public.wb_owns_room(room_id) OR ((share = 'edit'::text) AND public.in_room(room_id, ( SELECT auth.uid() AS uid)))));

-- Name: class_whiteboards tableaux suppression; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "tableaux suppression" ON public.class_whiteboards FOR DELETE TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.wb_owns_room(room_id)));

-- Name: teacher_accounts; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.teacher_accounts ENABLE ROW LEVEL SECURITY;

-- Name: teacher_chapter_order; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.teacher_chapter_order ENABLE ROW LEVEL SECURITY;

-- Name: teacher_notes; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.teacher_notes ENABLE ROW LEVEL SECURITY;

-- Name: teacher_permission_overrides; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.teacher_permission_overrides ENABLE ROW LEVEL SECURITY;

-- Name: user_prefs; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.user_prefs ENABLE ROW LEVEL SECURITY;

-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -

GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;

-- Name: FUNCTION admin_approve_subscription_request(p_request uuid, p_amount numeric, p_paid_at date, p_notes text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_approve_subscription_request(p_request uuid, p_amount numeric, p_paid_at date, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_approve_subscription_request(p_request uuid, p_amount numeric, p_paid_at date, p_notes text) TO authenticated;
GRANT ALL ON FUNCTION public.admin_approve_subscription_request(p_request uuid, p_amount numeric, p_paid_at date, p_notes text) TO service_role;

-- Name: FUNCTION admin_attach_teacher(p_id uuid, p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_attach_teacher(p_id uuid, p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_attach_teacher(p_id uuid, p_teacher uuid) TO service_role;
GRANT ALL ON FUNCTION public.admin_attach_teacher(p_id uuid, p_teacher uuid) TO authenticated;

-- Name: FUNCTION admin_create_establishment(p jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_create_establishment(p jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_create_establishment(p jsonb) TO service_role;
GRANT ALL ON FUNCTION public.admin_create_establishment(p jsonb) TO authenticated;

-- Name: FUNCTION admin_dashboard(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.admin_dashboard() TO authenticated;
GRANT ALL ON FUNCTION public.admin_dashboard() TO service_role;

-- Name: FUNCTION admin_delete_establishment(p_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_delete_establishment(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_delete_establishment(p_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.admin_delete_establishment(p_id uuid) TO authenticated;

-- Name: FUNCTION admin_detach_teacher(p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_detach_teacher(p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_detach_teacher(p_teacher uuid) TO service_role;
GRANT ALL ON FUNCTION public.admin_detach_teacher(p_teacher uuid) TO authenticated;

-- Name: FUNCTION admin_est_guard(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_est_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_est_guard() TO service_role;

-- Name: TABLE establishments; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishments TO service_role;
GRANT SELECT ON TABLE public.establishments TO authenticated;

-- Name: FUNCTION admin_est_json(e public.establishments); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_est_json(e public.establishments) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_est_json(e public.establishments) TO service_role;

-- Name: FUNCTION admin_establishment(p_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_establishment(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_establishment(p_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.admin_establishment(p_id uuid) TO authenticated;

-- Name: FUNCTION admin_establishments(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_establishments() FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_establishments() TO service_role;
GRANT ALL ON FUNCTION public.admin_establishments() TO authenticated;

-- Name: FUNCTION admin_mfa_required(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.admin_mfa_required() TO anon;
GRANT ALL ON FUNCTION public.admin_mfa_required() TO authenticated;
GRANT ALL ON FUNCTION public.admin_mfa_required() TO service_role;

-- Name: FUNCTION admin_reject_subscription_request(p_request uuid, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_reject_subscription_request(p_request uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_reject_subscription_request(p_request uuid, p_reason text) TO authenticated;
GRANT ALL ON FUNCTION public.admin_reject_subscription_request(p_request uuid, p_reason text) TO service_role;

-- Name: FUNCTION admin_save_establishment(p_id uuid, p jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_save_establishment(p_id uuid, p jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_save_establishment(p_id uuid, p jsonb) TO service_role;
GRANT ALL ON FUNCTION public.admin_save_establishment(p_id uuid, p jsonb) TO authenticated;

-- Name: FUNCTION admin_session_ok(uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.admin_session_ok(uid uuid) TO anon;
GRANT ALL ON FUNCTION public.admin_session_ok(uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.admin_session_ok(uid uuid) TO service_role;

-- Name: FUNCTION admin_set_establishment_features(p_id uuid, p_features text[], p_quotas jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_set_establishment_features(p_id uuid, p_features text[], p_quotas jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_set_establishment_features(p_id uuid, p_features text[], p_quotas jsonb) TO service_role;
GRANT ALL ON FUNCTION public.admin_set_establishment_features(p_id uuid, p_features text[], p_quotas jsonb) TO authenticated;

-- Name: FUNCTION admin_stats(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_stats() FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_stats() TO authenticated;
GRANT ALL ON FUNCTION public.admin_stats() TO service_role;

-- Name: FUNCTION admin_teacher_activity(p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_teacher_activity(p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_teacher_activity(p_teacher uuid) TO authenticated;
GRANT ALL ON FUNCTION public.admin_teacher_activity(p_teacher uuid) TO service_role;

-- Name: FUNCTION admin_teachers(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.admin_teachers() TO authenticated;
GRANT ALL ON FUNCTION public.admin_teachers() TO service_role;

-- Name: FUNCTION admin_team(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.admin_team() TO authenticated;
GRANT ALL ON FUNCTION public.admin_team() TO service_role;

-- Name: TABLE announcements; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.announcements TO anon;
GRANT ALL ON TABLE public.announcements TO authenticated;
GRANT ALL ON TABLE public.announcements TO service_role;

-- Name: FUNCTION announcement_visible(a public.announcements); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.announcement_visible(a public.announcements) TO anon;
GRANT ALL ON FUNCTION public.announcement_visible(a public.announcements) TO authenticated;
GRANT ALL ON FUNCTION public.announcement_visible(a public.announcements) TO service_role;

-- Name: FUNCTION app_settings_keep_history(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.app_settings_keep_history() TO anon;
GRANT ALL ON FUNCTION public.app_settings_keep_history() TO authenticated;
GRANT ALL ON FUNCTION public.app_settings_keep_history() TO service_role;

-- Name: FUNCTION audit_trigger(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.audit_trigger() TO anon;
GRANT ALL ON FUNCTION public.audit_trigger() TO authenticated;
GRANT ALL ON FUNCTION public.audit_trigger() TO service_role;

-- Name: FUNCTION can_access_exercise(p_exercise_id uuid, p_manage boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.can_access_exercise(p_exercise_id uuid, p_manage boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_access_exercise(p_exercise_id uuid, p_manage boolean) TO anon;
GRANT ALL ON FUNCTION public.can_access_exercise(p_exercise_id uuid, p_manage boolean) TO authenticated;
GRANT ALL ON FUNCTION public.can_access_exercise(p_exercise_id uuid, p_manage boolean) TO service_role;

-- Name: FUNCTION cdoc_before_update(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.cdoc_before_update() TO anon;
GRANT ALL ON FUNCTION public.cdoc_before_update() TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_before_update() TO service_role;

-- Name: FUNCTION cdoc_can_see(p_doc uuid, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cdoc_can_see(p_doc uuid, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cdoc_can_see(p_doc uuid, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_can_see(p_doc uuid, uid uuid) TO service_role;

-- Name: FUNCTION cdoc_can_upload(p_room text, p_doc text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cdoc_can_upload(p_room text, p_doc text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cdoc_can_upload(p_room text, p_doc text) TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_can_upload(p_room text, p_doc text) TO service_role;

-- Name: FUNCTION cdoc_correction_open(p_doc uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cdoc_correction_open(p_doc uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cdoc_correction_open(p_doc uuid) TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_correction_open(p_doc uuid) TO service_role;

-- Name: FUNCTION cdoc_enforce_file(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.cdoc_enforce_file() TO anon;
GRANT ALL ON FUNCTION public.cdoc_enforce_file() TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_enforce_file() TO service_role;

-- Name: FUNCTION cdoc_file_can_see(p_path text, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cdoc_file_can_see(p_path text, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cdoc_file_can_see(p_path text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_file_can_see(p_path text, uid uuid) TO service_role;

-- Name: FUNCTION cdoc_is_teacher(p_doc uuid, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cdoc_is_teacher(p_doc uuid, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cdoc_is_teacher(p_doc uuid, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_is_teacher(p_doc uuid, uid uuid) TO service_role;

-- Name: FUNCTION cdoc_room_teacher(p_room text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cdoc_room_teacher(p_room text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cdoc_room_teacher(p_room text) TO authenticated;
GRANT ALL ON FUNCTION public.cdoc_room_teacher(p_room text) TO service_role;

-- Name: TABLE chat_calls; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.chat_calls TO authenticated;
GRANT ALL ON TABLE public.chat_calls TO service_role;

-- Name: FUNCTION chat_call_log(c public.chat_calls); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_call_log(c public.chat_calls) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_call_log(c public.chat_calls) TO service_role;

-- Name: FUNCTION chat_call_start(p_conv uuid, p_video boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_call_start(p_conv uuid, p_video boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_call_start(p_conv uuid, p_video boolean) TO authenticated;
GRANT ALL ON FUNCTION public.chat_call_start(p_conv uuid, p_video boolean) TO service_role;

-- Name: FUNCTION chat_call_update(p_call uuid, p_action text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_call_update(p_call uuid, p_action text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_call_update(p_call uuid, p_action text) TO authenticated;
GRANT ALL ON FUNCTION public.chat_call_update(p_call uuid, p_action text) TO service_role;

-- Name: FUNCTION chat_calls_expire(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_calls_expire() FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_calls_expire() TO service_role;

-- Name: FUNCTION chat_can_send(p_conv uuid, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_can_send(p_conv uuid, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_can_send(p_conv uuid, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_can_send(p_conv uuid, uid uuid) TO service_role;

-- Name: FUNCTION chat_can_upload(p_conv text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_can_upload(p_conv text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_can_upload(p_conv text) TO authenticated;
GRANT ALL ON FUNCTION public.chat_can_upload(p_conv text) TO service_role;

-- Name: FUNCTION chat_class_off(p_teacher uuid, p_student uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.chat_class_off(p_teacher uuid, p_student uuid) TO anon;
GRANT ALL ON FUNCTION public.chat_class_off(p_teacher uuid, p_student uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_class_off(p_teacher uuid, p_student uuid) TO service_role;

-- Name: FUNCTION chat_contacts(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_contacts() FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_contacts() TO authenticated;
GRANT ALL ON FUNCTION public.chat_contacts() TO service_role;

-- Name: FUNCTION chat_delete_message(p_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_delete_message(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_delete_message(p_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_delete_message(p_id uuid) TO service_role;

-- Name: FUNCTION chat_edit_message(p_id uuid, p_body text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_edit_message(p_id uuid, p_body text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_edit_message(p_id uuid, p_body text) TO authenticated;
GRANT ALL ON FUNCTION public.chat_edit_message(p_id uuid, p_body text) TO service_role;

-- Name: FUNCTION chat_heartbeat(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_heartbeat() FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_heartbeat() TO authenticated;
GRANT ALL ON FUNCTION public.chat_heartbeat() TO service_role;

-- Name: FUNCTION chat_is_member(p_conv text, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_is_member(p_conv text, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_is_member(p_conv text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_is_member(p_conv text, uid uuid) TO service_role;

-- Name: FUNCTION chat_is_teacher_of(p_teacher uuid, p_student uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_is_teacher_of(p_teacher uuid, p_student uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_is_teacher_of(p_teacher uuid, p_student uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_is_teacher_of(p_teacher uuid, p_student uuid) TO service_role;

-- Name: FUNCTION chat_mark_read(p_conv uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_mark_read(p_conv uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_mark_read(p_conv uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_mark_read(p_conv uuid) TO service_role;

-- Name: FUNCTION chat_message_after(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.chat_message_after() TO anon;
GRANT ALL ON FUNCTION public.chat_message_after() TO authenticated;
GRANT ALL ON FUNCTION public.chat_message_after() TO service_role;

-- Name: FUNCTION chat_message_before(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.chat_message_before() TO anon;
GRANT ALL ON FUNCTION public.chat_message_before() TO authenticated;
GRANT ALL ON FUNCTION public.chat_message_before() TO service_role;

-- Name: FUNCTION chat_module_on(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_module_on() FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_module_on() TO authenticated;
GRANT ALL ON FUNCTION public.chat_module_on() TO service_role;

-- Name: FUNCTION chat_open(p_other uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_open(p_other uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_open(p_other uuid) TO authenticated;
GRANT ALL ON FUNCTION public.chat_open(p_other uuid) TO service_role;

-- Name: FUNCTION chat_preview(p_kind text, p_body text, p_att jsonb); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.chat_preview(p_kind text, p_body text, p_att jsonb) TO anon;
GRANT ALL ON FUNCTION public.chat_preview(p_kind text, p_body text, p_att jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.chat_preview(p_kind text, p_body text, p_att jsonb) TO service_role;

-- Name: FUNCTION chat_set_allow_calls(p_allow boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_set_allow_calls(p_allow boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_set_allow_calls(p_allow boolean) TO authenticated;
GRANT ALL ON FUNCTION public.chat_set_allow_calls(p_allow boolean) TO service_role;

-- Name: FUNCTION chat_set_flags(p_conv uuid, p_muted boolean, p_closed boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_set_flags(p_conv uuid, p_muted boolean, p_closed boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_set_flags(p_conv uuid, p_muted boolean, p_closed boolean) TO authenticated;
GRANT ALL ON FUNCTION public.chat_set_flags(p_conv uuid, p_muted boolean, p_closed boolean) TO service_role;

-- Name: FUNCTION chat_topic_ok(p_topic text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_topic_ok(p_topic text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_topic_ok(p_topic text) TO authenticated;
GRANT ALL ON FUNCTION public.chat_topic_ok(p_topic text) TO service_role;

-- Name: FUNCTION chat_unread_count(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.chat_unread_count() FROM PUBLIC;
GRANT ALL ON FUNCTION public.chat_unread_count() TO authenticated;
GRANT ALL ON FUNCTION public.chat_unread_count() TO service_role;

-- Name: FUNCTION check_promo_code(p_code text, p_plan uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.check_promo_code(p_code text, p_plan uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.check_promo_code(p_code text, p_plan uuid) TO authenticated;
GRANT ALL ON FUNCTION public.check_promo_code(p_code text, p_plan uuid) TO service_role;

-- Name: FUNCTION class_module_off(p_room uuid, p_module text, uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.class_module_off(p_room uuid, p_module text, uid uuid) TO anon;
GRANT ALL ON FUNCTION public.class_module_off(p_room uuid, p_module text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.class_module_off(p_room uuid, p_module text, uid uuid) TO service_role;

-- Name: FUNCTION class_module_off_course(p_course uuid, p_module text, uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.class_module_off_course(p_course uuid, p_module text, uid uuid) TO anon;
GRANT ALL ON FUNCTION public.class_module_off_course(p_course uuid, p_module text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.class_module_off_course(p_course uuid, p_module text, uid uuid) TO service_role;

-- Name: FUNCTION clear_must_change_password(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.clear_must_change_password() TO anon;
GRANT ALL ON FUNCTION public.clear_must_change_password() TO authenticated;
GRANT ALL ON FUNCTION public.clear_must_change_password() TO service_role;

-- Name: FUNCTION close_my_stale_sessions(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.close_my_stale_sessions() FROM PUBLIC;
GRANT ALL ON FUNCTION public.close_my_stale_sessions() TO authenticated;
GRANT ALL ON FUNCTION public.close_my_stale_sessions() TO service_role;

-- Name: FUNCTION close_stale_sessions(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.close_stale_sessions() TO anon;
GRANT ALL ON FUNCTION public.close_stale_sessions() TO authenticated;
GRANT ALL ON FUNCTION public.close_stale_sessions() TO service_role;

-- Name: FUNCTION course_enroll_establishment(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.course_enroll_establishment() FROM PUBLIC;
GRANT ALL ON FUNCTION public.course_enroll_establishment() TO service_role;

-- Name: FUNCTION create_parent_link(p_student uuid, p_days integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.create_parent_link(p_student uuid, p_days integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_parent_link(p_student uuid, p_days integer) TO authenticated;
GRANT ALL ON FUNCTION public.create_parent_link(p_student uuid, p_days integer) TO service_role;
