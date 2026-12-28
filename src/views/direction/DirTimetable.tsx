import { useState } from "react";
import { CalendarClock, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useSearchParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { DAYS, Timetable, type Slot } from "@/components/establishment/Timetable";
import { db, PageTitle, useT } from "@/views/admin/adminShared";
import { Empty, Field, FormDialog, Loadable, selectCls, TextField, useRpc } from "./dirShared";

interface Data { slots: Slot[]; classes: { id: string; name: string; rooms: { id: string; subject: string | null; teacher_id: string; teacher: string }[] }[] }
type Draft = { id: string | null; cls: string; room: string; weekday: number; start: string; end: string; place: string };

const plusHour = (t: string) => `${String(Math.min(23, Number(t.slice(0, 2)) + 1)).padStart(2, "0")}:${t.slice(3, 5)}`;

export default function DirTimetable() {
  const { L } = useT();
  const { dirCan } = useAccess();
  const params = useSearchParams();
  const q = useRpc<Data>("dir_timetable");
  const [view, setView] = useState(params.get("class") ? `c:${params.get("class")}` : "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const manage = dirCan("dir.timetable.manage");
  const classes = q.data?.classes || [];
  const teachers = [...new Map(classes.flatMap((c) => c.rooms).map((r) => [r.teacher_id, r.teacher])).entries()].sort((a, b) => (a[1] || "").localeCompare(b[1] || ""));
  // par défaut, la première classe : la vue générale est vite illisible
  const current = view || (classes[0] ? `c:${classes[0].id}` : "all");
  const [type, id] = [current.slice(0, 1), current.slice(2)];
  const slots = (q.data?.slots || []).filter((s) => (type === "c" ? s.class_id === id : type === "t" ? s.teacher_id === id : true));
  const rooms = classes.find((c) => c.id === draft?.cls)?.rooms || [];

  const add = (weekday: number, start: string) => {
    const cls = classes.find((c) => (type === "c" ? c.id === id : type === "t" ? c.rooms.some((r) => r.teacher_id === id) : c.rooms.length));
    const room = cls?.rooms.find((r) => type !== "t" || r.teacher_id === id);
    setError("");
    setDraft({ id: null, cls: cls?.id || "", room: room?.id || "", weekday, start, end: plusHour(start), place: "" });
  };
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    const { error: e } = await db.rpc("dir_save_slot", { p_id: draft.id, p_room: draft.room, p_weekday: draft.weekday, p_start: draft.start, p_end: draft.end, p_place: draft.place || null });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setDraft(null);
    void q.reload();
  };
  const remove = async () => {
    setBusy(true);
    const { error: e } = await db.rpc("dir_delete_slot", { p_id: draft!.id });
    setBusy(false);
    if (e) { toast.error(e.message); return; }
    setDraft(null);
    void q.reload();
  };

  return (
    <div>
      <PageTitle title={L("Emploi du temps", "استعمال الزمن", "Timetable")} subtitle={L("Visible par les professeurs et les élèves concernés. Les conflits sont refusés.", "يراه الأساتذة والتلاميذ المعنيون. يتم رفض التعارضات.", "Shown to the teachers and students concerned. Conflicts are refused.")}
        actions={<div className="flex gap-2 print:hidden">
          <Button variant="outline" className="gap-1.5" onClick={() => window.print()}><Printer className="h-4 w-4" />{L("Imprimer", "طباعة", "Print")}</Button>
          {manage && classes.some((c) => c.rooms.length) && <Button className="gap-1.5" onClick={() => add(1, "08:00")}><Plus className="h-4 w-4" />{L("Ajouter une séance", "إضافة حصة", "Add a lesson")}</Button>}
        </div>} />
      <Loadable q={q}>
        {classes.length === 0 ? <Empty icon={CalendarClock}>{L("Créez d'abord une classe et affectez-y un professeur.", "أنشئ أولا قسما وأسند إليه أستاذا.", "Create a class and assign a teacher first.")}</Empty> : <>
          <div className="mb-4 max-w-sm">
            <select value={current} onChange={(e) => setView(e.target.value)} className={selectCls} aria-label={L("Afficher", "عرض", "Show")}>
              <optgroup label={L("Classes", "الأقسام", "Classes")}>{classes.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>
              {teachers.length > 0 && <optgroup label={L("Professeurs", "الأساتذة", "Teachers")}>{teachers.map(([t, n]) => <option key={t} value={`t:${t}`}>{n}</option>)}</optgroup>}
              <option value="all">{L("Tout l'établissement", "المؤسسة كلها", "Whole school")}</option>
            </select>
          </div>
          <Timetable slots={slots} show={type === "c" ? "teacher" : "class"} onAdd={manage ? add : undefined}
            onSlot={manage ? (s) => { setError(""); setDraft({ id: s.id, cls: s.class_id, room: s.room_id, weekday: s.weekday, start: s.start, end: s.end, place: s.place || "" }); } : undefined} />
        </>}
      </Loadable>
      {draft && (
        <FormDialog open onClose={() => setDraft(null)} busy={busy} disabled={!draft.room} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")} title={draft.id ? L("Modifier la séance", "تعديل الحصة", "Edit lesson") : L("Nouvelle séance", "حصة جديدة", "New lesson")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tt-class" label={L("Classe", "القسم", "Class")}><select id="tt-class" className={selectCls} value={draft.cls} onChange={(e) => setDraft({ ...draft, cls: e.target.value, room: classes.find((c) => c.id === e.target.value)?.rooms[0]?.id || "" })}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field id="tt-room" label={L("Matière et professeur", "المادة والأستاذ", "Subject and teacher")} hint={!rooms.length && L("Aucun professeur affecté à cette classe.", "لا أستاذ مسند لهذا القسم.", "No teacher assigned to this class.")}><select id="tt-room" className={selectCls} value={draft.room} onChange={(e) => setDraft({ ...draft, room: e.target.value })}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.subject} ({r.teacher})</option>)}</select></Field>
            <Field id="tt-day" label={L("Jour", "اليوم", "Day")}><select id="tt-day" className={selectCls} value={draft.weekday} onChange={(e) => setDraft({ ...draft, weekday: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={i} value={i + 1}>{L(...d)}</option>)}</select></Field>
            <TextField id="tt-place" label={L("Salle", "القاعة", "Room")} value={draft.place} onChange={(v) => setDraft({ ...draft, place: v })} maxLength={60} />
            <TextField id="tt-start" type="time" step={300} label={L("Début", "البداية", "Start")} value={draft.start} onChange={(v) => setDraft({ ...draft, start: v })} required />
            <TextField id="tt-end" type="time" step={300} label={L("Fin", "النهاية", "End")} value={draft.end} onChange={(v) => setDraft({ ...draft, end: v })} required />
          </div>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          {draft.id && <Button type="button" variant="ghost" className="gap-1.5 px-0 text-destructive" disabled={busy} onClick={() => void remove()}><Trash2 className="h-4 w-4" />{L("Supprimer cette séance", "حذف هذه الحصة", "Delete this lesson")}</Button>}
        </FormDialog>
      )}
    </div>
  );
}
