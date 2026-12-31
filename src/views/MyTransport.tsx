import { useCallback, useEffect, useState } from "react";
import { BusFront } from "lucide-react";
import { ChildTracker } from "@/components/transport/ChildTracker";
import type { ChildTransport } from "@/lib/transport/types";
import { trackEvery, useNow, usePoll } from "@/lib/transport/usePoll";
import { db, PageTitle, useT } from "./admin/adminShared";

/** Transport scolaire de l'élève connecté : même suivi que ses parents, en lecture seule */
export default function MyTransport() {
  const { L, rtl } = useT();
  const [loaded, setLoaded] = useState(false);
  const [fast, setFast] = useState(true);
  const q = usePoll<ChildTransport | null>(useCallback(async () => { const r = await db.rpc("my_transport"); setLoaded(true); return r; }, []), fast ? trackEvery : 45000);
  const d = q.data;
  const now = useNow(d?.now);
  useEffect(() => { if (loaded) setFast(d?.trip?.status === "running"); }, [d, loaded]);
  return (
    <div dir={rtl ? "rtl" : "ltr"} className="mx-auto max-w-2xl">
      <PageTitle title={L("Transport scolaire", "النقل المدرسي", "School transport")} subtitle={d?.circuit || undefined} />
      {!loaded ? <div className="h-64 animate-pulse rounded-lg bg-muted/40" /> : d && !d.error ? <ChildTracker data={d} now={now} />
        : <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground"><BusFront className="mx-auto mb-2 h-8 w-8 opacity-50" />{q.error || L("Vous n'êtes pas inscrit au transport scolaire.", "لست مسجلا في النقل المدرسي.", "You are not registered for school transport.")}</div>}
    </div>
  );
}
