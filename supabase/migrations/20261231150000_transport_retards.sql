-- =====================================================================
-- Transport scolaire : retards des élèves et notifications des parents
-- ---------------------------------------------------------------------
--   * le chauffeur indique « monté », « en retard » ou « absent » ; l'attente est mesurée ;
--   * au retour, « en retard » signifie que personne n'accueille l'enfant ;
--   * les parents abonnés reçoivent une notification même quand leur page est fermée ;
--   * au bout de plusieurs retards en 30 jours, la direction est prévenue ;
--   * la direction peut effacer un trajet du jour (essai) pour le refaire.
-- Les messages attendent dans transport_outbox ; la fonction serveur « transport-push » les envoie.
-- Migration idempotente : peut être relancée sans risque.
-- =====================================================================

alter table public.transport_settings add column if not exists wait_min int not null default 3 check (wait_min between 1 and 15);     -- attente devant une maison
alter table public.transport_settings add column if not exists late_alert int not null default 3 check (late_alert between 1 and 20); -- retards en 30 jours avant de prévenir la direction
alter table public.transport_trip_stops add column if not exists late_at timestamptz;  -- le chauffeur a indiqué que l'élève se fait attendre
alter table public.transport_trip_stops add column if not exists late_s int;           -- attente mesurée, en secondes
alter table public.transport_trips add column if not exists announced_at timestamptz;  -- départ annoncé aux parents
create index if not exists transport_trip_stops_late_idx on public.transport_trip_stops (student_id) where late_at is not null;

-- Téléphones des parents abonnés ; un lien renouvelé ou supprimé les désabonne
create table if not exists public.transport_push_subs (
  endpoint text not null, student_id uuid not null references auth.users(id) on delete cascade,
  token text not null references public.transport_links(token) on delete cascade,
  p256dh text not null, auth text not null, lang text not null default 'fr' check (lang in ('fr', 'ar', 'en')),
  created_at timestamptz not null default now(),
  primary key (endpoint, student_id)
);
create index if not exists transport_push_subs_student_idx on public.transport_push_subs (student_id);
create index if not exists transport_push_subs_token_idx on public.transport_push_subs (token);

-- Un message de chaque sorte par élève et par trajet, jamais répété
create table if not exists public.transport_outbox (
  id bigserial primary key,
  trip_id uuid not null references public.transport_trips(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('start', 'near', 'here', 'late', 'boarded_late', 'left', 'school', 'home', 'issue')),
  data jsonb not null default '{}'::jsonb,
  at timestamptz not null default now(), claimed_at timestamptz,
  unique (trip_id, student_id, kind)
);
create index if not exists transport_outbox_wait_idx on public.transport_outbox (at) where claimed_at is null;

-- Clés d'envoi de cette application, créées par la fonction serveur au premier usage
create table if not exists public.transport_push_keys (id boolean primary key default true check (id), public_key text not null, private_key jsonb not null, created_at timestamptz not null default now());

do $$
declare t text;
begin
  foreach t in array array['push_subs', 'outbox', 'push_keys'] loop
    execute format('alter table public.transport_%I enable row level security', t);
    execute format('revoke all on public.transport_%I from public, anon, authenticated', t);
    execute format('grant all on public.transport_%I to service_role', t);
  end loop;
end $$;
revoke all on sequence public.transport_outbox_id_seq from public, anon, authenticated;
grant usage, select on sequence public.transport_outbox_id_seq to service_role;

-- ---------------------------------------------------------------------
-- Outils internes
-- ---------------------------------------------------------------------
-- Retards d'un élève sur 30 jours
create or replace function public.tp_late_count(p_student uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.transport_trip_stops s join public.transport_trips t on t.id = s.trip_id
  where s.student_id = p_student and s.late_at is not null and t.direction = 'to' and t.day > public.tp_today() - 30;
$$;

-- Message pour les parents d'un élève. p_at : heure réelle ; un message reçu trop tard (zone sans réseau) n'est pas envoyé.
create or replace function public.tp_push(p_trip uuid, p_student uuid, p_kind text, p_data jsonb default '{}'::jsonb, p_at timestamptz default now())
returns void language sql security definer set search_path = '' as $$
  insert into public.transport_outbox (trip_id, student_id, kind, data)
  select p_trip, p_student, p_kind, p_data
  where p_at > now() - interval '5 minutes' and exists (select 1 from public.transport_push_subs s where s.student_id = p_student)
    -- « il part » ou « il arrive » n'a plus de sens une fois le véhicule devant la maison
    and (p_kind not in ('start', 'near') or not exists (select 1 from public.transport_outbox o where o.trip_id = p_trip and o.student_id = p_student and o.kind in ('near', 'here', 'late')))
  on conflict (trip_id, student_id, kind) do nothing;
$$;

create or replace function public.tp_settings(p_est uuid)
returns public.transport_settings language plpgsql stable security definer set search_path = '' as $$
declare s public.transport_settings;
begin
  select * into s from public.transport_settings where establishment_id = p_est;
  if not found then
    s.establishment_id := p_est; s.near_min := 5; s.margin_min := 10; s.speed_limit := 80; s.parent_tracking := true; s.parent_locate := true; s.wait_min := 3; s.late_alert := 3;
  end if;
  return s;
end;
$$;

create or replace function public.tp_event(p_trip public.transport_trips, p_kind text, p_note text, p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.transport_events (establishment_id, trip_id, vehicle_id, kind, note, lat, lng)
  values (p_trip.establishment_id, p_trip.id, p_trip.vehicle_id, p_kind, public.tp_text(p_note, 300), p_lat, p_lng);
  if p_kind in ('breakdown', 'traffic') then
    perform public.tp_push(p_trip.id, s.student_id, 'issue', jsonb_build_object('issue', p_kind)) from public.transport_trip_stops s
    where s.trip_id = p_trip.id and s.status in ('waiting', 'boarded');
  end if;
  if p_kind in ('sos', 'breakdown') then
    perform public.tp_notify_direction(p_trip.establishment_id,
      case p_kind when 'sos' then 'URGENCE transport / حالة طارئة' else 'Panne de véhicule / عطب' end,
      concat_ws(' · ', p_trip.circuit_name, p_trip.vehicle_name, p_trip.driver_name, public.tp_text(p_note, 200)), 'error');
  end if;
end;
$$;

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
  -- parents : « il arrive » puis, une seule fois, l'annonce du départ à ceux qui ont encore le temps
  perform public.tp_push(t.id, x.student_id, 'near', jsonb_build_object('eta', x.eta), v_from) from public.transport_trip_stops x
  where x.trip_id = t.id and x.status = case t.direction when 'to' then 'waiting' else 'boarded' end and x.arrived_at is null and x.late_at is null
    and x.eta <= now() + make_interval(mins => (public.tp_settings(t.establishment_id)).near_min);
  if t.announced_at is null then
    perform public.tp_push(t.id, x.student_id, 'start', jsonb_build_object('eta', x.eta), v_from) from public.transport_trip_stops x
    where x.trip_id = t.id and x.status = case t.direction when 'to' then 'waiting' else 'boarded' end and x.eta is not null;
    update public.transport_trips set announced_at = now() where id = t.id;
  end if;
  if v_late >= 10 and not exists (select 1 from public.transport_events e where e.trip_id = t.id and e.kind = 'late') then
    perform public.tp_event(t, 'late', v_late || ' min', v.last_lat, v.last_lng);
  end if;
end;
$$;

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
      if found then
        perform public.tp_push(t.id, x.student_id, 'here', '{}'::jsonb, p.at) from public.transport_trip_stops x where x.trip_id = t.id and x.arrived_at = p.at and x.status <> 'absent';
      end if;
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

create or replace function public.tp_trip_json(p_trip uuid, p_line boolean default true)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'circuit_id', t.circuit_id, 'run_id', t.run_id, 'vehicle_id', t.vehicle_id, 'driver_id', t.driver_id,
    'circuit', t.circuit_name, 'vehicle', t.vehicle_name, 'driver', t.driver_name, 'driver_phone', ta.phone, 'day', t.day, 'direction', t.direction, 'status', t.status,
    'planned_at', t.planned_at, 'started_at', t.started_at, 'ended_at', t.ended_at, 'end_eta', t.end_eta, 'end_planned', t.end_planned,
    'distance_m', t.distance_m, 'max_speed', t.max_speed, 'line', case when p_line then t.line end,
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

create or replace function public.dir_transport_save_settings(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); s public.transport_settings;
begin
  s := public.tp_settings(v_est);
  s := jsonb_populate_record(s, p - 'establishment_id');
  if s.school_lat is not null or s.school_lng is not null then perform public.tp_check_point(s.school_lat, s.school_lng); end if;
  insert into public.transport_settings (establishment_id, school_lat, school_lng, near_min, margin_min, speed_limit, parent_tracking, parent_locate, wait_min, late_alert)
  values (v_est, s.school_lat, s.school_lng, s.near_min, s.margin_min, s.speed_limit, s.parent_tracking, s.parent_locate, coalesce(s.wait_min, 3), coalesce(s.late_alert, 3))
  on conflict (establishment_id) do update set school_lat = excluded.school_lat, school_lng = excluded.school_lng, near_min = excluded.near_min, margin_min = excluded.margin_min,
    speed_limit = excluded.speed_limit, parent_tracking = excluded.parent_tracking, parent_locate = excluded.parent_locate, wait_min = excluded.wait_min, late_alert = excluded.late_alert, updated_at = now();
  perform public.est_log_add(v_est, 'transport.settings', null);
end;
$$;

create or replace function public.driver_today()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.tp_driver_est(); v_day date := public.tp_today(); s public.transport_settings := public.tp_settings(v_est);
begin
  return jsonb_build_object('day', v_day, 'now', now(),
    'school', jsonb_build_object('name', (select e.name from public.establishments e where e.id = v_est), 'phone', (select e.phone from public.establishments e where e.id = v_est), 'lat', s.school_lat, 'lng', s.school_lng),
    'margin_min', s.margin_min, 'wait_min', s.wait_min,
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

-- Montée, retard, descente, absence ; « undo » annule la dernière indication. p_at (ms) : heure réelle, même envoyée plus tard.
create or replace function public.driver_mark(p_trip uuid, p_students uuid[], p_status text, p_at double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.transport_trips := public.tp_own_trip(p_trip); v_at timestamptz := least(now(), greatest(t.started_at, coalesce(to_timestamp(p_at / 1000), now())));
  v_open text := case t.direction when 'to' then 'waiting' else 'boarded' end; v_done text := case t.direction when 'to' then 'boarded' else 'dropped' end;
  v_cum real; v_pace real; s record; v_n int; v_limit int;
begin
  if t.status <> 'running' then return public.tp_trip_json(p_trip, false); end if;
  if p_status not in ('boarded', 'dropped', 'absent', 'late', 'undo') or (p_status = 'dropped' and t.direction = 'to') then raise exception 'Action invalide' using errcode = 'P0001'; end if;
  if p_status = 'undo' then
    -- élève encore attendu : le retard est annulé ; sinon il redevient attendu et le retard signalé reste
    update public.transport_trip_stops x set status = v_open, late_at = case when x.status = v_open then null else x.late_at end, late_s = null,
      arrived_at = case when x.late_at is not null and x.status <> v_open then x.arrived_at end,
      boarded_at = case when t.direction = 'from' then coalesce(x.boarded_at, v_at) end, dropped_at = null
    where x.trip_id = t.id and x.student_id = any (p_students);
  elsif p_status = 'late' then
    for s in
      update public.transport_trip_stops x set late_at = v_at, arrived_at = coalesce(x.arrived_at, v_at)
      where x.trip_id = t.id and x.student_id = any (p_students) and x.status = v_open and x.late_at is null returning x.student_id
    loop
      perform public.tp_push(t.id, s.student_id, 'late', jsonb_build_object('at', v_at), v_at);
      if t.direction = 'to' then
        v_n := public.tp_late_count(s.student_id); v_limit := (public.tp_settings(t.establishment_id)).late_alert;
        if v_n % v_limit = 0 then
          perform public.tp_notify_direction(t.establishment_id, 'Retards répétés au transport / تأخر متكرر',
            format('%s : %s retards en 30 jours · %s', (select p.name from public.profiles p where p.id = s.student_id), v_n, t.circuit_name), 'warning');
        end if;
      end if;
    end loop;
  else
    update public.transport_trip_stops x set status = p_status, arrived_at = case when p_status = 'absent' then x.arrived_at else coalesce(x.arrived_at, v_at) end,
      boarded_at = case when t.direction = 'from' then case when p_status = 'absent' then null else coalesce(x.boarded_at, v_at) end when p_status = 'boarded' then v_at end,
      dropped_at = case when p_status = 'dropped' then v_at end,
      -- attente : depuis l'arrivée du véhicule, sans compter son avance sur l'heure prévue
      late_s = case when x.late_at is not null and p_status in (v_done, 'absent') then greatest(0, extract(epoch from v_at - least(x.late_at, greatest(x.arrived_at, x.planned_at))))::int end
    where x.trip_id = t.id and x.student_id = any (p_students);
    if p_status = v_done or p_status = 'absent' then
      for s in select x.* from public.transport_trip_stops x where x.trip_id = t.id and x.student_id = any (p_students) loop
        if p_status = 'dropped' then perform public.tp_push(t.id, s.student_id, 'home', jsonb_build_object('at', v_at), v_at);
        elsif t.direction = 'to' and p_status = 'absent' then
          -- absence déjà déclarée par le parent : rien à lui apprendre
          if not exists (select 1 from public.transport_absences a where a.student_id = s.student_id and a.day = t.day and a.direction = 'to') then
            perform public.tp_push(t.id, s.student_id, 'left', jsonb_build_object('at', v_at), v_at);
          end if;
        elsif t.direction = 'to' and s.late_at is not null then
          perform public.tp_push(t.id, s.student_id, 'boarded_late', jsonb_build_object('min', greatest(1, round(s.late_s / 60.0)), 'count', public.tp_late_count(s.student_id), 'planned', s.planned_at), v_at);
        end if;
      end loop;
    end if;
  end if;
  -- rythme réel du trajet, comparé au rythme prévu
  if p_status in ('boarded', 'dropped') then
    select min(x.cum_s) into v_cum from public.transport_trip_stops x where x.trip_id = t.id and x.student_id = any (p_students);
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

create or replace function public.driver_finish(p_trip uuid, p_empty boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.transport_trips := public.tp_own_trip(p_trip); v_n int;
begin
  if t.status <> 'running' then return; end if;
  if p_empty is not true then raise exception 'Confirmez que le véhicule est vide' using errcode = 'P0001'; end if;
  select count(*) into v_n from public.transport_trip_stops s where s.trip_id = t.id and s.status = case t.direction when 'to' then 'waiting' else 'boarded' end;
  if v_n > 0 then raise exception '%', format(case t.direction when 'to' then '%s élève(s) sans réponse : indiquez « monté » ou « absent »' else '%s élève(s) encore à déposer' end, v_n) using errcode = 'P0001'; end if;
  if t.direction = 'to' then
    perform public.tp_push(t.id, s.student_id, 'school', jsonb_build_object('at', now())) from public.transport_trip_stops s where s.trip_id = t.id and s.status = 'boarded';
    update public.transport_trip_stops set status = 'dropped', dropped_at = now() where trip_id = t.id and status = 'boarded';
  end if;
  update public.transport_trips set status = 'done', ended_at = now(), end_eta = null where id = t.id;
end;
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

-- ---------------------------------------------------------------------
-- Abonnement des parents (lien secret)
-- ---------------------------------------------------------------------
create or replace function public.transport_push_subscribe(p_token text, p_sub jsonb, p_lang text default 'fr')
returns void language plpgsql security definer set search_path = '' as $$
declare v_student uuid := public.tp_link_student(p_token); v_url text := p_sub ->> 'endpoint';
begin
  if v_student is null then raise exception 'Lien invalide' using errcode = 'P0001'; end if;
  -- seulement les services de notification des navigateurs : la fonction serveur n'appelle aucune autre adresse
  if v_url is null or length(v_url) > 1000 or v_url !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'
    or coalesce(p_sub -> 'keys' ->> 'p256dh', '') !~ '^[A-Za-z0-9_-]{86,88}=*$' or coalesce(p_sub -> 'keys' ->> 'auth', '') !~ '^[A-Za-z0-9_-]{22}=*$' then
    raise exception 'Abonnement invalide' using errcode = 'P0001';
  end if;
  insert into public.transport_push_subs (endpoint, student_id, token, p256dh, auth, lang)
  values (v_url, v_student, p_token, p_sub -> 'keys' ->> 'p256dh', p_sub -> 'keys' ->> 'auth', case when p_lang in ('fr', 'ar', 'en') then p_lang else 'fr' end)
  on conflict (endpoint, student_id) do update set token = excluded.token, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang;
  -- au plus 6 téléphones par élève : les plus anciens sont retirés
  delete from public.transport_push_subs s where s.student_id = v_student and s.endpoint in
    (select x.endpoint from public.transport_push_subs x where x.student_id = v_student and x.endpoint <> v_url order by x.created_at desc offset 5);
end;
$$;

create or replace function public.transport_push_unsubscribe(p_token text, p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.transport_push_subs where student_id = public.tp_link_student(p_token) and endpoint = p_endpoint;
$$;

-- Messages en attente ? (appelé par /api/gps : seulement oui ou non)
create or replace function public.transport_push_pending()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.transport_outbox where claimed_at is null and at > now() - interval '10 minutes');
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
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'data', k.data, 'trip', k.trip_id, 'direction', t.direction, 'child', split_part(p.name, ' ', 1), 'school', e.name,
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'lang', s.lang, 'token', s.token) order by k.id), '[]'::jsonb) into v
  from taken k join public.transport_trips t on t.id = k.trip_id join public.establishments e on e.id = t.establishment_id join public.profiles p on p.id = k.student_id
  join public.transport_push_subs s on s.student_id = k.student_id join public.transport_links l on l.token = s.token and l.expires_at > now()
  where (public.tp_settings(t.establishment_id)).parent_tracking;
  return v;
end;
$$;

-- ---------------------------------------------------------------------
-- Direction : ponctualité et trajet d'essai
-- ---------------------------------------------------------------------
create or replace function public.dir_transport_late()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.view');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.student_id, 'late', coalesce(z.late, 0), 'trips', coalesce(z.trips, 0), 'absent', coalesce(z.absent, 0), 'avg_s', z.avg_s, 'last_at', z.last_at,
      'notified', exists (select 1 from public.transport_push_subs k where k.student_id = x.student_id))), '[]'::jsonb)
    from public.transport_students x left join lateral (
      select count(*) filter (where s.late_at is not null) as late, count(*) as trips, avg(s.late_s)::int as avg_s, max(s.late_at) as last_at,
        -- absent sans avoir prévenu : le véhicule est venu pour rien
        count(*) filter (where s.status = 'absent' and not exists (select 1 from public.transport_absences a where a.student_id = s.student_id and a.day = t.day and a.direction = 'to')) as absent
      from public.transport_trip_stops s join public.transport_trips t on t.id = s.trip_id
      where s.student_id = x.student_id and t.establishment_id = v_est and t.direction = 'to' and t.day > public.tp_today() - 30) z on true
    where x.establishment_id = v_est);
end;
$$;

-- Trajet d'essai ou démarré par erreur : effacé, le chauffeur peut le refaire aujourd'hui
create or replace function public.dir_transport_reset_trip(p_trip uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_est uuid := public.dir_guard('dir.transport.manage'); v_name text;
begin
  delete from public.transport_trips where id = p_trip and establishment_id = v_est and day = public.tp_today() returning circuit_name into v_name;
  if v_name is null then raise exception 'Seul un trajet d''aujourd''hui peut être effacé' using errcode = 'P0001'; end if;
  perform public.est_log_add(v_est, 'transport.trip.reset', v_name);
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

insert into public.applied_migrations (name) values ('20261231150000_transport_retards') on conflict do nothing;
notify pgrst, 'reload schema';
