set local check_function_bodies = off;
set local client_min_messages = warning;
set local row_security = off;
set local search_path = '';
-- droits : uniquement ceux écrits plus bas (ceux de la base d'origine)
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
create extension if not exists pgcrypto with schema extensions;
-- Name: public; Type: SCHEMA; Schema: -; Owner: -

-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -

-- Name: exam_type; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.exam_type AS ENUM (
    'exam',
    'quiz'
);

-- Name: admin_approve_subscription_request(uuid, numeric, date, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_approve_subscription_request(p_request uuid, p_amount numeric DEFAULT NULL::numeric, p_paid_at date DEFAULT NULL::date, p_notes text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r public.subscription_requests%rowtype;
  cur public.subscriptions%rowtype;
  pl public.plans%rowtype;
  c public.promo_codes%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_amount numeric(10, 2);
  v_discount numeric(10, 2) := 0;
  v_bonus int := 0;
  v_sub uuid;
  v_pay uuid;
  v_receipt text;
  v_ref_sub public.subscriptions%rowtype;
begin
  if not (public.has_admin_permission('admin.subscriptions.manage')
          and public.has_admin_permission('admin.payments.manage')) then
    raise exception 'Permission refusée' using errcode = '42501';
  end if;

  select * into r from public.subscription_requests where id = p_request for update;
  if not found then
    raise exception 'Demande introuvable';
  end if;
  if r.status <> 'pending' then
    raise exception 'Cette demande a déjà été traitée';
  end if;

  select sub.* into cur
  from public.subscriptions sub
  where sub.teacher_id = r.teacher_id and sub.starts_at <= now() and sub.canceled_at is null
    and (sub.ends_at is null or sub.ends_at > now())
  order by (sub.ends_at is null) desc, sub.ends_at desc
  limit 1;

  select * into pl from public.plans where id = coalesce(r.plan_id, cur.plan_id);
  if not found then
    raise exception 'Aucune offre choisie';
  end if;

  -- code promo : vérifié de nouveau au moment de la validation
  if r.promo_code is not null then
    select * into c from public.promo_codes where code = r.promo_code for update;
    if found and c.is_active and (c.expires_at is null or c.expires_at > now())
       and (c.max_uses is null or c.used_count < c.max_uses)
       and (c.plan_id is null or c.plan_id = pl.id)
       and c.owner_id is distinct from r.teacher_id then
      if c.kind = 'percent' then v_discount := round(coalesce(pl.price_mad, 0) * least(c.value, 100) / 100, 2);
      elsif c.kind = 'amount' then v_discount := least(c.value, coalesce(pl.price_mad, 0));
      else v_bonus := c.value::int;
      end if;
      update public.promo_codes set used_count = used_count + 1 where code = c.code;
    else
      c := null;
    end if;
  end if;

  if cur.id is not null and cur.plan_id = pl.id and cur.ends_at is not null then
    select greatest(cur.ends_at, coalesce(max(x.ends_at), cur.ends_at)) into v_start
    from public.subscriptions x
    where x.teacher_id = r.teacher_id and x.plan_id = pl.id and x.canceled_at is null and x.starts_at > now();
  else
    v_start := now();
    update public.subscriptions set canceled_at = now()
    where teacher_id = r.teacher_id and canceled_at is null and (ends_at is null or ends_at > now());
  end if;
  v_end := case when pl.duration_days is null then null
                else v_start + make_interval(days => pl.duration_days + v_bonus) end;
  v_amount := coalesce(p_amount, r.amount_mad, greatest(coalesce(pl.price_mad, 0) - v_discount, 0), 0);

  insert into public.subscriptions (teacher_id, plan_id, kind, starts_at, ends_at, grace_days, price_mad, notes, created_by)
  values (r.teacher_id, pl.id, 'paid', v_start, v_end, pl.grace_days, v_amount,
          coalesce(nullif(p_notes, ''), 'Paiement validé (demande du professeur)')
            || case when c.code is not null then ' · code ' || c.code else '' end, auth.uid())
  returning id into v_sub;

  v_receipt := 'R' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.payment_receipt_seq')::text, 5, '0');
  if v_amount > 0 then
    insert into public.payments (teacher_id, subscription_id, amount_mad, paid_at, method, reference, receipt_number, notes,
                                 discount_mad, promo_code, created_by)
    values (r.teacher_id, v_sub, v_amount, coalesce(p_paid_at, r.paid_on, current_date),
            coalesce(r.pay_method, 'transfer'), r.pay_reference, v_receipt, nullif(p_notes, ''),
            nullif(v_discount, 0), c.code, auth.uid())
    returning id into v_pay;
  end if;

  update public.subscription_requests
  set status = 'done', handled_by = auth.uid(), handled_at = now(), subscription_id = v_sub, payment_id = v_pay,
      amount_mad = v_amount, discount_mad = nullif(v_discount, 0)
  where id = r.id;

  -- parrainage : le parrain gagne des jours sur son abonnement en cours (1re validation du filleul)
  if c.owner_id is not null and coalesce(c.referral_bonus_days, 0) > 0
     and not exists (select 1 from public.subscription_requests x
                     where x.teacher_id = r.teacher_id and x.status = 'done' and x.id <> r.id and x.promo_code = c.code) then
    select s.* into v_ref_sub from public.subscriptions s
    where s.teacher_id = c.owner_id and s.canceled_at is null and s.ends_at is not null and s.ends_at > now()
    order by s.ends_at desc limit 1;
    if v_ref_sub.id is not null then
      update public.subscriptions set ends_at = ends_at + make_interval(days => c.referral_bonus_days),
        notes = coalesce(notes || ' · ', '') || 'Parrainage +' || c.referral_bonus_days || ' j'
      where id = v_ref_sub.id;
    end if;
    insert into public.notifications (user_id, title, message, type)
    values (c.owner_id, 'Parrainage', 'Un professeur que vous avez parrainé vient de s''abonner : '
            || c.referral_bonus_days || ' jours offerts' || case when v_ref_sub.id is null then ' : contactez l''administration pour les ajouter à votre prochain abonnement.' else ' sur votre abonnement en cours.' end,
            'info');
  end if;

  return jsonb_build_object('subscription_id', v_sub, 'payment_id', v_pay,
                            'receipt_number', case when v_pay is null then null else v_receipt end,
                            'starts_at', v_start, 'ends_at', v_end, 'discount_mad', v_discount, 'bonus_days', v_bonus);
end;
$$;

-- Name: admin_attach_teacher(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_attach_teacher(p_id uuid, p_teacher uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.admin_est_guard();
  if not exists (select 1 from public.establishments where id = p_id) then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  if not public.is_professor(p_teacher) or exists (select 1 from public.user_roles r where r.user_id = p_teacher)
     or exists (select 1 from public.teacher_accounts ta where ta.user_id = p_teacher and ta.status = 'deleted') then
    raise exception 'Ce compte n''est pas un compte professeur' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.establishment_members where user_id = p_teacher) then raise exception 'Ce professeur est déjà dans un établissement' using errcode = 'P0001'; end if;
  insert into public.establishment_members (user_id, establishment_id, role, created_by) values (p_teacher, p_id, 'teacher', auth.uid());
  update public.rooms set establishment_id = p_id where professor_id = p_teacher;
  insert into public.establishment_students (student_id, establishment_id, created_by)
    select p.id, p_id, auth.uid() from public.profiles p join public.rooms r on r.id = p.room_id
    where r.professor_id = p_teacher and p.role = 'student' on conflict (student_id) do nothing;
  perform public.est_apply_modules(p_id);
  perform public.est_log_add(p_id, 'teacher.attach', (select name from public.profiles where id = p_teacher));
end;
$$;

-- Name: admin_create_establishment(jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_create_establishment(p jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_id uuid; v_plan uuid; v_name text := trim(coalesce(p ->> 'name', '')); v_features text[];
begin
  perform public.admin_est_guard();
  if v_name = '' then raise exception 'Nom de l''établissement obligatoire' using errcode = 'P0001'; end if;
  insert into public.establishments (name, slug, created_by, default_denied)
  values (v_name, case when nullif(trim(p ->> 'slug'), '') is null then public.est_make_slug(v_name) else public.est_check_slug(p ->> 'slug', gen_random_uuid()) end, auth.uid(),
          -- classes et élèves sont gérés par la direction ; elle peut rouvrir ces fonctions
          array['class.create', 'class.delete', 'class.duplicate', 'class.archive', 'class.clear', 'student.create', 'student.import_excel', 'student.delete'])
  returning id into v_id;
  insert into public.plans (name, description, price_mad, billing_period, trial_days, grace_days, is_active, is_trial_plan, is_public, color, sort_order, establishment_id)
  select v_name, 'Offre privée de l''établissement', 0, 'custom', 0, 0, false, false, false, 'slate', 999, v_id
  returning id into v_plan;
  update public.establishments set plan_id = v_plan where id = v_id;
  perform public.admin_save_establishment(v_id, p - 'slug');
  if jsonb_typeof(p -> 'features') = 'array' then
    select array_agg(k) into v_features from jsonb_array_elements_text(p -> 'features') k;
  else
    select array_agg(k.key) into v_features from public.permissions k where k.kind = 'feature';
  end if;
  perform public.admin_set_establishment_features(v_id, v_features, coalesce(p -> 'quotas', '{}'::jsonb));
  perform public.est_log_add(v_id, 'admin.create', v_name);
  return v_id;
end;
$$;

-- Name: admin_dashboard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_dashboard() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
  with t as (select * from public.admin_teachers())
  select jsonb_build_object(
    'teachers', (select count(*) from t),
    'active', (select count(*) from t where t.sub_status = 'active'),
    'trial', (select count(*) from t where t.sub_status = 'trial'),
    'grace', (select count(*) from t where t.sub_status = 'grace'),
    'expired', (select count(*) from t where t.sub_status in ('expired', 'none')),
    'suspended', (select count(*) from t where t.sub_status = 'suspended'),
    'expiring_7', (select count(*) from t where t.ends_at between now() and now() + interval '7 days'),
    'expiring_30', (select count(*) from t where t.ends_at between now() and now() + interval '30 days'),
    'revenue_month', (select coalesce(sum(p.amount_mad), 0) from public.payments p
                      where p.paid_at >= date_trunc('month', now())::date),
    'revenue_year', (select coalesce(sum(p.amount_mad), 0) from public.payments p
                     where p.paid_at >= date_trunc('year', now())::date),
    'students', (select coalesce(sum(t.students_count), 0) from t),
    'requests', (select count(*) from public.subscription_requests r where r.status = 'pending'),
    'by_plan', (select coalesce(jsonb_agg(jsonb_build_object('plan', x.plan_name, 'count', x.n) order by x.n desc), '[]'::jsonb)
                from (select coalesce(t.plan_name, '—') as plan_name, count(*) as n from t
                      where t.sub_status not in ('expired', 'none', 'suspended') group by 1) x)
  ) into v;
  return v;
end;
$$;

-- Name: admin_delete_establishment(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_delete_establishment(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.admin_est_guard();
  if exists (select 1 from public.establishment_students where establishment_id = p_id)
     or exists (select 1 from public.establishment_members where establishment_id = p_id and role = 'teacher')
     or exists (select 1 from public.rooms where establishment_id = p_id) then
    raise exception 'Cet établissement a des professeurs, des élèves ou des classes : suspendez-le plutôt' using errcode = 'P0001';
  end if;
  update public.establishments set plan_id = null where id = p_id;
  delete from public.establishments where id = p_id;
end;
$$;

-- Name: admin_detach_teacher(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_detach_teacher(p_teacher uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid;
begin
  perform public.admin_est_guard();
  select establishment_id into v_est from public.establishment_members where user_id = p_teacher and role = 'teacher';
  if v_est is null then raise exception 'Professeur introuvable' using errcode = 'P0001'; end if;
  if exists (select 1 from public.rooms where professor_id = p_teacher and establishment_id = v_est and establishment_class_id is not null and archived_at is null) then
    raise exception 'Réaffectez d''abord ses classes de l''établissement à un autre professeur' using errcode = 'P0001';
  end if;
  delete from public.establishment_students s using public.profiles p, public.rooms r
    where s.student_id = p.id and s.class_id is null and r.id = p.room_id and r.professor_id = p_teacher and s.establishment_id = v_est;
  update public.rooms set establishment_id = null, direction_modules = '{}'::jsonb
    where professor_id = p_teacher and establishment_id = v_est and establishment_class_id is null;
  delete from public.teacher_permission_overrides where teacher_id = p_teacher and source = 'direction';
  delete from public.establishment_members where user_id = p_teacher;
  perform public.est_log_add(v_est, 'teacher.detach', (select name from public.profiles where id = p_teacher));
end;
$$;

-- Name: admin_est_guard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_est_guard() RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_admin_permission('admin.establishments.manage') then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
end;
$$;

SET default_tablespace = '';

SET default_table_access_method = heap;

-- Name: establishments; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.establishments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    kind text DEFAULT 'private'::text NOT NULL,
    city text,
    address text,
    phone text,
    email text,
    logo_url text,
    school_year text,
    status text DEFAULT 'active'::text NOT NULL,
    suspended_reason text,
    plan_id uuid,
    sub_kind text DEFAULT 'paid'::text NOT NULL,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone,
    grace_days integer DEFAULT 15 NOT NULL,
    price_mad numeric(10,2),
    max_teachers integer,
    max_students integer,
    max_classes integer,
    direction_permissions text[],
    default_denied text[] DEFAULT '{}'::text[] NOT NULL,
    student_modules jsonb DEFAULT '{}'::jsonb NOT NULL,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    slug text,
    short_name text,
    tagline text,
    primary_color text,
    CONSTRAINT establishments_brand_check CHECK ((((primary_color IS NULL) OR (primary_color ~ '^#[0-9a-fA-F]{6}$'::text)) AND ((logo_url IS NULL) OR (logo_url ~ '^https://'::text)))),
    CONSTRAINT establishments_kind_check CHECK ((kind = ANY (ARRAY['public'::text, 'private'::text, 'center'::text]))),
    CONSTRAINT establishments_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT establishments_slug_check CHECK ((slug ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$'::text)),
    CONSTRAINT establishments_status_check CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text]))),
    CONSTRAINT establishments_sub_kind_check CHECK ((sub_kind = ANY (ARRAY['trial'::text, 'paid'::text, 'free'::text])))
);

-- Name: admin_est_json(public.establishments); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_est_json(e public.establishments) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select to_jsonb(e) || jsonb_build_object('live_status', public.est_status(e.id),
    'teachers', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
                 where m.establishment_id = e.id and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted'),
    'students', (select count(*) from public.establishment_students s where s.establishment_id = e.id),
    'classes', public.est_class_count(e.id),
    'directors', (select coalesce(jsonb_agg(p.name order by p.name), '[]'::jsonb) from public.establishment_members m join public.profiles p on p.id = m.user_id
                  where m.establishment_id = e.id and m.role = 'director'));
$$;

-- Name: admin_establishment(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_establishment(p_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v jsonb;
begin
  perform public.admin_est_guard();
  select public.admin_est_json(e) || jsonb_build_object(
    'features', public.est_features(e.id),
    'quotas', (select coalesce(jsonb_object_agg(p.key, pp.limit_value), '{}'::jsonb) from public.plan_permissions pp
               join public.permissions p on p.key = pp.permission_key and p.kind = 'quota' where pp.plan_id = e.plan_id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', coalesce(u.email, p.email), 'role', m.role, 'phone', ta.phone,
        'status', coalesce(ta.status, 'active'), 'last_sign_in_at', u.last_sign_in_at, 'permissions', m.permissions) order by m.role, p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join auth.users u on u.id = p.id
      left join public.teacher_accounts ta on ta.user_id = p.id where m.establishment_id = e.id and coalesce(ta.status, 'active') <> 'deleted'))
    into v from public.establishments e where e.id = p_id;
  if v is null then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  return v;
end;
$$;

-- Name: admin_establishments(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_establishments() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.admin_est_guard();
  return (select coalesce(jsonb_agg(public.admin_est_json(e) order by e.created_at desc), '[]'::jsonb) from public.establishments e);
end;
$$;

-- Name: admin_mfa_required(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_mfa_required() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select (s.data -> 'security' ->> 'requireAdminMfa')::boolean from public.app_settings s where s.id = 1), false);
$$;

-- Name: admin_reject_subscription_request(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_reject_subscription_request(p_request uuid, p_reason text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_admin_permission('admin.subscriptions.manage') then
    raise exception 'Permission refusée' using errcode = '42501';
  end if;
  update public.subscription_requests
  set status = 'rejected', reject_reason = nullif(trim(coalesce(p_reason, '')), ''),
      handled_by = auth.uid(), handled_at = now()
  where id = p_request and status = 'pending';
  if not found then
    raise exception 'Demande introuvable ou déjà traitée';
  end if;
end;
$$;

-- Name: admin_save_establishment(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_save_establishment(p_id uuid, p jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.admin_est_guard();
  update public.establishments e set
    name = coalesce(nullif(trim(p ->> 'name'), ''), e.name),
    short_name = case when p ? 'short_name' then nullif(trim(p ->> 'short_name'), '') else e.short_name end,
    slug = case when nullif(trim(p ->> 'slug'), '') is not null then public.est_check_slug(p ->> 'slug', e.id) else e.slug end,
    tagline = case when p ? 'tagline' then nullif(trim(p ->> 'tagline'), '') else e.tagline end,
    primary_color = case when p ? 'primary_color' then nullif(p ->> 'primary_color', '') else e.primary_color end,
    logo_url = case when p ? 'logo_url' then nullif(p ->> 'logo_url', '') else e.logo_url end,
    kind = coalesce(nullif(p ->> 'kind', ''), e.kind),
    city = case when p ? 'city' then nullif(trim(p ->> 'city'), '') else e.city end,
    address = case when p ? 'address' then nullif(trim(p ->> 'address'), '') else e.address end,
    phone = case when p ? 'phone' then nullif(trim(p ->> 'phone'), '') else e.phone end,
    email = case when p ? 'email' then nullif(trim(p ->> 'email'), '') else e.email end,
    school_year = case when p ? 'school_year' then nullif(trim(p ->> 'school_year'), '') else e.school_year end,
    notes = case when p ? 'notes' then nullif(trim(p ->> 'notes'), '') else e.notes end,
    status = coalesce(nullif(p ->> 'status', ''), e.status),
    suspended_reason = case when p ? 'suspended_reason' then nullif(trim(p ->> 'suspended_reason'), '') else e.suspended_reason end,
    sub_kind = coalesce(nullif(p ->> 'sub_kind', ''), e.sub_kind),
    starts_at = coalesce((p ->> 'starts_at')::timestamptz, e.starts_at),
    ends_at = case when p ? 'ends_at' then (p ->> 'ends_at')::timestamptz else e.ends_at end,
    grace_days = coalesce((p ->> 'grace_days')::int, e.grace_days),
    price_mad = case when p ? 'price_mad' then (p ->> 'price_mad')::numeric else e.price_mad end,
    max_teachers = case when p ? 'max_teachers' then (p ->> 'max_teachers')::int else e.max_teachers end,
    max_students = case when p ? 'max_students' then (p ->> 'max_students')::int else e.max_students end,
    max_classes = case when p ? 'max_classes' then (p ->> 'max_classes')::int else e.max_classes end,
    -- droits de direction : null = tous
    direction_permissions = case when not (p ? 'direction_permissions') then e.direction_permissions
      when jsonb_typeof(p -> 'direction_permissions') = 'array' then (select coalesce(array_agg(k), '{}') from jsonb_array_elements_text(p -> 'direction_permissions') k where k = any (public.dir_keys()))
      else null end
  where e.id = p_id;
  if not found then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  update public.plans pl set name = e.name from public.establishments e where e.id = p_id and pl.id = e.plan_id and pl.name <> e.name;
  perform public.est_log_add(p_id, 'admin.update', null, p - 'notes');
end;
$$;

-- Name: admin_session_ok(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_session_ok(uid uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is distinct from auth.uid()
      or not public.admin_mfa_required()
      or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

-- Name: admin_set_establishment_features(uuid, text[], jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_set_establishment_features(p_id uuid, p_features text[], p_quotas jsonb DEFAULT NULL::jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_plan uuid;
begin
  perform public.admin_est_guard();
  select plan_id into v_plan from public.establishments where id = p_id;
  if v_plan is null then raise exception 'Établissement introuvable' using errcode = 'P0001'; end if;
  delete from public.plan_modules where plan_id = v_plan;
  delete from public.plan_permissions pp using public.permissions p
    where pp.plan_id = v_plan and p.key = pp.permission_key and p.kind = 'feature' and not (p.key = any (coalesce(p_features, '{}')));
  insert into public.plan_permissions (plan_id, permission_key)
    select v_plan, p.key from public.permissions p where p.kind = 'feature' and p.key = any (coalesce(p_features, '{}'))
    on conflict (plan_id, permission_key) do nothing;
  -- module complet : les futures fonctions du module seront incluses automatiquement (comme pour les offres)
  insert into public.plan_modules (plan_id, module)
    select v_plan, p.module from public.permissions p where p.kind = 'feature'
    group by p.module having bool_and(p.key = any (coalesce(p_features, '{}')))
    on conflict do nothing;
  if p_quotas is not null then
    insert into public.plan_permissions (plan_id, permission_key, limit_value)
      select v_plan, p.key, case when p.key in ('classes.max', 'students.max') then null else (p_quotas ->> p.key)::int end
      from public.permissions p where p.kind = 'quota'
      on conflict (plan_id, permission_key) do update set limit_value = excluded.limit_value;
  end if;
end;
$$;

-- Name: admin_stats(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_stats() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
  with months as (
    select generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month')::date as m
  ),
  teachers as (
    select p.id, p.name, u.last_sign_in_at
    from public.profiles p left join auth.users u on u.id = p.id
    where p.role = 'professor'
  ),
  ended as (
    -- abonnements payants arrivés à échéance ces 12 derniers mois
    select s.id, s.teacher_id, s.ends_at from public.subscriptions s
    where s.kind = 'paid' and s.ends_at between now() - interval '12 months' and now()
  )
  select jsonb_build_object(
    'revenue_months', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.m, 'YYYY-MM'), 'amount', coalesce(x.amount, 0), 'count', coalesce(x.n, 0)) order by m.m), '[]'::jsonb)
      from months m
      left join (
        select date_trunc('month', p.paid_at)::date as m, sum(p.amount_mad) as amount, count(*) as n
        from public.payments p where p.refunded_at is null group by 1
      ) x on x.m = m.m
    ),
    'new_teachers_months', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.m, 'YYYY-MM'), 'count', coalesce(x.n, 0)) order by m.m), '[]'::jsonb)
      from months m
      left join (select date_trunc('month', p.created_at)::date as m, count(*) as n from public.profiles p where p.role = 'professor' group by 1) x on x.m = m.m
    ),
    'active_7', (select count(*) from teachers t where t.last_sign_in_at > now() - interval '7 days'),
    'active_30', (select count(*) from teachers t where t.last_sign_in_at > now() - interval '30 days'),
    'inactive_30', (select count(*) from teachers t where t.last_sign_in_at is null or t.last_sign_in_at <= now() - interval '30 days'),
    'renewal_rate', (
      select case when count(*) = 0 then null else round(100.0 * count(*) filter (where exists (
        select 1 from public.subscriptions n where n.teacher_id = e.teacher_id and n.kind = 'paid' and n.id <> e.id
          and n.starts_at >= e.ends_at - interval '30 days' and n.canceled_at is null)) / count(*)) end
      from ended e
    ),
    'by_method', (
      select coalesce(jsonb_agg(jsonb_build_object('method', x.method, 'amount', x.amount, 'count', x.n) order by x.amount desc), '[]'::jsonb)
      from (select p.method, sum(p.amount_mad) as amount, count(*) as n from public.payments p
            where p.refunded_at is null and p.paid_at >= date_trunc('year', now())::date group by 1) x
    ),
    'ai_months', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.m, 'YYYY-MM'), 'calls', coalesce(x.n, 0), 'tokens', coalesce(x.tokens, 0)) order by m.m), '[]'::jsonb)
      from months m
      left join (select date_trunc('month', a.created_at)::date as m, count(*) as n,
                        sum(coalesce(a.input_tokens, 0) + coalesce(a.output_tokens, 0)) as tokens
                 from public.ai_usage a group by 1) x on x.m = m.m
    ),
    'ai_kinds', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'calls', x.n) order by x.n desc), '[]'::jsonb)
      from (select a.kind, count(*) as n from public.ai_usage a where a.created_at >= date_trunc('month', now()) group by 1) x
    ),
    'ai_top', (
      select coalesce(jsonb_agg(jsonb_build_object('teacher_id', x.user_id, 'name', x.name, 'calls', x.n, 'tokens', x.tokens) order by x.n desc), '[]'::jsonb)
      from (select a.user_id, coalesce(p.name, '—') as name, count(*) as n,
                   sum(coalesce(a.input_tokens, 0) + coalesce(a.output_tokens, 0)) as tokens
            from public.ai_usage a left join public.profiles p on p.id = a.user_id
            where a.created_at >= date_trunc('month', now())
            group by 1, 2 order by count(*) desc limit 10) x
    )
  ) into v;
  return v;
end;
$$;

-- Name: admin_teacher_activity(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_teacher_activity(p_teacher uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'classes', (select count(*) from public.rooms r where r.professor_id = p_teacher),
    'students', (select count(distinct x.id) from (
        select p.id from public.profiles p join public.rooms r on r.id = p.room_id where r.professor_id = p_teacher and p.role = 'student'
        union select e.student_id from public.enrollments e join public.rooms r on r.id = e.room_id where r.professor_id = p_teacher) x),
    'courses', (select count(*) from public.courses c where c.professor_id = p_teacher),
    'exercises', (select count(*) from public.exercises e join public.courses c on c.id = e.course_id where c.professor_id = p_teacher),
    'quizzes', (select count(*) from public.exams e join public.courses c on c.id = e.course_id where c.professor_id = p_teacher),
    'submissions_30', (select count(*) from public.quiz_submissions s join public.exams e on e.id = s.exam_id
                       join public.courses c on c.id = e.course_id where c.professor_id = p_teacher and s.submitted_at > now() - interval '30 days'),
    'ai_month', (select count(*) from public.ai_usage a where a.user_id = p_teacher and a.created_at >= date_trunc('month', now())),
    'ai_tokens_month', (select coalesce(sum(coalesce(a.input_tokens, 0) + coalesce(a.output_tokens, 0)), 0) from public.ai_usage a
                        where a.user_id = p_teacher and a.created_at >= date_trunc('month', now())),
    'last_course_at', (select max(c.created_at) from public.courses c where c.professor_id = p_teacher),
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name,
                'students', (select count(*) from public.profiles p where p.room_id = r.id and p.role = 'student'),
                'courses', (select count(*) from public.courses c where c.room_id = r.id)) order by r.created_at desc), '[]'::jsonb)
              from public.rooms r where r.professor_id = p_teacher)
  ) into v;
  return v;
end;
$$;

-- Name: admin_teachers(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_teachers() RETURNS TABLE(user_id uuid, name text, email text, avatar_url text, created_at timestamp with time zone, last_sign_in_at timestamp with time zone, account_status text, phone text, school text, city text, subject text, sub_status text, plan_id uuid, plan_name text, sub_kind text, ends_at timestamp with time zone, days_left integer, classes_count integer, students_count integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
  return query
  select p.id, p.name::text, coalesce(u.email, p.email)::text, p.avatar_url::text, coalesce(ta.created_at, p.created_at),
         u.last_sign_in_at, coalesce(ta.status, 'active'), ta.phone, ta.school, ta.city, ta.subject,
         st.status, st.plan_id, st.plan_name, st.kind, st.ends_at, st.days_left,
         public.quota_usage('classes.max', p.id), public.quota_usage('students.max', p.id)
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join public.teacher_accounts ta on ta.user_id = p.id
  left join lateral public.subscription_status(p.id) st on true
  where p.role = 'professor'
    and coalesce(ta.status, 'active') <> 'deleted'
    and not exists (select 1 from public.user_roles r where r.user_id = p.id)
  order by p.name;
end;
$$;

-- Name: admin_team(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_team() RETURNS TABLE(user_id uuid, name text, email text, role text, admin_permissions text[], created_at timestamp with time zone, last_sign_in_at timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.is_admin() then
    raise exception 'Accès réservé à l''administration' using errcode = '42501';
  end if;
  return query
  select r.user_id, coalesce(p.name, u.email)::text, u.email::text, r.role, r.admin_permissions, r.created_at, u.last_sign_in_at
  from public.user_roles r
  left join auth.users u on u.id = r.user_id
  left join public.profiles p on p.id = r.user_id
  order by r.created_at;
end;
$$;

-- Name: announcements; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.announcements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    body text,
    level text DEFAULT 'info'::text NOT NULL,
    audience text DEFAULT 'all'::text NOT NULL,
    plan_id uuid,
    link_url text,
    link_label text,
    starts_at timestamp with time zone DEFAULT now() NOT NULL,
    ends_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT announcements_audience_check CHECK ((audience = ANY (ARRAY['all'::text, 'teachers'::text, 'students'::text]))),
    CONSTRAINT announcements_level_check CHECK ((level = ANY (ARRAY['info'::text, 'success'::text, 'warning'::text, 'danger'::text])))
);

-- Name: announcement_visible(public.announcements); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.announcement_visible(a public.announcements) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.is_active and a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())
    and (
      a.audience = 'all'
      or (a.audience = 'teachers' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'professor'))
      or (a.audience = 'students' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'student'))
    )
    and (a.plan_id is null or exists (select 1 from public.subscription_status(auth.uid()) s where s.plan_id = a.plan_id));
$$;

-- Name: app_settings_keep_history(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.app_settings_keep_history() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if old.data is distinct from new.data then
    insert into public.app_settings_history (data, saved_at, saved_by) values (old.data, old.updated_at, old.updated_by);
    -- on garde les 50 dernières versions
    delete from public.app_settings_history h
    where h.id not in (select id from public.app_settings_history order by id desc limit 50);
  end if;
  return new;
end;
$$;

-- Name: audit_trigger(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.audit_trigger() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_teacher text;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  v_teacher := coalesce(v_row ->> 'teacher_id',
                        case when tg_table_name in ('teacher_accounts', 'user_roles') then v_row ->> 'user_id' end);
  insert into public.audit_log (actor_id, action, table_name, target_id, teacher_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'user_id', v_row ->> 'plan_id', v_row ->> 'key'),
          v_teacher::uuid, v_old, v_new);
  return coalesce(new, old);
end;
$$;

-- Name: can_access_exercise(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.can_access_exercise(p_exercise_id uuid, p_manage boolean DEFAULT false) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1
    from public.exercises e
    join public.courses c on c.id = e.course_id
    where e.id = p_exercise_id
      and (
        c.professor_id = auth.uid()
        or (
          not p_manage
          and coalesce(e.is_visible, false)
          and coalesce(c.is_visible, true)
          and (
            exists (
              select 1 from public.profiles p
              where p.id = auth.uid() and p.room_id is not null and p.room_id = c.room_id
            )
            or exists (
              select 1 from public.enrollments en
              where en.student_id = auth.uid() and en.course_id = c.id
            )
          )
        )
      )
  );
$$;

-- Name: cdoc_before_update(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_before_update() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.room_id := old.room_id;
  new.owner_id := old.owner_id;
  new.updated_at := now();
  return new;
end;
$$;

-- Name: cdoc_can_see(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_can_see(p_doc uuid, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (
    select 1 from public.class_documents d
    where d.id = p_doc and (
      d.owner_id = uid
      or exists (select 1 from public.rooms r where r.id = d.room_id and r.professor_id = uid)
      or public.is_admin(uid)
      or (
        d.is_visible
        and public.homework_module_on()
        and public.in_room(d.room_id, uid)
        and not public.class_module_off(d.room_id, case when d.kind = 'homework' then 'homework' else 'examples' end, uid)
      )
    )
  );
$$;

-- Name: cdoc_can_upload(text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_can_upload(p_room text, p_doc text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r uuid; d uuid;
begin
  begin r := p_room::uuid; d := p_doc::uuid; exception when others then return false; end;
  return public.wb_owns_room(r) and public.has_permission('homework.manage')
    and exists (select 1 from public.class_documents x where x.id = d and x.room_id = r);
end;
$$;

-- Name: cdoc_correction_open(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_correction_open(p_doc uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select d.correction_visible from public.class_documents d where d.id = p_doc), false);
$$;

-- Name: cdoc_enforce_file(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_enforce_file() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_prof uuid;
  v_limit int;
  v_used bigint;
  v_size bigint := coalesce(new.file_size, 0);
begin
  if auth.uid() is null or public.is_admin(auth.uid()) then return new; end if;
  select r.professor_id into v_prof
  from public.class_documents d join public.rooms r on r.id = d.room_id where d.id = new.document_id;
  v_prof := coalesce(v_prof, auth.uid());
  v_limit := public.quota_limit('storage.max_mb', v_prof);
  if v_limit is not null and v_size > 0 then
    select coalesce((select sum(coalesce(cm.file_size, 0)) from public.course_materials cm
                     join public.courses c on c.id = cm.course_id where c.professor_id = v_prof), 0)
         + coalesce((select sum(f.file_size) from public.class_document_files f
                     join public.class_documents d on d.id = f.document_id
                     join public.rooms r on r.id = d.room_id where r.professor_id = v_prof), 0)
      into v_used;
    if v_used + v_size > v_limit::bigint * 1048576 then
      perform public.raise_access_error('storage.max_mb', true);
    end if;
  end if;
  return new;
end;
$$;

-- Name: cdoc_file_can_see(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_file_can_see(p_path text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (
    select 1 from public.class_document_files f
    join public.class_documents d on d.id = f.document_id
    where f.file_path = p_path
      and public.cdoc_can_see(d.id, uid)
      and (f.role = 'subject' or d.correction_visible or public.cdoc_is_teacher(d.id, uid) or public.is_admin(uid))
  );
$$;

-- Name: cdoc_is_teacher(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_is_teacher(p_doc uuid, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and exists (
    select 1 from public.class_documents d join public.rooms r on r.id = d.room_id
    where d.id = p_doc and r.professor_id = uid
  );
$$;

-- Name: cdoc_room_teacher(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cdoc_room_teacher(p_room text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r uuid;
begin
  begin r := p_room::uuid; exception when others then return false; end;
  return public.wb_owns_room(r);
end;
$$;

-- Name: chat_calls; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.chat_calls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    conversation_id uuid NOT NULL,
    caller_id uuid NOT NULL,
    callee_id uuid NOT NULL,
    status text DEFAULT 'ringing'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    answered_at timestamp with time zone,
    ended_at timestamp with time zone,
    video boolean DEFAULT false NOT NULL,
    CONSTRAINT chat_calls_status_check CHECK ((status = ANY (ARRAY['ringing'::text, 'accepted'::text, 'declined'::text, 'missed'::text, 'cancelled'::text, 'ended'::text, 'failed'::text])))
);

-- Name: chat_call_log(public.chat_calls); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_call_log(c public.chat_calls) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.chat_messages (conversation_id, sender_id, kind, body, meta)
  values (c.conversation_id, c.caller_id, 'call', '', jsonb_build_object(
    'call_id', c.id, 'status', c.status, 'video', coalesce(c.video, false),
    'duration', case when c.answered_at is not null then greatest(0, extract(epoch from (coalesce(c.ended_at, now()) - c.answered_at))::int) else 0 end
  ));
  if c.status in ('missed', 'cancelled') then
    insert into public.notifications (user_id, title, message, type)
    values (c.callee_id, case when coalesce(c.video, false) then 'Appel vidéo manqué' else 'Appel manqué' end, coalesce((select name from public.profiles where id = c.caller_id), ''), 'info');
  end if;
end;
$$;

-- Name: chat_call_start(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_call_start(p_conv uuid, p_video boolean DEFAULT false) RETURNS public.chat_calls
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); cv public.chat_conversations; v_other uuid; c public.chat_calls;
begin
  perform public.chat_calls_expire();
  select * into cv from public.chat_conversations where id = p_conv and (teacher_id = v_me or student_id = v_me);
  if cv.id is null then raise exception 'Discussion introuvable' using errcode = '42501'; end if;
  if not public.chat_can_send(p_conv) then raise exception 'Vous ne pouvez pas appeler dans cette discussion' using errcode = '42501'; end if;
  if not public.has_permission('chat.calls', cv.teacher_id) then
    raise exception 'Appels non inclus dans l''offre du professeur (chat.calls)' using errcode = '42501';
  end if;
  v_other := case when cv.teacher_id = v_me then cv.student_id else cv.teacher_id end;
  -- Un élève n'appelle pas un professeur qui a coupé les appels
  if v_other = cv.teacher_id and not coalesce((select allow_calls from public.chat_settings where user_id = v_other), true) then
    raise exception 'Ce professeur ne reçoit pas d''appels pour le moment' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.chat_calls where status in ('ringing', 'accepted') and (caller_id in (v_me, v_other) or callee_id in (v_me, v_other))) then
    raise exception 'Occupé : un appel est déjà en cours' using errcode = 'P0001';
  end if;
  if (select count(*) from public.chat_calls where caller_id = v_me and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'Trop d''appels, patientez quelques minutes.';
  end if;
  insert into public.chat_calls (conversation_id, caller_id, callee_id, video) values (p_conv, v_me, v_other, coalesce(p_video, false)) returning * into c;
  return c;
end;
$$;

-- Name: chat_call_update(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_call_update(p_call uuid, p_action text) RETURNS public.chat_calls
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); c public.chat_calls; v_status text;
begin
  select * into c from public.chat_calls where id = p_call and (caller_id = v_me or callee_id = v_me) for update;
  if c.id is null then raise exception 'Appel introuvable' using errcode = '42501'; end if;
  if c.status not in ('ringing', 'accepted') then return c; end if;

  if p_action = 'accept' and c.status = 'ringing' and v_me = c.callee_id then
    update public.chat_calls set status = 'accepted', answered_at = now() where id = p_call returning * into c;
    return c;
  end if;
  v_status := case
    when c.status = 'accepted' then case when p_action = 'failed' then 'failed' else 'ended' end
    when p_action = 'decline' and v_me = c.callee_id then 'declined'
    when p_action = 'cancel' and v_me = c.caller_id then 'cancelled'
    when p_action = 'missed' then 'missed'
    when p_action = 'failed' then 'failed'
    else null end;
  if v_status is null then return c; end if;
  update public.chat_calls set status = v_status, ended_at = now() where id = p_call returning * into c;
  perform public.chat_call_log(c);
  return c;
end;
$$;

-- Name: chat_calls_expire(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_calls_expire() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.chat_calls;
begin
  for c in update public.chat_calls set status = 'missed', ended_at = now()
           where status = 'ringing' and created_at < now() - interval '45 seconds' returning * loop
    perform public.chat_call_log(c);
  end loop;
  -- Appel resté « en cours » plus de 4 h (onglet fermé brutalement)
  for c in update public.chat_calls set status = 'ended', ended_at = now()
           where status = 'accepted' and answered_at < now() - interval '4 hours' returning * loop
    perform public.chat_call_log(c);
  end loop;
end;
$$;

-- Name: chat_can_send(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_can_send(p_conv uuid, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and public.chat_module_on() and exists (
    select 1 from public.chat_conversations c
    where c.id = p_conv and (c.teacher_id = uid or c.student_id = uid)
      and public.chat_is_teacher_of(c.teacher_id, c.student_id)
      and public.has_permission('chat.students', c.teacher_id)
      and (uid = c.teacher_id or not c.closed_by_teacher)
      and (uid = c.teacher_id or not public.chat_class_off(c.teacher_id, c.student_id))
  );
$$;

-- Name: chat_can_upload(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_can_upload(p_conv text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v uuid;
begin
  begin v := p_conv::uuid; exception when others then return false; end;
  return public.chat_can_send(v);
end;
$$;

-- Name: chat_class_off(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_class_off(p_teacher uuid, p_student uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
      select 1 from public.rooms r
      where r.professor_id = p_teacher and public.in_room(r.id, p_student)
        and (coalesce(r.student_modules ->> 'chat', 'true') = 'false' or coalesce(r.direction_modules ->> 'chat', 'true') = 'false')
    )
    and not exists (
      select 1 from public.rooms r
      where r.professor_id = p_teacher and public.in_room(r.id, p_student)
        and coalesce(r.student_modules ->> 'chat', 'true') <> 'false' and coalesce(r.direction_modules ->> 'chat', 'true') <> 'false'
    );
$$;

-- Name: chat_contacts(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_contacts() RETURNS TABLE(user_id uuid, name text, avatar_url text, role text, room_names text, conversation_id uuid, last_message_at timestamp with time zone, last_message_preview text, last_sender_id uuid, unread integer, other_read_at timestamp with time zone, muted boolean, closed boolean, can_chat boolean, can_call boolean, last_seen_at timestamp with time zone, room_ids uuid[])
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); v_role text; v_chat_on boolean; v_calls_on boolean;
begin
  if v_me is null then return; end if;
  select p.role into v_role from public.profiles p where p.id = v_me;
  if not public.chat_module_on() then return; end if;

  if v_role = 'student' then
    return query
    with t as (
      select r.professor_id as tid, string_agg(distinct r.name, ' · ') as rooms, array_agg(distinct r.id) as rids
      from public.rooms r
      where r.id = (select room_id from public.profiles where id = v_me)
         or r.id in (select e.room_id from public.enrollments e where e.student_id = v_me and e.room_id is not null)
      group by r.professor_id
    )
    select t.tid, coalesce(p.name, 'Professeur')::text, p.avatar_url::text, 'professor'::text, t.rooms::text,
           c.id, c.last_message_at, c.last_message_preview, c.last_sender_id,
           (select count(*)::int from public.chat_messages m where m.conversation_id = c.id and m.sender_id <> v_me
              and m.created_at > coalesce(c.student_read_at, '-infinity'::timestamptz)),
           c.teacher_read_at, coalesce(c.student_muted, false), coalesce(c.closed_by_teacher, false),
           public.has_permission('chat.students', t.tid),
           public.has_permission('chat.calls', t.tid) and coalesce(s.allow_calls, true),
           s.last_seen_at, t.rids
    from t
    join public.profiles p on p.id = t.tid
    left join public.chat_conversations c on c.teacher_id = t.tid and c.student_id = v_me
    left join public.chat_settings s on s.user_id = t.tid
    where public.has_permission('chat.students', t.tid) or c.id is not null;
  else
    v_chat_on := public.has_permission('chat.students', v_me);
    v_calls_on := public.has_permission('chat.calls', v_me);
    return query
    with st as (
      select s.id as sid, string_agg(distinct r.name, ' · ') as rooms, array_agg(distinct r.id) as rids
      from public.rooms r
      join public.profiles s on s.role = 'student' and (
        s.room_id = r.id or exists (select 1 from public.enrollments e where e.room_id = r.id and e.student_id = s.id))
      where r.professor_id = v_me and r.archived_at is null
      group by s.id
    ), allc as (
      select sid, rooms, rids from st
      union
      select c.student_id, null, null::uuid[] from public.chat_conversations c where c.teacher_id = v_me
        and not exists (select 1 from st where st.sid = c.student_id)
    )
    select a.sid, coalesce(p.name, 'Élève')::text, p.avatar_url::text, 'student'::text, a.rooms::text,
           c.id, c.last_message_at, c.last_message_preview, c.last_sender_id,
           (select count(*)::int from public.chat_messages m where m.conversation_id = c.id and m.sender_id <> v_me
              and m.created_at > coalesce(c.teacher_read_at, '-infinity'::timestamptz)),
           c.student_read_at, coalesce(c.teacher_muted, false), coalesce(c.closed_by_teacher, false),
           v_chat_on and a.rooms is not null,
           v_calls_on and a.rooms is not null,
           s.last_seen_at, a.rids
    from allc a
    join public.profiles p on p.id = a.sid
    left join public.chat_conversations c on c.teacher_id = v_me and c.student_id = a.sid
    left join public.chat_settings s on s.user_id = a.sid;
  end if;
end;
$$;

-- Name: chat_delete_message(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_delete_message(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.chat_messages;
begin
  select * into m from public.chat_messages where id = p_id and sender_id = auth.uid() and kind <> 'call';
  if m.id is null then raise exception 'Message introuvable' using errcode = '42501'; end if;
  -- Les fichiers sont retirés du stockage par l'application (règle « chat media suppression »)
  delete from public.chat_reactions where message_id = p_id;
  update public.chat_messages set deleted_at = now(), body = '', attachments = '[]'::jsonb, location = null, contact = null
  where id = p_id;
  update public.chat_conversations c set last_message_preview = '🚫 Message supprimé'
  where c.id = m.conversation_id and c.last_message_at = m.created_at;
end;
$$;

-- Name: chat_edit_message(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_edit_message(p_id uuid, p_body text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if char_length(coalesce(trim(p_body), '')) = 0 then raise exception 'Message vide'; end if;
  update public.chat_messages set body = left(trim(p_body), 5000), edited_at = now()
  where id = p_id and sender_id = auth.uid() and kind = 'text' and deleted_at is null
    and created_at > now() - interval '15 minutes' and public.chat_can_send(conversation_id);
  if not found then raise exception 'Ce message ne peut plus être modifié'; end if;
end;
$$;

-- Name: chat_heartbeat(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_heartbeat() RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.chat_settings (user_id, last_seen_at) values (auth.uid(), now())
  on conflict (user_id) do update set last_seen_at = now();
$$;

-- Name: chat_is_member(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_is_member(p_conv text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v uuid;
begin
  begin v := p_conv::uuid; exception when others then return false; end;
  return uid is not null and exists (
    select 1 from public.chat_conversations c where c.id = v and (c.teacher_id = uid or c.student_id = uid)
  );
end;
$$;

-- Name: chat_is_teacher_of(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_is_teacher_of(p_teacher uuid, p_student uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select p_teacher is not null and p_student is not null and p_teacher <> p_student and (
    exists (
      select 1 from public.profiles s join public.rooms r on r.id = s.room_id
      where s.id = p_student and s.role = 'student' and r.professor_id = p_teacher
    )
    or exists (
      select 1 from public.enrollments e
      join public.rooms r on r.id = e.room_id
      join public.profiles s on s.id = e.student_id and s.role = 'student'
      where e.student_id = p_student and r.professor_id = p_teacher
    )
  );
$$;

-- Name: chat_mark_read(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_mark_read(p_conv uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.chat_conversations set teacher_read_at = now() where id = p_conv and teacher_id = auth.uid();
  update public.chat_conversations set student_read_at = now() where id = p_conv and student_id = auth.uid();
end;
$$;

-- Name: chat_message_after(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_message_after() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.chat_conversations;
begin
  select * into c from public.chat_conversations where id = new.conversation_id;
  update public.chat_conversations set
    last_message_at = new.created_at,
    last_message_preview = public.chat_preview(new.kind, new.body, new.attachments),
    last_sender_id = new.sender_id,
    teacher_read_at = case when new.sender_id = c.teacher_id then new.created_at else teacher_read_at end,
    student_read_at = case when new.sender_id = c.student_id then new.created_at else student_read_at end
  where id = new.conversation_id;
  return new;
end;
$$;

-- Name: chat_message_before(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_message_before() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    if jsonb_typeof(coalesce(new.attachments, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new.attachments, '[]'::jsonb)) > 10 then
      raise exception 'Pièces jointes invalides';
    end if;
    -- Pièces jointes : seulement dans le dossier de la discussion
    if exists (select 1 from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb)) a
               where coalesce(a ->> 'path', '') not like new.conversation_id::text || '/%') then
      raise exception 'Pièce jointe hors de la discussion';
    end if;
    if new.kind <> 'call' and coalesce(trim(new.body), '') = '' and jsonb_array_length(coalesce(new.attachments, '[]'::jsonb)) = 0
       and new.location is null and new.contact is null then
      raise exception 'Message vide';
    end if;
    if new.reply_to is not null and not exists (select 1 from public.chat_messages r where r.id = new.reply_to and r.conversation_id = new.conversation_id) then
      new.reply_to := null;
    end if;
    -- Anti-abus : 30 messages par minute au plus
    if new.kind <> 'call' and (select count(*) from public.chat_messages m
        where m.sender_id = new.sender_id and m.created_at > now() - interval '1 minute') >= 30 then
      raise exception 'Trop de messages, patientez un instant.';
    end if;
  end if;
  return new;
end;
$$;

-- Name: chat_module_on(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_module_on() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select (a.data -> 'features' ->> 'chat')::boolean from public.app_settings a where a.id = 1), true);
$$;

-- Name: chat_open(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_open(p_other uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_me uuid := auth.uid(); v_teacher uuid; v_student uuid; v_id uuid;
begin
  if v_me is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  if not public.chat_module_on() then raise exception 'Messagerie désactivée'; end if;
  if public.chat_is_teacher_of(v_me, p_other) then v_teacher := v_me; v_student := p_other;
  elsif public.chat_is_teacher_of(p_other, v_me) then v_teacher := p_other; v_student := v_me;
  else
    -- Discussion déjà existante (élève changé de classe) : lecture seule
    select id into v_id from public.chat_conversations
    where (teacher_id = v_me and student_id = p_other) or (teacher_id = p_other and student_id = v_me);
    if v_id is not null then return v_id; end if;
    raise exception 'Vous ne pouvez écrire qu''à vos professeurs ou à vos élèves' using errcode = '42501';
  end if;
  if not public.has_permission('chat.students', v_teacher) then
    raise exception 'Fonction non incluse dans l''offre du professeur (chat.students)' using errcode = '42501';
  end if;
  insert into public.chat_conversations (teacher_id, student_id) values (v_teacher, v_student)
  on conflict (teacher_id, student_id) do nothing;
  select id into v_id from public.chat_conversations where teacher_id = v_teacher and student_id = v_student;
  return v_id;
end;
$$;

-- Name: chat_preview(text, text, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_preview(p_kind text, p_body text, p_att jsonb) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case
    when p_kind = 'voice' then '🎤 Message vocal'
    when p_kind = 'location' then '📍 Position'
    when p_kind = 'contact' then '👤 Contact'
    when p_kind = 'call' then '📞 Appel'
    when coalesce(trim(p_body), '') <> '' then left(trim(p_body), 160)
    when jsonb_array_length(coalesce(p_att, '[]'::jsonb)) > 0 then
      case
        when (p_att -> 0 ->> 'type') like 'image/%' then '📷 Photo'
        when (p_att -> 0 ->> 'type') like 'video/%' then '🎬 Vidéo'
        when (p_att -> 0 ->> 'type') like 'audio/%' then '🎵 Audio'
        else '📎 ' || left(coalesce(p_att -> 0 ->> 'name', 'Document'), 120)
      end
    else '' end;
$$;

-- Name: chat_set_allow_calls(boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_set_allow_calls(p_allow boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.chat_settings (user_id, allow_calls) values (auth.uid(), p_allow)
  on conflict (user_id) do update set allow_calls = excluded.allow_calls, updated_at = now();
$$;

-- Name: chat_set_flags(uuid, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_set_flags(p_conv uuid, p_muted boolean DEFAULT NULL::boolean, p_closed boolean DEFAULT NULL::boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.chat_conversations set
    teacher_muted = coalesce(p_muted, teacher_muted),
    closed_by_teacher = coalesce(p_closed, closed_by_teacher)
  where id = p_conv and teacher_id = auth.uid();
  update public.chat_conversations set student_muted = coalesce(p_muted, student_muted)
  where id = p_conv and student_id = auth.uid();
end;
$$;

-- Name: chat_topic_ok(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_topic_ok(p_topic text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select (p_topic like 'chat:%' or p_topic like 'call:%')
    and public.chat_is_member(split_part(p_topic, ':', 2));
$$;

-- Name: chat_unread_count(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.chat_unread_count() RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(sum((
    select count(*) from public.chat_messages m
    where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.deleted_at is null
      and m.created_at > coalesce(case when c.teacher_id = auth.uid() then c.teacher_read_at else c.student_read_at end, '-infinity'::timestamptz)
  )), 0)::int
  from public.chat_conversations c
  where (c.teacher_id = auth.uid() and not c.teacher_muted) or (c.student_id = auth.uid() and not c.student_muted);
$$;

-- Name: check_promo_code(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.check_promo_code(p_code text, p_plan uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.promo_codes%rowtype;
  pl public.plans%rowtype;
  v_discount numeric(10, 2) := 0;
begin
  select * into c from public.promo_codes where code = upper(trim(coalesce(p_code, '')));
  if not found or not c.is_active or (c.expires_at is not null and c.expires_at < now())
     or (c.max_uses is not null and c.used_count >= c.max_uses) then
    return jsonb_build_object('valid', false, 'reason', 'invalid');
  end if;
  if c.owner_id = auth.uid() then
    return jsonb_build_object('valid', false, 'reason', 'own_code');
  end if;
  if c.plan_id is not null and c.plan_id is distinct from p_plan then
    return jsonb_build_object('valid', false, 'reason', 'other_plan');
  end if;
  select * into pl from public.plans where id = p_plan;
  if c.kind = 'percent' then
    v_discount := round(coalesce(pl.price_mad, 0) * least(c.value, 100) / 100, 2);
  elsif c.kind = 'amount' then
    v_discount := least(c.value, coalesce(pl.price_mad, 0));
  end if;
  return jsonb_build_object('valid', true, 'code', c.code, 'kind', c.kind, 'value', c.value,
                            'discount_mad', v_discount, 'bonus_days', case when c.kind = 'days' then c.value::int else 0 end,
                            'price_mad', greatest(coalesce(pl.price_mad, 0) - v_discount, 0),
                            'referral', c.owner_id is not null);
end;
$$;

-- Name: class_module_off(uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.class_module_off(p_room uuid, p_module text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and p_room is not null
    and not public.is_professor(uid)
    and not exists (select 1 from public.user_roles r where r.user_id = uid)
    and exists (
      select 1 from public.rooms r
      where r.id = p_room
        and (coalesce(r.student_modules ->> p_module, 'true') = 'false'
             or coalesce(r.direction_modules ->> p_module, 'true') = 'false')
    )
    and not exists (select 1 from public.establishment_members m where m.user_id = uid);
$$;

-- Name: class_module_off_course(uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.class_module_off_course(p_course uuid, p_module text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.class_module_off((select c.room_id from public.courses c where c.id = p_course), p_module, uid);
$$;

-- Name: clear_must_change_password(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.clear_must_change_password() RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.teacher_accounts set must_change_password = false, updated_at = now() where user_id = auth.uid();
$$;

-- Name: close_my_stale_sessions(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.close_my_stale_sessions() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
begin
  if v_uid is null then
    return 0;
  end if;

  with closed as (
    update public.student_sessions s
       set is_active = false,
           session_end = greatest(s.session_start, coalesce(s.last_activity, now())),
           duration_minutes = greatest(0, round(
             extract(epoch from (greatest(s.session_start, coalesce(s.last_activity, now())) - s.session_start)) / 60.0
           ))::integer
     where s.student_id = v_uid
       and s.is_active
    returning 1
  )
  select count(*)::integer into v_count from closed;

  return v_count;
end;
$$;

-- Name: close_stale_sessions(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.close_stale_sessions() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  -- Close sessions that haven't had activity in the last 10 minutes
  UPDATE public.student_sessions
  SET 
    is_active = false,
    session_end = COALESCE(session_end, last_activity),
    duration_minutes = COALESCE(
      duration_minutes,
      EXTRACT(EPOCH FROM (COALESCE(session_end, last_activity) - session_start)) / 60
    )
  WHERE 
    is_active = true 
    AND last_activity < NOW() - INTERVAL '10 minutes';
    
  -- Close duplicate active sessions (keep only the most recent one per student)
  WITH ranked_sessions AS (
    SELECT 
      id,
      student_id,
      ROW_NUMBER() OVER (PARTITION BY student_id ORDER BY last_activity DESC) as rn
    FROM public.student_sessions
    WHERE is_active = true
  )
  UPDATE public.student_sessions
  SET 
    is_active = false,
    session_end = COALESCE(session_end, last_activity),
    duration_minutes = COALESCE(
      duration_minutes,
      EXTRACT(EPOCH FROM (COALESCE(session_end, last_activity) - session_start)) / 60
    )
  WHERE id IN (
    SELECT id FROM ranked_sessions WHERE rn > 1
  );
END;
$$;

-- Name: course_enroll_establishment(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.course_enroll_establishment() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.room_id is null then return new; end if;
  insert into public.enrollments (student_id, course_id, room_id)
  select s.student_id, new.id, r.id
  from public.rooms r join public.establishment_students s on s.class_id = r.establishment_class_id
  where r.id = new.room_id
  on conflict do nothing;
  return new;
end;
$$;

-- Name: create_parent_link(uuid, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.create_parent_link(p_student uuid, p_days integer DEFAULT 365) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_token text;
begin
  if not exists (select 1 from public.profiles p where p.id = p_student and p.role = 'student' and public.owns_room(p.room_id)) then
    raise exception 'Accès refusé';
  end if;
  if not public.has_permission('parents.links') then raise exception 'Fonction non incluse dans votre offre'; end if;
  insert into public.parent_links (student_id, expires_at)
  values (p_student, case when p_days is null or p_days <= 0 then null else now() + make_interval(days => p_days) end)
  returning token into v_token;
  return v_token;
end;
$$;

-- Name: create_remediation_quiz(uuid, numeric, numeric, integer, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.create_remediation_quiz(p_exam_id uuid, p_score_max numeric DEFAULT 50, p_success_max numeric DEFAULT 60, p_max integer DEFAULT 10, p_title text DEFAULT NULL::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_exam public.exams;
  v_prof uuid;
  v_new uuid := gen_random_uuid();
  v_q record;
  v_new_q uuid;
  v_order int := 0;
  v_students int := 0;
  v_title text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_exam from public.exams where id = p_exam_id;
  if v_exam.id is null then
    raise exception 'NOT_FOUND' using errcode = '42501';
  end if;
  select c.professor_id into v_prof from public.courses c where c.id = v_exam.course_id;
  if v_prof is distinct from v_uid and not public.is_admin(v_uid) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if public.is_professor(v_uid) and not public.has_permission('quiz.remediation', v_uid) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;

  v_title := coalesce(nullif(btrim(p_title), ''), 'Remédiation · ' || v_exam.title);

  insert into public.exams
  select (jsonb_populate_record(null::public.exams, to_jsonb(v_exam) || jsonb_build_object(
    'id', v_new,
    'title', v_title,
    'is_visible', true,
    'exam_date', now(),
    'available_from', null,
    'available_until', null,
    'description', regexp_replace(coalesce(v_exam.description, ''), '<!--AVAIL_UNTIL:[^>]*-->', '', 'g'),
    'created_at', now(),
    'updated_at', now()))).*;

  for v_q in
    select q.*, coalesce(st.rate, 0) as rate
    from public.quiz_questions q
    join lateral (
      select avg(case when a.is_correct then 100.0 else 0 end) as rate, count(*) as n
      from public.quiz_answers a
      join public.quiz_submissions s on s.id = a.submission_id and s.is_completed is true
      where a.question_id = q.id
    ) st on true
    where q.exam_id = p_exam_id
      and q.question_type <> 'short_answer'
      and st.n > 0
      and st.rate < p_success_max
    order by st.rate asc, q.question_order
    limit greatest(1, least(coalesce(p_max, 10), 50))
  loop
    v_order := v_order + 1;
    v_new_q := gen_random_uuid();
    insert into public.quiz_questions (id, exam_id, question, question_order, question_type, points)
    values (v_new_q, v_new, v_q.question, v_order, v_q.question_type, v_q.points);
    insert into public.quiz_options (id, question_id, option_text, is_correct, option_order)
    select gen_random_uuid(), v_new_q, o.option_text, o.is_correct, o.option_order
    from public.quiz_options o where o.question_id = v_q.id;
  end loop;

  if v_order = 0 then
    raise exception 'NO_WEAK_QUESTIONS' using errcode = 'P0001';
  end if;

  -- Élèves sous le seuil (meilleure tentative)
  insert into public.notifications (user_id, title, message, type, exam_id, course_id)
  select x.student_id,
         'Quiz de remédiation · اختبار للدعم',
         v_title || E'\n' || 'Un quiz de révision vous attend sur les questions les moins réussies. · اختبار للمراجعة في انتظارك.',
         'info', v_new, v_exam.course_id
  from (
    select s.student_id, max(case when coalesce(s.total_points, 0) > 0 then s.score * 100.0 / s.total_points else 0 end) as best
    from public.quiz_submissions s
    where s.exam_id = p_exam_id and s.is_completed is true
    group by s.student_id
  ) x
  where x.best < p_score_max;
  get diagnostics v_students = row_count;

  return jsonb_build_object('exam_id', v_new, 'questions', v_order, 'students', v_students);
end $$;

-- Name: dir_announce(text, text, text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_announce(p_title text, p_body text, p_audience text, p_class uuid DEFAULT NULL::uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.announce.send'); v_n int; v_title text := left(trim(coalesce(p_title, '')), 160);
begin
  if v_title = '' then raise exception 'Titre obligatoire' using errcode = 'P0001'; end if;
  if p_audience not in ('all', 'teachers', 'students', 'class') then raise exception 'Destinataires invalides' using errcode = 'P0001'; end if;
  if p_audience = 'class' then perform public.est_require('class', p_class, v_est); end if;
  insert into public.notifications (user_id, title, message, type)
  select x.uid, v_title, left(coalesce(p_body, ''), 4000), 'info' from (
    select m.user_id as uid from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
    where m.establishment_id = v_est and m.role = 'teacher' and p_audience in ('all', 'teachers') and coalesce(ta.status, 'active') = 'active'
    union
    select r.professor_id from public.rooms r where p_audience = 'class' and r.establishment_class_id = p_class and r.archived_at is null
    union
    select s.student_id from public.establishment_students s where s.establishment_id = v_est
      and (p_audience in ('all', 'students') or (p_audience = 'class' and s.class_id = p_class))) x
  where x.uid is not null;
  get diagnostics v_n = row_count;
  insert into public.establishment_announcements (establishment_id, title, body, audience, class_id, recipients, sent_by)
  values (v_est, v_title, left(coalesce(p_body, ''), 4000), p_audience, case when p_audience = 'class' then p_class end, v_n, auth.uid());
  perform public.est_log_add(v_est, 'announce.send', v_title, jsonb_build_object('recipients', v_n));
  return v_n;
end;
$$;

-- Name: dir_announcements(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_announcements() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.announce.send');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'body', x.body, 'audience', x.audience, 'class', c.name,
      'recipients', x.recipients, 'by', p.name, 'created_at', x.created_at) order by x.created_at desc), '[]'::jsonb)
    from (select * from public.establishment_announcements a where a.establishment_id = v_est order by a.created_at desc limit 100) x
    left join public.establishment_classes c on c.id = x.class_id left join public.profiles p on p.id = x.sent_by);
end;
$$;

-- Name: dir_archive_class(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_archive_class(p_id uuid, p_archive boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); c record;
begin
  perform public.est_require('class', p_id, v_est);
  select * into c from public.establishment_classes where id = p_id;
  if p_archive then
    update public.establishment_classes set archived_at = now() where id = p_id and archived_at is null;
    update public.rooms set archived_at = now() where establishment_class_id = p_id and archived_at is null;
  elsif c.archived_at is not null then
    perform 1 from public.establishments e where e.id = v_est for update;
    perform public.est_check_class_quota(v_est);
    if exists (select 1 from public.establishment_classes x where x.establishment_id = v_est and x.archived_at is null and lower(trim(x.name)) = lower(trim(c.name))) then
      raise exception 'Une classe « % » existe déjà', c.name using errcode = 'P0001';
    end if;
    -- seules les affectations archivées avec la classe reviennent
    update public.rooms set archived_at = null where establishment_class_id = p_id and archived_at >= c.archived_at;
    update public.establishment_classes set archived_at = null where id = p_id;
    perform public.est_sync_class(p_id);
  end if;
  perform public.est_log_add(v_est, case when p_archive then 'class.archive' else 'class.restore' end, c.name);
end;
$$;

-- Name: dir_assign_teacher(uuid, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_assign_teacher(p_class uuid, p_teacher uuid, p_subject text, p_subject_code text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); c record; v_room uuid; v_subject text := left(trim(coalesce(p_subject, '')), 60);
begin
  perform public.est_require('class', p_class, v_est);
  perform public.est_require('teacher', p_teacher, v_est);
  if exists (select 1 from public.teacher_accounts ta where ta.user_id = p_teacher and ta.status = 'deleted') then
    raise exception 'Ce professeur a été supprimé' using errcode = 'P0001';
  end if;
  if v_subject = '' then raise exception 'Matière obligatoire' using errcode = 'P0001'; end if;
  select * into c from public.establishment_classes where id = p_class;
  if c.archived_at is not null then raise exception 'Classe archivée' using errcode = 'P0001'; end if;
  if exists (select 1 from public.rooms r where r.establishment_class_id = p_class and r.professor_id = p_teacher
             and r.archived_at is null and lower(r.subject_label) = lower(v_subject)) then
    raise exception 'Ce professeur enseigne déjà cette matière dans cette classe' using errcode = 'P0001';
  end if;
  insert into public.rooms (name, professor_id, is_visible, establishment_id, establishment_class_id, subject_label, level, subject, direction_modules)
  values (public.est_room_name(c.name, v_subject), p_teacher, true, v_est, p_class, v_subject,
          case when c.level in ('tc', '1bac', '2bac') then c.level end,
          case when p_subject_code in ('pc', 'math', 'svt') then p_subject_code end,
          public.est_merge_modules(public.est_modules(v_est), c.student_modules))
  returning id into v_room;
  perform public.est_sync_class(p_class);
  perform public.est_log_add(v_est, 'class.assign', c.name, jsonb_build_object('teacher', (select name from public.profiles where id = p_teacher), 'subject', v_subject));
  return v_room;
end;
$$;

-- Name: dir_attendance(date, date, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_attendance(p_from date, p_to date, p_class uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.attendance.view');
begin
  return (
    with a as (
      select at.*, coalesce(c.name, r.name) as class, r.establishment_class_id, coalesce(r.subject_label, r.name) as subject, p.name as student, t.name as teacher
      from public.attendance at join public.rooms r on r.id = at.room_id
      join public.profiles p on p.id = at.student_id left join public.profiles t on t.id = r.professor_id
      left join public.establishment_classes c on c.id = r.establishment_class_id
      where r.establishment_id = v_est and at.session_date between p_from and p_to and (p_class is null or r.establishment_class_id = p_class))
    select jsonb_build_object(
      'total', (select count(*) from a), 'absent', (select count(*) from a where a.status = 'absent'),
      'late', (select count(*) from a where a.status = 'late'), 'excused', (select count(*) from a where a.status = 'excused'),
      'days', (select coalesce(jsonb_agg(jsonb_build_object('day', x.d, 'absent', x.n, 'late', x.l) order by x.d), '[]'::jsonb)
               from (select a.session_date as d, count(*) filter (where a.status = 'absent') as n, count(*) filter (where a.status = 'late') as l from a group by 1) x),
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('class', x.class, 'total', x.t, 'absent', x.n, 'late', x.l) order by x.n desc, x.class), '[]'::jsonb)
               from (select a.class, count(*) as t, count(*) filter (where a.status = 'absent') as n, count(*) filter (where a.status = 'late') as l from a group by 1) x),
      'students', (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'name', x.student, 'class', x.class, 'absent', x.n, 'late', x.l) order by x.n desc, x.l desc, x.student), '[]'::jsonb)
               from (select a.student_id, a.student, a.class, count(*) filter (where a.status = 'absent') as n, count(*) filter (where a.status = 'late') as l
                     from a where a.status in ('absent', 'late') group by 1, 2, 3 order by 4 desc, 5 desc limit 50) x),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('student_id', x.student_id, 'name', x.student, 'class', x.class, 'subject', x.subject, 'teacher', x.teacher,
                  'date', x.session_date, 'slot', x.slot, 'status', x.status, 'note', x.note) order by x.session_date desc, x.class, x.student), '[]'::jsonb)
               from (select * from a where a.status <> 'present' order by a.session_date desc limit 500) x)));
end;
$$;

-- Name: dir_can(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_can(p_key text, uid uuid DEFAULT auth.uid()) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select uid is not null and p_key = any (public.dir_keys()) and exists (
    select 1
    from public.establishment_members m
    join public.establishments e on e.id = m.establishment_id
    cross join lateral (select public.est_status(e.id) as s) st
    where m.user_id = uid
      and m.role in ('director', 'vice_director')
      and (st.s in ('active', 'trial', 'grace') or (st.s = 'expired' and p_key like '%.view'))
      and (e.direction_permissions is null or p_key = any (e.direction_permissions))
      and (m.permissions is null or p_key = any (m.permissions))
      and not exists (select 1 from public.teacher_accounts ta where ta.user_id = uid and ta.status in ('suspended', 'deleted'))
  );
$$;

-- Name: dir_can_brand(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_can_brand(p_path text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select (storage.foldername(p_path))[1] = 'est'
    and ((public.dir_can('dir.settings.manage') and (storage.foldername(p_path))[2] =
            (select m.establishment_id::text from public.establishment_members m where m.user_id = auth.uid()))
         or public.has_admin_permission('admin.establishments.manage'));
$$;

-- Name: dir_can_read_room(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_can_read_room(p_room text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.dir_can('dir.content.view') and exists (
    select 1 from public.rooms r join public.establishment_members m on m.establishment_id = r.establishment_id
    where m.user_id = auth.uid() and r.id::text = p_room);
$$;

-- Name: dir_classes(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_classes() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.view');
begin
  return jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'level', c.level, 'branch', c.branch, 'capacity', c.capacity,
        'archived', c.archived_at is not null, 'student_modules', c.student_modules,
        'students', (select count(*) from public.establishment_students s where s.class_id = c.id),
        'rooms', (select coalesce(jsonb_agg(jsonb_build_object(
            'id', r.id, 'subject', r.subject_label, 'archived', r.archived_at is not null,
            'teacher_id', p.id, 'teacher', p.name, 'teacher_status', coalesce(ta.status, 'active'),
            'courses', (select count(*) from public.courses k where k.room_id = r.id),
            'exercises', (select count(*) from public.exercises x join public.courses k on k.id = x.course_id where k.room_id = r.id),
            'quizzes', (select count(*) from public.exams x join public.courses k on k.id = x.course_id where k.room_id = r.id)
          ) order by r.subject_label, p.name), '[]'::jsonb)
          from public.rooms r left join public.profiles p on p.id = r.professor_id left join public.teacher_accounts ta on ta.user_id = p.id
          where r.establishment_class_id = c.id)) order by c.name), '[]'::jsonb)
      from public.establishment_classes c where c.establishment_id = v_est),
    -- classes créées par les professeurs eux-mêmes, pas encore rattachées
    'free_rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'teacher_id', p.id, 'teacher', p.name,
          'students', (select count(*) from public.profiles s where s.room_id = r.id and s.role = 'student')) order by r.name), '[]'::jsonb)
      from public.rooms r left join public.profiles p on p.id = r.professor_id
      where r.establishment_id = v_est and r.establishment_class_id is null and r.archived_at is null));
end;
$$;

-- Name: dir_content_detail(text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_content_detail(p_kind text, p_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.content.view'); v_room uuid; v_out jsonb;
begin
  if p_kind = 'course' then
    select c.room_id, jsonb_build_object('title', c.title, 'description', c.description, 'visible', c.is_visible, 'created_at', c.created_at,
        'readers', (select count(*) from public.course_progress cp where cp.course_id = c.id),
        'files', (select coalesce(jsonb_agg(jsonb_build_object('name', m.file_name, 'path', m.file_path, 'size', m.file_size) order by m.uploaded_at), '[]'::jsonb) from public.course_materials m where m.course_id = c.id),
        'items', (select coalesce(jsonb_agg(i), '[]'::jsonb) from (
            select jsonb_build_object('kind', 'exercise', 'id', x.id, 'title', x.title, 'visible', x.is_visible) as i from public.exercises x where x.course_id = c.id
            union all select jsonb_build_object('kind', case when x.type = 'quiz' then 'quiz' else 'exam' end, 'id', x.id, 'title', x.title, 'visible', x.is_visible) from public.exams x where x.course_id = c.id) z))
      into v_room, v_out from public.courses c where c.id = p_id;
  elsif p_kind = 'exercise' then
    select c.room_id, jsonb_build_object('title', x.title, 'description', x.description, 'visible', x.is_visible, 'created_at', x.created_at, 'due', x.due_date, 'course', c.title,
        'files', (select coalesce(jsonb_agg(jsonb_build_object('name', m.file_name, 'path', m.file_path, 'size', m.file_size) order by m.uploaded_at), '[]'::jsonb) from public.exercise_materials m where m.exercise_id = x.id),
        'submitted', (select count(*) from public.exercise_submissions es where es.exercise_id = x.id),
        'graded', (select count(*) from public.exercise_submissions es where es.exercise_id = x.id and es.status = 'returned'),
        'average', (select round(avg(20.0 * es.grade / nullif(es.max_grade, 0)), 2) from public.exercise_submissions es where es.exercise_id = x.id and es.grade is not null))
      into v_room, v_out from public.exercises x join public.courses c on c.id = x.course_id where x.id = p_id;
  elsif p_kind in ('quiz', 'exam') then
    select c.room_id, jsonb_build_object('title', x.title, 'description', regexp_replace(coalesce(x.description, ''), '<!--.*?-->', '', 'g'), 'visible', x.is_visible,
        'created_at', x.created_at, 'due', x.exam_date, 'duration', x.duration_minutes, 'course', c.title, 'pdf_url', x.pdf_url,
        'submitted', (select count(distinct qs.student_id) from public.quiz_submissions qs where qs.exam_id = x.id and qs.is_completed),
        'average', (select round(avg(q.mark), 2) from public.est_quiz_marks(v_est) q where q.exam_id = x.id),
        'questions', (select coalesce(jsonb_agg(jsonb_build_object('question', qq.question, 'type', qq.question_type, 'points', qq.points,
            'success', (select round(100.0 * count(*) filter (where a.is_correct) / nullif(count(*), 0)) from public.quiz_answers a where a.question_id = qq.id),
            'options', (select coalesce(jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct) order by o.option_order), '[]'::jsonb) from public.quiz_options o where o.question_id = qq.id))
            order by qq.question_order), '[]'::jsonb) from public.quiz_questions qq where qq.exam_id = x.id))
      into v_room, v_out from public.exams x join public.courses c on c.id = x.course_id where x.id = p_id;
  elsif p_kind in ('homework', 'example') then
    select d.room_id, jsonb_build_object('title', d.title, 'description', d.description, 'visible', d.is_visible, 'created_at', d.created_at, 'due', d.due_at,
        'private_files', (select coalesce(jsonb_agg(jsonb_build_object('name', f.file_name, 'path', f.file_path, 'size', f.file_size, 'role', f.role) order by f.position), '[]'::jsonb) from public.class_document_files f where f.document_id = d.id))
      into v_room, v_out from public.class_documents d where d.id = p_id;
  end if;
  if v_out is null or not exists (select 1 from public.rooms r where r.id = v_room and r.establishment_id = v_est) then
    raise exception 'Contenu introuvable dans votre établissement' using errcode = 'P0001';
  end if;
  return v_out || (select jsonb_build_object('kind', p_kind, 'id', p_id, 'room', r.name, 'teacher', t.name) from public.rooms r left join public.profiles t on t.id = r.professor_id where r.id = v_room);
end;
$$;

-- Name: dir_contents(text, uuid, uuid, text, integer, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_contents(p_kind text DEFAULT NULL::text, p_teacher uuid DEFAULT NULL::uuid, p_class uuid DEFAULT NULL::uuid, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 30, p_offset integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.content.view'); v_like text := '%' || replace(replace(replace(trim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  return (
    with rr as (
      select r.id, r.name, r.subject_label, r.establishment_class_id, r.professor_id, t.name as teacher
      from public.rooms r left join public.profiles t on t.id = r.professor_id
      where r.establishment_id = v_est and r.archived_at is null
        and (p_teacher is null or r.professor_id = p_teacher)
        and (p_class is null or r.establishment_class_id = p_class)),
    al as (
      select 'course' as kind, c.id, c.title, c.is_visible, c.created_at, rr.id as rid, null::timestamptz as due,
        (select count(*) from public.course_progress cp where cp.course_id = c.id)::int as n
      from public.courses c join rr on rr.id = c.room_id
      union all
      select 'exercise', x.id, x.title, x.is_visible, x.created_at, rr.id, x.due_date,
        (select count(*) from public.exercise_submissions es where es.exercise_id = x.id)::int
      from public.exercises x join public.courses c on c.id = x.course_id join rr on rr.id = c.room_id
      union all
      select case when x.type = 'quiz' then 'quiz' else 'exam' end, x.id, x.title, x.is_visible, x.created_at, rr.id, x.exam_date,
        (select count(distinct qs.student_id) from public.quiz_submissions qs where qs.exam_id = x.id and qs.is_completed)::int
      from public.exams x join public.courses c on c.id = x.course_id join rr on rr.id = c.room_id
      union all
      select d.kind, d.id, d.title, d.is_visible, d.created_at, rr.id, d.due_at, 0
      from public.class_documents d join rr on rr.id = d.room_id),
    f as (select * from al where (p_kind is null or al.kind = p_kind) and al.title ilike v_like)
    select jsonb_build_object(
      'total', (select count(*) from f),
      'counts', (select coalesce(jsonb_object_agg(k.kind, k.n), '{}'::jsonb) from (select al.kind, count(*) as n from al where al.title ilike v_like group by al.kind) k),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'id', x.id, 'title', x.title, 'visible', x.is_visible, 'created_at', x.created_at,
            'due', x.due, 'count', x.n, 'room', rr.name, 'subject', rr.subject_label, 'teacher_id', rr.professor_id, 'teacher', rr.teacher) order by x.created_at desc, x.id), '[]'::jsonb)
          from (select * from f order by f.created_at desc, f.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) x join rr on rr.id = x.rid)));
end;
$$;

-- Name: dir_dashboard(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_dashboard() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_est uuid; v_out jsonb; v_today date := (now() at time zone 'Africa/Casablanca')::date;
begin
  v_out := public.dir_establishment();   -- vérifie que l'appelant est de la direction
  if not exists (select 1 from unnest(public.dir_keys()) k where k like '%.view' and public.dir_can(k)) then return v_out; end if;
  v_est := (v_out ->> 'id')::uuid;

  v_out := v_out || jsonb_build_object('counts', jsonb_build_object(
    'courses', (select count(*) from public.courses c join public.rooms r on r.id = c.room_id where r.establishment_id = v_est and r.archived_at is null),
    'exercises', (select count(*) from public.exercises x join public.courses c on c.id = x.course_id join public.rooms r on r.id = c.room_id where r.establishment_id = v_est and r.archived_at is null),
    'quizzes', (select count(*) from public.exams x join public.courses c on c.id = x.course_id join public.rooms r on r.id = c.room_id where r.establishment_id = v_est and r.archived_at is null),
    'documents', (select count(*) from public.class_documents d join public.rooms r on r.id = d.room_id where r.establishment_id = v_est and r.archived_at is null)));

  if public.dir_can('dir.students.view') then
    v_out := v_out || jsonb_build_object(
      'active_students', (select count(distinct ss.student_id) from public.student_sessions ss
        join public.establishment_students s on s.student_id = ss.student_id where s.establishment_id = v_est and ss.last_activity > now() - interval '7 days'),
      'activity', (select jsonb_agg(jsonb_build_object('day', d.day, 'students', (
            select count(distinct ss.student_id) from public.student_sessions ss
            join public.establishment_students s on s.student_id = ss.student_id
            where s.establishment_id = v_est and (ss.session_start at time zone 'Africa/Casablanca')::date = d.day)) order by d.day)
        from (select v_today - g as day from generate_series(0, 13) g) d),
      'students_without_class', (select count(*) from public.establishment_students s where s.establishment_id = v_est and s.class_id is null
        and not exists (select 1 from public.profiles p where p.id = s.student_id and p.room_id is not null)),
      'students_never_connected', (select count(*) from public.establishment_students s join auth.users u on u.id = s.student_id
        where s.establishment_id = v_est and u.last_sign_in_at is null));
  end if;

  if public.dir_can('dir.teachers.view') then
    v_out := v_out || jsonb_build_object(
      'teachers', (select coalesce(jsonb_agg(t order by (t ->> 'recent')::int desc, t ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'name', p.name, 'avatar_url', p.avatar_url, 'last_sign_in_at', u.last_sign_in_at,
          'rooms', (select count(*) from public.rooms r where r.professor_id = p.id and r.archived_at is null),
          'recent', (select count(*) from public.courses c where c.professor_id = p.id and c.created_at > now() - interval '30 days')
            + (select count(*) from public.exercises x join public.courses c on c.id = x.course_id where c.professor_id = p.id and x.created_at > now() - interval '30 days')
            + (select count(*) from public.exams x join public.courses c on c.id = x.course_id where c.professor_id = p.id and x.created_at > now() - interval '30 days')
            + (select count(*) from public.class_documents d where d.owner_id = p.id and d.created_at > now() - interval '30 days')) as t
        from public.establishment_members m join public.profiles p on p.id = m.user_id
        left join auth.users u on u.id = p.id left join public.teacher_accounts ta on ta.user_id = p.id
        where m.establishment_id = v_est and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted') q),
      'rooms_to_reassign', (select count(*) from public.rooms r join public.teacher_accounts ta on ta.user_id = r.professor_id
        where r.establishment_id = v_est and r.archived_at is null and ta.status = 'deleted'));
  end if;

  if public.dir_can('dir.classes.view') then
    v_out := v_out || jsonb_build_object('classes_without_teacher', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name), '[]'::jsonb)
      from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null
        and not exists (select 1 from public.rooms r where r.establishment_class_id = c.id and r.archived_at is null)));
  end if;

  if public.dir_can('dir.results.view') then
    v_out := v_out || jsonb_build_object(
      'average', (select round(avg(q.mark), 2) from public.est_quiz_marks(v_est) q),
      'class_averages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'average', x.a, 'marks', x.n) order by x.a desc), '[]'::jsonb)
        from (select c.id, c.name, round(avg(q.mark), 2) as a, count(*) as n
              from public.est_quiz_marks(v_est) q join public.rooms r on r.id = q.room_id
              join public.establishment_classes c on c.id = r.establishment_class_id group by c.id, c.name) x));
  end if;

  if public.dir_can('dir.attendance.view') then
    v_out := v_out || jsonb_build_object('absences_week', (
      select jsonb_build_object('absent', count(*) filter (where a.status = 'absent'), 'late', count(*) filter (where a.status = 'late'), 'total', count(*))
      from public.attendance a join public.rooms r on r.id = a.room_id where r.establishment_id = v_est and a.session_date > v_today - 7));
  end if;

  if public.dir_can('dir.content.view') then
    v_out := v_out || jsonb_build_object('recent', (public.dir_contents(null, null, null, null, 6, 0) -> 'rows'));
  end if;
  return v_out;
end;
$$;

-- Name: dir_delete_class(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_delete_class(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); v_name text;
begin
  perform public.est_require('class', p_id, v_est);
  select name into v_name from public.establishment_classes where id = p_id;
  if exists (select 1 from public.rooms r where r.establishment_class_id = p_id)
     or exists (select 1 from public.establishment_students s where s.class_id = p_id) then
    raise exception 'Cette classe a des professeurs ou des élèves : archivez-la plutôt' using errcode = 'P0001';
  end if;
  delete from public.establishment_classes where id = p_id;
  perform public.est_log_add(v_est, 'class.delete', v_name);
end;
$$;

-- Name: dir_delete_slot(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_delete_slot(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.timetable.manage');
begin
  delete from public.establishment_timetable where id = p_id and establishment_id = v_est;
end;
$$;

-- Name: dir_establishment(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_establishment() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m
  where m.user_id = auth.uid() and m.role in ('director', 'vice_director');
  if v_est is null then raise exception 'Réservé à la direction' using errcode = '42501'; end if;
  return (select public.est_brand_json(e.id) || jsonb_build_object(
      'kind', e.kind, 'city', e.city, 'address', e.address, 'phone', e.phone, 'email', e.email,
      'school_year', e.school_year, 'status', public.est_status(e.id), 'suspended_reason', e.suspended_reason,
      'starts_at', e.starts_at, 'ends_at', e.ends_at, 'grace_days', e.grace_days, 'sub_kind', e.sub_kind,
      'default_denied', e.default_denied, 'student_modules', e.student_modules, 'features', public.est_features(e.id),
      'limits', jsonb_build_object('teachers', e.max_teachers, 'students', e.max_students, 'classes', e.max_classes),
      'used', jsonb_build_object(
        'teachers', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
                     where m.establishment_id = e.id and m.role = 'teacher' and coalesce(ta.status, 'active') <> 'deleted'),
        'students', (select count(*) from public.establishment_students s where s.establishment_id = e.id),
        'classes', public.est_class_count(e.id)))
    from public.establishments e where e.id = v_est);
end;
$$;

-- Name: dir_guard(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_guard(p_key text) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.dir_can(p_key) then
    raise exception 'Action non autorisée pour votre compte (%)', p_key using errcode = '42501';
  end if;
  return (select m.establishment_id from public.establishment_members m where m.user_id = auth.uid());
end;
$$;

-- Name: dir_keys(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_keys() RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select array[
    'dir.teachers.view', 'dir.teachers.manage', 'dir.teachers.permissions',
    'dir.classes.view', 'dir.classes.manage',
    'dir.students.view', 'dir.students.manage', 'dir.students.modules',
    'dir.content.view', 'dir.results.view', 'dir.attendance.view',
    'dir.timetable.manage', 'dir.announce.send',
    'dir.team.manage', 'dir.settings.manage', 'dir.log.view'
  ];
$$;

-- Name: dir_link_room(uuid, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_link_room(p_room uuid, p_class uuid, p_subject text, p_subject_code text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); c record; s record; v_subject text := left(trim(coalesce(p_subject, '')), 60);
begin
  perform public.est_require('room', p_room, v_est);
  perform public.est_require('class', p_class, v_est);
  if v_subject = '' then raise exception 'Matière obligatoire' using errcode = 'P0001'; end if;
  select * into c from public.establishment_classes where id = p_class;
  update public.rooms set establishment_class_id = p_class, subject_label = v_subject, name = public.est_room_name(c.name, v_subject),
    level = coalesce(level, case when c.level in ('tc', '1bac', '2bac') then c.level end),
    subject = coalesce(subject, case when p_subject_code in ('pc', 'math', 'svt') then p_subject_code end)
  where id = p_room and establishment_class_id is null;
  if not found then raise exception 'Cette classe est déjà rattachée' using errcode = 'P0001'; end if;
  -- ses élèves (sans autre classe) rejoignent la classe de l'établissement
  for s in select p.id from public.profiles p where p.room_id = p_room and p.role = 'student' loop
    perform public.est_place_student(v_est, s.id, p_class, auth.uid());
  end loop;
  perform public.est_sync_class(p_class);
  perform public.est_apply_modules(v_est);
  perform public.est_log_add(v_est, 'class.link', c.name, jsonb_build_object('subject', v_subject));
end;
$$;

-- Name: dir_log(bigint); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_log(p_before bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.log.view');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'action', x.action, 'target', x.target, 'details', x.details, 'at', x.created_at, 'by', p.name) order by x.id desc), '[]'::jsonb)
    from (select * from public.establishment_log l where l.establishment_id = v_est and (p_before is null or l.id < p_before) order by l.id desc limit 60) x
    left join public.profiles p on p.id = x.actor_id);
end;
$$;

-- Name: dir_move_students(uuid[], uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_move_students(p_students uuid[], p_class uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.students.manage'); s uuid;
begin
  if p_class is not null then
    perform public.est_require('class', p_class, v_est);
    if exists (select 1 from public.establishment_classes c where c.id = p_class and c.archived_at is not null) then
      raise exception 'Classe archivée' using errcode = 'P0001';
    end if;
  end if;
  foreach s in array coalesce(p_students, '{}') loop
    perform public.est_require('student', s, v_est);
    perform public.est_place_student(v_est, s, p_class, auth.uid());
  end loop;
  perform public.est_log_add(v_est, 'student.move', (select name from public.establishment_classes where id = p_class),
    jsonb_build_object('count', cardinality(coalesce(p_students, '{}'))));
end;
$$;

-- Name: dir_reassign_room(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_reassign_room(p_room uuid, p_teacher uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); r record;
begin
  perform public.est_require('room', p_room, v_est);
  perform public.est_require('teacher', p_teacher, v_est);
  if exists (select 1 from public.teacher_accounts ta where ta.user_id = p_teacher and ta.status = 'deleted') then
    raise exception 'Ce professeur a été supprimé' using errcode = 'P0001';
  end if;
  select * into r from public.rooms where id = p_room;
  if r.professor_id = p_teacher then return; end if;
  update public.rooms set professor_id = p_teacher where id = p_room;
  update public.courses set professor_id = p_teacher where room_id = p_room;
  update public.lab3d_scenes set professor_id = p_teacher where room_id = p_room;
  update public.meetings set host_id = p_teacher where room_id = p_room and status = 'scheduled';
  perform public.est_log_add(v_est, 'class.reassign', r.name, jsonb_build_object(
    'from', (select name from public.profiles where id = r.professor_id), 'to', (select name from public.profiles where id = p_teacher)));
end;
$$;

-- Name: dir_restore_room(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_restore_room(p_room uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); r record;
begin
  perform public.est_require('room', p_room, v_est);
  select * into r from public.rooms where id = p_room;
  if exists (select 1 from public.establishment_classes c where c.id = r.establishment_class_id and c.archived_at is not null) then
    raise exception 'Classe archivée' using errcode = 'P0001';
  end if;
  update public.rooms set archived_at = null where id = p_room;
  if r.establishment_class_id is not null then perform public.est_sync_class(r.establishment_class_id); end if;
  perform public.est_log_add(v_est, 'class.assign', r.name);
end;
$$;

-- Name: dir_results(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_results(p_class uuid DEFAULT NULL::uuid, p_teacher uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.results.view');
begin
  return (
    with rr as (
      select r.id, r.name, r.subject_label, r.establishment_class_id, c.name as class, t.name as teacher
      from public.rooms r left join public.profiles t on t.id = r.professor_id left join public.establishment_classes c on c.id = r.establishment_class_id
      where r.establishment_id = v_est and r.archived_at is null
        and (p_class is null or r.establishment_class_id = p_class) and (p_teacher is null or r.professor_id = p_teacher)),
    q as (select m.* from public.est_quiz_marks(v_est) m join rr on rr.id = m.room_id),
    st as (select q.student_id, round(avg(q.mark), 2) as a, count(*) as n from q group by q.student_id),
    named as (select st.*, p.name, coalesce(c.name, r.name) as class from st join public.profiles p on p.id = st.student_id
              join public.establishment_students s on s.student_id = st.student_id
              left join public.establishment_classes c on c.id = s.class_id left join public.rooms r on r.id = p.room_id)
    select jsonb_build_object(
      'average', (select round(avg(st.a), 2) from st), 'students', (select count(*) from st), 'marks', (select count(*) from q),
      'success', (select round(100.0 * count(*) filter (where st.a >= 10) / nullif(count(*), 0)) from st),
      'distribution', (select jsonb_agg((select count(*) from st where st.a >= b * 4 and (st.a < b * 4 + 4 or (b = 4 and st.a = 20))) order by b) from generate_series(0, 4) b),
      'trend', (select coalesce(jsonb_agg(jsonb_build_object('month', x.m, 'average', x.a, 'marks', x.n) order by x.m), '[]'::jsonb)
                from (select to_char(q.submitted_at at time zone 'Africa/Casablanca', 'YYYY-MM') as m, round(avg(q.mark), 2) as a, count(*) as n from q
                      where q.submitted_at > now() - interval '12 months' group by 1) x),
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', rr.id, 'name', rr.name, 'class', rr.class, 'class_id', rr.establishment_class_id, 'subject', rr.subject_label, 'teacher', rr.teacher,
                  'average', x.a, 'success', x.s, 'students', coalesce(x.k, 0), 'marks', coalesce(x.n, 0)) order by rr.name), '[]'::jsonb)
                from rr left join (select q.room_id, round(avg(q.mark), 2) as a, round(100.0 * count(*) filter (where q.mark >= 10) / count(*)) as s,
                                     count(distinct q.student_id) as k, count(*) as n from q group by q.room_id) x on x.room_id = rr.id),
      'top', (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'name', x.name, 'class', x.class, 'average', x.a, 'marks', x.n) order by x.a desc, x.name), '[]'::jsonb)
              from (select * from named order by named.a desc, named.name limit 10) x),
      'support', (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'name', x.name, 'class', x.class, 'average', x.a, 'marks', x.n) order by x.a, x.name), '[]'::jsonb)
              from (select * from named where named.a < 10 order by named.a, named.name limit 20) x)));
end;
$$;

-- Name: dir_save_class(uuid, text, text, text, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.dir_save_class(p_id uuid, p_name text, p_level text DEFAULT NULL::text, p_branch text DEFAULT NULL::text, p_capacity integer DEFAULT NULL::integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_est uuid := public.dir_guard('dir.classes.manage'); v_id uuid := p_id; v_name text := left(trim(coalesce(p_name, '')), 80);
begin
  if v_name = '' then raise exception 'Nom de la classe obligatoire' using errcode = 'P0001'; end if;
  if exists (select 1 from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null
             and lower(trim(c.name)) = lower(v_name) and c.id is distinct from p_id) then
    raise exception 'Une classe « % » existe déjà', v_name using errcode = 'P0001';
  end if;
  if p_id is null then
    perform 1 from public.establishments e where e.id = v_est for update;  -- une création à la fois : limite exacte
    perform public.est_check_class_quota(v_est);
    insert into public.establishment_classes (establishment_id, name, level, branch, capacity, created_by)
    values (v_est, v_name, nullif(trim(p_level), ''), nullif(trim(p_branch), ''), p_capacity, auth.uid()) returning id into v_id;
    perform public.est_log_add(v_est, 'class.create', v_name);
  else
    perform public.est_require('class', p_id, v_est);
    update public.establishment_classes set name = v_name, level = nullif(trim(p_level), ''), branch = nullif(trim(p_branch), ''), capacity = p_capacity
    where id = p_id;
    update public.rooms r set name = public.est_room_name(v_name, r.subject_label),
      level = case when p_level in ('tc', '1bac', '2bac') then p_level else null end
    where r.establishment_class_id = p_id;
    perform public.est_log_add(v_est, 'class.update', v_name);
  end if;
  return v_id;
end;
$$;
