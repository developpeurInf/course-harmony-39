-- =====================================================================
-- Exams proposés : « Créer un exam avec l'IA »
--   Habilitation ai.exam_generator (fonction teacher-ai, action « exam »).
--   Ajoutée à toutes les offres qui ont déjà « Générer un quiz avec l'IA » (ai.quiz_generator).
--   Limite : 40 générations (ou régénérations d'exercice) par professeur et par jour (journal ai_usage).
-- À exécuter à la main dans le SQL Editor de Supabase. Idempotent.
-- =====================================================================
do $$
begin
  if to_regclass('public.permissions') is null then
    raise notice 'Table permissions absente : migration des abonnements non exécutée.';
    return;
  end if;

  insert into public.permissions (key, module, label_fr, label_ar, label_en, kind, is_write, sort_order) values
    ('ai.exam_generator', 'exams', 'Créer un exam avec l''IA (cours, exercices, difficulté, corrigé)', 'إنشاء امتحان بالذكاء الاصطناعي (الدروس، التمارين، الصعوبة، التصحيح)', 'Create an exam with AI (lessons, exercises, difficulty, solutions)', 'feature', true, 296)
  on conflict (key) do nothing;

  insert into public.plan_permissions (plan_id, permission_key, limit_value)
  select pp.plan_id, 'ai.exam_generator', null
  from public.plan_permissions pp
  where pp.permission_key = 'ai.quiz_generator'
    and not exists (select 1 from public.plan_permissions y where y.plan_id = pp.plan_id and y.permission_key = 'ai.exam_generator');
end $$;

notify pgrst, 'reload schema';
