-- =====================================================================
-- Transport scolaire de l'espace direction
-- ---------------------------------------------------------------------
-- Qui est lié à qui :
--   * un CIRCUIT réunit 1 véhicule, 1 chauffeur habituel et un groupe d'élèves ;
--   * un chauffeur peut avoir plusieurs circuits, donc plusieurs véhicules, et un véhicule peut
--     servir à plusieurs chauffeurs, mais JAMAIS deux à la même heure (vérifié ici) ;
--   * un élève est dans un seul circuit ; ses passages (aller, retour, ou les deux) sont réglables ;
--   * un circuit a plusieurs PASSAGES (8 h, 12 h, 14 h, 18 h…) ; chaque passage effectué = un TRAJET.
-- Position : téléphone du chauffeur pendant un trajet, ou boîtier GPS du véhicule (clé secrète).
-- Vie privée :
--   * aucune table n'est lisible directement : tout passe par les fonctions ci-dessous ;
--   * un parent (lien secret) ne voit que son enfant, et le véhicule seulement pendant son trajet ;
--   * le chauffeur ne voit que les élèves de ses trajets du jour ;
--   * les positions sont effacées après 30 jours.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Nouveau rôle « chauffeur » et droits de la direction
-- ---------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('professor', 'student', 'director', 'driver'));
alter table public.establishment_members drop constraint if exists establishment_members_role_check;
alter table public.establishment_members add constraint establishment_members_role_check check (role in ('director', 'vice_director', 'teacher', 'driver'));

-- Catalogue des droits de la direction (à garder identique à src/lib/establishment.ts)
create or replace function public.dir_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'dir.teachers.view', 'dir.teachers.manage', 'dir.teachers.permissions',
    'dir.classes.view', 'dir.classes.manage',
    'dir.students.view', 'dir.students.manage', 'dir.students.modules',
    'dir.content.view', 'dir.results.view', 'dir.attendance.view',
    'dir.timetable.manage', 'dir.announce.send',
    'dir.team.manage', 'dir.settings.manage', 'dir.log.view',
    'dir.transport.view', 'dir.transport.manage'
  ];
$$;

-- Équipe de direction : les chauffeurs n'en font pas partie
create or replace function public.dir_team()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.team.manage');
begin
  return jsonb_build_object(
    -- droits que l'administration accorde à la direction : on ne peut rien donner au-delà
    'grantable', (select coalesce(jsonb_agg(k), '[]'::jsonb) from unnest(public.dir_keys()) k where public.dir_can(k)),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', coalesce(u.email, p.email), 'role', m.role,
        'phone', ta.phone, 'status', coalesce(ta.status, 'active'), 'last_sign_in_at', u.last_sign_in_at, 'permissions', m.permissions) order by m.role, p.name), '[]'::jsonb)
      from public.establishment_members m join public.profiles p on p.id = m.user_id left join auth.users u on u.id = p.id
      left join public.teacher_accounts ta on ta.user_id = p.id
      where m.establishment_id = v_est and m.role in ('director', 'vice_director') and coalesce(ta.status, 'active') <> 'deleted'));
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table if not exists public.transport_settings (
  establishment_id uuid primary key references public.establishments(id) on delete cascade,
  school_lat double precision, school_lng double precision,
  near_min int not null default 5 check (near_min between 1 and 30),        -- « le bus arrive » : minutes avant
  margin_min int not null default 10 check (margin_min between 0 and 60),   -- arrivée à l'école avant l'heure du passage
  speed_limit int not null default 80 check (speed_limit between 20 and 130),
  parent_tracking boolean not null default true,
  parent_locate boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.transport_vehicles (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  plate text, brand text,
  color text not null default '#f59e0b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  seats int not null default 20 check (seats between 1 and 120),           -- places élèves
  insurance_until date, inspection_until date,
  note text,
  device_key text unique,                                                  -- boîtier GPS ; null = téléphone du chauffeur
  last_lat double precision, last_lng double precision, last_speed real, last_heading real, last_at timestamptz, last_source text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists transport_vehicles_est_idx on public.transport_vehicles (establishment_id);

create table if not exists public.transport_drivers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  licence_no text, licence_until date, note text
);

create table if not exists public.transport_circuits (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  vehicle_id uuid references public.transport_vehicles(id) on delete set null,
  driver_id uuid references auth.users(id) on delete set null,
  escort_name text, escort_phone text,
  plan jsonb, plan_key text, plan_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists transport_circuits_est_idx on public.transport_circuits (establishment_id);

create table if not exists public.transport_runs (
  id uuid primary key default gen_random_uuid(),
  circuit_id uuid not null references public.transport_circuits(id) on delete cascade,
  direction text not null check (direction in ('to', 'from')),             -- to = vers l'école, from = retour
  at time not null,                                                        -- entrée des classes (to) ou sortie (from)
  weekdays smallint[] not null default '{1,2,3,4,5}' check (weekdays <@ '{1,2,3,4,5,6,7}'::smallint[] and cardinality(weekdays) > 0)
);
create index if not exists transport_runs_circuit_idx on public.transport_runs (circuit_id);

create table if not exists public.transport_students (
  student_id uuid primary key references auth.users(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  circuit_id uuid references public.transport_circuits(id) on delete set null,
  rides text not null default 'both' check (rides in ('both', 'to', 'from')),
  lat double precision, lng double precision, address text, note text,
  parent_name text, parent_phone text,
  pending_lat double precision, pending_lng double precision, pending_note text, pending_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists transport_students_est_idx on public.transport_students (establishment_id);
create index if not exists transport_students_circuit_idx on public.transport_students (circuit_id);

create table if not exists public.transport_links (
  token text primary key default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  student_id uuid not null references auth.users(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  created_by uuid, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '365 days',
  last_viewed_at timestamptz, views int not null default 0
);
create unique index if not exists transport_links_student_idx on public.transport_links (student_id);

create table if not exists public.transport_absences (
  student_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  direction text not null check (direction in ('to', 'from')),
  source text not null default 'parent' check (source in ('parent', 'direction')),
  created_at timestamptz not null default now(),
  primary key (student_id, day, direction)
);

-- Remplacement d'un chauffeur ou d'un véhicule pour une seule journée
create table if not exists public.transport_overrides (
  circuit_id uuid not null references public.transport_circuits(id) on delete cascade,
  day date not null,
  driver_id uuid references auth.users(id) on delete cascade,
  vehicle_id uuid references public.transport_vehicles(id) on delete cascade,
  primary key (circuit_id, day)
);

create table if not exists public.transport_trips (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  circuit_id uuid references public.transport_circuits(id) on delete set null,
  run_id uuid references public.transport_runs(id) on delete set null,
  vehicle_id uuid references public.transport_vehicles(id) on delete set null,
  driver_id uuid references auth.users(id) on delete set null,
  circuit_name text not null, vehicle_name text, driver_name text,
  day date not null, direction text not null check (direction in ('to', 'from')),
  status text not null default 'running' check (status in ('running', 'done')),
  planned_at timestamptz not null,
  started_at timestamptz not null default now(), ended_at timestamptz,
  line jsonb,                                  -- tracé prévu [[lng, lat], …]
  avg_speed real not null default 7,           -- vitesse moyenne prévue (m/s)
  pace real not null default 1,                -- rythme réel / rythme prévu
  end_leg real not null default 0,             -- secondes du dernier arrêt à l'école (aller)
  end_lat double precision, end_lng double precision, end_eta timestamptz, end_planned timestamptz,
  first_done_at timestamptz, first_done_s real,
  distance_m real not null default 0, max_speed real not null default 0
);
create index if not exists transport_trips_est_idx on public.transport_trips (establishment_id, day desc);
create unique index if not exists transport_trips_vehicle_idx on public.transport_trips (vehicle_id) where status = 'running';
create unique index if not exists transport_trips_driver_idx on public.transport_trips (driver_id) where status = 'running';
create unique index if not exists transport_trips_run_idx on public.transport_trips (run_id, day);

create table if not exists public.transport_trip_stops (
  trip_id uuid not null references public.transport_trips(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  pos int not null,                            -- numéro d'arrêt : frères et sœurs au même arrêt = même numéro
  lat double precision not null, lng double precision not null,
  cum_s real not null,                         -- secondes prévues depuis le départ du circuit
  planned_at timestamptz, eta timestamptz,
  -- aller : waiting -> boarded -> dropped (à l'école) ; retour : boarded -> dropped ; absent dans les deux cas
  status text not null default 'waiting' check (status in ('waiting', 'boarded', 'dropped', 'absent')),
  arrived_at timestamptz, boarded_at timestamptz, dropped_at timestamptz,
  primary key (trip_id, student_id)
);
create index if not exists transport_trip_stops_student_idx on public.transport_trip_stops (student_id);

create table if not exists public.transport_positions (
  id bigserial primary key,
  vehicle_id uuid not null references public.transport_vehicles(id) on delete cascade,
  trip_id uuid references public.transport_trips(id) on delete set null,
  at timestamptz not null,
  lat double precision not null, lng double precision not null, speed real, heading real
);
create index if not exists transport_positions_idx on public.transport_positions (vehicle_id, at);
create index if not exists transport_positions_trip_idx on public.transport_positions (trip_id);

create table if not exists public.transport_events (
  id bigserial primary key,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  trip_id uuid references public.transport_trips(id) on delete cascade,
  vehicle_id uuid references public.transport_vehicles(id) on delete cascade,
  kind text not null check (kind in ('sos', 'breakdown', 'traffic', 'other', 'speed', 'late')),
  note text, lat double precision, lng double precision,
  at timestamptz not null default now(), seen_at timestamptz
);
create index if not exists transport_events_est_idx on public.transport_events (establishment_id, at desc);

-- Aucun accès direct, même pour l'administration : adresses et positions d'enfants
do $$
declare t text;
begin
  foreach t in array array['settings', 'vehicles', 'drivers', 'circuits', 'runs', 'students', 'links', 'absences', 'overrides', 'trips', 'trip_stops', 'positions', 'events'] loop
    execute format('alter table public.transport_%I enable row level security', t);
    execute format('revoke all on public.transport_%I from public, anon, authenticated', t);
    execute format('grant all on public.transport_%I to service_role', t);
  end loop;
end $$;
revoke all on sequence public.transport_positions_id_seq, public.transport_events_id_seq from public, anon, authenticated;
grant usage, select on sequence public.transport_positions_id_seq, public.transport_events_id_seq to service_role;

-- ---------------------------------------------------------------------
-- 3. Outils internes (préfixe tp_ : jamais appelables de l'extérieur)
-- ---------------------------------------------------------------------
create or replace function public.tp_today()
returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Casablanca')::date; $$;

create or replace function public.tp_dist(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 12742000 * asin(least(1, sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
    + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))));
$$;

create or replace function public.tp_text(p text, p_max int default 120)
returns text language sql immutable set search_path = '' as $$ select left(nullif(trim(p), ''), p_max); $$;

create or replace function public.tp_check_point(p_lat double precision, p_lng double precision)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_lat is null or p_lng is null or not (p_lat between -85 and 85 and p_lng between -180 and 180) or (abs(p_lat) < 0.01 and abs(p_lng) < 0.01) then
    raise exception 'Position invalide' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.tp_settings(p_est uuid)
returns public.transport_settings language plpgsql stable security definer set search_path = '' as $$
declare s public.transport_settings;
begin
  select * into s from public.transport_settings where establishment_id = p_est;
  if not found then
    s.establishment_id := p_est; s.near_min := 5; s.margin_min := 10; s.speed_limit := 80; s.parent_tracking := true; s.parent_locate := true;
  end if;
  return s;
end;
$$;

-- Empreinte du groupe : l'itinéraire est à recalculer dès qu'elle change
create or replace function public.tp_circuit_key(p_circuit uuid)
returns text language sql stable security definer set search_path = '' as $$
  select md5(coalesce(string_agg(s.student_id || ':' || s.rides || ':' || s.lat || ':' || s.lng, '|' order by s.student_id), '')
    || coalesce((select x.school_lat || ',' || x.school_lng from public.transport_settings x join public.transport_circuits c on c.establishment_id = x.establishment_id where c.id = p_circuit), ''))
  from public.transport_students s where s.circuit_id = p_circuit and s.lat is not null;
$$;

create or replace function public.tp_notify_direction(p_est uuid, p_title text, p_message text, p_type text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, message, type)
  select m.user_id, p_title, p_message, p_type from public.establishment_members m
  where m.establishment_id = p_est and m.role in ('director', 'vice_director') and public.dir_can('dir.transport.view', m.user_id);
$$;

create or replace function public.tp_event(p_trip public.transport_trips, p_kind text, p_note text, p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.transport_events (establishment_id, trip_id, vehicle_id, kind, note, lat, lng)
  values (p_trip.establishment_id, p_trip.id, p_trip.vehicle_id, p_kind, public.tp_text(p_note, 300), p_lat, p_lng);
  if p_kind in ('sos', 'breakdown') then
    perform public.tp_notify_direction(p_trip.establishment_id,
      case p_kind when 'sos' then 'URGENCE transport / حالة طارئة' else 'Panne de véhicule / عطب' end,
      concat_ws(' · ', p_trip.circuit_name, p_trip.vehicle_name, p_trip.driver_name, public.tp_text(p_note, 200)), 'error');
  end if;
end;
$$;

-- Heure d'arrivée à chaque arrêt restant, depuis la dernière position connue
create or replace function public.tp_eta(p_trip uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips; v public.transport_vehicles; s record; v_s double precision; v_first real; v_stops int := 0; v_last_cum real; v_from timestamptz; v_late int;
begin
  select * into t from public.transport_trips where id = p_trip and status = 'running';
  if not found then return; end if;
  select * into v from public.transport_vehicles where id = t.vehicle_id;
  if v.last_at is null or v.last_at < t.started_at - interval '2 minutes' then return; end if;
  v_from := v.last_at;
  for s in
    select x.pos, min(x.lat) as lat, min(x.lng) as lng, min(x.cum_s) as cum_s, min(x.planned_at) as planned_at, bool_or(x.arrived_at is not null) as arrived
    from public.transport_trip_stops x
    where x.trip_id = t.id and x.status = case t.direction when 'to' then 'waiting' else 'boarded' end
    group by x.pos order by x.pos
  loop
    if v_first is null then
      -- premier arrêt : distance réelle qui reste, à la vitesse moyenne du circuit
      v_first := s.cum_s;
      v_s := case when s.arrived then 0 else public.tp_dist(v.last_lat, v.last_lng, s.lat, s.lng) * 1.35 / t.avg_speed * t.pace end;
      v_late := extract(epoch from (v_from + make_interval(secs => v_s) - s.planned_at)) / 60;
    else
      v_s := v_s + (s.cum_s - v_last_cum) * t.pace;
    end if;
    v_last_cum := s.cum_s;
    v_stops := v_stops + 1;
    update public.transport_trip_stops set eta = v_from + make_interval(secs => v_s) where trip_id = t.id and pos = s.pos and status in ('waiting', 'boarded');
  end loop;
  if t.direction = 'to' and t.end_lat is not null then
    if v_stops > 0 then v_s := v_s + t.end_leg * t.pace;
    else
      v_s := public.tp_dist(v.last_lat, v.last_lng, t.end_lat, t.end_lng) * 1.35 / t.avg_speed * t.pace;
      v_late := extract(epoch from (v_from + make_interval(secs => v_s) - t.end_planned)) / 60;
    end if;
    update public.transport_trips set end_eta = v_from + make_interval(secs => v_s) where id = t.id;
  end if;
  if v_late >= 10 and not exists (select 1 from public.transport_events e where e.trip_id = t.id and e.kind = 'late') then
    perform public.tp_event(t, 'late', v_late || ' min', v.last_lat, v.last_lng);
  end if;
end;
$$;

-- Positions reçues : p_points = [{at (ms), lat, lng, speed (m/s), heading, acc}], même en retard (zone sans réseau)
create or replace function public.tp_ingest(p_vehicle uuid, p_points jsonb, p_source text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.transport_vehicles; t public.transport_trips; p record; v_d double precision; v_dt double precision; v_speed real; v_limit int; v_trip uuid;
  k_lat double precision; k_lng double precision; k_at timestamptz;
begin
  if jsonb_typeof(p_points) is distinct from 'array' or jsonb_array_length(p_points) > 500 then raise exception 'Positions invalides' using errcode = 'P0001'; end if;
  select * into v from public.transport_vehicles where id = p_vehicle for update;
  if not found then return; end if;
  -- le boîtier du véhicule, s'il fonctionne, passe avant le téléphone
  if p_source = 'phone' and v.last_source = 'device' and v.last_at > now() - interval '60 seconds' then return; end if;
  select * into t from public.transport_trips where vehicle_id = p_vehicle and status = 'running';
  v_limit := (public.tp_settings(v.establishment_id)).speed_limit;
  select x.lat, x.lng, x.at into k_lat, k_lng, k_at from public.transport_positions x where x.vehicle_id = v.id order by x.at desc limit 1;

  for p in
    select to_timestamp((e ->> 'at')::double precision / 1000) as at, (e ->> 'lat')::double precision as lat, (e ->> 'lng')::double precision as lng,
           (e ->> 'speed')::real as speed, (e ->> 'heading')::real as heading, (e ->> 'acc')::real as acc
    from jsonb_array_elements(p_points) e order by 1
  loop
    continue when p.at is null or p.lat is null or p.lng is null or not (p.lat between -85 and 85 and p.lng between -180 and 180)
      or (abs(p.lat) < 0.01 and abs(p.lng) < 0.01)
      or p.at > now() + interval '1 minute' or p.at < now() - interval '12 hours' or coalesce(p.acc, 0) > 200 or p.at <= v.last_at;
    v_speed := p.speed;
    if v.last_at is not null then
      v_d := public.tp_dist(v.last_lat, v.last_lng, p.lat, p.lng);
      v_dt := extract(epoch from (p.at - v.last_at));
      continue when v_dt < 600 and v_d > 300 and v_d / v_dt > 55;  -- saut impossible (> 200 km/h) : erreur du GPS
      if v_speed is null and v_dt between 1 and 300 then v_speed := v_d / v_dt; end if;
    else
      v_d := 0;
    end if;
    if v_speed is not null and v_speed not between 0 and 60 then v_speed := null; end if;
    v_trip := case when p.at >= t.started_at - interval '1 minute' then t.id end;
    if v_trip is not null then
      update public.transport_trips set distance_m = distance_m + case when v_d > 8 then v_d else 0 end, max_speed = greatest(max_speed, coalesce(v_speed * 3.6, 0)) where id = t.id;
      if v_speed * 3.6 > v_limit and not exists (select 1 from public.transport_events e where e.trip_id = t.id and e.kind = 'speed' and e.at > now() - interval '10 minutes') then
        perform public.tp_event(t, 'speed', round((v_speed * 3.6)::numeric) || ' km/h', p.lat, p.lng);
      end if;
      -- véhicule devant un arrêt : le parent est prévenu
      update public.transport_trip_stops x set arrived_at = p.at
      where x.trip_id = t.id and x.arrived_at is null and x.status = case t.direction when 'to' then 'waiting' else 'boarded' end
        and public.tp_dist(p.lat, p.lng, x.lat, x.lng) < 90
        and x.pos = (select min(y.pos) from public.transport_trip_stops y where y.trip_id = t.id and y.status = case t.direction when 'to' then 'waiting' else 'boarded' end);
    end if;
    -- historique : au plus un point toutes les 10 s, ou tous les 40 m ; à l'arrêt, un point toutes les 2 min
    if k_at is null or (p.at - k_at >= interval '10 seconds' and public.tp_dist(k_lat, k_lng, p.lat, p.lng) > 12)
       or public.tp_dist(k_lat, k_lng, p.lat, p.lng) > 40 or p.at - k_at >= interval '2 minutes' then
      insert into public.transport_positions (vehicle_id, trip_id, at, lat, lng, speed, heading) values (v.id, v_trip, p.at, p.lat, p.lng, v_speed, p.heading);
      k_lat := p.lat; k_lng := p.lng; k_at := p.at;
    end if;
    v.last_lat := p.lat; v.last_lng := p.lng; v.last_at := p.at; v.last_speed := v_speed; v.last_heading := coalesce(p.heading, v.last_heading);
    v.last_source := p_source;
  end loop;

  update public.transport_vehicles set last_lat = v.last_lat, last_lng = v.last_lng, last_at = v.last_at, last_speed = v.last_speed, last_heading = v.last_heading, last_source = v.last_source
  where id = v.id;
  if t.id is not null then perform public.tp_eta(t.id); end if;
  if random() < 0.003 then delete from public.transport_positions where at < now() - interval '30 days'; end if;
end;
$$;

-- Trajet en cours ou terminé, avec ses arrêts
create or replace function public.tp_trip_json(p_trip uuid, p_line boolean default true)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'circuit_id', t.circuit_id, 'run_id', t.run_id, 'vehicle_id', t.vehicle_id, 'driver_id', t.driver_id,
    'circuit', t.circuit_name, 'vehicle', t.vehicle_name, 'driver', t.driver_name, 'driver_phone', ta.phone, 'day', t.day, 'direction', t.direction, 'status', t.status,
    'planned_at', t.planned_at, 'started_at', t.started_at, 'ended_at', t.ended_at, 'end_eta', t.end_eta, 'end_planned', t.end_planned,
    'distance_m', t.distance_m, 'max_speed', t.max_speed, 'line', case when p_line then t.line end,
    'stops', (select coalesce(jsonb_agg(jsonb_build_object('student_id', s.student_id, 'name', p.name, 'class', c.name, 'pos', s.pos, 'lat', s.lat, 'lng', s.lng,
        'planned_at', s.planned_at, 'eta', s.eta, 'status', s.status, 'arrived_at', s.arrived_at, 'boarded_at', s.boarded_at, 'dropped_at', s.dropped_at,
        'address', ts.address, 'note', ts.note, 'parent_name', ts.parent_name, 'parent_phone', ts.parent_phone) order by s.pos, p.name), '[]'::jsonb)
      from public.transport_trip_stops s join public.profiles p on p.id = s.student_id
      left join public.transport_students ts on ts.student_id = s.student_id
      left join public.establishment_students es on es.student_id = s.student_id left join public.establishment_classes c on c.id = es.class_id
      where s.trip_id = t.id))
  from public.transport_trips t left join public.teacher_accounts ta on ta.user_id = t.driver_id where t.id = p_trip;
$$;

create or replace function public.tp_vehicle_json(v public.transport_vehicles)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', v.id, 'name', v.name, 'plate', v.plate, 'color', v.color, 'lat', v.last_lat, 'lng', v.last_lng, 'speed', v.last_speed * 3.6,
    'heading', v.last_heading, 'at', v.last_at, 'source', v.last_source);
$$;

-- ---------------------------------------------------------------------
-- 4. Direction
-- ---------------------------------------------------------------------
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
    'circuits', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color, 'vehicle_id', c.vehicle_id, 'driver_id', c.driver_id,
        'escort_name', c.escort_name, 'escort_phone', c.escort_phone, 'plan', c.plan, 'plan_at', c.plan_at, 'key', k.key, 'stale', c.plan is not null and c.plan_key is distinct from k.key,
        'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'direction', r.direction, 'at', to_char(r.at, 'HH24:MI'), 'weekdays', r.weekdays) order by r.at), '[]'::jsonb) from public.transport_runs r where r.circuit_id = c.id),
        'override', (select jsonb_build_object('driver_id', o.driver_id, 'vehicle_id', o.vehicle_id) from public.transport_overrides o where o.circuit_id = c.id and o.day = public.tp_today())) order by c.name), '[]'::jsonb)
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

-- Lecture légère, répétée toutes les 5 secondes par la carte
create or replace function public.dir_transport_live()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.view');
begin
  return jsonb_build_object('now', now(),
    'vehicles', (select coalesce(jsonb_agg(public.tp_vehicle_json(v) order by v.name), '[]'::jsonb) from public.transport_vehicles v where v.establishment_id = v_est and v.archived_at is null),
    'trips', (select coalesce(jsonb_agg(public.tp_trip_json(t.id, false) order by t.started_at desc), '[]'::jsonb) from public.transport_trips t
      where t.establishment_id = v_est and (t.status = 'running' or t.day = public.tp_today())),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'note', e.note, 'lat', e.lat, 'lng', e.lng, 'at', e.at, 'circuit', t.circuit_name, 'vehicle_id', e.vehicle_id, 'driver', t.driver_name) order by e.at desc), '[]'::jsonb)
      from public.transport_events e left join public.transport_trips t on t.id = e.trip_id
      where e.establishment_id = v_est and e.seen_at is null and e.at > now() - interval '24 hours'));
end;
$$;

create or replace function public.dir_transport_seen(p_event bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage');
begin
  update public.transport_events set seen_at = now() where id = p_event and establishment_id = v_est;
end;
$$;

create or replace function public.dir_transport_save_settings(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); s public.transport_settings;
begin
  s := public.tp_settings(v_est);
  s := jsonb_populate_record(s, p - 'establishment_id');
  if s.school_lat is not null or s.school_lng is not null then perform public.tp_check_point(s.school_lat, s.school_lng); end if;
  insert into public.transport_settings (establishment_id, school_lat, school_lng, near_min, margin_min, speed_limit, parent_tracking, parent_locate)
  values (v_est, s.school_lat, s.school_lng, s.near_min, s.margin_min, s.speed_limit, s.parent_tracking, s.parent_locate)
  on conflict (establishment_id) do update set school_lat = excluded.school_lat, school_lng = excluded.school_lng, near_min = excluded.near_min, margin_min = excluded.margin_min,
    speed_limit = excluded.speed_limit, parent_tracking = excluded.parent_tracking, parent_locate = excluded.parent_locate, updated_at = now();
  perform public.est_log_add(v_est, 'transport.settings', null);
end;
$$;

create or replace function public.dir_transport_save_vehicle(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_id uuid; v_max int; v_name text := public.tp_text(p ->> 'name', 60);
begin
  if v_name is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.transport_vehicles (establishment_id, name) values (v_est, v_name) returning id into v_id;
  else
    select v.id into v_id from public.transport_vehicles v where v.id = p_id and v.establishment_id = v_est and v.archived_at is null for update;
    if v_id is null then raise exception 'Véhicule introuvable' using errcode = 'P0001'; end if;
  end if;
  select max(n) into v_max from (select count(*) as n from public.transport_students s join public.transport_circuits c on c.id = s.circuit_id where c.vehicle_id = v_id group by c.id) x;
  if (p ->> 'seats')::int < v_max then raise exception 'Ce véhicule transporte déjà % élèves : retirez-en avant de réduire les places.', v_max using errcode = 'P0001'; end if;
  update public.transport_vehicles set name = v_name, plate = public.tp_text(p ->> 'plate', 30), brand = public.tp_text(p ->> 'brand', 60), color = coalesce(p ->> 'color', color),
    seats = coalesce((p ->> 'seats')::int, seats), insurance_until = nullif(p ->> 'insurance_until', '')::date, inspection_until = nullif(p ->> 'inspection_until', '')::date, note = public.tp_text(p ->> 'note', 300)
  where id = v_id;
  perform public.est_log_add(v_est, case when p_id is null then 'transport.vehicle.create' else 'transport.vehicle.update' end, v_name);
  return v_id;
end;
$$;

create or replace function public.dir_transport_delete_vehicle(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_name text;
begin
  if exists (select 1 from public.transport_trips t where t.vehicle_id = p_id and t.establishment_id = v_est and t.status = 'running') then
    raise exception 'Ce véhicule est en cours de trajet' using errcode = 'P0001';
  end if;
  -- archivé, pour garder l'historique des trajets
  update public.transport_vehicles set archived_at = now(), device_key = null where id = p_id and establishment_id = v_est and archived_at is null returning name into v_name;
  if v_name is null then raise exception 'Véhicule introuvable' using errcode = 'P0001'; end if;
  update public.transport_circuits set vehicle_id = null where vehicle_id = p_id;
  delete from public.transport_overrides where vehicle_id = p_id and day >= public.tp_today();
  perform public.est_log_add(v_est, 'transport.vehicle.delete', v_name);
end;
$$;

-- Clé du boîtier GPS : créée, renouvelée ou retirée
create or replace function public.dir_transport_device(p_vehicle uuid, p_on boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_key text := case when p_on then replace(gen_random_uuid()::text, '-', '') end; v_name text;
begin
  update public.transport_vehicles set device_key = v_key, last_source = case when p_on then last_source end
  where id = p_vehicle and establishment_id = v_est and archived_at is null returning name into v_name;
  if v_name is null then raise exception 'Véhicule introuvable' using errcode = 'P0001'; end if;
  perform public.est_log_add(v_est, 'transport.device', v_name, jsonb_build_object('on', p_on));
  return v_key;
end;
$$;

create or replace function public.tp_require_driver(p_driver uuid, p_est uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
      where m.user_id = p_driver and m.establishment_id = p_est and m.role = 'driver' and coalesce(ta.status, 'active') = 'active') then
    raise exception 'Chauffeur introuvable ou suspendu' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.dir_transport_save_driver(p_user uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage');
begin
  if not exists (select 1 from public.establishment_members m where m.user_id = p_user and m.establishment_id = v_est and m.role = 'driver') then
    raise exception 'Chauffeur introuvable' using errcode = 'P0001';
  end if;
  insert into public.transport_drivers (user_id, establishment_id, licence_no, licence_until, note)
  values (p_user, v_est, public.tp_text(p ->> 'licence_no', 40), nullif(p ->> 'licence_until', '')::date, public.tp_text(p ->> 'note', 300))
  on conflict (user_id) do update set licence_no = excluded.licence_no, licence_until = excluded.licence_until, note = excluded.note;
end;
$$;

-- Durée d'occupation d'un passage, en minutes depuis minuit
create or replace function public.tp_run_range(p_direction text, p_at time, p_plan jsonb, p_margin int)
returns int4range language sql immutable set search_path = '' as $$
  select case p_direction
    when 'to' then int4range(m - p_margin - d, m)
    else int4range(m, m + 5 + d) end
  from (select (extract(epoch from p_at) / 60)::int as m, greatest(20, coalesce((p_plan -> p_direction ->> 'duration')::numeric / 60, 45))::int as d) x;
$$;

-- Même chauffeur ou même véhicule sur deux circuits à la même heure : refusé
create or replace function public.tp_check_conflicts(p_circuit uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare x record; v_margin int;
begin
  select (public.tp_settings(c.establishment_id)).margin_min into v_margin from public.transport_circuits c where c.id = p_circuit;
  select b.name, a.driver_id = b.driver_id as same_driver, to_char(rb.at, 'HH24:MI') as at into x
  from public.transport_circuits a join public.transport_runs ra on ra.circuit_id = a.id
  join public.transport_circuits b on b.id <> a.id and b.establishment_id = a.establishment_id and (b.driver_id = a.driver_id or b.vehicle_id = a.vehicle_id)
  join public.transport_runs rb on rb.circuit_id = b.id and rb.weekdays && ra.weekdays
  where a.id = p_circuit and public.tp_run_range(ra.direction, ra.at, a.plan, v_margin) && public.tp_run_range(rb.direction, rb.at, b.plan, v_margin)
  limit 1;
  if found then
    raise exception '%', format(case when x.same_driver then 'Ce chauffeur conduit déjà le circuit « %s » à %s' else 'Ce véhicule sert déjà au circuit « %s » à %s' end, x.name, x.at) using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.tp_check_seats(p_circuit uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_seats int; v_name text; v_n int;
begin
  select v.seats, v.name into v_seats, v_name from public.transport_circuits c join public.transport_vehicles v on v.id = c.vehicle_id where c.id = p_circuit;
  select count(*) into v_n from public.transport_students s where s.circuit_id = p_circuit;
  if v_n > v_seats then raise exception '%', format('« %s » a %s places pour %s élèves', v_name, v_seats, v_n) using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.dir_transport_save_circuit(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_id uuid; v_name text := public.tp_text(p ->> 'name', 60); v_vehicle uuid := nullif(p ->> 'vehicle_id', '')::uuid; v_driver uuid := nullif(p ->> 'driver_id', '')::uuid;
begin
  if v_name is null then raise exception 'Nom obligatoire' using errcode = 'P0001'; end if;
  perform 1 from public.establishments e where e.id = v_est for update;  -- deux enregistrements en même temps ne peuvent pas créer un conflit
  if v_vehicle is not null and not exists (select 1 from public.transport_vehicles v where v.id = v_vehicle and v.establishment_id = v_est and v.archived_at is null) then
    raise exception 'Véhicule introuvable' using errcode = 'P0001';
  end if;
  if v_driver is not null then perform public.tp_require_driver(v_driver, v_est); end if;
  if jsonb_typeof(p -> 'runs') is distinct from 'array' or jsonb_array_length(p -> 'runs') > 12 then raise exception 'Horaires invalides' using errcode = 'P0001'; end if;
  if p_id is null then
    insert into public.transport_circuits (establishment_id, name) values (v_est, v_name) returning id into v_id;
  else
    select c.id into v_id from public.transport_circuits c where c.id = p_id and c.establishment_id = v_est;
    if v_id is null then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  end if;
  update public.transport_circuits set name = v_name, color = coalesce(p ->> 'color', color), vehicle_id = v_vehicle, driver_id = v_driver,
    escort_name = public.tp_text(p ->> 'escort_name', 80), escort_phone = public.tp_text(p ->> 'escort_phone', 30) where id = v_id;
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

create or replace function public.dir_transport_delete_circuit(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_name text;
begin
  if exists (select 1 from public.transport_trips t where t.circuit_id = p_id and t.establishment_id = v_est and t.status = 'running') then raise exception 'Un trajet de ce circuit est en cours' using errcode = 'P0001'; end if;
  delete from public.transport_circuits where id = p_id and establishment_id = v_est returning name into v_name;
  if v_name is null then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  perform public.est_log_add(v_est, 'transport.circuit.delete', v_name);
end;
$$;

-- Groupe d'élèves : p_circuit null = inscrits au transport, sans circuit
create or replace function public.dir_transport_assign(p_students uuid[], p_circuit uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_n int; v_name text;
begin
  perform 1 from public.establishments e where e.id = v_est for update;
  if p_circuit is not null then
    select c.name into v_name from public.transport_circuits c where c.id = p_circuit and c.establishment_id = v_est;
    if v_name is null then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  end if;
  insert into public.transport_students (student_id, establishment_id, circuit_id)
  select s.student_id, v_est, p_circuit from public.establishment_students s where s.establishment_id = v_est and s.student_id = any (p_students)
  on conflict (student_id) do update set circuit_id = excluded.circuit_id, establishment_id = excluded.establishment_id;
  get diagnostics v_n = row_count;
  if v_n <> (select count(distinct x) from unnest(p_students) x) then raise exception 'Élève introuvable dans votre établissement' using errcode = 'P0001'; end if;
  if p_circuit is not null then perform public.tp_check_seats(p_circuit); end if;
  perform public.est_log_add(v_est, 'transport.assign', v_name, jsonb_build_object('count', v_n));
end;
$$;

create or replace function public.dir_transport_save_student(p_student uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_lat double precision := (p ->> 'lat')::double precision; v_lng double precision := (p ->> 'lng')::double precision;
begin
  perform public.est_require('student', p_student, v_est);
  if v_lat is not null or v_lng is not null then perform public.tp_check_point(v_lat, v_lng); end if;
  insert into public.transport_students (student_id, establishment_id) values (p_student, v_est) on conflict (student_id) do update set establishment_id = excluded.establishment_id;
  update public.transport_students set lat = v_lat, lng = v_lng, rides = coalesce(p ->> 'rides', 'both'), address = public.tp_text(p ->> 'address', 200), note = public.tp_text(p ->> 'note', 200),
    parent_name = public.tp_text(p ->> 'parent_name', 80), parent_phone = public.tp_text(p ->> 'parent_phone', 30),
    -- la position proposée par le parent est traitée : acceptée (dans lat / lng) ou écartée
    pending_lat = null, pending_lng = null, pending_note = null, pending_at = null
  where student_id = p_student;
end;
$$;

create or replace function public.dir_transport_remove_students(p_students uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_n int;
begin
  delete from public.transport_students where establishment_id = v_est and student_id = any (p_students);
  get diagnostics v_n = row_count;
  delete from public.transport_links where establishment_id = v_est and student_id = any (p_students);
  perform public.est_log_add(v_est, 'transport.remove', null, jsonb_build_object('count', v_n));
end;
$$;

-- Itinéraire calculé par l'application ; refusé si le groupe a changé entre-temps
create or replace function public.dir_transport_save_plan(p_circuit uuid, p_plan jsonb, p_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_dir text; v_n int;
begin
  if not exists (select 1 from public.transport_circuits c where c.id = p_circuit and c.establishment_id = v_est) then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  if public.tp_circuit_key(p_circuit) is distinct from p_key then raise exception 'Le groupe a changé : relancez le calcul de l''itinéraire' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_plan) is distinct from 'object' or length(p_plan::text) > 2000000 then raise exception 'Itinéraire invalide' using errcode = 'P0001'; end if;
  foreach v_dir in array array['to', 'from'] loop
    select count(*) into v_n from public.transport_students s where s.circuit_id = p_circuit and s.lat is not null and s.rides in ('both', v_dir);
    if v_n <> (select count(distinct i) from jsonb_array_elements(coalesce(p_plan -> v_dir -> 'stops', '[]'::jsonb)) x cross join lateral jsonb_array_elements_text(x -> 'ids') i
               join public.transport_students s on s.student_id::text = i and s.circuit_id = p_circuit and s.rides in ('both', v_dir)) then
      raise exception 'Itinéraire incomplet' using errcode = 'P0001';
    end if;
  end loop;
  update public.transport_circuits set plan = p_plan, plan_key = p_key, plan_at = now() where id = p_circuit;
  perform public.tp_check_conflicts(p_circuit);
end;
$$;

-- Chauffeur ou véhicule remplacé aujourd'hui seulement (null, null = retour à la normale)
create or replace function public.dir_transport_override(p_circuit uuid, p_driver uuid, p_vehicle uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); c public.transport_circuits; v_n int; v_seats int;
begin
  select * into c from public.transport_circuits where id = p_circuit and establishment_id = v_est;
  if not found then raise exception 'Circuit introuvable' using errcode = 'P0001'; end if;
  delete from public.transport_overrides where circuit_id = p_circuit and (day = public.tp_today() or day < public.tp_today() - 60);
  if p_driver is not null then perform public.tp_require_driver(p_driver, v_est); end if;
  if p_vehicle is not null then
    select v.seats into v_seats from public.transport_vehicles v where v.id = p_vehicle and v.establishment_id = v_est and v.archived_at is null;
    if v_seats is null then raise exception 'Véhicule introuvable' using errcode = 'P0001'; end if;
    select count(*) into v_n from public.transport_students s where s.circuit_id = p_circuit;
    if v_n > v_seats then raise exception 'Ce véhicule a % places pour % élèves', v_seats, v_n using errcode = 'P0001'; end if;
  end if;
  if p_driver is not null or p_vehicle is not null then
    insert into public.transport_overrides (circuit_id, day, driver_id, vehicle_id) values (p_circuit, public.tp_today(), p_driver, p_vehicle);
  end if;
  if p_driver is not null then
    insert into public.notifications (user_id, title, message, type) values (p_driver, 'Remplacement aujourd''hui / تعويض اليوم', c.name, 'info');
  end if;
  perform public.est_log_add(v_est, 'transport.override', c.name);
end;
$$;

-- Liens des parents : créés s'ils n'existent pas ; p_renew annule l'ancien lien
create or replace function public.dir_transport_links(p_students uuid[], p_renew boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage');
begin
  delete from public.transport_links l where l.establishment_id = v_est and l.student_id = any (p_students) and (p_renew or l.expires_at < now());
  insert into public.transport_links (student_id, establishment_id, created_by)
  select t.student_id, v_est, auth.uid() from public.transport_students t where t.establishment_id = v_est and t.student_id = any (p_students)
  on conflict (student_id) do nothing;
  return (select coalesce(jsonb_object_agg(l.student_id, l.token), '{}'::jsonb) from public.transport_links l where l.establishment_id = v_est and l.student_id = any (p_students));
end;
$$;

create or replace function public.dir_transport_absence(p_student uuid, p_direction text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage');
begin
  perform public.est_require('student', p_student, v_est);
  perform public.tp_absence(p_student, public.tp_today(), p_direction, p_on, 'direction');
end;
$$;

create or replace function public.tp_absence(p_student uuid, p_day date, p_direction text, p_on boolean, p_source text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_trip uuid;
begin
  if p_on then
    insert into public.transport_absences (student_id, day, direction, source) values (p_student, p_day, p_direction, p_source) on conflict do nothing;
  else
    delete from public.transport_absences where student_id = p_student and day = p_day and direction = p_direction;
  end if;
  -- trajet déjà parti : le chauffeur voit le changement aussitôt
  update public.transport_trip_stops s set status = case when p_on then 'absent' else 'waiting' end
  from public.transport_trips t
  where t.id = s.trip_id and t.status = 'running' and t.day = p_day and t.direction = p_direction and p_direction = 'to' and s.student_id = p_student
    and s.status = case when p_on then 'waiting' else 'absent' end
  returning t.id into v_trip;
  if v_trip is not null then perform public.tp_eta(v_trip); end if;
end;
$$;

-- Où était ce véhicule ? Positions, trajets et événements d'une période (24 h au plus)
create or replace function public.dir_transport_history(p_vehicle uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.view');
begin
  if not exists (select 1 from public.transport_vehicles v where v.id = p_vehicle and v.establishment_id = v_est) then raise exception 'Véhicule introuvable' using errcode = 'P0001'; end if;
  if p_to - p_from > interval '25 hours' then raise exception 'Période trop longue' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    -- tableau compact : [secondes, lat, lng, km/h]
    'points', (select coalesce(jsonb_agg(jsonb_build_array(extract(epoch from x.at)::bigint, round(x.lat::numeric, 6), round(x.lng::numeric, 6), round((x.speed * 3.6)::numeric)) order by x.at), '[]'::jsonb)
      from public.transport_positions x where x.vehicle_id = p_vehicle and x.at between p_from and p_to),
    'trips', (select coalesce(jsonb_agg(public.tp_trip_json(t.id, false) order by t.started_at), '[]'::jsonb) from public.transport_trips t
      where t.vehicle_id = p_vehicle and t.started_at < p_to and coalesce(t.ended_at, now()) > p_from),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'note', e.note, 'at', e.at, 'lat', e.lat, 'lng', e.lng) order by e.at), '[]'::jsonb)
      from public.transport_events e where e.vehicle_id = p_vehicle and e.at between p_from and p_to));
end;
$$;

-- Trajet oublié par le chauffeur : la direction peut le terminer
create or replace function public.dir_transport_end_trip(p_trip uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_name text;
begin
  update public.transport_trips set status = 'done', ended_at = now() where id = p_trip and establishment_id = v_est and status = 'running' returning circuit_name into v_name;
  if v_name is null then raise exception 'Trajet introuvable' using errcode = 'P0001'; end if;
  perform public.est_log_add(v_est, 'transport.trip.end', v_name);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Chauffeur
-- ---------------------------------------------------------------------
create or replace function public.tp_driver_est()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid;
begin
  select m.establishment_id into v_est from public.establishment_members m left join public.teacher_accounts ta on ta.user_id = m.user_id
  where m.user_id = auth.uid() and m.role = 'driver' and coalesce(ta.status, 'active') = 'active' and public.est_status(m.establishment_id) in ('active', 'trial', 'grace');
  if v_est is null then raise exception 'Compte chauffeur inactif' using errcode = '42501'; end if;
  return v_est;
end;
$$;

create or replace function public.tp_own_trip(p_trip uuid)
returns public.transport_trips language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips;
begin
  perform public.tp_driver_est();
  select * into t from public.transport_trips where id = p_trip and driver_id = auth.uid() for update;
  if not found then raise exception 'Trajet introuvable' using errcode = 'P0001'; end if;
  return t;
end;
$$;

create or replace function public.driver_today()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.tp_driver_est(); v_day date := public.tp_today(); s public.transport_settings := public.tp_settings(v_est);
begin
  return jsonb_build_object('day', v_day, 'now', now(),
    'school', jsonb_build_object('name', (select e.name from public.establishments e where e.id = v_est), 'phone', (select e.phone from public.establishments e where e.id = v_est), 'lat', s.school_lat, 'lng', s.school_lng),
    'margin_min', s.margin_min,
    'active', (select public.tp_trip_json(t.id) from public.transport_trips t where t.driver_id = auth.uid() and t.status = 'running'),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('run_id', r.id, 'circuit', c.name, 'color', c.color, 'direction', r.direction, 'at', to_char(r.at, 'HH24:MI'),
        'vehicle', (select jsonb_build_object('id', v.id, 'name', v.name, 'plate', v.plate, 'seats', v.seats, 'device', v.device_key is not null) from public.transport_vehicles v where v.id = coalesce(o.vehicle_id, c.vehicle_id)),
        'replacement', o.circuit_id is not null, 'escort_name', c.escort_name, 'escort_phone', c.escort_phone,
        'duration', (c.plan -> r.direction ->> 'duration')::numeric, 'ready', c.plan is not null and c.plan_key = public.tp_circuit_key(c.id),
        'students', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'located', x.lat is not null,
            'absent', exists (select 1 from public.transport_absences a where a.student_id = p.id and a.day = v_day and a.direction = r.direction)) order by p.name), '[]'::jsonb)
          from public.transport_students x join public.profiles p on p.id = x.student_id where x.circuit_id = c.id and x.rides in ('both', r.direction)),
        'trip', (select jsonb_build_object('id', t.id, 'status', t.status, 'started_at', t.started_at, 'ended_at', t.ended_at) from public.transport_trips t where t.run_id = r.id and t.day = v_day)) order by r.at), '[]'::jsonb)
      from public.transport_circuits c join public.transport_runs r on r.circuit_id = c.id and extract(isodow from v_day)::smallint = any (r.weekdays)
      left join public.transport_overrides o on o.circuit_id = c.id and o.day = v_day
      where c.establishment_id = v_est and coalesce(o.driver_id, c.driver_id) = auth.uid()));
end;
$$;

-- Départ. Retour : p_absent = élèves qui ne sont pas montés à l'école.
create or replace function public.driver_start(p_run uuid, p_absent uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_est uuid := public.tp_driver_est(); v_day date := public.tp_today(); s public.transport_settings := public.tp_settings(v_est);
  r record; v public.transport_vehicles; v_plan jsonb; v_trip uuid; v_base timestamptz; v_planned timestamptz; v_dur real; v_dist real;
begin
  select r0.id, r0.direction, r0.at, c.id as circuit_id, c.name, c.plan, c.plan_key, coalesce(o.vehicle_id, c.vehicle_id) as vehicle_id into r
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
  insert into public.transport_trips (establishment_id, circuit_id, run_id, vehicle_id, driver_id, circuit_name, vehicle_name, driver_name, day, direction, planned_at, line, avg_speed, end_leg, end_lat, end_lng, end_planned)
  values (v_est, r.circuit_id, r.id, v.id, auth.uid(), r.name, v.name, (select p.name from public.profiles p where p.id = auth.uid()), v_day, r.direction, v_planned, v_plan -> 'line',
    greatest(4, least(17, coalesce(v_dist / nullif(v_dur, 0), 7))), coalesce((v_plan ->> 'end_leg')::real, 0), s.school_lat, s.school_lng,
    case r.direction when 'to' then v_planned - make_interval(mins => s.margin_min) end)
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

create or replace function public.driver_push(p_trip uuid, p_points jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips := public.tp_own_trip(p_trip);
begin
  if t.status = 'running' then perform public.tp_ingest(t.vehicle_id, p_points, 'phone'); end if;
  return public.tp_trip_json(p_trip, false);
end;
$$;

-- Montée, descente, absence ; « undo » annule une erreur de saisie. p_at (ms) : heure réelle, même envoyée plus tard.
create or replace function public.driver_mark(p_trip uuid, p_students uuid[], p_status text, p_at double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips := public.tp_own_trip(p_trip); v_at timestamptz := least(now(), greatest(t.started_at, coalesce(to_timestamp(p_at / 1000), now()))); v_cum real; v_status text; v_pace real;
begin
  if t.status <> 'running' then return public.tp_trip_json(p_trip, false); end if;
  if p_status not in ('boarded', 'dropped', 'absent', 'undo') or (p_status = 'dropped' and t.direction = 'to') then raise exception 'Action invalide' using errcode = 'P0001'; end if;
  v_status := case when p_status = 'undo' then case t.direction when 'to' then 'waiting' else 'boarded' end else p_status end;
  update public.transport_trip_stops s set status = v_status, arrived_at = case when p_status = 'undo' then null when p_status = 'absent' then s.arrived_at else coalesce(s.arrived_at, v_at) end,
    boarded_at = case when t.direction = 'from' then case when v_status = 'absent' then null else coalesce(s.boarded_at, v_at) end when v_status = 'boarded' then v_at end,
    dropped_at = case when v_status = 'dropped' then v_at end
  where s.trip_id = t.id and s.student_id = any (p_students);
  -- rythme réel du trajet, comparé au rythme prévu
  if p_status in ('boarded', 'dropped') then
    select min(s.cum_s) into v_cum from public.transport_trip_stops s where s.trip_id = t.id and s.student_id = any (p_students);
    if t.first_done_at is null then
      update public.transport_trips set first_done_at = v_at, first_done_s = v_cum where id = t.id;
    elsif v_cum - t.first_done_s > 180 then
      v_pace := extract(epoch from (v_at - t.first_done_at)) / (v_cum - t.first_done_s);
      update public.transport_trips set pace = greatest(0.7, least(2, v_pace)) where id = t.id;
    end if;
  end if;
  perform public.tp_eta(t.id);
  return public.tp_trip_json(p_trip, false);
end;
$$;

create or replace function public.driver_event(p_trip uuid, p_kind text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips := public.tp_own_trip(p_trip); v public.transport_vehicles;
begin
  if p_kind not in ('sos', 'breakdown', 'traffic', 'other') then raise exception 'Action invalide' using errcode = 'P0001'; end if;
  if (select count(*) from public.transport_events e where e.trip_id = t.id and e.kind = p_kind and e.at > now() - interval '1 minute') >= 3 then return; end if;
  select * into v from public.transport_vehicles where id = t.vehicle_id;
  perform public.tp_event(t, p_kind, p_note, v.last_lat, v.last_lng);
end;
$$;

-- Fin du trajet : le chauffeur confirme qu'aucun enfant ne reste dans le véhicule
create or replace function public.driver_finish(p_trip uuid, p_empty boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips := public.tp_own_trip(p_trip); v_n int;
begin
  if t.status <> 'running' then return; end if;
  if p_empty is not true then raise exception 'Confirmez que le véhicule est vide' using errcode = 'P0001'; end if;
  select count(*) into v_n from public.transport_trip_stops s where s.trip_id = t.id and s.status = case t.direction when 'to' then 'waiting' else 'boarded' end;
  if v_n > 0 then raise exception '%', format(case t.direction when 'to' then '%s élève(s) sans réponse : indiquez « monté » ou « absent »' else '%s élève(s) encore à déposer' end, v_n) using errcode = 'P0001'; end if;
  if t.direction = 'to' then update public.transport_trip_stops set status = 'dropped', dropped_at = now() where trip_id = t.id and status = 'boarded'; end if;
  update public.transport_trips set status = 'done', ended_at = now(), end_eta = null where id = t.id;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Boîtier GPS du véhicule (appelé par /api/gps, avec la clé secrète du véhicule)
-- ---------------------------------------------------------------------
create or replace function public.transport_device_push(p_key text, p_points jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if length(coalesce(p_key, '')) <> 32 then return false; end if;
  select v.id into v_id from public.transport_vehicles v where v.device_key = p_key and v.archived_at is null and public.est_status(v.establishment_id) in ('active', 'trial', 'grace');
  if v_id is null then return false; end if;
  perform public.tp_ingest(v_id, p_points, 'device');
  return true;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Parents (lien secret, sans compte) et élève connecté
-- ---------------------------------------------------------------------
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
      'arrived_at', st.arrived_at, 'boarded_at', st.boarded_at, 'dropped_at', st.dropped_at, 'stop_planned', st.planned_at,
      'eta', case when t.status <> 'running' then null when st.status = 'waiting' or (t.direction = 'from' and st.status = 'boarded') then st.eta when st.status = 'boarded' then t.end_eta end,
      'stops_before', case when t.status = 'running' and (st.status = 'waiting' or (t.direction = 'from' and st.status = 'boarded')) then
        (select count(distinct y.pos) from public.transport_trip_stops y where y.trip_id = t.id and y.pos < st.pos and y.status = case t.direction when 'to' then 'waiting' else 'boarded' end) end,
      'vehicle', t.vehicle_name, 'plate', v.plate, 'color', v.color, 'driver', t.driver_name,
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

create or replace function public.tp_link_student(p_token text)
returns uuid language sql stable security definer set search_path = '' as $$
  select l.student_id from public.transport_links l where l.token = p_token and length(p_token) = 64 and l.expires_at > now();
$$;

create or replace function public.transport_track(p_token text, p_open boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_student uuid := public.tp_link_student(p_token);
begin
  if v_student is null then return jsonb_build_object('error', 'invalid'); end if;
  if p_open then update public.transport_links set views = views + 1, last_viewed_at = now() where token = p_token; end if;
  return coalesce(public.tp_child_json(v_student), jsonb_build_object('error', 'invalid'));
end;
$$;

create or replace function public.transport_parent_absent(p_token text, p_day date, p_direction text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_student uuid := public.tp_link_student(p_token);
begin
  if v_student is null then raise exception 'Lien invalide' using errcode = 'P0001'; end if;
  if p_direction not in ('to', 'from') or p_day is null or p_day not between public.tp_today() and public.tp_today() + 1 then raise exception 'Date invalide' using errcode = 'P0001'; end if;
  perform public.tp_absence(v_student, p_day, p_direction, p_on is true, 'parent');
end;
$$;

-- Le parent place sa maison sur la carte ; la direction valide avant que l'itinéraire change
create or replace function public.transport_parent_locate(p_token text, p_lat double precision, p_lng double precision, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_student uuid := public.tp_link_student(p_token); v_est uuid;
begin
  if v_student is null then raise exception 'Lien invalide' using errcode = 'P0001'; end if;
  select establishment_id into v_est from public.transport_students where student_id = v_student;
  if not (public.tp_settings(v_est)).parent_locate then raise exception 'Contactez l''établissement pour changer l''adresse' using errcode = 'P0001'; end if;
  perform public.tp_check_point(p_lat, p_lng);
  update public.transport_students set pending_lat = p_lat, pending_lng = p_lng, pending_note = public.tp_text(p_note, 200), pending_at = now() where student_id = v_student;
end;
$$;

create or replace function public.my_transport()
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.tp_child_json(auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 8. Droits d'exécution
-- ---------------------------------------------------------------------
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
    if f.name in ('transport_track', 'transport_parent_absent', 'transport_parent_locate') then execute format('grant execute on function %s to anon', f.sig); end if;
    if f.name = 'transport_device_push' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
  end loop;
end $$;

insert into public.applied_migrations (name) values ('20261231100000_transport_scolaire') on conflict do nothing;
notify pgrst, 'reload schema';
