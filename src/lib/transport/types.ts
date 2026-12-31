/** Transport scolaire : formes renvoyées par les fonctions dir_transport*, driver_* et transport_track. */
export type Direction = "to" | "from";
export type LatLng = { lat: number; lng: number };

export interface Settings { school_lat: number | null; school_lng: number | null; near_min: number; margin_min: number; speed_limit: number; parent_tracking: boolean; parent_locate: boolean; wait_min: number; late_alert: number }
export interface VehiclePos { id: string; name: string; plate: string | null; color: string; lat: number | null; lng: number | null; speed: number | null; heading: number | null; at: string | null; source: "phone" | "device" | null }
export interface Vehicle extends VehiclePos { brand: string | null; seats: number; insurance_until: string | null; inspection_until: string | null; note: string | null; device: boolean; device_key: string | null }
export interface Driver { id: string; name: string; username: string; phone: string | null; status: string; last_sign_in_at: string | null; licence_no: string | null; licence_until: string | null; note: string | null }
export interface Run { id?: string; direction: Direction; at: string; weekdays: number[] }
export interface PlanStop extends LatLng { ids: string[]; cum: number }
export interface DirectionPlan { stops: PlanStop[]; line: [number, number][]; duration: number; distance: number; end_leg: number; approx: boolean }
export interface Plan { to: DirectionPlan | null; from: DirectionPlan | null }
export interface Circuit {
  id: string; name: string; color: string; vehicle_id: string | null; driver_id: string | null; escort_id: string | null; escort_name: string | null; escort_phone: string | null;
  plan: Plan | null; plan_at: string | null; key: string; stale: boolean; runs: Run[]; override: { driver_id: string | null; vehicle_id: string | null; escort_id: string | null } | null;
}
export interface TStudent {
  id: string; name: string; class: string | null; on: boolean; circuit_id: string | null; rides: "both" | Direction | null; lat: number | null; lng: number | null;
  address: string | null; note: string | null; parent_name: string | null; parent_phone: string | null;
  pending: (LatLng & { note: string | null; at: string }) | null; link_views: number | null; link_viewed_at: string | null; absent: Direction[];
}
export interface TransportData { today: string; settings: Settings; vehicles: Vehicle[]; drivers: Driver[]; escorts: Driver[]; staff_absences: { user_id: string; day: string; note: string | null }[]; circuits: Circuit[]; students: TStudent[] }

export type StopStatus = "waiting" | "boarded" | "dropped" | "absent";
export interface TripStop extends LatLng {
  student_id: string; name: string; class: string | null; pos: number; planned_at: string; eta: string | null; status: StopStatus;
  arrived_at: string | null; boarded_at: string | null; dropped_at: string | null; late_at: string | null; late_s: number | null; notified: boolean; address: string | null; note: string | null; parent_name: string | null; parent_phone: string | null;
}
export interface Trip {
  id: string; circuit_id: string | null; run_id: string | null; vehicle_id: string | null; driver_id: string | null; circuit: string; vehicle: string; driver: string; driver_phone: string | null; escort?: string | null; escort_phone?: string | null; bus?: (LatLng & { heading: number | null; at: string }) | null;
  day: string; direction: Direction; status: "running" | "done"; planned_at: string; started_at: string; ended_at: string | null; end_eta: string | null; end_planned: string | null;
  distance_m: number; max_speed: number; push?: boolean; line: [number, number][] | null; stops: TripStop[];
}
export type EventKind = "sos" | "breakdown" | "traffic" | "other" | "speed" | "late";
export interface TEvent { id: number; kind: EventKind; note: string | null; lat: number | null; lng: number | null; at: string; circuit?: string | null; vehicle_id?: string; driver?: string | null }
export interface Live { now: string; vehicles: VehiclePos[]; trips: Trip[]; events: TEvent[] }

export interface DriverRun {
  run_id: string; as: "driver" | "escort"; driver: { name: string; phone: string | null } | null; circuit: string; color: string; direction: Direction; at: string; replacement: boolean; ready: boolean; duration: number | null; escort_name: string | null; escort_phone: string | null;
  vehicle: { id: string; name: string; plate: string | null; seats: number; device: boolean } | null;
  students: { id: string; name: string; located: boolean; absent: boolean }[];
  trip: { id: string; status: "running" | "done"; started_at: string; ended_at: string | null } | null;
}
export interface DriverDay { day: string; now: string; school: { name: string; phone: string | null; lat: number | null; lng: number | null }; margin_min: number; wait_min: number; active: Trip | null; runs: DriverRun[] }

export interface ChildTransport {
  error?: "invalid" | "disabled"; now: string; day: string; child: string; near_min: number; can_locate: boolean; circuit: string | null;
  school: { name: string; phone: string | null; logo_url: string | null; color: string | null; lat: number | null; lng: number | null };
  home: LatLng | null; pending: LatLng | null; absent: { day: string; direction: Direction }[];
  runs: { run_id: string; day: string; direction: Direction; at: string; stop_at: string | null; done: boolean }[];
  notices?: { id: string; title: string; body: string; at: string }[];
  late: { count: number; last_day: string | null; max_s: number | null };
  trip: null | {
    id: string; direction: Direction; status: "running" | "done"; planned_at: string; started_at: string; child: StopStatus; arrived_at: string | null; boarded_at: string | null; dropped_at: string | null; late_at: string | null; late_s: number | null;
    stop_planned: string; eta: string | null; stops_before: number | null; vehicle: string; plate: string | null; color: string; driver: string; escort?: string | null;
    bus: (LatLng & { heading: number | null; speed: number | null; at: string }) | null; issue: "breakdown" | "traffic" | null;
  };
}

/** Semaine habituelle d'un chauffeur ou d'un accompagnateur */
export interface MyWeek {
  day: string; absences: { day: string; note: string | null }[];
  runs: { circuit: string; color: string; direction: Direction; at: string; weekdays: number[]; vehicle: string | null; plate: string | null; duration: number | null; students: number; with: string | null }[];
}
