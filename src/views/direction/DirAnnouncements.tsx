import { useState } from "react";
import { Megaphone, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { flushPush } from "@/lib/transport/push";
import { cn } from "@/lib/utils";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { Field, Loadable, Panel, selectCls, TextField, useRpc } from "./dirShared";

type Group = "teachers" | "students" | "drivers" | "escorts" | "parents";
type Mode = "groups" | "class" | "circuit";
type Targets = Record<Group, number> & { classes: { id: string; name: string }[]; circuits: { id: string; name: string }[] };
interface Sent { id: string; title: string; body: string; audience: string; class: string | null; circuit: string | null; recipients: number; by: string | null; created_at: string }

export default function DirAnnouncements() {
  const { L, lang } = useT();
  const q = useRpc<Sent[]>("dir_announcements");
  const t = useRpc<Targets>("dir_announce_targets");
  const [f, setF] = useState({ title: "", body: "" });
  const [mode, setMode] = useState<Mode>("groups");
  const [groups, setGroups] = useState<Group[]>([]);
  const [one, setOne] = useState("");
  const [busy, setBusy] = useState(false);
  const label: Record<Group, string> = {
    teachers: L("Professeurs", "الأساتذة", "Teachers"), students: L("Élèves", "التلاميذ", "Students"), drivers: L("Chauffeurs", "السائقون", "Drivers"),
    escorts: L("Accompagnateurs", "المرافقون", "Escorts"), parents: L("Parents du transport", "آباء النقل المدرسي", "Transport parents"),
  };
  const audience = (a: Sent) => a.audience === "class" ? a.class || L("Une classe", "قسم", "A class") : a.audience === "circuit" ? `${L("Circuit", "المسار", "Route")} ${a.circuit || ""}` : a.audience === "all" ? L("Tous", "الجميع", "Everyone") : a.audience.split(",").map((g) => label[g as Group] || g).join(", ");
  const list = mode === "class" ? t.data?.classes : mode === "circuit" ? t.data?.circuits : undefined;
  const people = groups.reduce((n, g) => n + (t.data?.[g] || 0), 0);
  const ready = !!f.title.trim() && (mode === "groups" ? groups.length > 0 : !!one);
  const all: Group[] = ["teachers", "students", "drivers", "escorts", "parents"];
  const modes = ([["groups", L("Par rôle", "حسب الدور", "By role")], ["class", L("Une classe", "قسم", "A class")], ["circuit", L("Un circuit de transport", "مسار نقل", "A transport route")]] as [Mode, string][]).filter(([m]) => m === "groups" || (m === "class" ? t.data?.classes.length : t.data?.circuits.length));

  const send = async () => {
    setBusy(true);
    const { data, error } = await db.rpc("dir_announce", { p_title: f.title, p_body: f.body, p_audience: mode === "groups" ? groups.join(",") : mode, p_class: mode === "class" ? one : null, p_circuit: mode === "circuit" ? one : null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (mode === "circuit" || groups.includes("parents")) flushPush();
    toast.success(L(`Annonce envoyée à ${data} personne(s)`, `تم إرسال الإعلان إلى ${data} شخص`, `Announcement sent to ${data} person(s)`));
    setF({ title: "", body: "" });
    void q.reload();
  };
  return (
    <div>
      <PageTitle title={L("Annonces", "الإعلانات", "Announcements")} subtitle={L("Chaque destinataire la reçoit dans son espace.", "يتوصل بها كل مستلم في فضائه.", "Each recipient gets it in their space.")} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="self-start" title={L("Nouvelle annonce", "إعلان جديد", "New announcement")}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) void send(); }}>
            <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">{L("Destinataires", "المستلمون", "Recipients")}</legend>
              {modes.length > 1 && <div className="flex flex-wrap gap-1 rounded-md border p-0.5">{modes.map(([m, l]) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setOne(""); }} className={cn("h-8 flex-1 whitespace-nowrap rounded px-3 text-sm font-medium", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{l}</button>)}</div>}
              {mode === "groups" ? (
                <Loadable q={t} className="h-24"><div className="grid gap-2 sm:grid-cols-2">{all.map((g) => { const n = t.data?.[g] || 0, on = groups.includes(g); return (
                  <label key={g} className={cn("flex items-center gap-3 rounded-md border px-3 py-2.5 text-sm", on && "border-primary bg-accent", !n && "opacity-50")}><input type="checkbox" className="h-4 w-4" disabled={!n} checked={on} onChange={() => setGroups(on ? groups.filter((x) => x !== g) : [...groups, g])} /><span className="flex-1 font-medium">{label[g]}</span><span className="tabular-nums text-muted-foreground">{n}</span></label>); })}</div></Loadable>
              ) : <>
                <select className={selectCls} required value={one} onChange={(e) => setOne(e.target.value)} aria-label={modes.find(([m]) => m === mode)?.[1]}><option value="">{L("Choisir…", "اختر…", "Choose…")}</option>{(list || []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <p className="text-xs text-muted-foreground">{mode === "class" ? L("Ses élèves et ses professeurs.", "تلاميذه وأساتذته.", "Its students and teachers.") : L("Ses élèves, leurs parents, le chauffeur et l'accompagnateur.", "تلاميذه وآباؤهم والسائق والمرافق.", "Its students, their parents, the driver and the escort.")}</p></>}
              {groups.includes("parents") && mode === "groups" && <p className="text-xs text-muted-foreground">{L("Les parents la voient sur leur page de suivi pendant 7 jours, et en notification s'ils les ont activées.", "يراها الآباء في صفحة التتبع لمدة 7 أيام، وكإشعار إذا فعلوا الإشعارات.", "Parents see it on their tracking page for 7 days, and as a notification if turned on.")}</p>}
            </fieldset>
            <TextField id="an-title" label={L("Titre", "العنوان", "Title")} value={f.title} onChange={(v) => setF({ ...f, title: v })} maxLength={160} dir="auto" required />
            <Field id="an-body" label={L("Message", "الرسالة", "Message")}><Textarea id="an-body" dir="auto" rows={6} maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
            <Button type="submit" disabled={busy || !ready} className="gap-1.5"><Send className="h-4 w-4" />{mode === "groups" && people > 0 ? L(`Envoyer à ${people} personne(s)`, `إرسال إلى ${people} شخص`, `Send to ${people} person(s)`) : L("Envoyer", "إرسال", "Send")}</Button>
          </form>
        </Panel>
        <Panel title={L("Annonces envoyées", "الإعلانات المرسلة", "Sent announcements")}>
          <Loadable q={q}>
            {q.data?.length ? <ul className="max-h-[520px] divide-y overflow-auto">{q.data.map((a) => (
              <li key={a.id} className="py-3 text-sm"><p dir="auto" className="font-semibold">{a.title}</p>{a.body && <p dir="auto" className="whitespace-pre-line text-muted-foreground">{a.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{fmtDate(a.created_at, lang)} · {audience(a)} · {L(`${a.recipients} destinataire(s)`, `${a.recipients} مستلم`, `${a.recipients} recipient(s)`)}{a.by ? ` · ${a.by}` : ""}</p></li>
            ))}</ul> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><Megaphone className="h-4 w-4" />{L("Aucune annonce envoyée.", "لا إعلانات مرسلة.", "No announcement sent.")}</p>}
          </Loadable>
        </Panel>
      </div>
    </div>
  );
}
