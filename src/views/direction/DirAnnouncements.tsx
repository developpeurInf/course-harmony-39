import { useState } from "react";
import { Megaphone, Send } from "lucide-react";
import { toast } from "sonner";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { Field, Loadable, Panel, selectCls, TextField, useRpc } from "./dirShared";
import type { DirClasses } from "./DirClasses";

export default function DirAnnouncements() {
  const { L, lang } = useT();
  const { dirCan } = useAccess();
  const q = useRpc<any[]>("dir_announcements");
  const classes = useRpc<DirClasses>("dir_classes", {}, dirCan("dir.classes.view"));
  const [f, setF] = useState({ title: "", body: "", audience: "all" });
  const [busy, setBusy] = useState(false);
  const audience = (a: string, cls?: string | null) => (a === "teachers" ? L("Professeurs", "الأساتذة", "Teachers") : a === "students" ? L("Élèves", "التلاميذ", "Students") : a === "class" ? cls || L("Une classe", "قسم", "A class") : L("Tous", "الجميع", "Everyone"));
  const send = async () => {
    setBusy(true);
    const cls = f.audience.startsWith("c:") ? f.audience.slice(2) : null;
    const { data, error } = await db.rpc("dir_announce", { p_title: f.title, p_body: f.body, p_audience: cls ? "class" : f.audience, p_class: cls });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L(`Annonce envoyée à ${data} personne(s)`, `تم إرسال الإعلان إلى ${data} شخص`, `Announcement sent to ${data} person(s)`));
    setF({ ...f, title: "", body: "" });
    void q.reload();
  };
  return (
    <div>
      <PageTitle title={L("Annonces", "الإعلانات", "Announcements")} subtitle={L("Chaque destinataire la reçoit dans ses notifications.", "يتوصل بها كل مستلم في إشعاراته.", "Each recipient gets it in their notifications.")} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={L("Nouvelle annonce", "إعلان جديد", "New announcement")}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <Field id="an-to" label={L("Destinataires", "المستلمون", "Recipients")}>
              <select id="an-to" className={selectCls} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
                <option value="all">{L("Tous (professeurs et élèves)", "الجميع (أساتذة وتلاميذ)", "Everyone (teachers and students)")}</option><option value="teachers">{L("Professeurs", "الأساتذة", "Teachers")}</option><option value="students">{L("Élèves", "التلاميذ", "Students")}</option>
                {classes.data && <optgroup label={L("Une classe (élèves et professeurs)", "قسم (تلاميذ وأساتذة)", "One class (students and teachers)")}>{classes.data.classes.filter((c) => !c.archived).map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>}
              </select>
            </Field>
            <TextField id="an-title" label={L("Titre", "العنوان", "Title")} value={f.title} onChange={(v) => setF({ ...f, title: v })} maxLength={160} dir="auto" required />
            <Field id="an-body" label={L("Message", "الرسالة", "Message")}><Textarea id="an-body" dir="auto" rows={6} maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
            <Button type="submit" disabled={busy || !f.title.trim()} className="gap-1.5"><Send className="h-4 w-4" />{L("Envoyer", "إرسال", "Send")}</Button>
          </form>
        </Panel>
        <Panel title={L("Annonces envoyées", "الإعلانات المرسلة", "Sent announcements")}>
          <Loadable q={q}>
            {q.data?.length ? <ul className="max-h-[520px] divide-y overflow-auto">{q.data.map((a) => (
              <li key={a.id} className="py-3 text-sm"><p dir="auto" className="font-semibold">{a.title}</p>{a.body && <p dir="auto" className="whitespace-pre-line text-muted-foreground">{a.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{fmtDate(a.created_at, lang)} · {audience(a.audience, a.class)} · {L(`${a.recipients} destinataire(s)`, `${a.recipients} مستلم`, `${a.recipients} recipient(s)`)}{a.by ? ` · ${a.by}` : ""}</p></li>
            ))}</ul> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><Megaphone className="h-4 w-4" />{L("Aucune annonce envoyée.", "لا إعلانات مرسلة.", "No announcement sent.")}</p>}
          </Loadable>
        </Panel>
      </div>
    </div>
  );
}
