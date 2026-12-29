import { useState } from "react";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { useSearchParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PageTitle, useT } from "@/views/admin/adminShared";
import type { Step } from "@/lib/timetable/check";
import { Loadable, useRpc } from "./dirShared";
import { PublishedTab, type PublishedData } from "./timetable/PublishedTab";
import { SetupTab } from "./timetable/SetupTab";
import { StudioTab } from "./timetable/StudioTab";
import { SubsTab } from "./timetable/SubsTab";
import { useTimetable } from "./timetable/useTimetable";

type Tab = "published" | "setup" | "studio" | "subs";

export default function DirTimetable() {
  const { L } = useT();
  const { dirCan } = useAccess();
  const params = useSearchParams();
  const manage = dirCan("dir.timetable.manage");
  const q = useRpc<PublishedData>("dir_timetable");
  const tt = useTimetable(manage);
  const [tab, setTab] = useState<Tab>("published");
  const [step, setStep] = useState<Step | "rules">("hours");
  const tabs: [Tab, string][] = [
    ["published", L("Emploi publié", "المنشور", "Published")], ["setup", L("Préparer", "الإعداد", "Set up")],
    ["studio", L("Générer et modifier", "الإنشاء والتعديل", "Generate and edit")], ["subs", L("Remplacements", "التعويضات", "Substitutions")],
  ];
  return (
    <div>
      <PageTitle title={L("Emploi du temps", "استعمال الزمن", "Timetable")} subtitle={L("Préparez, générez puis publiez. Seul l'emploi publié est visible par les professeurs et les élèves.", "أعدّ، أنشئ ثم انشر. لا يرى الأساتذة والتلاميذ إلا المنشور.", "Set up, generate, then publish. Teachers and students only see the published timetable.")}
        actions={manage && tab === "setup" && tt.cfg ? (
          <span role="status" className={cn("flex items-center gap-1.5 text-sm", tt.state === "error" ? "text-destructive" : "text-muted-foreground")}>
            {tt.state === "saved" ? <Check className="h-4 w-4" /> : tt.state === "saving" ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertTriangle className="h-4 w-4" />}
            {tt.state === "saved" ? L("Enregistré", "محفوظ", "Saved") : tt.state === "saving" ? L("Enregistrement…", "جار الحفظ…", "Saving…") : tt.saveError}
            {tt.state === "error" && <><Button size="sm" variant="outline" onClick={() => void tt.retry()}>{L("Réessayer", "إعادة المحاولة", "Try again")}</Button><Button size="sm" variant="ghost" onClick={() => void tt.discard()}>{L("Recharger", "إعادة التحميل", "Reload")}</Button></>}
          </span>) : undefined} />
      {manage && (
        <div className="mb-4 flex gap-1 overflow-x-auto border-b" role="tablist">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={cn("-mb-px h-10 flex-shrink-0 border-b-2 px-3 text-sm font-medium", tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>))}
        </div>
      )}
      <Loadable q={q}>
        {q.data && tab === "published" && <PublishedTab data={q.data} reload={() => void q.reload()} cfg={tt.cfg} manage={manage} firstClass={params.get("class")} />}
        {/* gardé en mémoire : changer d'onglet n'arrête pas le calcul et n'efface pas les modifications */}
        {q.data && manage && tt.cfg && <div hidden={tab !== "studio"}><StudioTab data={tt} cfg={tt.cfg} published={q.data.slots} goTo={(s) => { setStep(s); setTab("setup"); }} onPublished={() => { void q.reload(); setTab("published"); }} /></div>}
        {q.data && manage && tab !== "published" && (
          <Loadable q={{ data: tt.cfg, error: tt.error, reload: () => void tt.reload() }}>
            {tt.cfg && tab === "setup" && <SetupTab data={tt} cfg={tt.cfg} step={step} setStep={setStep} />}
            {tt.cfg && tab === "subs" && <SubsTab slots={q.data.slots} teachers={tt.teachers} cfg={tt.cfg} />}
          </Loadable>
        )}
      </Loadable>
    </div>
  );
}
