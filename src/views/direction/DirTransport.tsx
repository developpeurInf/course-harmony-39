import { useCallback, useEffect, useRef, useState } from "react";
import { Siren, X } from "lucide-react";
import { toast } from "sonner";
import { useAccess } from "@/contexts/AccessContext";
import { useSearchParams } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { db, PageTitle, useT } from "@/views/admin/adminShared";
import { ago, eventLabel } from "@/lib/transport/format";
import type { Live, TransportData } from "@/lib/transport/types";
import { usePlans } from "@/lib/transport/usePlans";
import { useNow, usePoll } from "@/lib/transport/usePoll";
import { Loadable, useRpc } from "./dirShared";
import { CircuitsTab } from "./transport/CircuitsTab";
import { DriversTab } from "./transport/DriversTab";
import { HistoryTab } from "./transport/HistoryTab";
import { LateTab } from "./transport/LateTab";
import { LiveTab } from "./transport/LiveTab";
import { SettingsTab } from "./transport/SettingsTab";
import { SimulateTab } from "./transport/SimulateTab";
import { StudentsTab } from "./transport/StudentsTab";
import { VehiclesTab } from "./transport/VehiclesTab";

export type TransportTab = "live" | "circuits" | "students" | "vehicles" | "drivers" | "escorts" | "simulate" | "late" | "history" | "settings";
export interface TabProps { data: TransportData; manage: boolean; reload: () => Promise<void>; go: (t: TransportTab, focus?: string) => void; plans: ReturnType<typeof usePlans>; focus?: string }

/** Transport scolaire : suivi en direct, circuits, élèves, véhicules, chauffeurs et historique */
export default function DirTransport() {
  const { L } = useT();
  const { dirCan } = useAccess();
  const manage = dirCan("dir.transport.manage");
  const params = useSearchParams();
  const first = params.get("tab") as TransportTab | null;
  const [tab, setTab] = useState<TransportTab>(first || "live");
  const [focus, setFocus] = useState<string>();
  const q = useRpc<TransportData>("dir_transport");
  const live = usePoll<Live>(() => db.rpc("dir_transport_live"), (d) => (d?.trips.some((t) => t.status === "running") ? 2500 : 5000), true, "transport-live");
  const now = useNow(live.data?.now);

  // une urgence s'entend, même sur un autre onglet de cette page
  const heard = useRef<Set<number> | null>(null);
  const events = live.data?.events;
  useEffect(() => {
    if (!events) return;
    const urgent = events.filter((e) => e.kind === "sos" || e.kind === "breakdown");
    const fresh = heard.current ? urgent.filter((e) => !heard.current!.has(e.id)) : [];
    heard.current = new Set(events.map((e) => e.id));
    if (fresh.length) toast.error(`${eventLabel(fresh[0].kind, L)} · ${fresh[0].circuit || ""}`, { duration: 15000 });
  }, [events, L]);
  const seen = async (id: number) => {
    const { error } = await db.rpc("dir_transport_seen", { p_event: id });
    if (error) toast.error(error.message);
    await live.reload();
  };
  const reload = useCallback(async () => { await q.reload(); }, [q.reload]);  // eslint-disable-line react-hooks/exhaustive-deps

  const plans = usePlans(q.data, manage, reload, (c, quiet) => toast.success(quiet && tab !== "circuits" ? L(`Itinéraire mis à jour : ${c.name}`, `تم تحديث خط السير: ${c.name}`, `Itinerary updated: ${c.name}`) : L("Itinéraire calculé", "تم حساب خط السير", "Itinerary computed")));

  const pending = q.data?.students.filter((s) => s.pending).length || 0;
  const tabs: [TransportTab, string, number?][] = [
    ["live", L("Suivi en direct", "التتبع المباشر", "Live tracking")], ["circuits", L("Circuits", "المسارات", "Routes")], ["students", L("Élèves", "التلاميذ", "Students"), pending],
    ["vehicles", L("Véhicules", "المركبات", "Vehicles")], ["drivers", L("Chauffeurs", "السائقون", "Drivers")], ["escorts", L("Accompagnateurs", "المرافقون", "Escorts")], ...(manage ? [["simulate", L("Simulation", "المحاكاة", "Simulation")] as [TransportTab, string]] : []), ["late", L("Ponctualité", "الانضباط", "Punctuality")], ["history", L("Historique", "السجل", "History")],
    ...(manage ? [["settings", L("Réglages", "الإعدادات", "Settings")] as [TransportTab, string]] : []),
  ];
  const props = q.data && { data: q.data, manage, reload, plans, focus, go: (t: TransportTab, id?: string) => { setFocus(id); setTab(t); } };
  return (
    <div>
      <PageTitle title={L("Transport scolaire", "النقل المدرسي", "School transport")} subtitle={L("Véhicules, chauffeurs, circuits et suivi en temps réel.", "المركبات والسائقون والمسارات والتتبع الآني.", "Vehicles, drivers, routes and real-time tracking.")} />
      {(events || []).map((e) => (
        <div key={e.id} role="alert" className={cn("mb-2 flex items-center gap-3 rounded-lg border px-3 py-2 text-sm", e.kind === "sos" || e.kind === "breakdown"
          ? "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200" : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200")}>
          <Siren className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1"><b>{eventLabel(e.kind, L)}</b> · {[e.circuit, e.driver, e.note].filter(Boolean).join(" · ")} <span className="opacity-70">{ago(e.at, now, L)}</span></span>
          {manage && <Button size="sm" variant="ghost" className="h-7 gap-1 px-2" onClick={() => void seen(e.id)}><X className="h-3.5 w-3.5" />{L("Vu", "تم", "Seen")}</Button>}
        </div>
      ))}
      <div className="mb-4 flex gap-1 overflow-x-auto border-b" role="tablist">
        {tabs.map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("-mb-px flex h-10 flex-shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-medium", tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {label}{n ? <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">{n}</span> : null}
          </button>))}
      </div>
      <Loadable q={q} className="h-96">
        {props && (tab === "live" ? <LiveTab {...props} live={live} now={now} />
          : tab === "circuits" ? <CircuitsTab {...props} /> : tab === "students" ? <StudentsTab {...props} /> : tab === "vehicles" ? <VehiclesTab {...props} now={now} />
          : tab === "drivers" ? <DriversTab key="d" {...props} /> : tab === "escorts" ? <DriversTab key="e" escort {...props} /> : tab === "simulate" ? <SimulateTab {...props} /> : tab === "late" ? <LateTab {...props} /> : tab === "history" ? <HistoryTab {...props} /> : <SettingsTab key={JSON.stringify(props.data.settings)} {...props} />)}
      </Loadable>
    </div>
  );
}
