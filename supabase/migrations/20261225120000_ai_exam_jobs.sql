-- Exams créés avec l'IA : chaque génération est une tâche suivie sur le serveur.
-- L'avancement (exercices déjà rédigés) est lisible depuis n'importe quel onglet ou appareil,
-- et la table sert d'historique des sujets générés par classe.
create table if not exists public.ai_exam_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  room_id     uuid references public.rooms(id) on delete set null,
  scope       text not null default '',
  status      text not null default 'running' check (status in ('running', 'waiting', 'done', 'failed')),
  total       int not null default 0,
  rounds      int not null default 0,
  request     jsonb not null default '{}'::jsonb,
  setup       jsonb,
  model       jsonb,
  exercises   jsonb not null default '[]'::jsonb,
  failed      jsonb not null default '[]'::jsonb,
  error       text,
  retry_at    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists idx_ai_exam_jobs_user on public.ai_exam_jobs (user_id, created_at desc);
create index if not exists idx_ai_exam_jobs_room on public.ai_exam_jobs (room_id, created_at desc);

alter table public.ai_exam_jobs enable row level security;

drop policy if exists "ai_exam_jobs_select_own" on public.ai_exam_jobs;
create policy "ai_exam_jobs_select_own" on public.ai_exam_jobs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "ai_exam_jobs_update_own" on public.ai_exam_jobs;
create policy "ai_exam_jobs_update_own" on public.ai_exam_jobs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "ai_exam_jobs_delete_own" on public.ai_exam_jobs;
create policy "ai_exam_jobs_delete_own" on public.ai_exam_jobs for delete to authenticated using (user_id = (select auth.uid()));

-- Le professeur ne modifie que le barème / les lignes (setup) et les exercices retouchés ;
-- l'état de la tâche n'est écrit que par la fonction teacher-ai (clé service).
revoke insert, update on public.ai_exam_jobs from anon, authenticated;
grant select, delete on public.ai_exam_jobs to authenticated;
grant update (setup, exercises) on public.ai_exam_jobs to authenticated;
