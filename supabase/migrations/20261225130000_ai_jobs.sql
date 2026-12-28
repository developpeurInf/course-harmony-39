-- Traitements IA suivis sur le serveur (analyse d'exam modèle, fiches, quiz, diagnostic, lecture de
-- QCM papier, remédiation) : l'avancement est lisible depuis n'importe quel onglet ou appareil.
create table if not exists public.ai_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null,
  scope       text not null default '',
  status      text not null default 'running' check (status in ('running', 'waiting', 'done', 'failed')),
  total       int not null default 1,
  meta        jsonb,
  payload     jsonb,
  results     jsonb not null default '[]'::jsonb,
  tries       jsonb not null default '[]'::jsonb,
  error       text,
  retry_at    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists idx_ai_jobs_lookup on public.ai_jobs (user_id, kind, scope, created_at desc);
alter table public.ai_jobs enable row level security;
drop policy if exists "ai_jobs_select_own" on public.ai_jobs;
create policy "ai_jobs_select_own" on public.ai_jobs for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "ai_jobs_update_own" on public.ai_jobs;
create policy "ai_jobs_update_own" on public.ai_jobs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "ai_jobs_delete_own" on public.ai_jobs;
create policy "ai_jobs_delete_own" on public.ai_jobs for delete to authenticated using (user_id = (select auth.uid()));
-- l'état de la tâche n'est écrit que par la fonction teacher-ai (clé service) ; le professeur peut
-- seulement garder ses retouches (meta) et supprimer ses tâches
revoke insert, update on public.ai_jobs from anon, authenticated;
grant select, delete on public.ai_jobs to authenticated;
grant update (meta) on public.ai_jobs to authenticated;
