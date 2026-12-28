#!/bin/bash
# Refait supabase/install/schema/*.sql : la base complète et vide, installée d'un coup dans une
# application dédiée. À relancer seulement pour repartir d'une base plus récente : les migrations
# ajoutées après la « baseline » ci-dessous sont exécutées une par une par l'installateur.
#
#   PGURL="host=… port=… user=postgres dbname=…" bash supabase/install/generer-schema.sh
#
# PGURL : une base locale NEUVE où toutes les migrations ont été appliquées (sans installations).
set -euo pipefail
cd "$(dirname "$0")"
BASELINE=20261229092000
Q() { psql "$PGURL" -v ON_ERROR_STOP=1 -At "$@"; }
rm -rf schema && mkdir schema

# 1. Structure, droits et données de départ du schéma public
EMPTY=$(Q -c "select string_agg('--exclude-table-data=public.' || relname, ' ') from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
  and relname not in ('permissions', 'plans', 'plan_permissions', 'plan_modules', 'app_settings', 'support_macros', 'applied_migrations')")
pg_dump "$PGURL" -n public --no-owner --inserts --rows-per-insert=200 --exclude-table='public.installer_settings' --exclude-table='public.installations' $EMPTY \
  | sed -E '/^\\(un)?restrict/d; /^CREATE SCHEMA public;$/d; /^COMMENT ON SCHEMA public/d; /^--$/d; /^-- (Dumped|PostgreSQL)/d' \
  | python3 -I -c "
import re, sys
dump = sys.stdin.read()
# le fichier est coupé entre deux objets (« -- Name: … »), jamais au milieu d'une fonction
blocks = re.split(r'(?m)^(?=-- (?:Data for )?Name: )', dump)
head, parts, size = blocks[0], [[]], 0
for b in blocks[1:]:
    if 'installer_lock(' in b.split('\n')[0]: continue
    b = re.sub(r'\n{3,}', '\n\n', b)
    if size + len(b) > 120_000 and parts[-1]: parts.append([]); size = 0
    parts[-1].append(b); size += len(b)
settings = 'set local check_function_bodies = off;\nset local client_min_messages = warning;\nset local row_security = off;\nset local search_path = \'\';\n'
for i, p in enumerate(parts, 1):
    first = ('''-- droits : uniquement ceux écrits plus bas (ceux de la base d'origine)
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
create extension if not exists pgcrypto with schema extensions;
''' if i == 1 else '')
    open(f'schema/{i:02d}.sql', 'w').write(settings + first + ''.join(p).rstrip() + '\n')
"

# 2. Ce qui est hors du schéma public : comptes, fichiers, temps réel, tâches planifiées
{
  echo "-- Comptes : un profil est créé avec chaque compte"
  echo "drop trigger if exists on_auth_user_created on auth.users;"
  echo "create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();"
  echo; echo "-- Dossiers de fichiers"
  Q -c "select format('insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (%L, %L, %L, %L, %L::text[]) on conflict (id) do nothing;', id, name, public, file_size_limit, allowed_mime_types) from storage.buckets order by id"
  echo; echo "-- Règles d'accès aux fichiers et au temps réel"
  # règles remplacées depuis dans la base d'origine : non reprises
  Q -c "select format('drop policy if exists %I on %I.%I;', policyname, schemaname, tablename) || chr(10)
      || format('create policy %I on %I.%I as %s for %s to %s', policyname, schemaname, tablename, permissive, cmd, array_to_string(roles, ', '))
      || coalesce(' using (' || qual || ')', '') || coalesce(' with check (' || with_check || ')', '') || ';'
    from pg_policies where schemaname in ('storage', 'realtime') and policyname not in ('Course materials are publicly accessible for now',
      'Professors can view their own course materials', 'Professors can update their own course materials', 'Professors can delete their own course materials',
      'Students can view course materials from enrolled courses', 'Professors can view all course materials', 'Students can view course materials for enrolled courses',
      'Professors can update their course materials', 'Professors can delete their course materials') order by schemaname, policyname"
  echo; echo "-- Présentes dans la base d'origine, absentes des migrations"
  cat <<'SQL'
create policy "Professors can delete students in their room" on public.profiles for delete
  using (role = 'student' and auth.uid() in (select r.professor_id from public.rooms r where r.id = profiles.room_id));
create policy "Professors can update students in their room" on public.profiles for update
  using (auth.uid() in (select r.professor_id from public.rooms r where r.id = profiles.room_id));
SQL
  echo; echo "-- Mises à jour en direct"
  echo "do \$\$ begin if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if; end \$\$;"
  Q -c "select format('alter publication supabase_realtime add table %I.%I;', schemaname, tablename) from pg_publication_tables where pubname = 'supabase_realtime' order by 1"
  echo; echo "-- Tâches planifiées"
  cat <<'SQL'
create extension if not exists pg_cron;
select cron.schedule('rappels-abonnements', '0 7 * * *', 'select public.send_subscription_reminders()');
select cron.schedule('resume-lundi-profs', '0 7 * * 1', 'select public.teacher_weekly_digest()');
select cron.schedule('renewal-reminders', '0 8 * * *', 'select public.send_renewal_reminders()');
select cron.schedule('publish-scheduled', '*/10 * * * *', 'select public.publish_scheduled_content()');
select cron.schedule('student-reminders', '0 17 * * *', 'select public.send_student_reminders()');
SQL
  echo; echo "-- Tables ajoutées plus tard : droits habituels de Supabase"
  echo "alter default privileges in schema public grant all on tables to anon, authenticated, service_role;"
  echo "alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;"
  echo "alter default privileges in schema public grant all on functions to anon, authenticated, service_role;"
  echo "insert into public.applied_migrations (name) values ('20261229092000_etablissements_installations') on conflict do nothing;"
  echo "notify pgrst, 'reload schema';"
} > schema/99.sql
echo "$BASELINE" > schema/baseline.txt
wc -c schema/*
