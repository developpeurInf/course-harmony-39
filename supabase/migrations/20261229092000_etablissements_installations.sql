-- =====================================================================
-- Applications dédiées : une base Supabase et un site Netlify par établissement,
-- créés depuis l'administration (fonction serveur « installer »).
-- Les deux tables ne sont lisibles que par cette fonction (clé de service) :
-- aucune règle d'accès n'est créée pour les utilisateurs, même administrateurs.
-- Les clés y sont enregistrées chiffrées et ne sont jamais renvoyées au navigateur.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================
create table if not exists public.installer_settings (
  id smallint primary key default 1 check (id = 1),
  supabase_token text,            -- chiffré
  netlify_token text,             -- chiffré
  supabase_org text,              -- organisation où créer les bases
  region text not null default 'eu-west-3',
  model_site text,                -- site Netlify dont le dépôt et les réglages sont copiés
  branch text,                    -- branche à publier (null = celle du site modèle)
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.installations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$'),
  status text not null default 'installing' check (status in ('installing', 'updating', 'ready', 'suspended')),
  step text not null default 'project',
  progress int not null default 0,      -- avancement dans l'étape (morceaux de la base, fonctions…)
  error text,
  config jsonb not null default '{}'::jsonb,   -- choix faits à la création (directeur, limites, dates…)
  secrets text,                         -- clés de la copie, chiffrées
  supabase_ref text,
  supabase_url text,
  site_id text,
  site_url text,
  establishment_id uuid,                -- identifiant de l'établissement dans SA base
  version text,                         -- dernière migration installée
  notes text[] not null default '{}',   -- points à finir à la main
  stats jsonb,
  stats_at timestamptz,
  busy_until timestamptz,               -- une seule étape à la fois
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.installer_settings enable row level security;
alter table public.installations enable row level security;
revoke all on public.installer_settings, public.installations from public, anon, authenticated;
grant all on public.installer_settings, public.installations to service_role;

drop trigger if exists touch_installations on public.installations;
create trigger touch_installations before update on public.installations for each row execute function public.touch_updated_at();

-- Une étape à la fois, même si la page est ouverte deux fois : vrai si l'étape est réservée
create or replace function public.installer_lock(p_id uuid, p_seconds int default 150)
returns boolean language sql security definer set search_path = '' as $$
  with u as (
    update public.installations set busy_until = now() + make_interval(secs => p_seconds)
    where id = p_id and (busy_until is null or busy_until < now()) returning 1)
  select exists (select 1 from u);
$$;
revoke all on function public.installer_lock(uuid, int) from public, anon, authenticated;
grant execute on function public.installer_lock(uuid, int) to service_role;

insert into public.applied_migrations (name) values ('20261229092000_etablissements_installations') on conflict do nothing;
notify pgrst, 'reload schema';
