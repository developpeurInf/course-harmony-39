import { useState } from "react";
import { CalendarClock, FileSpreadsheet, Moon, Plus, Printer, Sun, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DAYS, Timetable, type Slot } from "@/components/establishment/Timetable";
import { db, useT } from "@/views/admin/adminShared";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { Empty, Field, FormDialog, selectCls, TextField } from "../dirShared";
import type { Config } from "@/lib/timetable/model";
import { publishedLessons, useOutput } from "./useOutput";

export interface PublishedData { slots: Slot[]; classes: { id: string; name: string; rooms: { id: string; subject: string | null; teacher_id: string; teacher: string }[] }[] }
type Draft = { id: string | null; cls: string; room: string; weekday: number; start: string; end: string; place: string; grp: number };

const plusHour = (t: string) => `${String(Math.min(23, Number(t.slice(0, 2)) + 1)).padStart(2, "0")}:${t.slice(3, 5)}`;

/** Emploi du temps publié : ce que voient les professeurs et les élèves */
export function PublishedTab({ data, reload, cfg, manage, firstClass }: { data: PublishedData; reload: () => void; cfg: Config | null; manage: boolean; firstClass: string | null }) {
  const { L } = useT();
  const out = useOutput();
  const { ask, dialog } = useConfirm();
  const [view, setView] = useState(firstClass ? `c:${firstClass}` : "");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const classes = data.classes;
  const teachers = [...new Map(classes.flatMap((c) => c.rooms).map((r) => [r.teacher_id, r.teacher])).entries()].sort((a, b) => (a[1] || "").localeCompare(b[1] || ""));
  // par défaut, la première classe : la vue générale est vite illisible
  const current = view || (classes[0] ? `c:${classes[0].id}` : "all");
  const [type, id] = [current.slice(0, 1), current.slice(2)];
  const slots = data.slots.filter((s) => (type === "c" ? s.class_id === id : type === "t" ? s.teacher_id === id : true));
  const rooms = classes.find((c) => c.id === draft?.cls)?.rooms || [];

  // horaires en cours : normal, Ramadan, ou aucun des deux (séances saisies à la main)
  const fits = (g?: Config["grid"]["periods"]) => !!g?.length && data.slots.length > 0 && data.slots.every((s) => g.some((p) => p.s === s.start) && g.some((p) => p.e === s.end));
  const isAlt = fits(cfg?.grid.alt) && !fits(cfg?.grid.periods), isNormal = fits(cfg?.grid.periods);
  const periods = (isAlt ? cfg?.grid.alt : cfg?.grid.periods) || [];
  const canSwitch = manage && !!cfg && cfg.grid.alt.length === cfg.grid.periods.length && (isAlt || isNormal);
  const switchHours = () => ask({
    title: isAlt ? L("Revenir aux horaires normaux ?", "العودة إلى التوقيت العادي؟", "Back to the normal times?") : L("Passer aux horaires du Ramadan ?", "الانتقال إلى توقيت رمضان؟", "Switch to the Ramadan times?"),
    description: L("Les séances gardent leur jour et leur ordre, seules les heures changent. Professeurs et élèves sont prévenus.", "تحتفظ الحصص بيومها وترتيبها، وتتغير الساعات فقط. يتم إشعار الأساتذة والتلاميذ.", "Lessons keep their day and order, only the times change. Teachers and students are notified."),
    confirmLabel: L("Changer les horaires", "تغيير التوقيت", "Change the times"),
    onConfirm: async () => {
      const from = isAlt ? cfg!.grid.alt : cfg!.grid.periods, to = isAlt ? cfg!.grid.periods : cfg!.grid.alt;
      const slots = data.slots.map((s) => ({ room_id: s.room_id, weekday: s.weekday, start: to[from.findIndex((p) => p.s === s.start)].s, end: to[from.findIndex((p) => p.e === s.end)].e, place: s.place, grp: s.grp || null }));
      const { error: e } = await db.rpc("dir_tt_publish", { p_slots: slots, p_version: null, p_notify: true });
      if (e) { toast.error(e.message); return false; }
      toast.success(L("Horaires changés", "تم تغيير التوقيت", "Times changed"));
      reload();
    },
  });
  const title = type === "c" ? classes.find((c) => c.id === id)?.name : type === "t" ? teachers.find((t) => t[0] === id)?.[1] : undefined;
  const printArgs = () => publishedLessons(data.slots, cfg);

  const add = (weekday: number, start: string) => {
    const cls = classes.find((c) => (type === "c" ? c.id === id : type === "t" ? c.rooms.some((r) => r.teacher_id === id) : c.rooms.length));
    const room = cls?.rooms.find((r) => type !== "t" || r.teacher_id === id);
    setError("");
    setDraft({ id: null, cls: cls?.id || "", room: room?.id || "", weekday, start, end: periods.find((p) => p.s === start)?.e || plusHour(start), place: "", grp: 0 });
  };
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    const { error: e } = await db.rpc("dir_save_slot", { p_id: draft.id, p_room: draft.room, p_weekday: draft.weekday, p_start: draft.start, p_end: draft.end, p_place: draft.place || null, ...(draft.grp ? { p_grp: draft.grp } : {}) });
    setBusy(false);
    if (e) { setError(e.message); return; }
    setDraft(null);
    reload();
  };
  const remove = async () => {
    setBusy(true);
    const { error: e } = await db.rpc("dir_delete_slot", { p_id: draft!.id });
    setBusy(false);
    if (e) { toast.error(e.message); return; }
    setDraft(null);
    reload();
  };

  return (
    <div>
      <>
        {classes.length === 0 ? <Empty icon={CalendarClock}>{L("Créez d'abord une classe et affectez-y un professeur.", "أنشئ أولا قسما وأسند إليه أستاذا.", "Create a class and assign a teacher first.")}</Empty> : <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select value={current} onChange={(e) => setView(e.target.value)} className={cn(selectCls, "w-full sm:w-72")} aria-label={L("Afficher", "عرض", "Show")}>
              <optgroup label={L("Classes", "الأقسام", "Classes")}>{classes.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>
              {teachers.length > 0 && <optgroup label={L("Professeurs", "الأساتذة", "Teachers")}>{teachers.map(([t, n]) => <option key={t} value={`t:${t}`}>{n}</option>)}</optgroup>}
              <option value="all">{L("Tout l'établissement", "المؤسسة كلها", "Whole school")}</option>
            </select>
            <span className="flex-1" />
            {canSwitch && <Button variant="outline" className="gap-1.5" onClick={switchHours}>{isAlt ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{isAlt ? L("Horaires normaux", "التوقيت العادي", "Normal times") : L("Horaires du Ramadan", "توقيت رمضان", "Ramadan times")}</Button>}
            {data.slots.length > 0 && <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" className="gap-1.5"><Printer className="h-4 w-4" />{L("Imprimer", "طباعة", "Print")}</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {title && slots.length > 0 && <DropdownMenuItem onClick={() => out.print({ ...printArgs(), kind: type === "c" ? "class" : "teacher", only: title })}>{title}</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => out.print({ ...printArgs(), kind: "class" })}>{L("Toutes les classes", "كل الأقسام", "All classes")}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => out.print({ ...printArgs(), kind: "teacher" })}>{L("Tous les professeurs", "كل الأساتذة", "All teachers")}</DropdownMenuItem>
                {data.slots.some((s) => s.place) && <DropdownMenuItem onClick={() => out.print({ ...printArgs(), kind: "place" })}>{L("Toutes les salles", "كل القاعات", "All rooms")}</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => void out.excel(printArgs())}><FileSpreadsheet className="me-2 h-4 w-4" />Excel</DropdownMenuItem>
              </DropdownMenuContent></DropdownMenu>}
            {manage && classes.some((c) => c.rooms.length) && <Button className="gap-1.5" onClick={() => add(1, periods[0]?.s || "08:00")}><Plus className="h-4 w-4" />{L("Ajouter une séance", "إضافة حصة", "Add a lesson")}</Button>}
          </div>
          <Timetable slots={slots} show={type === "c" ? "teacher" : "class"} onAdd={manage ? add : undefined}
            onSlot={manage ? (s) => { setError(""); setDraft({ id: s.id, cls: s.class_id, room: s.room_id, weekday: s.weekday, start: s.start, end: s.end, place: s.place || "", grp: s.grp || 0 }); } : undefined} />
        </>}
      </>
      {draft && (
        <FormDialog open onClose={() => setDraft(null)} busy={busy} disabled={!draft.room} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")} title={draft.id ? L("Modifier la séance", "تعديل الحصة", "Edit lesson") : L("Nouvelle séance", "حصة جديدة", "New lesson")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tt-class" label={L("Classe", "القسم", "Class")}><select id="tt-class" className={selectCls} value={draft.cls} onChange={(e) => setDraft({ ...draft, cls: e.target.value, room: classes.find((c) => c.id === e.target.value)?.rooms[0]?.id || "" })}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field id="tt-room" label={L("Matière et professeur", "المادة والأستاذ", "Subject and teacher")} hint={!rooms.length && L("Aucun professeur affecté à cette classe.", "لا أستاذ مسند لهذا القسم.", "No teacher assigned to this class.")}><select id="tt-room" className={selectCls} value={draft.room} onChange={(e) => setDraft({ ...draft, room: e.target.value })}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.subject} ({r.teacher})</option>)}</select></Field>
            <Field id="tt-day" label={L("Jour", "اليوم", "Day")}><select id="tt-day" className={selectCls} value={draft.weekday} onChange={(e) => setDraft({ ...draft, weekday: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={i} value={i + 1}>{L(...d)}</option>)}</select></Field>
            <TextField id="tt-place" label={L("Salle", "القاعة", "Room")} value={draft.place} onChange={(v) => setDraft({ ...draft, place: v })} maxLength={60} />
            <Field id="tt-grp" label={L("Élèves", "التلاميذ", "Students")} className="sm:col-span-2"><select id="tt-grp" className={selectCls} value={draft.grp} onChange={(e) => setDraft({ ...draft, grp: Number(e.target.value) })}><option value={0}>{L("Classe entière", "القسم كاملا", "Whole class")}</option>{[1, 2].map((g) => <option key={g} value={g}>{out.group(g)}</option>)}</select></Field>
            <TextField id="tt-start" type="time" step={300} label={L("Début", "البداية", "Start")} value={draft.start} onChange={(v) => setDraft({ ...draft, start: v })} required />
            <TextField id="tt-end" type="time" step={300} label={L("Fin", "النهاية", "End")} value={draft.end} onChange={(v) => setDraft({ ...draft, end: v })} required />
          </div>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          {draft.id && <Button type="button" variant="ghost" className="gap-1.5 px-0 text-destructive" disabled={busy} onClick={() => void remove()}><Trash2 className="h-4 w-4" />{L("Supprimer cette séance", "حذف هذه الحصة", "Delete this lesson")}</Button>}
        </FormDialog>
      )}
      {dialog}
    </div>
  );
}
