-- Comptes : un profil est créé avec chaque compte
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Dossiers de fichiers
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars', 'avatars', 't', NULL, NULL::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('branding', 'branding', 't', NULL, NULL::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('chat-media', 'chat-media', 'f', '26214400', NULL::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('class-documents', 'class-documents', 'f', '52428800', NULL::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('course-materials', 'course-materials', 't', NULL, NULL::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('exercise-submissions', 'exercise-submissions', 'f', '15728640', '{image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('payment-receipts', 'payment-receipts', 'f', '5242880', '{image/jpeg,image/png,image/webp,image/heic,application/pdf}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('support-attachments', 'support-attachments', 'f', '26214400', '{image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime,video/3gpp,audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-m4a,application/pdf,text/plain,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.spreadsheet,application/zip,application/x-zip-compressed}'::text[]) on conflict (id) do nothing;

-- Règles d'accès aux fichiers et au temps réel
drop policy if exists "chat canaux envoi" on realtime.messages;
create policy "chat canaux envoi" on realtime.messages as PERMISSIVE for INSERT to authenticated with check (((extension = ANY (ARRAY['broadcast'::text, 'presence'::text])) AND chat_topic_ok(realtime.topic())));
drop policy if exists "chat canaux lecture" on realtime.messages;
create policy "chat canaux lecture" on realtime.messages as PERMISSIVE for SELECT to authenticated using (((extension = ANY (ARRAY['broadcast'::text, 'presence'::text])) AND chat_topic_ok(realtime.topic())));
drop policy if exists "Anyone can view avatars" on storage.objects;
create policy "Anyone can view avatars" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'avatars'::text));
drop policy if exists "Avatar images are publicly accessible" on storage.objects;
create policy "Avatar images are publicly accessible" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'avatars'::text));
drop policy if exists "Exercise submission files delete" on storage.objects;
create policy "Exercise submission files delete" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'exercise-submissions'::text) AND ((((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) AND (COALESCE((storage.foldername(name))[3], ''::text) <> 'correction'::text) AND (NOT ( SELECT is_professor() AS is_professor))) OR (((storage.foldername(name))[3] = 'correction'::text) AND can_access_exercise(try_uuid((storage.foldername(name))[1]), true)))));
drop policy if exists "Exercise submission files insert" on storage.objects;
create policy "Exercise submission files insert" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'exercise-submissions'::text) AND ((((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) AND (COALESCE((storage.foldername(name))[3], ''::text) <> 'correction'::text) AND (NOT ( SELECT is_professor() AS is_professor)) AND can_access_exercise(try_uuid((storage.foldername(name))[1]), false)) OR (((storage.foldername(name))[3] = 'correction'::text) AND can_access_exercise(try_uuid((storage.foldername(name))[1]), true)))));
drop policy if exists "Exercise submission files readable" on storage.objects;
create policy "Exercise submission files readable" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'exercise-submissions'::text) AND (( SELECT is_admin() AS is_admin) OR can_access_exercise(try_uuid((storage.foldername(name))[1]), true) OR (((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) AND can_access_exercise(try_uuid((storage.foldername(name))[1]), false)))));
drop policy if exists "Professors can delete course materials" on storage.objects;
create policy "Professors can delete course materials" on storage.objects as PERMISSIVE for DELETE to public using (((bucket_id = 'course-materials'::text) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'professor'::text))))));
drop policy if exists "Professors can manage course materials" on storage.objects;
create policy "Professors can manage course materials" on storage.objects as PERMISSIVE for ALL to public using (((bucket_id = 'course-materials'::text) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'professor'::text)))))) with check (((bucket_id = 'course-materials'::text) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'professor'::text))))));
drop policy if exists "Professors can update course materials" on storage.objects;
create policy "Professors can update course materials" on storage.objects as PERMISSIVE for UPDATE to public using (((bucket_id = 'course-materials'::text) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'professor'::text))))));
drop policy if exists "Professors can upload course materials" on storage.objects;
create policy "Professors can upload course materials" on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'course-materials'::text) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'professor'::text))))));
drop policy if exists "Students can view course materials" on storage.objects;
create policy "Students can view course materials" on storage.objects as PERMISSIVE for SELECT to public using (((bucket_id = 'course-materials'::text) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'student'::text))))));
drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
drop policy if exists "branding ecriture admin" on storage.objects;
create policy "branding ecriture admin" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'branding'::text) AND ( SELECT has_admin_permission('admin.settings.manage'::text) AS has_admin_permission)));
drop policy if exists "branding etablissement ajout" on storage.objects;
create policy "branding etablissement ajout" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'branding'::text) AND dir_can_brand(name)));
drop policy if exists "branding etablissement modification" on storage.objects;
create policy "branding etablissement modification" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'branding'::text) AND dir_can_brand(name)));
drop policy if exists "branding etablissement suppression" on storage.objects;
create policy "branding etablissement suppression" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'branding'::text) AND dir_can_brand(name)));
drop policy if exists "branding lecture" on storage.objects;
create policy "branding lecture" on storage.objects as PERMISSIVE for SELECT to anon, authenticated using ((bucket_id = 'branding'::text));
drop policy if exists "branding modification admin" on storage.objects;
create policy "branding modification admin" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'branding'::text) AND ( SELECT has_admin_permission('admin.settings.manage'::text) AS has_admin_permission)));
drop policy if exists "branding suppression admin" on storage.objects;
create policy "branding suppression admin" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'branding'::text) AND ( SELECT has_admin_permission('admin.settings.manage'::text) AS has_admin_permission)));
drop policy if exists "chat media depot" on storage.objects;
create policy "chat media depot" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'chat-media'::text) AND chat_can_upload((storage.foldername(name))[1])));
drop policy if exists "chat media lecture" on storage.objects;
create policy "chat media lecture" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'chat-media'::text) AND chat_is_member((storage.foldername(name))[1])));
drop policy if exists "chat media suppression" on storage.objects;
create policy "chat media suppression" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'chat-media'::text) AND (owner_id = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "devoirs stockage depot" on storage.objects;
create policy "devoirs stockage depot" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'class-documents'::text) AND cdoc_can_upload((storage.foldername(name))[1], (storage.foldername(name))[2])));
drop policy if exists "devoirs stockage lecture" on storage.objects;
create policy "devoirs stockage lecture" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'class-documents'::text) AND (cdoc_room_teacher((storage.foldername(name))[1]) OR cdoc_file_can_see(name))));
drop policy if exists "devoirs stockage suppression" on storage.objects;
create policy "devoirs stockage suppression" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'class-documents'::text) AND cdoc_room_teacher((storage.foldername(name))[1])));
drop policy if exists "direction lecture devoirs" on storage.objects;
create policy "direction lecture devoirs" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'class-documents'::text) AND dir_can_read_room((storage.foldername(name))[1])));
drop policy if exists "recus depot prof" on storage.objects;
create policy "recus depot prof" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'payment-receipts'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
drop policy if exists "recus lecture" on storage.objects;
create policy "recus lecture" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'payment-receipts'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR has_admin_permission('admin.subscriptions.manage'::text) OR has_admin_permission('admin.payments.manage'::text))));
drop policy if exists "support pj depot" on storage.objects;
create policy "support pj depot" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'support-attachments'::text) AND support_can_access_ticket((storage.foldername(name))[1]) AND (has_admin_permission('admin.support.manage'::text) OR has_permission('support.attachments'::text))));
drop policy if exists "support pj lecture" on storage.objects;
create policy "support pj lecture" on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'support-attachments'::text) AND support_can_access_ticket((storage.foldername(name))[1])));

-- Présentes dans la base d'origine, absentes des migrations
create policy "Professors can delete students in their room" on public.profiles for delete
  using (role = 'student' and auth.uid() in (select r.professor_id from public.rooms r where r.id = profiles.room_id));
create policy "Professors can update students in their room" on public.profiles for update
  using (auth.uid() in (select r.professor_id from public.rooms r where r.id = profiles.room_id));

-- Mises à jour en direct
do $$ begin if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if; end $$;
alter publication supabase_realtime add table public.announcements;
alter publication supabase_realtime add table public.app_settings;
alter publication supabase_realtime add table public.chat_calls;
alter publication supabase_realtime add table public.chat_conversations;
alter publication supabase_realtime add table public.chat_messages;
alter publication supabase_realtime add table public.chat_reactions;
alter publication supabase_realtime add table public.live_answers;
alter publication supabase_realtime add table public.live_sessions;
alter publication supabase_realtime add table public.meeting_messages;
alter publication supabase_realtime add table public.meetings;
alter publication supabase_realtime add table public.plan_permissions;
alter publication supabase_realtime add table public.student_sessions;
alter publication supabase_realtime add table public.subscription_requests;
alter publication supabase_realtime add table public.subscriptions;
alter publication supabase_realtime add table public.support_messages;
alter publication supabase_realtime add table public.support_tickets;
alter publication supabase_realtime add table public.teacher_accounts;
alter publication supabase_realtime add table public.teacher_permission_overrides;

-- Tâches planifiées
create extension if not exists pg_cron;
select cron.schedule('rappels-abonnements', '0 7 * * *', 'select public.send_subscription_reminders()');
select cron.schedule('resume-lundi-profs', '0 7 * * 1', 'select public.teacher_weekly_digest()');
select cron.schedule('renewal-reminders', '0 8 * * *', 'select public.send_renewal_reminders()');
select cron.schedule('publish-scheduled', '*/10 * * * *', 'select public.publish_scheduled_content()');
select cron.schedule('student-reminders', '0 17 * * *', 'select public.send_student_reminders()');

-- Tables ajoutées plus tard : droits habituels de Supabase
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
insert into public.applied_migrations (name) values ('20261229092000_etablissements_installations') on conflict do nothing;
notify pgrst, 'reload schema';
