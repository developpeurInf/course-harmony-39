import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { db } from "@/views/admin/adminShared";
import { buildPlan } from "./plan";
import type { Circuit, TransportData } from "./types";

/**
 * Itinéraires toujours à jour : dès que le groupe d'un circuit change (élève ajouté, retiré ou maison déplacée),
 * il est recalculé tout seul, quel que soit l'onglet ouvert, un circuit à la fois.
 */
export function usePlans(data: TransportData | null | undefined, manage: boolean, reload: () => Promise<void>, onDone: (c: Circuit, quiet: boolean) => void) {
  const [computing, setComputing] = useState<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const compute = useCallback(async (circuit: Circuit, quiet = false) => {
    if (!data || data.settings.school_lat === null || data.settings.school_lng === null) return;
    setComputing(circuit.id);
    try {
      const plan = await buildPlan(data.students.filter((s) => s.circuit_id === circuit.id), { lat: data.settings.school_lat, lng: data.settings.school_lng });
      const { error } = await db.rpc("dir_transport_save_plan", { p_circuit: circuit.id, p_plan: plan, p_key: circuit.key });
      if (error) toast.error(error.message); else done.current(circuit, quiet);
      await reload();
    } finally { setComputing(null); }
  }, [data, reload]);
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!manage || !data || data.settings.school_lat === null || computing) return;
    const todo = data.circuits.find((x) => (x.stale || !x.plan) && !tried.current.has(x.id + x.key) && data.students.some((s) => s.circuit_id === x.id && s.lat !== null));
    if (!todo) return;
    tried.current.add(todo.id + todo.key);
    void compute(todo, true);
  }, [data, manage, computing, compute]);
  return { computing, setComputing, compute };
}
