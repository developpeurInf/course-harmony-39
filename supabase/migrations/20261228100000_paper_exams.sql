-- =====================================================================
-- Exams sur papier (lot 1 : après l'exam)
--   paper_exams      : un devoir fait sur papier dans une classe (barème par question, rapport)
--   paper_exam_marks : par élève, présence à l'exam et points de chaque question
--   La note totale est reportée automatiquement dans le carnet de notes (une colonne par devoir).
--   Habilitation ai.exam_report : rapport du devoir rédigé avec l'IA (fonction teacher-ai).
-- À exécuter à la main dans le SQL Editor de Supabase. Idempotent.
-- =====================================================================

create table if not exists public.paper_exams (
  id               uuid primary key default gen_random_uuid(),
  room_id          uuid not null references public.rooms(id) on delete cascade,
  -- colonne du carnet de notes qui reçoit les totaux (créée automatiquement)
  column_id        uuid references public.gradebook_columns(id) on delete set null,
  -- sujet créé avec l'IA dont vient le barème (facultatif)
  exam_job_id      uuid references public.ai_exam_jobs(id) on delete set null,
  title            text not null check (length(btrim(title)) > 0),
  term             text not null default 'S1' check (term in ('S1', 'S2')),
  exam_date        date not null default current_date,
  total            numeric not null default 20 check (total > 0),
  coef             numeric not null default 1 check (coef >= 0),
  -- questions : [{ ex: 1, exTitle: "Suites", q: 1, pts: 1.5, text: "…" }] ; [] = note totale seulement
  items            jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  -- absence non justifiée comptée zéro
  zero_unjustified boolean not null default true,
  -- rapport du devoir (textes rédigés par l'IA puis relus par le professeur)
  report           jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists idx_paper_exams_room on public.paper_exams (room_id, exam_date desc);
create index if not exists idx_paper_exams_column on public.paper_exams (column_id);
create index if not exists idx_paper_exams_job on public.paper_exams (exam_job_id);

create table if not exists public.paper_exam_marks (
  exam_id    uuid not null references public.paper_exams(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  -- présent, absent (non justifié), excused (absence justifiée, à rattraper), makeup (devoir rattrapé)
  status     text not null default 'present' check (status in ('present', 'absent', 'excused', 'makeup')),
  -- points par question, dans l'ordre de paper_exams.items ; null = pas encore corrigée
  points     jsonb not null default '[]'::jsonb check (jsonb_typeof(points) = 'array'),
  -- note totale ; null tant que la copie n'est pas entièrement corrigée
  total      numeric check (total >= 0),
  updated_at timestamptz not null default now(),
  primary key (exam_id, student_id)
);
create index if not exists idx_paper_exam_marks_student on public.paper_exam_marks (student_id);

-- ---------- accès : le professeur de la classe ----------
alter table public.paper_exams enable row level security;
alter table public.paper_exam_marks enable row level security;
revoke all on public.paper_exams, public.paper_exam_marks from anon;
grant select, insert, update, delete on public.paper_exams, public.paper_exam_marks to authenticated;

drop policy if exists "Paper exams by room professor" on public.paper_exams;
create policy "Paper exams by room professor" on public.paper_exams
  for all to authenticated using (public.owns_room(room_id)) with check (public.owns_room(room_id));

drop policy if exists "Paper exam marks by room professor" on public.paper_exam_marks;
create policy "Paper exam marks by room professor" on public.paper_exam_marks
  for all to authenticated
  using (exists (select 1 from public.paper_exams e where e.id = exam_id and public.owns_room(e.room_id)))
  with check (exists (select 1 from public.paper_exams e where e.id = exam_id and public.owns_room(e.room_id)));

do $$
declare t text;
begin
  if to_regprocedure('public.is_professor()') is null and to_regprocedure('public.is_professor(uuid)') is null then
    raise notice 'fonctions d''habilitation absentes : règles « hab: » non créées';
    return;
  end if;
  foreach t in array array['paper_exams', 'paper_exam_marks'] loop
    execute format('drop policy if exists %I on public.%I', 'hab: ecrire ' || t || ' (insert)', t);
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (not (select public.is_professor()) or (select public.has_permission(%L)))',
      'hab: ecrire ' || t || ' (insert)', t, 'gradebook.manage');
    execute format('drop policy if exists %I on public.%I', 'hab: ecrire ' || t || ' (update)', t);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using (not (select public.is_professor()) or (select public.has_permission(%L)))',
      'hab: ecrire ' || t || ' (update)', t, 'gradebook.manage');
    execute format('drop policy if exists %I on public.%I', 'hab: ecrire ' || t || ' (delete)', t);
    execute format('create policy %I on public.%I as restrictive for delete to authenticated using (not (select public.is_professor()) or (select public.has_permission(%L)))',
      'hab: ecrire ' || t || ' (delete)', t, 'gradebook.manage');
  end loop;
end $$;

-- ---------- report dans le carnet de notes ----------
-- Les déclencheurs tournent avec les droits du professeur (security invoker) : les règles du
-- carnet s'appliquent aussi à eux.

-- Colonne du carnet : créée avec le devoir, puis tenue à jour (titre, semestre, barème, coefficient)
create or replace function public.paper_exam_column() returns trigger
language plpgsql set search_path = public as $$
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

drop trigger if exists trg_paper_exam_column on public.paper_exams;
create trigger trg_paper_exam_column before insert or update on public.paper_exams
  for each row execute function public.paper_exam_column();

-- Note d'un élève dans le carnet : total, zéro ou « absent »
create or replace function public.paper_exam_mark_to_gradebook() returns trigger
language plpgsql set search_path = public as $$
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

drop trigger if exists trg_paper_exam_mark_to_gradebook on public.paper_exam_marks;
create trigger trg_paper_exam_mark_to_gradebook after insert or update on public.paper_exam_marks
  for each row execute function public.paper_exam_mark_to_gradebook();

-- Règle « absence non justifiée = zéro » changée : les absents sont reportés à nouveau
create or replace function public.paper_exam_zero_rule() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.paper_exam_marks set updated_at = now() where exam_id = new.id and status = 'absent';
  return new;
end $$;

drop trigger if exists trg_paper_exam_zero_rule on public.paper_exams;
create trigger trg_paper_exam_zero_rule after update of zero_unjustified on public.paper_exams
  for each row when (old.zero_unjustified is distinct from new.zero_unjustified)
  execute function public.paper_exam_zero_rule();

revoke all on function public.paper_exam_column(), public.paper_exam_mark_to_gradebook(), public.paper_exam_zero_rule() from public, anon, authenticated;

-- ---------- habilitation du rapport IA ----------
do $$
begin
  if to_regclass('public.permissions') is null then return; end if;
  insert into public.permissions (key, module, label_fr, label_ar, label_en, kind, is_write, sort_order) values
    ('ai.exam_report', 'gradebook', 'Rapport d''un devoir sur papier avec l''IA', 'تقرير الفرض الورقي بالذكاء الاصطناعي', 'Paper exam report with AI', 'feature', true, 366)
  on conflict (key) do nothing;
  insert into public.plan_permissions (plan_id, permission_key, limit_value)
  select pp.plan_id, 'ai.exam_report', null
  from public.plan_permissions pp
  where pp.permission_key = 'ai.exam_generator'
    and not exists (select 1 from public.plan_permissions y where y.plan_id = pp.plan_id and y.permission_key = 'ai.exam_report');
end $$;

notify pgrst, 'reload schema';
