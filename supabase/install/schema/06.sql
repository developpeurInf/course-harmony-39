set local check_function_bodies = off;
set local client_min_messages = warning;
set local row_security = off;
set local search_path = '';
-- Name: FUNCTION create_remediation_quiz(p_exam_id uuid, p_score_max numeric, p_success_max numeric, p_max integer, p_title text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.create_remediation_quiz(p_exam_id uuid, p_score_max numeric, p_success_max numeric, p_max integer, p_title text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_remediation_quiz(p_exam_id uuid, p_score_max numeric, p_success_max numeric, p_max integer, p_title text) TO authenticated;
GRANT ALL ON FUNCTION public.create_remediation_quiz(p_exam_id uuid, p_score_max numeric, p_success_max numeric, p_max integer, p_title text) TO service_role;

-- Name: FUNCTION dir_announce(p_title text, p_body text, p_audience text, p_class uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_announce(p_title text, p_body text, p_audience text, p_class uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_announce(p_title text, p_body text, p_audience text, p_class uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_announce(p_title text, p_body text, p_audience text, p_class uuid) TO authenticated;

-- Name: FUNCTION dir_announcements(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_announcements() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_announcements() TO service_role;
GRANT ALL ON FUNCTION public.dir_announcements() TO authenticated;

-- Name: FUNCTION dir_archive_class(p_id uuid, p_archive boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_archive_class(p_id uuid, p_archive boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_archive_class(p_id uuid, p_archive boolean) TO service_role;
GRANT ALL ON FUNCTION public.dir_archive_class(p_id uuid, p_archive boolean) TO authenticated;

-- Name: FUNCTION dir_assign_teacher(p_class uuid, p_teacher uuid, p_subject text, p_subject_code text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_assign_teacher(p_class uuid, p_teacher uuid, p_subject text, p_subject_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_assign_teacher(p_class uuid, p_teacher uuid, p_subject text, p_subject_code text) TO service_role;
GRANT ALL ON FUNCTION public.dir_assign_teacher(p_class uuid, p_teacher uuid, p_subject text, p_subject_code text) TO authenticated;

-- Name: FUNCTION dir_attendance(p_from date, p_to date, p_class uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_attendance(p_from date, p_to date, p_class uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_attendance(p_from date, p_to date, p_class uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_attendance(p_from date, p_to date, p_class uuid) TO authenticated;

-- Name: FUNCTION dir_can(p_key text, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_can(p_key text, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_can(p_key text, uid uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_can(p_key text, uid uuid) TO authenticated;

-- Name: FUNCTION dir_can_brand(p_path text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_can_brand(p_path text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_can_brand(p_path text) TO service_role;
GRANT ALL ON FUNCTION public.dir_can_brand(p_path text) TO authenticated;

-- Name: FUNCTION dir_can_read_room(p_room text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_can_read_room(p_room text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_can_read_room(p_room text) TO service_role;
GRANT ALL ON FUNCTION public.dir_can_read_room(p_room text) TO authenticated;

-- Name: FUNCTION dir_classes(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_classes() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_classes() TO service_role;
GRANT ALL ON FUNCTION public.dir_classes() TO authenticated;

-- Name: FUNCTION dir_content_detail(p_kind text, p_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_content_detail(p_kind text, p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_content_detail(p_kind text, p_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_content_detail(p_kind text, p_id uuid) TO authenticated;

-- Name: FUNCTION dir_contents(p_kind text, p_teacher uuid, p_class uuid, p_search text, p_limit integer, p_offset integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_contents(p_kind text, p_teacher uuid, p_class uuid, p_search text, p_limit integer, p_offset integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_contents(p_kind text, p_teacher uuid, p_class uuid, p_search text, p_limit integer, p_offset integer) TO service_role;
GRANT ALL ON FUNCTION public.dir_contents(p_kind text, p_teacher uuid, p_class uuid, p_search text, p_limit integer, p_offset integer) TO authenticated;

-- Name: FUNCTION dir_dashboard(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_dashboard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_dashboard() TO service_role;
GRANT ALL ON FUNCTION public.dir_dashboard() TO authenticated;

-- Name: FUNCTION dir_delete_class(p_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_delete_class(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_delete_class(p_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_delete_class(p_id uuid) TO authenticated;

-- Name: FUNCTION dir_delete_slot(p_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_delete_slot(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_delete_slot(p_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_delete_slot(p_id uuid) TO authenticated;

-- Name: FUNCTION dir_establishment(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_establishment() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_establishment() TO service_role;
GRANT ALL ON FUNCTION public.dir_establishment() TO authenticated;

-- Name: FUNCTION dir_guard(p_key text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_guard(p_key text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_guard(p_key text) TO service_role;

-- Name: FUNCTION dir_keys(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_keys() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_keys() TO service_role;
GRANT ALL ON FUNCTION public.dir_keys() TO authenticated;

-- Name: FUNCTION dir_link_room(p_room uuid, p_class uuid, p_subject text, p_subject_code text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_link_room(p_room uuid, p_class uuid, p_subject text, p_subject_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_link_room(p_room uuid, p_class uuid, p_subject text, p_subject_code text) TO service_role;
GRANT ALL ON FUNCTION public.dir_link_room(p_room uuid, p_class uuid, p_subject text, p_subject_code text) TO authenticated;

-- Name: FUNCTION dir_log(p_before bigint); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_log(p_before bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_log(p_before bigint) TO service_role;
GRANT ALL ON FUNCTION public.dir_log(p_before bigint) TO authenticated;

-- Name: FUNCTION dir_move_students(p_students uuid[], p_class uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_move_students(p_students uuid[], p_class uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_move_students(p_students uuid[], p_class uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_move_students(p_students uuid[], p_class uuid) TO authenticated;

-- Name: FUNCTION dir_reassign_room(p_room uuid, p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_reassign_room(p_room uuid, p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_reassign_room(p_room uuid, p_teacher uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_reassign_room(p_room uuid, p_teacher uuid) TO authenticated;

-- Name: FUNCTION dir_restore_room(p_room uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_restore_room(p_room uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_restore_room(p_room uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_restore_room(p_room uuid) TO authenticated;

-- Name: FUNCTION dir_results(p_class uuid, p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_results(p_class uuid, p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_results(p_class uuid, p_teacher uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_results(p_class uuid, p_teacher uuid) TO authenticated;

-- Name: FUNCTION dir_save_class(p_id uuid, p_name text, p_level text, p_branch text, p_capacity integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_save_class(p_id uuid, p_name text, p_level text, p_branch text, p_capacity integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_save_class(p_id uuid, p_name text, p_level text, p_branch text, p_capacity integer) TO service_role;
GRANT ALL ON FUNCTION public.dir_save_class(p_id uuid, p_name text, p_level text, p_branch text, p_capacity integer) TO authenticated;

-- Name: FUNCTION dir_save_slot(p_id uuid, p_room uuid, p_weekday integer, p_start time without time zone, p_end time without time zone, p_place text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_save_slot(p_id uuid, p_room uuid, p_weekday integer, p_start time without time zone, p_end time without time zone, p_place text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_save_slot(p_id uuid, p_room uuid, p_weekday integer, p_start time without time zone, p_end time without time zone, p_place text) TO service_role;
GRANT ALL ON FUNCTION public.dir_save_slot(p_id uuid, p_room uuid, p_weekday integer, p_start time without time zone, p_end time without time zone, p_place text) TO authenticated;

-- Name: FUNCTION dir_set_member_permissions(p_user uuid, p_permissions text[]); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_set_member_permissions(p_user uuid, p_permissions text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_set_member_permissions(p_user uuid, p_permissions text[]) TO service_role;
GRANT ALL ON FUNCTION public.dir_set_member_permissions(p_user uuid, p_permissions text[]) TO authenticated;

-- Name: FUNCTION dir_set_modules(p_class uuid, p_modules jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_set_modules(p_class uuid, p_modules jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_set_modules(p_class uuid, p_modules jsonb) TO service_role;
GRANT ALL ON FUNCTION public.dir_set_modules(p_class uuid, p_modules jsonb) TO authenticated;

-- Name: FUNCTION dir_set_teacher_permissions(p_teachers uuid[], p_denied text[]); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_set_teacher_permissions(p_teachers uuid[], p_denied text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_set_teacher_permissions(p_teachers uuid[], p_denied text[]) TO service_role;
GRANT ALL ON FUNCTION public.dir_set_teacher_permissions(p_teachers uuid[], p_denied text[]) TO authenticated;

-- Name: FUNCTION dir_student_detail(p_student uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_student_detail(p_student uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_student_detail(p_student uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_student_detail(p_student uuid) TO authenticated;

-- Name: FUNCTION dir_student_passwords(p_class uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_student_passwords(p_class uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_student_passwords(p_class uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_student_passwords(p_class uuid) TO authenticated;

-- Name: FUNCTION dir_students(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_students() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_students() TO service_role;
GRANT ALL ON FUNCTION public.dir_students() TO authenticated;

-- Name: FUNCTION dir_teacher_permissions(p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_teacher_permissions(p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_teacher_permissions(p_teacher uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_teacher_permissions(p_teacher uuid) TO authenticated;

-- Name: FUNCTION dir_teachers(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_teachers() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_teachers() TO service_role;
GRANT ALL ON FUNCTION public.dir_teachers() TO authenticated;

-- Name: FUNCTION dir_team(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_team() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_team() TO service_role;
GRANT ALL ON FUNCTION public.dir_team() TO authenticated;

-- Name: FUNCTION dir_timetable(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_timetable() FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_timetable() TO service_role;
GRANT ALL ON FUNCTION public.dir_timetable() TO authenticated;

-- Name: FUNCTION dir_unassign_room(p_room uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_unassign_room(p_room uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_unassign_room(p_room uuid) TO service_role;
GRANT ALL ON FUNCTION public.dir_unassign_room(p_room uuid) TO authenticated;

-- Name: FUNCTION dir_update_settings(p jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_update_settings(p jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_update_settings(p jsonb) TO service_role;
GRANT ALL ON FUNCTION public.dir_update_settings(p jsonb) TO authenticated;

-- Name: FUNCTION dir_update_student(p_student uuid, p_name text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.dir_update_student(p_student uuid, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.dir_update_student(p_student uuid, p_name text) TO service_role;
GRANT ALL ON FUNCTION public.dir_update_student(p_student uuid, p_name text) TO authenticated;

-- Name: FUNCTION duplicate_course(p_course_id uuid, p_target_room_id uuid, p_title text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.duplicate_course(p_course_id uuid, p_target_room_id uuid, p_title text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.duplicate_course(p_course_id uuid, p_target_room_id uuid, p_title text) TO authenticated;
GRANT ALL ON FUNCTION public.duplicate_course(p_course_id uuid, p_target_room_id uuid, p_title text) TO service_role;

-- Name: FUNCTION duplicate_exam(p_exam_id uuid, p_target_course_id uuid, p_title text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.duplicate_exam(p_exam_id uuid, p_target_course_id uuid, p_title text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.duplicate_exam(p_exam_id uuid, p_target_course_id uuid, p_title text) TO authenticated;
GRANT ALL ON FUNCTION public.duplicate_exam(p_exam_id uuid, p_target_course_id uuid, p_title text) TO service_role;

-- Name: FUNCTION duplicate_exercise(p_exercise_id uuid, p_target_course_id uuid, p_title text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.duplicate_exercise(p_exercise_id uuid, p_target_course_id uuid, p_title text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.duplicate_exercise(p_exercise_id uuid, p_target_course_id uuid, p_title text) TO authenticated;
GRANT ALL ON FUNCTION public.duplicate_exercise(p_exercise_id uuid, p_target_course_id uuid, p_title text) TO service_role;

-- Name: FUNCTION duplicate_room(p_room uuid, p_name text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.duplicate_room(p_room uuid, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.duplicate_room(p_room uuid, p_name text) TO authenticated;
GRANT ALL ON FUNCTION public.duplicate_room(p_room uuid, p_name text) TO service_role;

-- Name: FUNCTION effective_permissions(uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.effective_permissions(uid uuid) TO anon;
GRANT ALL ON FUNCTION public.effective_permissions(uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.effective_permissions(uid uuid) TO service_role;

-- Name: FUNCTION enforce_course_material(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.enforce_course_material() TO anon;
GRANT ALL ON FUNCTION public.enforce_course_material() TO authenticated;
GRANT ALL ON FUNCTION public.enforce_course_material() TO service_role;

-- Name: FUNCTION enforce_exam_quota(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.enforce_exam_quota() TO anon;
GRANT ALL ON FUNCTION public.enforce_exam_quota() TO authenticated;
GRANT ALL ON FUNCTION public.enforce_exam_quota() TO service_role;

-- Name: FUNCTION enforce_room_quota(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.enforce_room_quota() TO anon;
GRANT ALL ON FUNCTION public.enforce_room_quota() TO authenticated;
GRANT ALL ON FUNCTION public.enforce_room_quota() TO service_role;

-- Name: FUNCTION est_apply_modules(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_apply_modules(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_apply_modules(p_est uuid) TO service_role;

-- Name: FUNCTION est_brand_json(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_brand_json(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_brand_json(p_est uuid) TO service_role;

-- Name: FUNCTION est_check_class_quota(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_check_class_quota(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_check_class_quota(p_est uuid) TO service_role;
GRANT ALL ON FUNCTION public.est_check_class_quota(p_est uuid) TO authenticated;

-- Name: FUNCTION est_check_slug(p_slug text, p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_check_slug(p_slug text, p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_check_slug(p_slug text, p_est uuid) TO service_role;

-- Name: FUNCTION est_class_count(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_class_count(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_class_count(p_est uuid) TO service_role;

-- Name: FUNCTION est_features(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_features(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_features(p_est uuid) TO service_role;

-- Name: FUNCTION est_log_add(p_est uuid, p_action text, p_target text, p_details jsonb, p_actor uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_log_add(p_est uuid, p_action text, p_target text, p_details jsonb, p_actor uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_log_add(p_est uuid, p_action text, p_target text, p_details jsonb, p_actor uuid) TO service_role;

-- Name: FUNCTION est_make_slug(p_name text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_make_slug(p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_make_slug(p_name text) TO service_role;

-- Name: FUNCTION est_merge_modules(a jsonb, b jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_merge_modules(a jsonb, b jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_merge_modules(a jsonb, b jsonb) TO service_role;

-- Name: FUNCTION est_modules(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_modules(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_modules(p_est uuid) TO service_role;
GRANT ALL ON FUNCTION public.est_modules(p_est uuid) TO authenticated;

-- Name: FUNCTION est_of_teacher(uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_of_teacher(uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_of_teacher(uid uuid) TO service_role;
GRANT ALL ON FUNCTION public.est_of_teacher(uid uuid) TO authenticated;

-- Name: FUNCTION est_place_student(p_est uuid, p_student uuid, p_class uuid, p_actor uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_place_student(p_est uuid, p_student uuid, p_class uuid, p_actor uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_place_student(p_est uuid, p_student uuid, p_class uuid, p_actor uuid) TO service_role;

-- Name: FUNCTION est_plain(p text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_plain(p text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_plain(p text) TO service_role;

-- Name: FUNCTION est_quiz_marks(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_quiz_marks(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_quiz_marks(p_est uuid) TO service_role;

-- Name: FUNCTION est_require(p_kind text, p_id uuid, p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_require(p_kind text, p_id uuid, p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_require(p_kind text, p_id uuid, p_est uuid) TO service_role;

-- Name: FUNCTION est_room_name(p_class text, p_subject text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_room_name(p_class text, p_subject text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_room_name(p_class text, p_subject text) TO service_role;

-- Name: FUNCTION est_slot_json(p_est uuid, p_class uuid, p_teacher uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_slot_json(p_est uuid, p_class uuid, p_teacher uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_slot_json(p_est uuid, p_class uuid, p_teacher uuid) TO service_role;

-- Name: FUNCTION est_status(p_est uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_status(p_est uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_status(p_est uuid) TO service_role;

-- Name: FUNCTION est_sync_class(p_class uuid, p_student uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.est_sync_class(p_class uuid, p_student uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.est_sync_class(p_class uuid, p_student uuid) TO service_role;

-- Name: FUNCTION establishment_brand(p_slug text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.establishment_brand(p_slug text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.establishment_brand(p_slug text) TO service_role;
GRANT ALL ON FUNCTION public.establishment_brand(p_slug text) TO anon;
GRANT ALL ON FUNCTION public.establishment_brand(p_slug text) TO authenticated;

-- Name: FUNCTION establishment_member_defaults(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.establishment_member_defaults() FROM PUBLIC;
GRANT ALL ON FUNCTION public.establishment_member_defaults() TO service_role;

-- Name: FUNCTION establishment_quota_guard(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.establishment_quota_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.establishment_quota_guard() TO service_role;

-- Name: FUNCTION grade_quiz_answers(p_grades jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.grade_quiz_answers(p_grades jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.grade_quiz_answers(p_grades jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.grade_quiz_answers(p_grades jsonb) TO service_role;

-- Name: FUNCTION guard_profile_role(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.guard_profile_role() TO anon;
GRANT ALL ON FUNCTION public.guard_profile_role() TO authenticated;
GRANT ALL ON FUNCTION public.guard_profile_role() TO service_role;

-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.handle_new_user() TO anon;
GRANT ALL ON FUNCTION public.handle_new_user() TO authenticated;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;

-- Name: FUNCTION has_admin_permission(p_key text, uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.has_admin_permission(p_key text, uid uuid) TO anon;
GRANT ALL ON FUNCTION public.has_admin_permission(p_key text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.has_admin_permission(p_key text, uid uuid) TO service_role;

-- Name: FUNCTION has_permission(p_key text, uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.has_permission(p_key text, uid uuid) TO anon;
GRANT ALL ON FUNCTION public.has_permission(p_key text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.has_permission(p_key text, uid uuid) TO service_role;

-- Name: FUNCTION homework_module_on(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.homework_module_on() TO anon;
GRANT ALL ON FUNCTION public.homework_module_on() TO authenticated;
GRANT ALL ON FUNCTION public.homework_module_on() TO service_role;

-- Name: FUNCTION in_room(p_room_id uuid, p_uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.in_room(p_room_id uuid, p_uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.in_room(p_room_id uuid, p_uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.in_room(p_room_id uuid, p_uid uuid) TO service_role;

-- Name: FUNCTION is_admin(uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.is_admin(uid uuid) TO anon;
GRANT ALL ON FUNCTION public.is_admin(uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_admin(uid uuid) TO service_role;

-- Name: FUNCTION is_my_temporary_password(p_password text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.is_my_temporary_password(p_password text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_my_temporary_password(p_password text) TO authenticated;
GRANT ALL ON FUNCTION public.is_my_temporary_password(p_password text) TO service_role;

-- Name: FUNCTION is_professor(uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.is_professor(uid uuid) TO anon;
GRANT ALL ON FUNCTION public.is_professor(uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_professor(uid uuid) TO service_role;

-- Name: FUNCTION lab3d_features(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.lab3d_features() FROM PUBLIC;
GRANT ALL ON FUNCTION public.lab3d_features() TO authenticated;
GRANT ALL ON FUNCTION public.lab3d_features() TO service_role;

-- Name: FUNCTION lab3d_viewed(p_scene uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.lab3d_viewed(p_scene uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.lab3d_viewed(p_scene uuid) TO authenticated;
GRANT ALL ON FUNCTION public.lab3d_viewed(p_scene uuid) TO service_role;

-- Name: FUNCTION library_import(p_item uuid, p_room uuid, p_course uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.library_import(p_item uuid, p_room uuid, p_course uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.library_import(p_item uuid, p_room uuid, p_course uuid) TO authenticated;
GRANT ALL ON FUNCTION public.library_import(p_item uuid, p_room uuid, p_course uuid) TO service_role;

-- Name: FUNCTION library_publish(p_kind text, p_source uuid, p_description text, p_level text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.library_publish(p_kind text, p_source uuid, p_description text, p_level text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.library_publish(p_kind text, p_source uuid, p_description text, p_level text) TO authenticated;
GRANT ALL ON FUNCTION public.library_publish(p_kind text, p_source uuid, p_description text, p_level text) TO service_role;

-- Name: FUNCTION library_review(p_item uuid, p_approve boolean, p_note text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.library_review(p_item uuid, p_approve boolean, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.library_review(p_item uuid, p_approve boolean, p_note text) TO authenticated;
GRANT ALL ON FUNCTION public.library_review(p_item uuid, p_approve boolean, p_note text) TO service_role;

-- Name: FUNCTION live_answer(p_session_id uuid, p_question_id uuid, p_option_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.live_answer(p_session_id uuid, p_question_id uuid, p_option_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.live_answer(p_session_id uuid, p_question_id uuid, p_option_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.live_answer(p_session_id uuid, p_question_id uuid, p_option_id uuid) TO service_role;

-- Name: FUNCTION live_open(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.live_open() FROM PUBLIC;
GRANT ALL ON FUNCTION public.live_open() TO authenticated;
GRANT ALL ON FUNCTION public.live_open() TO service_role;

-- Name: FUNCTION live_restart_question(p_session uuid, p_index integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.live_restart_question(p_session uuid, p_index integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.live_restart_question(p_session uuid, p_index integer) TO authenticated;
GRANT ALL ON FUNCTION public.live_restart_question(p_session uuid, p_index integer) TO service_role;

-- Name: FUNCTION live_state(p_session_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.live_state(p_session_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.live_state(p_session_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.live_state(p_session_id uuid) TO service_role;

-- Name: FUNCTION meet_can_host(p_room uuid, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_can_host(p_room uuid, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_can_host(p_room uuid, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_can_host(p_room uuid, uid uuid) TO service_role;

-- Name: FUNCTION meet_can_see(p_meeting uuid, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_can_see(p_meeting uuid, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_can_see(p_meeting uuid, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_can_see(p_meeting uuid, uid uuid) TO service_role;

-- Name: TABLE meetings; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.meetings TO anon;
GRANT ALL ON TABLE public.meetings TO authenticated;
GRANT ALL ON TABLE public.meetings TO service_role;

-- Name: FUNCTION meet_cancel(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_cancel(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_cancel(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_cancel(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_create(p_room uuid, p_title text, p_start_now boolean, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_create(p_room uuid, p_title text, p_start_now boolean, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_create(p_room uuid, p_title text, p_start_now boolean, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.meet_create(p_room uuid, p_title text, p_start_now boolean, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb) TO service_role;

-- Name: FUNCTION meet_delete(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_delete(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_delete(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_delete(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_delete_message(p_message uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_delete_message(p_message uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_delete_message(p_message uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_delete_message(p_message uuid) TO service_role;

-- Name: FUNCTION meet_end(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_end(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_end(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_end(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_expire(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_expire() FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_expire() TO service_role;

-- Name: FUNCTION meet_heartbeat(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_heartbeat(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_heartbeat(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_heartbeat(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_join(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_join(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_join(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_join(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_kick(p_meeting uuid, p_user uuid, p_allow boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_kick(p_meeting uuid, p_user uuid, p_allow boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_kick(p_meeting uuid, p_user uuid, p_allow boolean) TO authenticated;
GRANT ALL ON FUNCTION public.meet_kick(p_meeting uuid, p_user uuid, p_allow boolean) TO service_role;

-- Name: FUNCTION meet_leave(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_leave(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_leave(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_leave(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_list(p_room uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_list(p_room uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_list(p_room uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_list(p_room uuid) TO service_role;

-- Name: FUNCTION meet_module_on(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_module_on() FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_module_on() TO authenticated;
GRANT ALL ON FUNCTION public.meet_module_on() TO service_role;

-- Name: FUNCTION meet_notify(m public.meetings, p_title text, p_message text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_notify(m public.meetings, p_title text, p_message text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_notify(m public.meetings, p_title text, p_message text) TO service_role;

-- Name: FUNCTION meet_report(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_report(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_report(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_report(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_start(p_meeting uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_start(p_meeting uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_start(p_meeting uuid) TO authenticated;
GRANT ALL ON FUNCTION public.meet_start(p_meeting uuid) TO service_role;

-- Name: FUNCTION meet_update(p_meeting uuid, p_title text, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.meet_update(p_meeting uuid, p_title text, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.meet_update(p_meeting uuid, p_title text, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.meet_update(p_meeting uuid, p_title text, p_scheduled_at timestamp with time zone, p_duration integer, p_description text, p_settings jsonb) TO service_role;

-- Name: FUNCTION my_access(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.my_access() TO anon;
GRANT ALL ON FUNCTION public.my_access() TO authenticated;
GRANT ALL ON FUNCTION public.my_access() TO service_role;

-- Name: FUNCTION my_establishment_brand(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.my_establishment_brand() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_establishment_brand() TO service_role;
GRANT ALL ON FUNCTION public.my_establishment_brand() TO authenticated;

-- Name: FUNCTION my_progress(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.my_progress() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_progress() TO authenticated;
GRANT ALL ON FUNCTION public.my_progress() TO service_role;

-- Name: FUNCTION my_referral_code(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.my_referral_code() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_referral_code() TO authenticated;
GRANT ALL ON FUNCTION public.my_referral_code() TO service_role;

-- Name: FUNCTION my_referrals(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.my_referrals() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_referrals() TO authenticated;
GRANT ALL ON FUNCTION public.my_referrals() TO service_role;

-- Name: FUNCTION my_timetable(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.my_timetable() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_timetable() TO service_role;
GRANT ALL ON FUNCTION public.my_timetable() TO authenticated;

-- Name: FUNCTION my_week_summary(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.my_week_summary() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_week_summary() TO authenticated;
GRANT ALL ON FUNCTION public.my_week_summary() TO service_role;

-- Name: FUNCTION override_source_guard(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.override_source_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.override_source_guard() TO service_role;

-- Name: FUNCTION owns_room(p_room_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.owns_room(p_room_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.owns_room(p_room_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.owns_room(p_room_id uuid) TO service_role;

-- Name: FUNCTION paper_exam_column(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.paper_exam_column() FROM PUBLIC;
GRANT ALL ON FUNCTION public.paper_exam_column() TO service_role;

-- Name: FUNCTION paper_exam_mark_to_gradebook(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.paper_exam_mark_to_gradebook() FROM PUBLIC;
GRANT ALL ON FUNCTION public.paper_exam_mark_to_gradebook() TO service_role;

-- Name: FUNCTION paper_exam_zero_rule(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.paper_exam_zero_rule() FROM PUBLIC;
GRANT ALL ON FUNCTION public.paper_exam_zero_rule() TO service_role;

-- Name: FUNCTION parent_can_message(p_token text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.parent_can_message(p_token text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.parent_can_message(p_token text) TO anon;
GRANT ALL ON FUNCTION public.parent_can_message(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.parent_can_message(p_token text) TO service_role;

-- Name: FUNCTION parent_report(p_token text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.parent_report(p_token text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.parent_report(p_token text) TO anon;
GRANT ALL ON FUNCTION public.parent_report(p_token text) TO authenticated;
GRANT ALL ON FUNCTION public.parent_report(p_token text) TO service_role;

-- Name: FUNCTION parent_send_message(p_token text, p_name text, p_body text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.parent_send_message(p_token text, p_name text, p_body text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.parent_send_message(p_token text, p_name text, p_body text) TO anon;
GRANT ALL ON FUNCTION public.parent_send_message(p_token text, p_name text, p_body text) TO authenticated;
GRANT ALL ON FUNCTION public.parent_send_message(p_token text, p_name text, p_body text) TO service_role;

-- Name: FUNCTION permission_follow_full_modules(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.permission_follow_full_modules() TO anon;
GRANT ALL ON FUNCTION public.permission_follow_full_modules() TO authenticated;
GRANT ALL ON FUNCTION public.permission_follow_full_modules() TO service_role;

-- Name: FUNCTION plan_module_fill(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.plan_module_fill() TO anon;
GRANT ALL ON FUNCTION public.plan_module_fill() TO authenticated;
GRANT ALL ON FUNCTION public.plan_module_fill() TO service_role;

-- Name: FUNCTION plan_permission_unfull(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.plan_permission_unfull() TO anon;
GRANT ALL ON FUNCTION public.plan_permission_unfull() TO authenticated;
GRANT ALL ON FUNCTION public.plan_permission_unfull() TO service_role;

-- Name: FUNCTION profile_protect_student_fields(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.profile_protect_student_fields() TO anon;
GRANT ALL ON FUNCTION public.profile_protect_student_fields() TO authenticated;
GRANT ALL ON FUNCTION public.profile_protect_student_fields() TO service_role;

-- Name: FUNCTION profile_room_to_establishment(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.profile_room_to_establishment() FROM PUBLIC;
GRANT ALL ON FUNCTION public.profile_room_to_establishment() TO service_role;

-- Name: FUNCTION publish_at_guard(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.publish_at_guard() TO anon;
GRANT ALL ON FUNCTION public.publish_at_guard() TO authenticated;
GRANT ALL ON FUNCTION public.publish_at_guard() TO service_role;

-- Name: FUNCTION publish_scheduled_content(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.publish_scheduled_content() FROM PUBLIC;
GRANT ALL ON FUNCTION public.publish_scheduled_content() TO authenticated;
GRANT ALL ON FUNCTION public.publish_scheduled_content() TO service_role;

-- Name: FUNCTION quiz_available_until(p_description text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.quiz_available_until(p_description text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.quiz_available_until(p_description text) TO authenticated;
GRANT ALL ON FUNCTION public.quiz_available_until(p_description text) TO service_role;

-- Name: FUNCTION quiz_options_for_student(p_exam_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.quiz_options_for_student(p_exam_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.quiz_options_for_student(p_exam_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.quiz_options_for_student(p_exam_id uuid) TO service_role;

-- Name: FUNCTION quiz_review_for_student(p_submission_id uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.quiz_review_for_student(p_submission_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.quiz_review_for_student(p_submission_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.quiz_review_for_student(p_submission_id uuid) TO service_role;

-- Name: FUNCTION quiz_setting_flag(p_settings jsonb, p_key text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.quiz_setting_flag(p_settings jsonb, p_key text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.quiz_setting_flag(p_settings jsonb, p_key text) TO authenticated;
GRANT ALL ON FUNCTION public.quiz_setting_flag(p_settings jsonb, p_key text) TO service_role;

-- Name: FUNCTION quiz_settings_from_description(p_description text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.quiz_settings_from_description(p_description text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.quiz_settings_from_description(p_description text) TO authenticated;
GRANT ALL ON FUNCTION public.quiz_settings_from_description(p_description text) TO service_role;

-- Name: FUNCTION quiz_student_can_access(p_exam_id uuid, p_uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.quiz_student_can_access(p_exam_id uuid, p_uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.quiz_student_can_access(p_exam_id uuid, p_uid uuid) TO service_role;

-- Name: FUNCTION quota_limit(p_key text, uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.quota_limit(p_key text, uid uuid) TO anon;
GRANT ALL ON FUNCTION public.quota_limit(p_key text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.quota_limit(p_key text, uid uuid) TO service_role;

-- Name: FUNCTION quota_usage(p_key text, uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.quota_usage(p_key text, uid uuid) TO anon;
GRANT ALL ON FUNCTION public.quota_usage(p_key text, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.quota_usage(p_key text, uid uuid) TO service_role;

-- Name: FUNCTION raise_access_error(p_key text, p_quota boolean); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.raise_access_error(p_key text, p_quota boolean) TO anon;
GRANT ALL ON FUNCTION public.raise_access_error(p_key text, p_quota boolean) TO authenticated;
GRANT ALL ON FUNCTION public.raise_access_error(p_key text, p_quota boolean) TO service_role;

-- Name: FUNCTION record_paper_submission(p_exam_id uuid, p_student_id uuid, p_answers jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.record_paper_submission(p_exam_id uuid, p_student_id uuid, p_answers jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_paper_submission(p_exam_id uuid, p_student_id uuid, p_answers jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.record_paper_submission(p_exam_id uuid, p_student_id uuid, p_answers jsonb) TO service_role;

-- Name: FUNCTION reorder_courses(p_room uuid, p_ids uuid[]); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.reorder_courses(p_room uuid, p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reorder_courses(p_room uuid, p_ids uuid[]) TO authenticated;
GRANT ALL ON FUNCTION public.reorder_courses(p_room uuid, p_ids uuid[]) TO service_role;

-- Name: FUNCTION require_permission(p_key text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.require_permission(p_key text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.require_permission(p_key text) TO authenticated;
GRANT ALL ON FUNCTION public.require_permission(p_key text) TO service_role;

-- Name: FUNCTION review_exercise_submission(p_submission_id uuid, p_grade numeric, p_max_grade numeric, p_feedback text, p_correction_files jsonb, p_return boolean); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.review_exercise_submission(p_submission_id uuid, p_grade numeric, p_max_grade numeric, p_feedback text, p_correction_files jsonb, p_return boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.review_exercise_submission(p_submission_id uuid, p_grade numeric, p_max_grade numeric, p_feedback text, p_correction_files jsonb, p_return boolean) TO authenticated;
GRANT ALL ON FUNCTION public.review_exercise_submission(p_submission_id uuid, p_grade numeric, p_max_grade numeric, p_feedback text, p_correction_files jsonb, p_return boolean) TO service_role;

-- Name: FUNCTION room_student_passwords(p_room uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.room_student_passwords(p_room uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.room_student_passwords(p_room uuid) TO authenticated;
GRANT ALL ON FUNCTION public.room_student_passwords(p_room uuid) TO service_role;

-- Name: FUNCTION rooms_archive_guard(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.rooms_archive_guard() TO anon;
GRANT ALL ON FUNCTION public.rooms_archive_guard() TO authenticated;
GRANT ALL ON FUNCTION public.rooms_archive_guard() TO service_role;

-- Name: FUNCTION rooms_establishment_guard(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.rooms_establishment_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.rooms_establishment_guard() TO service_role;

-- Name: FUNCTION send_renewal_reminders(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.send_renewal_reminders() FROM PUBLIC;
GRANT ALL ON FUNCTION public.send_renewal_reminders() TO authenticated;
GRANT ALL ON FUNCTION public.send_renewal_reminders() TO service_role;

-- Name: FUNCTION send_student_reminders(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.send_student_reminders() FROM PUBLIC;
GRANT ALL ON FUNCTION public.send_student_reminders() TO service_role;

-- Name: FUNCTION send_subscription_reminders(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.send_subscription_reminders() FROM PUBLIC;
GRANT ALL ON FUNCTION public.send_subscription_reminders() TO service_role;

-- Name: FUNCTION set_enrollment_room_id(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.set_enrollment_room_id() TO anon;
GRANT ALL ON FUNCTION public.set_enrollment_room_id() TO authenticated;
GRANT ALL ON FUNCTION public.set_enrollment_room_id() TO service_role;

-- Name: FUNCTION short_number(p numeric); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.short_number(p numeric) TO anon;
GRANT ALL ON FUNCTION public.short_number(p numeric) TO authenticated;
GRANT ALL ON FUNCTION public.short_number(p numeric) TO service_role;

-- Name: FUNCTION student_features(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.student_features() FROM PUBLIC;
GRANT ALL ON FUNCTION public.student_features() TO authenticated;
GRANT ALL ON FUNCTION public.student_features() TO service_role;

-- Name: FUNCTION student_login_email(p_username text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.student_login_email(p_username text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.student_login_email(p_username text) TO anon;
GRANT ALL ON FUNCTION public.student_login_email(p_username text) TO authenticated;
GRANT ALL ON FUNCTION public.student_login_email(p_username text) TO service_role;

-- Name: FUNCTION student_notes_guard(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.student_notes_guard() TO anon;
GRANT ALL ON FUNCTION public.student_notes_guard() TO authenticated;
GRANT ALL ON FUNCTION public.student_notes_guard() TO service_role;

-- Name: FUNCTION student_teacher_can(p_key text, p_student uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.student_teacher_can(p_key text, p_student uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.student_teacher_can(p_key text, p_student uuid) TO authenticated;
GRANT ALL ON FUNCTION public.student_teacher_can(p_key text, p_student uuid) TO service_role;

-- Name: FUNCTION submit_exercise(p_exercise_id uuid, p_files jsonb, p_note text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.submit_exercise(p_exercise_id uuid, p_files jsonb, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.submit_exercise(p_exercise_id uuid, p_files jsonb, p_note text) TO authenticated;
GRANT ALL ON FUNCTION public.submit_exercise(p_exercise_id uuid, p_files jsonb, p_note text) TO service_role;

-- Name: FUNCTION submit_quiz_attempt(p_exam_id uuid, p_answers jsonb, p_time_taken_minutes integer, p_anti_cheat_events integer, p_anti_cheat_log jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.submit_quiz_attempt(p_exam_id uuid, p_answers jsonb, p_time_taken_minutes integer, p_anti_cheat_events integer, p_anti_cheat_log jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.submit_quiz_attempt(p_exam_id uuid, p_answers jsonb, p_time_taken_minutes integer, p_anti_cheat_events integer, p_anti_cheat_log jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.submit_quiz_attempt(p_exam_id uuid, p_answers jsonb, p_time_taken_minutes integer, p_anti_cheat_events integer, p_anti_cheat_log jsonb) TO service_role;

-- Name: FUNCTION subscription_status(uid uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.subscription_status(uid uuid) TO anon;
GRANT ALL ON FUNCTION public.subscription_status(uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.subscription_status(uid uuid) TO service_role;

-- Name: FUNCTION support_admin_tickets(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_admin_tickets() TO authenticated;
GRANT ALL ON FUNCTION public.support_admin_tickets() TO service_role;

-- Name: FUNCTION support_attachments_guard(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_attachments_guard() TO anon;
GRANT ALL ON FUNCTION public.support_attachments_guard() TO authenticated;
GRANT ALL ON FUNCTION public.support_attachments_guard() TO service_role;

-- Name: FUNCTION support_can_access_ticket(p_ticket text); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_can_access_ticket(p_ticket text) TO authenticated;
GRANT ALL ON FUNCTION public.support_can_access_ticket(p_ticket text) TO service_role;

-- Name: TABLE support_tickets; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.support_tickets TO anon;
GRANT ALL ON TABLE public.support_tickets TO authenticated;
GRANT ALL ON TABLE public.support_tickets TO service_role;

-- Name: FUNCTION support_create_ticket(p_subject text, p_category text, p_body text, p_priority text); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_create_ticket(p_subject text, p_category text, p_body text, p_priority text) TO authenticated;
GRANT ALL ON FUNCTION public.support_create_ticket(p_subject text, p_category text, p_body text, p_priority text) TO service_role;

-- Name: FUNCTION support_mark_read(p_ticket uuid); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_mark_read(p_ticket uuid) TO authenticated;
GRANT ALL ON FUNCTION public.support_mark_read(p_ticket uuid) TO service_role;

-- Name: FUNCTION support_message_after(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_message_after() TO anon;
GRANT ALL ON FUNCTION public.support_message_after() TO authenticated;
GRANT ALL ON FUNCTION public.support_message_after() TO service_role;

-- Name: FUNCTION support_preview(p_body text, p_att jsonb, p_loc jsonb); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_preview(p_body text, p_att jsonb, p_loc jsonb) TO anon;
GRANT ALL ON FUNCTION public.support_preview(p_body text, p_att jsonb, p_loc jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.support_preview(p_body text, p_att jsonb, p_loc jsonb) TO service_role;

-- Name: FUNCTION support_ticket_guard(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_ticket_guard() TO anon;
GRANT ALL ON FUNCTION public.support_ticket_guard() TO authenticated;
GRANT ALL ON FUNCTION public.support_ticket_guard() TO service_role;

-- Name: FUNCTION support_unread_count(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.support_unread_count() TO authenticated;
GRANT ALL ON FUNCTION public.support_unread_count() TO service_role;

-- Name: FUNCTION teacher_today(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.teacher_today() FROM PUBLIC;
GRANT ALL ON FUNCTION public.teacher_today() TO authenticated;
GRANT ALL ON FUNCTION public.teacher_today() TO service_role;

-- Name: FUNCTION teacher_today_core(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.teacher_today_core() FROM PUBLIC;
GRANT ALL ON FUNCTION public.teacher_today_core() TO service_role;

-- Name: FUNCTION teacher_week_counts(p_prof uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.teacher_week_counts(p_prof uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.teacher_week_counts(p_prof uuid) TO service_role;

-- Name: FUNCTION teacher_weekly_digest(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.teacher_weekly_digest() FROM PUBLIC;
GRANT ALL ON FUNCTION public.teacher_weekly_digest() TO service_role;

-- Name: FUNCTION touch_updated_at(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.touch_updated_at() TO anon;
GRANT ALL ON FUNCTION public.touch_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.touch_updated_at() TO service_role;

-- Name: FUNCTION transfer_student(p_student uuid, p_to_room uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.transfer_student(p_student uuid, p_to_room uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.transfer_student(p_student uuid, p_to_room uuid) TO authenticated;
GRANT ALL ON FUNCTION public.transfer_student(p_student uuid, p_to_room uuid) TO service_role;

-- Name: FUNCTION try_uuid(p text); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.try_uuid(p text) TO anon;
GRANT ALL ON FUNCTION public.try_uuid(p text) TO authenticated;
GRANT ALL ON FUNCTION public.try_uuid(p text) TO service_role;

-- Name: FUNCTION update_session_duration(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.update_session_duration() TO anon;
GRANT ALL ON FUNCTION public.update_session_duration() TO authenticated;
GRANT ALL ON FUNCTION public.update_session_duration() TO service_role;

-- Name: FUNCTION update_updated_at_column(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.update_updated_at_column() TO anon;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO authenticated;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;

-- Name: FUNCTION wb_before_update(); Type: ACL; Schema: public; Owner: -

GRANT ALL ON FUNCTION public.wb_before_update() TO anon;
GRANT ALL ON FUNCTION public.wb_before_update() TO authenticated;
GRANT ALL ON FUNCTION public.wb_before_update() TO service_role;

-- Name: FUNCTION wb_owns_room(p_room uuid, uid uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.wb_owns_room(p_room uuid, uid uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.wb_owns_room(p_room uuid, uid uuid) TO authenticated;
GRANT ALL ON FUNCTION public.wb_owns_room(p_room uuid, uid uuid) TO service_role;

-- Name: TABLE ai_exam_jobs; Type: ACL; Schema: public; Owner: -

GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE ON TABLE public.ai_exam_jobs TO anon;
GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE ON TABLE public.ai_exam_jobs TO authenticated;
GRANT ALL ON TABLE public.ai_exam_jobs TO service_role;

-- Name: COLUMN ai_exam_jobs.setup; Type: ACL; Schema: public; Owner: -

GRANT UPDATE(setup) ON TABLE public.ai_exam_jobs TO authenticated;

-- Name: COLUMN ai_exam_jobs.exercises; Type: ACL; Schema: public; Owner: -

GRANT UPDATE(exercises) ON TABLE public.ai_exam_jobs TO authenticated;

-- Name: TABLE ai_jobs; Type: ACL; Schema: public; Owner: -

GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE ON TABLE public.ai_jobs TO anon;
GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE ON TABLE public.ai_jobs TO authenticated;
GRANT ALL ON TABLE public.ai_jobs TO service_role;

-- Name: COLUMN ai_jobs.meta; Type: ACL; Schema: public; Owner: -

GRANT UPDATE(meta) ON TABLE public.ai_jobs TO authenticated;

-- Name: TABLE ai_usage; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.ai_usage TO anon;
GRANT ALL ON TABLE public.ai_usage TO authenticated;
GRANT ALL ON TABLE public.ai_usage TO service_role;

-- Name: TABLE announcement_dismissals; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.announcement_dismissals TO anon;
GRANT ALL ON TABLE public.announcement_dismissals TO authenticated;
GRANT ALL ON TABLE public.announcement_dismissals TO service_role;

-- Name: TABLE app_settings; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.app_settings TO anon;
GRANT ALL ON TABLE public.app_settings TO authenticated;
GRANT ALL ON TABLE public.app_settings TO service_role;

-- Name: TABLE app_settings_history; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.app_settings_history TO anon;
GRANT ALL ON TABLE public.app_settings_history TO authenticated;
GRANT ALL ON TABLE public.app_settings_history TO service_role;

-- Name: SEQUENCE app_settings_history_id_seq; Type: ACL; Schema: public; Owner: -

GRANT ALL ON SEQUENCE public.app_settings_history_id_seq TO anon;
GRANT ALL ON SEQUENCE public.app_settings_history_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.app_settings_history_id_seq TO service_role;

-- Name: TABLE applied_migrations; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.applied_migrations TO anon;
GRANT ALL ON TABLE public.applied_migrations TO authenticated;
GRANT ALL ON TABLE public.applied_migrations TO service_role;

-- Name: TABLE attendance; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.attendance TO anon;
GRANT ALL ON TABLE public.attendance TO authenticated;
GRANT ALL ON TABLE public.attendance TO service_role;

-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.audit_log TO authenticated;
GRANT ALL ON TABLE public.audit_log TO service_role;

-- Name: SEQUENCE audit_log_id_seq; Type: ACL; Schema: public; Owner: -

GRANT ALL ON SEQUENCE public.audit_log_id_seq TO anon;
GRANT ALL ON SEQUENCE public.audit_log_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.audit_log_id_seq TO service_role;

-- Name: TABLE chat_conversations; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.chat_conversations TO authenticated;
GRANT ALL ON TABLE public.chat_conversations TO service_role;

-- Name: TABLE chat_messages; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.chat_messages TO authenticated;
GRANT ALL ON TABLE public.chat_messages TO service_role;

-- Name: TABLE chat_reactions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.chat_reactions TO authenticated;
GRANT ALL ON TABLE public.chat_reactions TO service_role;

-- Name: TABLE chat_settings; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.chat_settings TO authenticated;
GRANT ALL ON TABLE public.chat_settings TO service_role;

-- Name: TABLE class_document_files; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.class_document_files TO anon;
GRANT ALL ON TABLE public.class_document_files TO authenticated;
GRANT ALL ON TABLE public.class_document_files TO service_role;

-- Name: TABLE class_documents; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.class_documents TO anon;
GRANT ALL ON TABLE public.class_documents TO authenticated;
GRANT ALL ON TABLE public.class_documents TO service_role;

-- Name: TABLE class_whiteboards; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.class_whiteboards TO anon;
GRANT ALL ON TABLE public.class_whiteboards TO authenticated;
GRANT ALL ON TABLE public.class_whiteboards TO service_role;

-- Name: TABLE course_materials; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.course_materials TO anon;
GRANT ALL ON TABLE public.course_materials TO authenticated;
GRANT ALL ON TABLE public.course_materials TO service_role;

-- Name: TABLE course_progress; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.course_progress TO anon;
GRANT ALL ON TABLE public.course_progress TO authenticated;
GRANT ALL ON TABLE public.course_progress TO service_role;

-- Name: TABLE courses; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.courses TO anon;
GRANT ALL ON TABLE public.courses TO authenticated;
GRANT ALL ON TABLE public.courses TO service_role;

-- Name: TABLE enrollments; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.enrollments TO anon;
GRANT ALL ON TABLE public.enrollments TO authenticated;
GRANT ALL ON TABLE public.enrollments TO service_role;

-- Name: TABLE establishment_announcements; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishment_announcements TO service_role;
GRANT SELECT ON TABLE public.establishment_announcements TO authenticated;

-- Name: TABLE establishment_classes; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishment_classes TO service_role;
GRANT SELECT ON TABLE public.establishment_classes TO authenticated;

-- Name: TABLE establishment_log; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishment_log TO service_role;
GRANT SELECT ON TABLE public.establishment_log TO authenticated;

-- Name: SEQUENCE establishment_log_id_seq; Type: ACL; Schema: public; Owner: -

GRANT ALL ON SEQUENCE public.establishment_log_id_seq TO anon;
GRANT ALL ON SEQUENCE public.establishment_log_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.establishment_log_id_seq TO service_role;

-- Name: TABLE establishment_members; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishment_members TO service_role;
GRANT SELECT ON TABLE public.establishment_members TO authenticated;

-- Name: TABLE establishment_students; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishment_students TO service_role;
GRANT SELECT ON TABLE public.establishment_students TO authenticated;

-- Name: TABLE establishment_timetable; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.establishment_timetable TO service_role;
GRANT SELECT ON TABLE public.establishment_timetable TO authenticated;

-- Name: TABLE exams; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.exams TO anon;
GRANT ALL ON TABLE public.exams TO authenticated;
GRANT ALL ON TABLE public.exams TO service_role;

-- Name: TABLE exercise_materials; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.exercise_materials TO anon;
GRANT ALL ON TABLE public.exercise_materials TO authenticated;
GRANT ALL ON TABLE public.exercise_materials TO service_role;

-- Name: TABLE exercise_submissions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.exercise_submissions TO anon;
GRANT ALL ON TABLE public.exercise_submissions TO authenticated;
GRANT ALL ON TABLE public.exercise_submissions TO service_role;

-- Name: TABLE exercises; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.exercises TO anon;
GRANT ALL ON TABLE public.exercises TO authenticated;
GRANT ALL ON TABLE public.exercises TO service_role;

-- Name: TABLE gradebook_columns; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.gradebook_columns TO anon;
GRANT ALL ON TABLE public.gradebook_columns TO authenticated;
GRANT ALL ON TABLE public.gradebook_columns TO service_role;

-- Name: TABLE gradebook_marks; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.gradebook_marks TO anon;
GRANT ALL ON TABLE public.gradebook_marks TO authenticated;
GRANT ALL ON TABLE public.gradebook_marks TO service_role;

-- Name: TABLE lab3d_scenes; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.lab3d_scenes TO anon;
GRANT ALL ON TABLE public.lab3d_scenes TO authenticated;
GRANT ALL ON TABLE public.lab3d_scenes TO service_role;

-- Name: TABLE lesson_log; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.lesson_log TO anon;
GRANT ALL ON TABLE public.lesson_log TO authenticated;
GRANT ALL ON TABLE public.lesson_log TO service_role;

-- Name: TABLE lesson_plans; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.lesson_plans TO anon;
GRANT ALL ON TABLE public.lesson_plans TO authenticated;
GRANT ALL ON TABLE public.lesson_plans TO service_role;

-- Name: TABLE library_items; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.library_items TO anon;
GRANT ALL ON TABLE public.library_items TO authenticated;
GRANT ALL ON TABLE public.library_items TO service_role;

-- Name: TABLE live_answers; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.live_answers TO anon;
GRANT ALL ON TABLE public.live_answers TO authenticated;
GRANT ALL ON TABLE public.live_answers TO service_role;

-- Name: TABLE live_sessions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.live_sessions TO anon;
GRANT ALL ON TABLE public.live_sessions TO authenticated;
GRANT ALL ON TABLE public.live_sessions TO service_role;

-- Name: TABLE meeting_attendance; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.meeting_attendance TO anon;
GRANT ALL ON TABLE public.meeting_attendance TO authenticated;
GRANT ALL ON TABLE public.meeting_attendance TO service_role;

-- Name: TABLE meeting_messages; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.meeting_messages TO anon;
GRANT ALL ON TABLE public.meeting_messages TO authenticated;
GRANT ALL ON TABLE public.meeting_messages TO service_role;

-- Name: TABLE notifications; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.notifications TO anon;
GRANT ALL ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;

-- Name: TABLE paper_exam_marks; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.paper_exam_marks TO authenticated;
GRANT ALL ON TABLE public.paper_exam_marks TO service_role;

-- Name: TABLE paper_exams; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.paper_exams TO authenticated;
GRANT ALL ON TABLE public.paper_exams TO service_role;

-- Name: TABLE parent_links; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.parent_links TO anon;
GRANT ALL ON TABLE public.parent_links TO authenticated;
GRANT ALL ON TABLE public.parent_links TO service_role;

-- Name: TABLE parent_messages; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.parent_messages TO anon;
GRANT ALL ON TABLE public.parent_messages TO authenticated;
GRANT ALL ON TABLE public.parent_messages TO service_role;

-- Name: TABLE password_reset_requests; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.password_reset_requests TO anon;
GRANT ALL ON TABLE public.password_reset_requests TO authenticated;
GRANT ALL ON TABLE public.password_reset_requests TO service_role;

-- Name: SEQUENCE payment_receipt_seq; Type: ACL; Schema: public; Owner: -

GRANT ALL ON SEQUENCE public.payment_receipt_seq TO anon;
GRANT ALL ON SEQUENCE public.payment_receipt_seq TO authenticated;
GRANT ALL ON SEQUENCE public.payment_receipt_seq TO service_role;

-- Name: TABLE payments; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.payments TO anon;
GRANT ALL ON TABLE public.payments TO authenticated;
GRANT ALL ON TABLE public.payments TO service_role;

-- Name: TABLE permissions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.permissions TO anon;
GRANT ALL ON TABLE public.permissions TO authenticated;
GRANT ALL ON TABLE public.permissions TO service_role;

-- Name: TABLE plan_modules; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.plan_modules TO anon;
GRANT ALL ON TABLE public.plan_modules TO authenticated;
GRANT ALL ON TABLE public.plan_modules TO service_role;

-- Name: TABLE plan_permissions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.plan_permissions TO anon;
GRANT ALL ON TABLE public.plan_permissions TO authenticated;
GRANT ALL ON TABLE public.plan_permissions TO service_role;

-- Name: TABLE plans; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.plans TO anon;
GRANT ALL ON TABLE public.plans TO authenticated;
GRANT ALL ON TABLE public.plans TO service_role;

-- Name: TABLE profiles; Type: ACL; Schema: public; Owner: -

GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.profiles TO anon;
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,UPDATE ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;

-- Name: COLUMN profiles.id; Type: ACL; Schema: public; Owner: -

GRANT SELECT(id) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.name; Type: ACL; Schema: public; Owner: -

GRANT SELECT(name) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.email; Type: ACL; Schema: public; Owner: -

GRANT SELECT(email) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.role; Type: ACL; Schema: public; Owner: -

GRANT SELECT(role) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.avatar_url; Type: ACL; Schema: public; Owner: -

GRANT SELECT(avatar_url) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.created_at; Type: ACL; Schema: public; Owner: -

GRANT SELECT(created_at) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.updated_at; Type: ACL; Schema: public; Owner: -

GRANT SELECT(updated_at) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.username; Type: ACL; Schema: public; Owner: -

GRANT SELECT(username) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.temporary_password; Type: ACL; Schema: public; Owner: -

GRANT UPDATE(temporary_password) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.room_id; Type: ACL; Schema: public; Owner: -

GRANT SELECT(room_id) ON TABLE public.profiles TO authenticated;

-- Name: TABLE promo_codes; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.promo_codes TO anon;
GRANT ALL ON TABLE public.promo_codes TO authenticated;
GRANT ALL ON TABLE public.promo_codes TO service_role;

-- Name: TABLE question_bank; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.question_bank TO anon;
GRANT ALL ON TABLE public.question_bank TO authenticated;
GRANT ALL ON TABLE public.question_bank TO service_role;

-- Name: TABLE quiz_answers; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.quiz_answers TO anon;
GRANT ALL ON TABLE public.quiz_answers TO authenticated;
GRANT ALL ON TABLE public.quiz_answers TO service_role;

-- Name: TABLE quiz_options; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.quiz_options TO anon;
GRANT ALL ON TABLE public.quiz_options TO authenticated;
GRANT ALL ON TABLE public.quiz_options TO service_role;

-- Name: TABLE quiz_questions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.quiz_questions TO anon;
GRANT ALL ON TABLE public.quiz_questions TO authenticated;
GRANT ALL ON TABLE public.quiz_questions TO service_role;

-- Name: TABLE quiz_submissions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.quiz_submissions TO anon;
GRANT ALL ON TABLE public.quiz_submissions TO authenticated;
GRANT ALL ON TABLE public.quiz_submissions TO service_role;

-- Name: TABLE renewal_reminders; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.renewal_reminders TO anon;
GRANT ALL ON TABLE public.renewal_reminders TO authenticated;
GRANT ALL ON TABLE public.renewal_reminders TO service_role;

-- Name: TABLE rooms; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.rooms TO anon;
GRANT ALL ON TABLE public.rooms TO authenticated;
GRANT ALL ON TABLE public.rooms TO service_role;

-- Name: TABLE student_activities; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_activities TO anon;
GRANT ALL ON TABLE public.student_activities TO authenticated;
GRANT ALL ON TABLE public.student_activities TO service_role;

-- Name: TABLE student_appreciations; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_appreciations TO anon;
GRANT ALL ON TABLE public.student_appreciations TO authenticated;
GRANT ALL ON TABLE public.student_appreciations TO service_role;

-- Name: TABLE student_need_groups; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_need_groups TO anon;
GRANT ALL ON TABLE public.student_need_groups TO authenticated;
GRANT ALL ON TABLE public.student_need_groups TO service_role;

-- Name: TABLE student_notes; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_notes TO anon;
GRANT ALL ON TABLE public.student_notes TO authenticated;
GRANT ALL ON TABLE public.student_notes TO service_role;

-- Name: TABLE student_reminders; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_reminders TO anon;
GRANT ALL ON TABLE public.student_reminders TO authenticated;
GRANT ALL ON TABLE public.student_reminders TO service_role;

-- Name: TABLE student_sessions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_sessions TO anon;
GRANT ALL ON TABLE public.student_sessions TO authenticated;
GRANT ALL ON TABLE public.student_sessions TO service_role;

-- Name: TABLE student_transfers; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.student_transfers TO anon;
GRANT ALL ON TABLE public.student_transfers TO authenticated;
GRANT ALL ON TABLE public.student_transfers TO service_role;

-- Name: TABLE subscription_requests; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.subscription_requests TO anon;
GRANT ALL ON TABLE public.subscription_requests TO authenticated;
GRANT ALL ON TABLE public.subscription_requests TO service_role;

-- Name: TABLE subscriptions; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.subscriptions TO anon;
GRANT ALL ON TABLE public.subscriptions TO authenticated;
GRANT ALL ON TABLE public.subscriptions TO service_role;

-- Name: TABLE support_macros; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.support_macros TO anon;
GRANT ALL ON TABLE public.support_macros TO authenticated;
GRANT ALL ON TABLE public.support_macros TO service_role;

-- Name: TABLE support_messages; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.support_messages TO anon;
GRANT ALL ON TABLE public.support_messages TO authenticated;
GRANT ALL ON TABLE public.support_messages TO service_role;

-- Name: SEQUENCE support_tickets_number_seq; Type: ACL; Schema: public; Owner: -

GRANT ALL ON SEQUENCE public.support_tickets_number_seq TO anon;
GRANT ALL ON SEQUENCE public.support_tickets_number_seq TO authenticated;
GRANT ALL ON SEQUENCE public.support_tickets_number_seq TO service_role;

-- Name: TABLE teacher_accounts; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.teacher_accounts TO anon;
GRANT ALL ON TABLE public.teacher_accounts TO authenticated;
GRANT ALL ON TABLE public.teacher_accounts TO service_role;

-- Name: TABLE teacher_chapter_order; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.teacher_chapter_order TO anon;
GRANT ALL ON TABLE public.teacher_chapter_order TO authenticated;
GRANT ALL ON TABLE public.teacher_chapter_order TO service_role;

-- Name: TABLE teacher_notes; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.teacher_notes TO anon;
GRANT ALL ON TABLE public.teacher_notes TO authenticated;
GRANT ALL ON TABLE public.teacher_notes TO service_role;

-- Name: TABLE teacher_permission_overrides; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.teacher_permission_overrides TO anon;
GRANT ALL ON TABLE public.teacher_permission_overrides TO authenticated;
GRANT ALL ON TABLE public.teacher_permission_overrides TO service_role;

-- Name: TABLE user_prefs; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.user_prefs TO anon;
GRANT ALL ON TABLE public.user_prefs TO authenticated;
GRANT ALL ON TABLE public.user_prefs TO service_role;

-- Name: TABLE user_roles; Type: ACL; Schema: public; Owner: -

GRANT ALL ON TABLE public.user_roles TO anon;
GRANT ALL ON TABLE public.user_roles TO authenticated;
GRANT ALL ON TABLE public.user_roles TO service_role;

-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;

-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;

-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;
