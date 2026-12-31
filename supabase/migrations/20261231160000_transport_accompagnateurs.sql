-- =====================================================================
-- Transport scolaire : accompagnateurs et accompagnatrices ; annonces ciblées
-- ---------------------------------------------------------------------
--   * l'accompagnateur a un compte (rôle « escort »), comme le chauffeur, et se connecte sur /driver ;
--   * il voit sa semaine, ses circuits et ses élèves, et coche les montées pendant le trajet ;
--   * un circuit a au plus un accompagnateur ; jamais deux circuits à la même heure ;
--   * chauffeurs et accompagnateurs peuvent prévenir d'une absence : la direction choisit un remplaçant ;
--   * la direction envoie ses annonces aux professeurs, élèves, chauffeurs, accompagnateurs et parents du transport.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('professor', 'student', 'director', 'driver', 'escort'));
alter table public.establishment_members drop constraint if exists establishment_members_role_check;
alter table public.establishment_members add constraint establishment_members_role_check check (role in ('director', 'vice_director', 'teacher', 'driver', 'escort'));

alter table public.transport_circuits add column if not exists escort_id uuid references auth.users(id) on delete set null;
alter table public.transport_overrides add column if not exists escort_id uuid references auth.users(id) on delete cascade;
alter table public.transport_trips add column if not exists escort_id uuid references auth.users(id) on delete set null;
alter table public.transport_trips add column if not exists escort_name text;
create index if not exists transport_trips_escort_idx on public.transport_trips (escort_id) where status = 'running';

-- Jours où un chauffeur ou un accompagnateur a prévenu qu'il ne viendra pas
create table if not exists public.transport_staff_absences (
  user_id uuid not null references auth.users(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  day date not null, note text, created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists transport_staff_absences_est_idx on public.transport_staff_absences (establishment_id, day);
alter table public.transport_staff_absences enable row level security;
revoke all on public.transport_staff_absences from public, anon, authenticated;
grant all on public.transport_staff_absences to service_role;

-- Annonces : « all », « class », « circuit », ou une liste (« drivers,escorts »)
alter table public.establishment_announcements drop constraint if exists establishment_announcements_audience_check;
alter table public.establishment_announcements add constraint establishment_announcements_audience_check
  check (audience ~ '^(all|class|circuit|(teachers|students|drivers|escorts|parents)(,(teachers|students|drivers|escorts|parents))*)$');
alter table public.establishment_announcements add column if not exists circuit_id uuid references public.transport_circuits(id) on delete set null;
-- Une annonce aux parents n'appartient à aucun trajet
alter table public.transport_outbox alter column trip_id drop not null;
alter table public.transport_outbox drop constraint if exists transport_outbox_kind_check;
alter table public.transport_outbox add constraint transport_outbox_kind_check check (kind in ('start', 'near', 'here', 'late', 'boarded_late', 'left', 'school', 'home', 'issue', 'announce'));

create or replace function public.tp_driver_est()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
  where m.user_id = auth.uid() and m.role in ('driver', 'escort') and coalesce(ta.status, 'active') = 'active' and public.est_status(m.establishment_id) in ('active', 'trial', 'grace');
  if v_est is null then raise exception 'Compte inactif : contactez la direction' using errcode = '42501'; end if;
  return v_est;
end;
$$;

create or replace function public.tp_own_trip(p_trip uuid)
returns public.transport_trips language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips;
begin
  perform public.tp_driver_est();
  select * into t from public.transport_trips where id = p_trip and auth.uid() in (driver_id, escort_id) for update;
  if not found then raise exception 'Trajet introuvable' using errcode = 'P0001'; end if;
  return t;
end;
$$;

drop function if exists public.tp_require_driver(uuid, uuid);
create or replace function public.tp_require_driver(p_driver uuid, p_est uuid, p_role text default 'driver')
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
      where m.user_id = p_driver and m.establishment_id = p_est and m.role = p_role and coalesce(ta.status, 'active') = 'active') then
    raise exception '%', case p_role when 'driver' then 'Chauffeur introuvable ou suspendu' else 'Accompagnateur introuvable ou suspendu' end using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.tp_check_conflicts(p_circuit uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare x record; v_margin int;
begin
  select (public.tp_settings(c.establishment_id)).margin_min into v_margin from public.transport_circuits c where c.id = p_circuit;
  select b.name, coalesce(a.driver_id = b.driver_id, false) as same_driver, coalesce(a.vehicle_id = b.vehicle_id, false) as same_vehicle, to_char(rb.at, 'HH24:MI') as at into x
  from public.transport_circuits a join public.transport_runs ra on ra.circuit_id = a.id
  join public.transport_circuits b on b.id <> a.id and b.establishment_id = a.establishment_id and (b.driver_id = a.driver_id or b.vehicle_id = a.vehicle_id or b.escort_id = a.escort_id)
  join public.transport_runs rb on rb.circuit_id = b.id and rb.weekdays && ra.weekdays
  where a.id = p_circuit and public.tp_run_range(ra.direction, ra.at, a.plan, v_margin) && public.tp_run_range(rb.direction, rb.at, b.plan, v_margin)
  limit 1;
  if found then
    raise exception '%', format(case when x.same_driver then 'Ce chauffeur conduit déjà le circuit « %s » à %s' when x.same_vehicle then 'Ce véhicule sert déjà au circuit « %s » à %s' else 'Cet accompagnateur est déjà dans le circuit « %s » à %s' end, x.name, x.at) using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.dir_transport_save_circuit(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_id uuid; v_name text := public.tp_text(p ->> 'name', 60); v_vehicle uuid := nullif(p ->> 'vehicle_id', '')::uuid; v_driver uuid := nullif(p ->> 'driver_id', '')::uuid; v_escort uuid := nullif(p ->> 'escort_id', '')::uuid;
begin
  if v_name is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  perform 1 from public.establishments e where e.id = v_est for update;  -- deux enregistrements en même temps ne peuvent pas créer un conflit
  if v_vehicle is not null and not exists (select 1 from public.transport_vehicles v where v.id = v_vehicle and v.establishment_id = v_est and v.archived_at is null) then
    raise exception 'Véhicule introuvable' using errcode = 'P0001';
  end if;
  if v_driver is not null then perform public.tp_require_driver(v_driver, v_est); end if;
  if v_escort is not null then perform public.tp_require_driver(v_escort, v_est, 'escort'); end if;
  if jsonb_typeof(p -> 'runs') is distinct from 'array' or jsonb_array_length(p -> 'runs') > 12 then raise exception 'Horaires invalides' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.transport_circuits (establishment_id, name) values (v_est, v_name) returning id into v_id;
  else
    select c.id into v_id from public.transport_circuits c where c.id = p_id and c.establishment_id = v_est;
    if v_id is null then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  end if;
  update public.transport_circuits set name = v_name, color = coalesce(p ->> 'color', color), vehicle_id = v_vehicle, driver_id = v_driver,
    escort_id = v_escort,
    -- nom écrit à la main avant les comptes : gardé tant qu'aucun compte n'est choisi
    escort_name = case when v_escort is null then public.tp_text(p ->> 'escort_name', 80) end, escort_phone = case when v_escort is null then public.tp_text(p ->> 'escort_phone', 30) end where id = v_id;
  -- les passages gardent leur identifiant : un trajet déjà fait aujourd'hui n'est pas proposé une deuxième fois
  delete from public.transport_runs r where r.circuit_id = v_id and not exists (select 1 from jsonb_array_elements(p -> 'runs') e where e ->> 'id' = r.id::text);
  update public.transport_runs r set direction = e ->> 'direction', at = (e ->> 'at')::time, weekdays = array(select jsonb_array_elements_text(e -> 'weekdays')::smallint)
  from jsonb_array_elements(p -> 'runs') e where r.circuit_id = v_id and e ->> 'id' = r.id::text;
  insert into public.transport_runs (circuit_id, direction, at, weekdays)
  select v_id, e ->> 'direction', (e ->> 'at')::time, array(select jsonb_array_elements_text(e -> 'weekdays')::smallint)
  from jsonb_array_elements(p -> 'runs') e where nullif(e ->> 'id', '') is null;
  perform public.tp_check_seats(v_id);
  perform public.tp_check_conflicts(v_id);
  perform public.est_log_add(v_est, case when p_id is null then 'transport.circuit.create' else 'transport.circuit.update' end, v_name);
  return v_id;
end;
$$;

drop function if exists public.dir_transport_override(uuid, uuid, uuid);
create or replace function public.dir_transport_override(p_circuit uuid, p_driver uuid, p_vehicle uuid, p_escort uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); c public.transport_circuits; v_n int; v_seats int;
begin
  select * into c from public.transport_circuits where id = p_circuit and establishment_id = v_est;
  if not found then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  delete from public.transport_overrides where circuit_id = p_circuit and (day = public.tp_today() or day < public.tp_today() - 60);
  if p_driver is not null then perform public.tp_require_driver(p_driver, v_est); end if;
  if p_escort is not null then perform public.tp_require_driver(p_escort, v_est, 'escort'); end if;
  if p_vehicle is not null then
    select v.seats into v_seats from public.transport_vehicles v where v.id = p_vehicle and v.establishment_id = v_est and v.archived_at is null;
    if v_seats is null then raise exception 'Véhicule introuvable' using errcode = 'P0001'; end if;
    select count(*) into v_n from public.transport_students s where s.circuit_id = p_circuit;
    if v_n > v_seats then raise exception 'Ce véhicule a % places pour % élèves', v_seats, v_n using errcode = 'P0001'; end if;
  end if;
  if p_driver is not null or p_vehicle is not null or p_escort is not null then
    insert into public.transport_overrides (circuit_id, day, driver_id, vehicle_id, escort_id) values (p_circuit, public.tp_today(), p_driver, p_vehicle, p_escort);
  end if;
  insert into public.notifications (user_id, title, message, type)
  select x, 'Remplacement aujourd''hui / تعويض اليوم', c.name, 'info' from unnest(array[p_driver, p_escort]) x where x is not null;
  perform public.est_log_add(v_est, 'transport.override', c.name);
end;
$$;

create or replace function public.dir_transport()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.view'); v_manage boolean := public.dir_can('dir.transport.manage');
begin
  return jsonb_build_object(
    'today', public.tp_today(),
    'settings', to_jsonb(public.tp_settings(v_est)) - 'establishment_id' - 'updated_at',
    'vehicles', (select coalesce(jsonb_agg(public.tp_vehicle_json(v) || jsonb_build_object('brand', v.brand, 'seats', v.seats, 'insurance_until', v.insurance_until,
        'inspection_until', v.inspection_until, 'note', v.note, 'device', v.device_key is not null, 'device_key', case when v_manage then v.device_key end) order by v.name), '[]'::jsonb)
      from public.transport_vehicles v where v.establishment_id = v_est and v.archived_at is null),
    'drivers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'username', split_part(u.email, '@', 1), 'phone', ta.phone, 'status', coalesce(ta.status, 'active'),
        'last_sign_in_at', u.last_sign_in_at, 'licence_no', d.licence_no, 'licence_until', d.licence_until, 'note', d.note) order by p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join auth.users u on u.id = p.id
      left join public.teacher_accounts ta on ta.user_id = p.id left join public.transport_drivers d on d.user_id = p.id
      where m.establishment_id = v_est and m.role = 'driver' and coalesce(ta.status, 'active') <> 'deleted'),
    'escorts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'username', split_part(u.email, '@', 1), 'phone', ta.phone, 'status', coalesce(ta.status, 'active'),
        'last_sign_in_at', u.last_sign_in_at) order by p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join auth.users u on u.id = p.id left join public.teacher_accounts ta on ta.user_id = p.id
      where m.establishment_id = v_est and m.role = 'escort' and coalesce(ta.status, 'active') <> 'deleted'),
    'staff_absences', (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'day', a.day, 'note', a.note) order by a.day), '[]'::jsonb)
      from public.transport_staff_absences a where a.establishment_id = v_est and a.day between public.tp_today() and public.tp_today() + 30),
    'circuits', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color, 'vehicle_id', c.vehicle_id, 'driver_id', c.driver_id, 'escort_id', c.escort_id,
        'escort_name', c.escort_name, 'escort_phone', c.escort_phone, 'plan', c.plan, 'plan_at', c.plan_at, 'key', k.key, 'stale', c.plan is not null and c.plan_key is distinct from k.key,
        'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'direction', r.direction, 'at', to_char(r.at, 'HH24:MI'), 'weekdays', r.weekdays) order by r.at), '[]'::jsonb) from public.transport_runs r where r.circuit_id = c.id),
        'override', (select jsonb_build_object('driver_id', o.driver_id, 'vehicle_id', o.vehicle_id, 'escort_id', o.escort_id) from public.transport_overrides o where o.circuit_id = c.id and o.day = public.tp_today())) order by c.name), '[]'::jsonb)
      from public.transport_circuits c cross join lateral (select public.tp_circuit_key(c.id) as key) k where c.establishment_id = v_est),
    -- tous les élèves de l'établissement ; « on » = inscrit au transport
    'students', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'class', cl.name, 'on', t.student_id is not null, 'circuit_id', t.circuit_id, 'rides', t.rides,
        'lat', t.lat, 'lng', t.lng, 'address', t.address, 'note', t.note, 'parent_name', t.parent_name, 'parent_phone', t.parent_phone,
        'pending', case when t.pending_at is not null then jsonb_build_object('lat', t.pending_lat, 'lng', t.pending_lng, 'note', t.pending_note, 'at', t.pending_at) end,
        'link_views', l.views, 'link_viewed_at', l.last_viewed_at,
        'absent', (select coalesce(jsonb_agg(a.direction), '[]'::jsonb) from public.transport_absences a where a.student_id = p.id and a.day = public.tp_today())) order by p.name), '[]'::jsonb)
      from public.establishment_students s join public.profiles p on p.id = s.student_id left join public.establishment_classes cl on cl.id = s.class_id
      left join public.transport_students t on t.student_id = s.student_id left join public.transport_links l on l.student_id = s.student_id
      where s.establishment_id = v_est));
end;
$$;

create or replace function public.driver_today()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.tp_driver_est(); v_day date := public.tp_today(); s public.transport_settings := public.tp_settings(v_est);
begin
  return jsonb_build_object('day', v_day, 'now', now(),
    'school', jsonb_build_object('name', (select e.name from public.establishments e where e.id = v_est), 'phone', (select e.phone from public.establishments e where e.id = v_est), 'lat', s.school_lat, 'lng', s.school_lng),
    'margin_min', s.margin_min, 'wait_min', s.wait_min,
    'active', (select public.tp_trip_json(t.id) from public.transport_trips t where auth.uid() in (t.driver_id, t.escort_id) and t.status = 'running' order by t.started_at desc limit 1),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('run_id', r.id, 'circuit', c.name, 'color', c.color, 'direction', r.direction, 'at', to_char(r.at, 'HH24:MI'),
        'vehicle', (select jsonb_build_object('id', v.id, 'name', v.name, 'plate', v.plate, 'seats', v.seats, 'device', v.device_key is not null) from public.transport_vehicles v where v.id = coalesce(o.vehicle_id, c.vehicle_id)),
        'as', case when coalesce(o.driver_id, c.driver_id) = auth.uid() then 'driver' else 'escort' end,
        'replacement', o.vehicle_id is not null or coalesce(auth.uid() in (o.driver_id, o.escort_id), false),
        'driver', (select jsonb_build_object('name', p.name, 'phone', ta.phone) from public.profiles p left join public.teacher_accounts ta on ta.user_id = p.id where p.id = coalesce(o.driver_id, c.driver_id)),
        'escort_name', coalesce(ep.name, c.escort_name), 'escort_phone', case when ep.id is not null then ea.phone else c.escort_phone end,
        'duration', (c.plan -> r.direction ->> 'duration')::numeric, 'ready', c.plan is not null and c.plan_key = public.tp_circuit_key(c.id),
        'students', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'located', x.lat is not null,
            'absent', exists (select 1 from public.transport_absences a where a.student_id = p.id and a.day = v_day and a.direction = r.direction)) order by p.name), '[]'::jsonb)
          from public.transport_students x join public.profiles p on p.id = x.student_id where x.circuit_id = c.id and x.rides in ('both', r.direction)),
        'trip', (select jsonb_build_object('id', t.id, 'status', t.status, 'started_at', t.started_at, 'ended_at', t.ended_at) from public.transport_trips t where t.run_id = r.id and t.day = v_day)) order by r.at), '[]'::jsonb)
      from public.transport_circuits c join public.transport_runs r on r.circuit_id = c.id and extract(isodow from v_day)::smallint = any (r.weekdays)
      left join public.transport_overrides o on o.circuit_id = c.id and o.day = v_day
      left join public.profiles ep on ep.id = coalesce(o.escort_id, c.escort_id) left join public.teacher_accounts ea on ea.user_id = ep.id
      where c.establishment_id = v_est and auth.uid() in (coalesce(o.driver_id, c.driver_id), coalesce(o.escort_id, c.escort_id))));
end;
$$;

create or replace function public.driver_start(p_run uuid, p_absent uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_est uuid := public.tp_driver_est(); v_day date := public.tp_today(); s public.transport_settings := public.tp_settings(v_est);
  r record; v public.transport_vehicles; v_plan jsonb; v_trip uuid; v_base timestamptz; v_planned timestamptz; v_dur real; v_dist real;
begin
  select r0.id, r0.direction, r0.at, c.id as circuit_id, c.name, c.plan, c.plan_key, coalesce(o.vehicle_id, c.vehicle_id) as vehicle_id, coalesce(o.escort_id, c.escort_id) as escort_id, c.escort_name into r
  from public.transport_runs r0 join public.transport_circuits c on c.id = r0.circuit_id left join public.transport_overrides o on o.circuit_id = c.id and o.day = v_day
  where r0.id = p_run and c.establishment_id = v_est and coalesce(o.driver_id, c.driver_id) = auth.uid() and extract(isodow from v_day)::smallint = any (r0.weekdays);
  if not found then raise exception 'Ce passage ne vous est pas attribué aujourd''hui' using errcode = 'P0001'; end if;
  select * into v from public.transport_vehicles where id = r.vehicle_id for update;
  if not found then raise exception 'Aucun véhicule pour ce circuit : prévenez la direction' using errcode = 'P0001'; end if;
  -- trajet oublié ouvert depuis plus de 4 heures : terminé d'office, il ne bloque ni le chauffeur ni le véhicule
  update public.transport_trips set status = 'done', ended_at = now() where status = 'running' and started_at < now() - interval '4 hours' and (driver_id = auth.uid() or vehicle_id = v.id);
  if exists (select 1 from public.transport_trips t where t.run_id = p_run and t.day = v_day) then raise exception 'Ce trajet a déjà été fait aujourd''hui' using errcode = 'P0001'; end if;
  if exists (select 1 from public.transport_trips t where t.driver_id = auth.uid() and t.status = 'running') then raise exception 'Terminez d''abord votre trajet en cours' using errcode = 'P0001'; end if;
  if exists (select 1 from public.transport_trips t where t.vehicle_id = v.id and t.status = 'running') then raise exception 'Ce véhicule est déjà en trajet avec un autre chauffeur' using errcode = 'P0001'; end if;
  v_plan := r.plan -> r.direction;
  if v_plan is null or jsonb_array_length(coalesce(v_plan -> 'stops', '[]'::jsonb)) = 0 or r.plan_key is distinct from public.tp_circuit_key(r.circuit_id) then
    raise exception 'L''itinéraire de ce circuit n''est pas à jour : la direction doit le recalculer' using errcode = 'P0001';
  end if;
  v_dur := (v_plan ->> 'duration')::real; v_dist := (v_plan ->> 'distance')::real;
  v_planned := (v_day + r.at) at time zone 'Africa/Casablanca';
  -- heure prévue du départ du circuit : aller calculé à rebours depuis l'heure d'entrée
  v_base := case r.direction when 'to' then v_planned - make_interval(mins => s.margin_min, secs => v_dur) else v_planned + interval '5 minutes' end;
  insert into public.transport_trips (establishment_id, circuit_id, run_id, vehicle_id, driver_id, circuit_name, vehicle_name, driver_name, day, direction, planned_at, line, avg_speed, end_leg, end_lat, end_lng, end_planned, escort_id, escort_name)
  values (v_est, r.circuit_id, r.id, v.id, auth.uid(), r.name, v.name, (select p.name from public.profiles p where p.id = auth.uid()), v_day, r.direction, v_planned, v_plan -> 'line',
    greatest(4, least(17, coalesce(v_dist / nullif(v_dur, 0), 7))), coalesce((v_plan ->> 'end_leg')::real, 0), s.school_lat, s.school_lng,
    case r.direction when 'to' then v_planned - make_interval(mins => s.margin_min) end,
    r.escort_id, coalesce((select p.name from public.profiles p where p.id = r.escort_id), r.escort_name))
  returning id into v_trip;
  insert into public.transport_trip_stops (trip_id, student_id, pos, lat, lng, cum_s, planned_at, status, boarded_at)
  select v_trip, x.student_id, st.pos, (st.e ->> 'lat')::double precision, (st.e ->> 'lng')::double precision, (st.e ->> 'cum')::real,
    v_base + make_interval(secs => (st.e ->> 'cum')::real), q.status, case when q.status = 'boarded' then now() end
  from jsonb_array_elements(v_plan -> 'stops') with ordinality as st(e, pos)
  cross join lateral jsonb_array_elements_text(st.e -> 'ids') i
  join public.transport_students x on x.student_id = i::uuid and x.circuit_id = r.circuit_id
  cross join lateral (select case when x.student_id = any (coalesce(p_absent, '{}')) or exists (select 1 from public.transport_absences a where a.student_id = x.student_id and a.day = v_day and a.direction = r.direction)
    then 'absent' when r.direction = 'to' then 'waiting' else 'boarded' end as status) q;
  return public.tp_trip_json(v_trip);
end;
$$;

-- L'accompagnateur appelle aussi cette fonction, pour suivre le trajet : ses positions ne comptent pas
create or replace function public.driver_push(p_trip uuid, p_points jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips := public.tp_own_trip(p_trip);
begin
  if t.status = 'running' and t.driver_id = auth.uid() and jsonb_array_length(p_points) > 0 then perform public.tp_ingest(t.vehicle_id, p_points, 'phone'); end if;
  return public.tp_trip_json(p_trip, false);
end;
$$;

create or replace function public.tp_trip_json(p_trip uuid, p_line boolean default true)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'circuit_id', t.circuit_id, 'run_id', t.run_id, 'vehicle_id', t.vehicle_id, 'driver_id', t.driver_id,
    'circuit', t.circuit_name, 'vehicle', t.vehicle_name, 'driver', t.driver_name, 'driver_phone', ta.phone, 'escort', t.escort_name, 'escort_phone', (select x.phone from public.teacher_accounts x where x.user_id = t.escort_id), 'day', t.day, 'direction', t.direction, 'status', t.status,
    'planned_at', t.planned_at, 'started_at', t.started_at, 'ended_at', t.ended_at, 'end_eta', t.end_eta, 'end_planned', t.end_planned,
    'distance_m', t.distance_m, 'max_speed', t.max_speed, 'line', case when p_line then t.line end,
    'bus', (select jsonb_build_object('lat', v.last_lat, 'lng', v.last_lng, 'heading', v.last_heading, 'at', v.last_at) from public.transport_vehicles v
      where v.id = t.vehicle_id and t.status = 'running' and v.last_at > t.started_at - interval '2 minutes'),
    -- des messages attendent d'être envoyés aux parents
    'push', exists (select 1 from public.transport_outbox o where o.trip_id = t.id and o.claimed_at is null and o.at > now() - interval '10 minutes'),
    'stops', (select coalesce(jsonb_agg(jsonb_build_object('student_id', s.student_id, 'name', p.name, 'class', c.name, 'pos', s.pos, 'lat', s.lat, 'lng', s.lng,
        'planned_at', s.planned_at, 'eta', s.eta, 'status', s.status, 'arrived_at', s.arrived_at, 'boarded_at', s.boarded_at, 'dropped_at', s.dropped_at, 'late_at', s.late_at, 'late_s', s.late_s,
        'notified', exists (select 1 from public.transport_push_subs k where k.student_id = s.student_id),
        'address', ts.address, 'note', ts.note, 'parent_name', ts.parent_name, 'parent_phone', ts.parent_phone) order by s.pos, p.name), '[]'::jsonb)
      from public.transport_trip_stops s join public.profiles p on p.id = s.student_id
      left join public.transport_students ts on ts.student_id = s.student_id
      left join public.establishment_students es on es.student_id = s.student_id left join public.establishment_classes c on c.id = es.class_id
      where s.trip_id = t.id))
  from public.transport_trips t left join public.teacher_accounts ta on ta.user_id = t.driver_id where t.id = p_trip;
$$;

create or replace function public.tp_child_json(p_student uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare x public.transport_students; s public.transport_settings; t public.transport_trips; st public.transport_trip_stops; v public.transport_vehicles; e record; v_day date := public.tp_today(); v_show boolean; v_trip jsonb;
begin
  select * into x from public.transport_students where student_id = p_student;
  if not found then return null; end if;
  select es.name, es.phone, es.logo_url, es.primary_color, public.est_status(es.id) as status into e from public.establishments es where es.id = x.establishment_id;
  s := public.tp_settings(x.establishment_id);
  if e.status not in ('active', 'trial', 'grace') or not s.parent_tracking then return jsonb_build_object('error', 'disabled', 'school', jsonb_build_object('name', e.name, 'phone', e.phone)); end if;

  -- trajet en cours, sinon le dernier de la journée
  select tr.* into t from public.transport_trips tr join public.transport_trip_stops ts on ts.trip_id = tr.id and ts.student_id = p_student
  where tr.day = v_day or tr.status = 'running' order by (tr.status = 'running') desc, tr.started_at desc limit 1;
  if t.id is not null then
    select * into st from public.transport_trip_stops where trip_id = t.id and student_id = p_student;
    select * into v from public.transport_vehicles where id = t.vehicle_id;
    -- véhicule visible seulement tant que l'enfant l'attend ou se trouve dedans
    v_show := t.status = 'running' and st.status in ('waiting', 'boarded') and v.last_at > t.started_at - interval '2 minutes' and t.started_at > now() - interval '4 hours';
    v_trip := jsonb_build_object('id', t.id, 'direction', t.direction, 'status', t.status, 'planned_at', t.planned_at, 'started_at', t.started_at, 'child', st.status,
      'arrived_at', st.arrived_at, 'boarded_at', st.boarded_at, 'dropped_at', st.dropped_at, 'late_at', st.late_at, 'late_s', st.late_s, 'stop_planned', st.planned_at,
      'eta', case when t.status <> 'running' then null when st.status = 'waiting' or (t.direction = 'from' and st.status = 'boarded') then st.eta when st.status = 'boarded' then t.end_eta end,
      'stops_before', case when t.status = 'running' and (st.status = 'waiting' or (t.direction = 'from' and st.status = 'boarded')) then
        (select count(distinct y.pos) from public.transport_trip_stops y where y.trip_id = t.id and y.pos < st.pos and y.status = case t.direction when 'to' then 'waiting' else 'boarded' end) end,
      'vehicle', t.vehicle_name, 'plate', v.plate, 'color', v.color, 'driver', t.driver_name, 'escort', t.escort_name,
      'bus', case when v_show then jsonb_build_object('lat', v.last_lat, 'lng', v.last_lng, 'heading', v.last_heading, 'speed', v.last_speed * 3.6, 'at', v.last_at) end,
      'issue', case when t.status = 'running' then (select ev.kind from public.transport_events ev where ev.trip_id = t.id and ev.kind in ('breakdown', 'traffic') order by ev.at desc limit 1) end);
  end if;

  return jsonb_build_object('now', now(), 'day', v_day,
    'school', jsonb_build_object('name', e.name, 'phone', e.phone, 'logo_url', e.logo_url, 'color', e.primary_color, 'lat', s.school_lat, 'lng', s.school_lng),
    'child', (select p.name from public.profiles p where p.id = p_student),
    'near_min', s.near_min, 'can_locate', s.parent_locate,
    'home', case when x.lat is not null then jsonb_build_object('lat', x.lat, 'lng', x.lng) end,
    'pending', case when x.pending_at is not null then jsonb_build_object('lat', x.pending_lat, 'lng', x.pending_lng) end,
    'circuit', (select c.name from public.transport_circuits c where c.id = x.circuit_id),
    'trip', v_trip,
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'at', a.created_at) order by a.created_at desc), '[]'::jsonb)
      from (select * from public.establishment_announcements b where b.establishment_id = x.establishment_id and b.created_at > now() - interval '7 days'
        and ('parents' = any (string_to_array(b.audience, ',')) or (b.audience = 'circuit' and b.circuit_id = x.circuit_id)) order by b.created_at desc limit 5) a),
    'late', (select jsonb_build_object('count', count(*), 'last_day', max(tt.day), 'max_s', max(z.late_s)) from public.transport_trip_stops z join public.transport_trips tt on tt.id = z.trip_id
      where z.student_id = p_student and z.late_at is not null and tt.direction = 'to' and tt.day > v_day - 30),
    'absent', (select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'direction', a.direction)), '[]'::jsonb) from public.transport_absences a where a.student_id = p_student and a.day between v_day and v_day + 1),
    -- passages d'aujourd'hui et de demain, avec l'heure prévue devant la maison
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('run_id', r.id, 'day', d.day, 'direction', r.direction, 'at', to_char(r.at, 'HH24:MI'), 'done', exists (select 1 from public.transport_trips tt where tt.run_id = r.id and tt.day = d.day),
        'stop_at', case when c.plan_key = public.tp_circuit_key(c.id) then (select to_char(case r.direction when 'to' then r.at - make_interval(mins => s.margin_min, secs => (c.plan -> 'to' ->> 'duration')::real - (z ->> 'cum')::real)
              else r.at + make_interval(mins => 5, secs => (z ->> 'cum')::real) end, 'HH24:MI')
            from jsonb_array_elements(c.plan -> r.direction -> 'stops') z where z -> 'ids' ? p_student::text limit 1) end) order by d.day, r.at), '[]'::jsonb)
      from public.transport_circuits c join public.transport_runs r on r.circuit_id = c.id and x.rides in ('both', r.direction)
      join (values (v_day), (v_day + 1)) d(day) on extract(isodow from d.day)::smallint = any (r.weekdays) where c.id = x.circuit_id));
end;
$$;

-- Réservé à la fonction serveur : prend les messages à envoyer, une seule fois chacun
create or replace function public.tp_push_claim()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  delete from public.transport_outbox where at < now() - interval '2 days';
  with taken as (
    update public.transport_outbox o set claimed_at = now()
    where o.id in (select x.id from public.transport_outbox x where x.claimed_at is null and x.at > now() - interval '10 minutes' order by x.id limit 200 for update skip locked)
    returning o.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'data', k.data, 'trip', coalesce(k.trip_id::text, 'annonce-' || k.id), 'direction', coalesce(t.direction, 'to'), 'child', split_part(p.name, ' ', 1), 'school', e.name,
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'lang', s.lang, 'token', s.token) order by k.id), '[]'::jsonb) into v
  from taken k left join public.transport_trips t on t.id = k.trip_id join public.profiles p on p.id = k.student_id
  join public.transport_push_subs s on s.student_id = k.student_id join public.transport_links l on l.token = s.token and l.expires_at > now()
  join public.establishments e on e.id = l.establishment_id
  where (public.tp_settings(e.id)).parent_tracking;
  return v;
end;
$$;

-- ---------------------------------------------------------------------
-- Espace du chauffeur et de l'accompagnateur
-- ---------------------------------------------------------------------
-- Ma semaine : circuits et horaires habituels, et mes absences déclarées
create or replace function public.transport_my_week()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.tp_driver_est(); v_day date := public.tp_today();
begin
  return jsonb_build_object('day', v_day,
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('circuit', c.name, 'color', c.color, 'direction', r.direction, 'at', to_char(r.at, 'HH24:MI'), 'weekdays', r.weekdays, 'vehicle', v.name, 'plate', v.plate,
        'duration', (c.plan -> r.direction ->> 'duration')::numeric, 'students', (select count(*) from public.transport_students x where x.circuit_id = c.id and x.rides in ('both', r.direction)),
        'with', case when c.driver_id = auth.uid() then coalesce((select p.name from public.profiles p where p.id = c.escort_id), c.escort_name) else (select p.name from public.profiles p where p.id = c.driver_id) end) order by r.at), '[]'::jsonb)
      from public.transport_circuits c join public.transport_runs r on r.circuit_id = c.id left join public.transport_vehicles v on v.id = c.vehicle_id
      where c.establishment_id = v_est and auth.uid() in (c.driver_id, c.escort_id)),
    'absences', (select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'note', a.note) order by a.day), '[]'::jsonb) from public.transport_staff_absences a where a.user_id = auth.uid() and a.day >= v_day));
end;
$$;

create or replace function public.transport_staff_absent(p_day date, p_on boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.tp_driver_est();
begin
  if p_day is null or p_day not between public.tp_today() and public.tp_today() + 30 then raise exception 'Date invalide' using errcode = 'P0001'; end if;
  if p_on is not true then delete from public.transport_staff_absences where user_id = auth.uid() and day = p_day;
  else
    insert into public.transport_staff_absences (user_id, establishment_id, day, note) values (auth.uid(), v_est, p_day, public.tp_text(p_note, 200))
    on conflict (user_id, day) do update set note = excluded.note;
  end if;
  perform public.tp_notify_direction(v_est, case when p_on then 'Absence au transport / غياب في النقل' else 'Absence annulée au transport / إلغاء غياب' end,
    concat_ws(' · ', (select p.name from public.profiles p where p.id = auth.uid()), to_char(p_day, 'DD/MM/YYYY'), public.tp_text(p_note, 200)), case when p_on then 'warning' else 'info' end);
end;
$$;

-- ---------------------------------------------------------------------
-- Annonces de la direction
-- ---------------------------------------------------------------------
drop function if exists public.dir_announce(text, text, text, uuid);
create or replace function public.dir_announce(p_title text, p_body text, p_audience text, p_class uuid default null, p_circuit uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.announce.send'); v_n int; v_p int := 0; v_title text := left(trim(coalesce(p_title, '')), 160); v_body text := left(coalesce(p_body, ''), 4000);
  v_to text[] := case p_audience when 'all' then array['teachers', 'students', 'drivers', 'escorts'] else string_to_array(p_audience, ',') end;
begin
  if v_title = '' then raise exception 'Titre obligatoire' using errcode = 'P0001'; end if;
  if p_audience is null or p_audience !~ '^(all|class|circuit|(teachers|students|drivers|escorts|parents)(,(teachers|students|drivers|escorts|parents))*)$' then raise exception 'Destinataires invalides' using errcode = 'P0001'; end if;
  if p_audience = 'class' then perform public.est_require('class', p_class, v_est); end if;
  if p_audience = 'circuit' and not exists (select 1 from public.transport_circuits c where c.id = p_circuit and c.establishment_id = v_est) then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  insert into public.notifications (user_id, title, message, type)
  select x.uid, v_title, v_body, 'info' from (
    select m.user_id as uid from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
    where m.establishment_id = v_est and coalesce(ta.status, 'active') = 'active'
      and ((m.role = 'teacher' and 'teachers' = any (v_to)) or (m.role = 'driver' and 'drivers' = any (v_to)) or (m.role = 'escort' and 'escorts' = any (v_to)))
    union
    select r.professor_id from public.rooms r where p_audience = 'class' and r.establishment_class_id = p_class and r.archived_at is null
    union
    select s.student_id from public.establishment_students s where s.establishment_id = v_est
      and ('students' = any (v_to) or (p_audience = 'class' and s.class_id = p_class))
    union
    select unnest(array[c.driver_id, c.escort_id]) from public.transport_circuits c where p_audience = 'circuit' and c.id = p_circuit
    union
    select t.student_id from public.transport_students t where p_audience = 'circuit' and t.circuit_id = p_circuit) x
  where x.uid is not null;
  get diagnostics v_n = row_count;
  -- parents : sur leur page de suivi, et en notification s'ils sont abonnés
  if p_audience = 'circuit' or 'parents' = any (v_to) then
    insert into public.transport_outbox (student_id, kind, data)
    select t.student_id, 'announce', jsonb_build_object('title', v_title, 'body', left(v_body, 300)) from public.transport_students t
    where t.establishment_id = v_est and (p_audience <> 'circuit' or t.circuit_id = p_circuit) and exists (select 1 from public.transport_push_subs s where s.student_id = t.student_id);
    if p_audience <> 'circuit' then select count(*) into v_p from public.transport_links l where l.establishment_id = v_est and l.expires_at > now(); end if;
  end if;
  v_n := v_n + v_p;
  insert into public.establishment_announcements (establishment_id, title, body, audience, class_id, circuit_id, recipients, sent_by)
  values (v_est, v_title, v_body, p_audience, case when p_audience = 'class' then p_class end, case when p_audience = 'circuit' then p_circuit end, v_n, auth.uid());
  perform public.est_log_add(v_est, 'announce.send', v_title, jsonb_build_object('recipients', v_n));
  return v_n;
end;
$$;

create or replace function public.dir_announcements()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.announce.send');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'body', x.body, 'audience', x.audience, 'class', c.name, 'circuit', k.name,
      'recipients', x.recipients, 'by', p.name, 'created_at', x.created_at) order by x.created_at desc), '[]'::jsonb)
    from (select * from public.establishment_announcements a where a.establishment_id = v_est order by a.created_at desc limit 100) x
    left join public.establishment_classes c on c.id = x.class_id left join public.transport_circuits k on k.id = x.circuit_id left join public.profiles p on p.id = x.sent_by);
end;
$$;

-- Destinataires possibles et leur nombre, pour choisir avant d'écrire
create or replace function public.dir_announce_targets()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.announce.send');
begin
  return jsonb_build_object(
    'teachers', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id where m.establishment_id = v_est and m.role = 'teacher' and coalesce(ta.status, 'active') = 'active'),
    'drivers', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id where m.establishment_id = v_est and m.role = 'driver' and coalesce(ta.status, 'active') = 'active'),
    'escorts', (select count(*) from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id where m.establishment_id = v_est and m.role = 'escort' and coalesce(ta.status, 'active') = 'active'),
    'students', (select count(*) from public.establishment_students s where s.establishment_id = v_est),
    'parents', (select count(*) from public.transport_links l where l.establishment_id = v_est and l.expires_at > now()),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name), '[]'::jsonb) from public.establishment_classes c where c.establishment_id = v_est and c.archived_at is null),
    'circuits', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name), '[]'::jsonb) from public.transport_circuits c where c.establishment_id = v_est));
end;
$$;

-- Droits d'exécution
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname::text as name from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.proname like 'tp\_%' or p.proname like 'dir\_transport%' or p.proname like 'driver\_%'
      or p.proname like 'transport\_%' or p.proname in ('my_transport', 'dir_team', 'dir_keys'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.name not like 'tp\_%' and f.name not in ('transport_device_push') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.name in ('transport_track', 'transport_parent_absent', 'transport_parent_locate', 'transport_push_subscribe', 'transport_push_unsubscribe', 'transport_push_pending') then execute format('grant execute on function %s to anon', f.sig); end if;
    if f.name = 'transport_device_push' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
  end loop;
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('dir_announce', 'dir_announcements', 'dir_announce_targets') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;

insert into public.applied_migrations (name) values ('20261231160000_transport_accompagnateurs') on conflict do nothing;
notify pgrst, 'reload schema';
