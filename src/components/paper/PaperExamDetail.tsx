/**
 * Un exam sur papier : présence, points, rapport, et envoi des notes dans le fichier Massar.
 * Chaque changement est enregistré tout de suite ; en cas d'échec il est gardé et renvoyé.
 */
import { lazyDialog, lazyPanel } from "@/lib/lazyDialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, FileSpreadsheet, Loader2, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { PageHeader, PageTabs, Section, Segmented, btn } from "@/components/page/PageKit";
import { accessStore } from "@/contexts/AccessContext";
import { Link } from "@/lib/router";
import { loadAttendance, type AttendanceRow, type RoomStudent } from "@/lib/roomData";
import { deletePaperExam, emptyMark, isPresent, loadPaperMarks, mark20, paperStats, r2, savePaperMarks, updatePaperExam, type MarkStatus, type PaperExam, type PaperMark } from "@/lib/paperExams";
import { cn } from "@/lib/utils";
import { PaperExamForm, type PaperExamDraft } from "./PaperExamForm";
import { PointsEntry } from "./PointsEntry";

// Fenêtres chargées à la demande (voir src/lib/lazyDialog.tsx)
const MassarFillDialog = lazyDialog(() => import("@/components/paper/MassarFillDialog").then((m) => ({ default: m.MassarFillDialog })), (p) => p.open);
const MarksImportDialog = lazyDialog(() => import("./MarksImportDialog").then((m) => ({ default: m.MarksImportDialog })), (p) => p.open);
const PaperReportPanel = lazyPanel(() => import("./PaperReportPanel").then((m) => ({ default: m.PaperReportPanel })));

type Tr = (fr: string, ar: string, en: string) => string;
type Tab = "presence" | "points" | "report";
const num = (v: number) => String(r2(v)).replace(".", ",");

export function PaperExamDetail({ exam, students, info, lang, onChange, onDeleted, backTo, gradebookTo, tr }: {
  exam: PaperExam; students: RoomStudent[];
  info: { room: string; level: Record<"fr" | "ar", string>; subject: Record<"fr" | "ar", string>; teacher: string; school: string };
  lang: "fr" | "ar" | "en"; onChange: (e: PaperExam) => void; onDeleted: () => void; backTo: string; gradebookTo: string; tr: Tr;
}) {
  const n = exam.items.length;
  const [marks, setMarks] = useState<Map<string, PaperMark> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("presence");
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [massar, setMassar] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const m = await loadPaperMarks(exam.id, n);
      setMarks(m);
      if ([...m.values()].some((x) => x.total !== null || x.points.some((p) => p !== null))) setTab((t) => (t === "presence" ? "points" : t));
    } catch (e) { console.error(e); setFailed(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { loadAttendance(exam.room_id, exam.exam_date, exam.exam_date).then(setAttendance).catch(() => setAttendance([])); }, [exam.room_id, exam.exam_date]);

  // ---------- enregistrement : un seul envoi à la fois, la dernière saisie de chaque élève gagne ----------
  const queue = useRef(new Map<string, PaperMark>());
  const sending = useRef(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    while (queue.current.size) {
      const batch = [...queue.current];
      queue.current.clear();
      setState("saving");
      try {
        await savePaperMarks(exam.id, batch.map(([studentId, mark]) => ({ studentId, mark })));
        setState("saved");
      } catch (e) {
        console.error(e);
        batch.forEach(([id, m]) => { if (!queue.current.has(id)) queue.current.set(id, m); });
        setState("error");
        toast.error(tr("Des points ne sont pas enregistrés. Ils sont gardés à l'écran : vérifiez la connexion puis réessayez.", "لم تحفظ بعض النقط. ما زالت على الشاشة: تحقق من الاتصال ثم أعد المحاولة.", "Some points were not saved. They stay on screen: check your connection, then retry."));
        break;
      }
    }
    sending.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id]);
  const onMark = useCallback((id: string, m: PaperMark) => {
    if (!accessStore.guard("gradebook.manage")) return;
    setMarks((prev) => new Map(prev || []).set(id, m));
    queue.current.set(id, m);
    void flush();
  }, [flush]);
  /** notes venues d'un fichier Excel : un seul envoi, puis les modèles de rapport */
  const onImport = (rows: { studentId: string; mark: PaperMark }[]) => {
    if (!accessStore.guard("gradebook.manage")) return;
    setMarks((prev) => { const m = new Map(prev || []); rows.forEach((r) => m.set(r.studentId, r.mark)); return m; });
    rows.forEach((r) => queue.current.set(r.studentId, r.mark));
    void flush();
    toast.success(tr(`Notes importées : ${rows.length} élève(s). Choisissez maintenant un modèle de rapport.`, `تم استيراد نقط ${rows.length} تلميذ. اختر الآن نموذج التقرير.`, `Marks imported for ${rows.length} student(s). Now pick a report template.`));
    setTab("report");
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (queue.current.size || sending.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    const retry = () => { if (queue.current.size) void flush(); };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [flush]);

  const all = marks || new Map<string, PaperMark>();
  const ids = useMemo(() => students.map((s) => s.id), [students]);
  const stats = useMemo(() => paperStats(exam, ids, marks || new Map()), [exam, ids, marks]);
  const setStatus = (id: string, status: MarkStatus) => onMark(id, { ...(all.get(id) || emptyMark(n)), status });

  // appel fait ce jour-là : les absents sont repris, séance par séance
  const slots = [...new Set(attendance.map((a) => a.slot))].sort((a, b) => a - b);
  const importRoll = (slot: number) => {
    let k = 0;
    const inClass = new Set(ids);
    attendance.filter((a) => a.slot === slot && inClass.has(a.student_id)).forEach((a) => {
      const cur = all.get(a.student_id) || emptyMark(n);
      if (a.status !== "absent" && a.status !== "excused") return;
      if (cur.status !== "present" || cur.total !== null || cur.points.some((p) => p !== null)) return;
      setStatus(a.student_id, a.status); k += 1;
    });
    toast.success(k ? tr(`${k} absent(s) repris de l'appel.`, `تم نقل الغائبين من لائحة الحضور: ${k}.`, `${k} absence(s) taken from the roll call.`) : tr("Aucun nouvel absent dans cet appel.", "لا يوجد غائب جديد في هذه اللائحة.", "No new absence in this roll call."));
  };

  const used = useMemo(() => {
    const list = [...(marks || new Map<string, PaperMark>()).values()].filter((m) => m.total !== null || m.points.some((p) => p !== null));
    return { count: list.length, max: exam.items.map((_, i) => Math.max(0, ...list.map((m) => m.points[i] ?? 0))), total: Math.max(0, ...list.map((m) => m.total ?? 0)) };
  }, [marks, exam.items]);

  const saveEdit = async (d: PaperExamDraft) => {
    if (!accessStore.guard("gradebook.manage")) return;
    setBusy(true);
    try {
      await updatePaperExam(exam.id, d);
      // barème changé avant toute saisie : le nombre de cases suit
      if (!used.count) setMarks((m) => new Map([...(m || [])].map(([id, x]) => [id, { ...x, points: Array(d.items.length).fill(null) }])));
      onChange({ ...exam, ...d });
      setEditing(false);
    } catch (e) {
      console.error(e);
      toast.error(tr("Modification non enregistrée.", "لم يحفظ التعديل.", "Change not saved."));
    } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!accessStore.guard("gradebook.manage")) return;
    try { await deletePaperExam(exam.id); onDeleted(); }
    catch (e) { console.error(e); toast.error(tr("Suppression impossible.", "تعذر الحذف.", "Unable to delete.")); }
  };

  const date = new Date(`${exam.exam_date}T12:00:00`).toLocaleDateString(tr("fr-FR", "ar-MA", "en-GB"), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const labels: { value: MarkStatus; label: string }[] = [
    { value: "present", label: tr("Présent", "حاضر", "Present") }, { value: "absent", label: tr("Absent", "غائب", "Absent") },
    { value: "excused", label: tr("Justifié", "غياب مبرر", "Justified") }, { value: "makeup", label: tr("Rattrapé", "استدرك", "Made up") },
  ];

  return (
    <div className="space-y-5">
      <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{tr("Exams sur papier", "الفروض الورقية", "Paper exams")}</Link>
      <PageHeader title={exam.title} description={`${date}, ${tr("noté sur", "على", "out of")} ${num(exam.total)}`}
        meta={<>
          {state === "saving" && <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />{tr("Enregistrement…", "جار الحفظ…", "Saving…")}</span>}
          {state === "saved" && <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" />{tr("Enregistré", "تم الحفظ", "Saved")}</span>}
          {state === "error" && <button type="button" onClick={() => void flush()} className="inline-flex items-center gap-1 font-medium text-rose-600 underline"><AlertTriangle className="h-3 w-3" />{tr("Points non enregistrés, réessayer", "نقط غير محفوظة، أعد المحاولة", "Points not saved, retry")}</button>}
          {exam.column_id ? <Link to={gradebookTo} className="underline-offset-2 hover:underline">{tr("Les notes vont dans le carnet de notes", "تسجل النقط في دفتر النقط", "Marks go to the gradebook")}</Link> : <span className="text-amber-700 dark:text-amber-300">{tr("La colonne du carnet a été supprimée : les notes n'y sont plus reportées.", "تم حذف عمود دفتر النقط: لم تعد النقط تنقل إليه.", "The gradebook column was deleted: marks are no longer copied there.")}</span>}
        </>}
        actions={<>
          <button type="button" className={btn.primary} disabled={!marks} onClick={() => setMassar(true)}><FileSpreadsheet className="h-4 w-4" />{tr("Remplir le fichier Massar", "ملء ملف مسار", "Fill the Massar file")}</button>
          <button type="button" className={btn.secondary} disabled={!marks} onClick={() => setImporting(true)}><Upload className="h-4 w-4" />{tr("Importer les notes (Excel)", "استيراد النقط (Excel)", "Import marks (Excel)")}</button>
          <button type="button" className={btn.secondary} disabled={!marks} onClick={() => setEditing((v) => !v)}><Pencil className="h-4 w-4" />{tr("Modifier", "تعديل", "Edit")}</button>
          <button type="button" className={cn(btn.icon, "h-9 w-9 hover:text-destructive")} onClick={() => setConfirmDelete(true)} aria-label={tr("Supprimer cet exam", "حذف هذا الفرض", "Delete this exam")}><Trash2 className="h-4 w-4" /></button>
        </>} />

      {editing && (
        <Section title={tr("Modifier l'exam et son barème", "تعديل الفرض وسلم التنقيط", "Edit the exam and its scale")}>
          <PaperExamForm initial={exam} usedPoints={used} busy={busy} submitLabel={tr("Enregistrer", "حفظ", "Save")} onSubmit={(d) => void saveEdit(d)} onCancel={() => setEditing(false)} tr={tr} />
        </Section>
      )}

      {failed ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm">{tr("Les points n'ont pas pu être chargés.", "تعذر تحميل النقط.", "The points could not be loaded.")} <button type="button" className="underline" onClick={() => void load()}>{tr("Réessayer", "إعادة المحاولة", "Retry")}</button></div>
      ) : !marks ? (
        <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : (
        <>
          <PageTabs active={tab} onSelect={(k) => setTab(k as Tab)} items={[
            { key: "presence", label: tr("Présence", "الحضور", "Presence") },
            { key: "points", label: tr("Points", "النقط", "Points") },
            { key: "report", label: tr("Rapport", "التقرير", "Report") },
          ]} />

          {tab === "presence" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{tr(`Tout le monde est présent au départ : changez seulement les absents. Présents : ${stats.present}, absents : ${stats.absent}, justifiés : ${stats.excused}.`, `الجميع حاضر في البداية: غيّر الغائبين فقط. الحاضرون: ${stats.present}، الغائبون: ${stats.absent}، غياب مبرر: ${stats.excused}.`, `Everyone starts as present: change only the absent students. ${stats.present} present, ${stats.absent} absent, ${stats.excused} justified.`)}</p>
                <div className="flex flex-wrap gap-2">
                  {slots.map((s) => <button key={s} type="button" className={cn(btn.secondary, "h-8 text-xs")} onClick={() => importRoll(s)}>{slots.length > 1 ? tr(`Reprendre l'appel, séance ${s}`, `نقل الغياب من الحصة ${s}`, `Use roll call, session ${s}`) : tr("Reprendre l'appel de ce jour", "نقل الغياب من لائحة هذا اليوم", "Use that day's roll call")}</button>)}
                </div>
              </div>
              <ul className="divide-y rounded-lg border bg-card">
                {students.map((s) => {
                  const st = all.get(s.id)?.status || "present";
                  return (
                    <li key={s.id} className={cn("flex flex-wrap items-center justify-between gap-2 px-3 py-1.5", !isPresent(st) && "bg-amber-50/60 dark:bg-amber-950/20")}>
                      <span className="min-w-0 truncate text-sm"><bdi>{s.name}</bdi>{" "}{s.username && <span className="text-[11px] text-muted-foreground" dir="ltr">{s.username}</span>}</span>
                      <Segmented size="sm" ariaLabel={s.name} value={st} options={labels} onChange={(v) => setStatus(s.id, v)} />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {tab === "points" && <PointsEntry exam={exam} students={students} marks={all} onMark={onMark} lang={lang} tr={tr} />}
          {tab === "report" && <PaperReportPanel exam={exam} stats={stats} students={students} marks={all} info={info} lang={lang} onReport={(report) => onChange({ ...exam, report })} tr={tr} />}
        </>
      )}

      <MarksImportDialog open={importing} onOpenChange={setImporting} exam={exam} students={students} marks={all} lang={lang} onImport={onImport} tr={tr} />
      <MassarFillDialog open={massar} onOpenChange={setMassar} students={students} tr={tr}
        sources={[{ key: exam.id, label: exam.title, get: (id) => mark20(exam, all.get(id)) }]} />
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr(`Supprimer « ${exam.title} » ?`, `حذف « ${exam.title} »؟`, `Delete “${exam.title}”?`)}</AlertDialogTitle>
            <AlertDialogDescription>{tr("Les points par question et le rapport seront effacés. Les notes déjà reportées restent dans le carnet de notes.", "ستحذف نقط الأسئلة والتقرير. تبقى النقط المنقولة في دفتر النقط.", "Points per question and the report will be deleted. Marks already copied stay in the gradebook.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Annuler", "إلغاء", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-rose-600 hover:bg-rose-700" onClick={() => void remove()}>{tr("Supprimer", "حذف", "Delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
