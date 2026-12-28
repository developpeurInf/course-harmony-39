/**
 * Exams sur papier d'une classe : après l'exam, le professeur note les absents, saisit les points
 * par question, remplit le fichier Massar et imprime le rapport. ?exam=id ouvre un exam,
 * ?from=id prépare un exam à partir d'un sujet créé avec l'IA.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useCourses } from "@/contexts/CourseContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { accessStore } from "@/contexts/AccessContext";
import { EmptyState, PageHeader, Section, btn } from "@/components/page/PageKit";
import { PaperExamDetail } from "@/components/paper/PaperExamDetail";
import { PaperExamForm, type PaperExamDraft } from "@/components/paper/PaperExamForm";
import { listExamJobs, type ExamJob } from "@/lib/proposed/aiExam";
import { LEVELS, SUBJECTS } from "@/lib/proposed/catalog";
import { useTeacherSchool } from "@/lib/proposed/teacherSchool";
import { createPaperExam, listPaperExams, termOf, type PaperExam } from "@/lib/paperExams";
import { isMissingRelation, loadRoomStudents, localDay, type RoomStudent } from "@/lib/roomData";

/** libellé dans les deux langues possibles du rapport */
const pair = (l?: [string, string, string]) => ({ fr: l?.[0] || "", ar: l?.[1] || "" });

const RoomPaperExams = () => {
  const { roomId } = useParams();
  const params = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { rooms } = useCourses();
  const { language } = useLanguage();
  const lang = language === "ar" ? "ar" : language === "fr" ? "fr" : "en";
  const tr = useCallback((fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "fr" ? fr : en), [language]);
  const room = rooms.find((r) => r.id === roomId);
  const teacherSchool = useTeacherSchool(user?.id);
  const openId = params.get("exam");
  const from = params.get("from");
  const base = `/rooms/${roomId}/paper-exams`;

  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [exams, setExams] = useState<PaperExam[]>([]);
  const [students, setStudents] = useState<RoomStudent[]>([]);
  const [jobs, setJobs] = useState<ExamJob[]>([]);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!roomId) return;
    setState("loading");
    try {
      const [list, st, js] = await Promise.all([listPaperExams(roomId), loadRoomStudents(roomId), listExamJobs({ roomId, scope: "" }).catch(() => [])]);
      setExams(list); setStudents(st);
      setJobs(js.filter((j) => (j.exercises || []).some((e) => e?.questions?.length)));
      setState("ready");
    } catch (e) {
      console.error(e);
      setState(isMissingRelation(e) ? "missing" : "error");
    }
  }, [roomId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (from) setCreating(true); }, [from]);

  const info = useMemo(() => ({
    room: room?.name || "",
    level: pair(LEVELS.find((l) => l.key === room?.level)?.label),
    subject: pair(SUBJECTS.find((s) => s.key === room?.subject)?.label),
    teacher: user?.name || "", school: room?.school_name || teacherSchool || "",
  }), [room, user?.name, teacherSchool]);

  if (!roomId || user?.role !== "professor") return <Navigate to="/dashboard" replace />;
  if (state === "loading") return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (state === "missing" || state === "error") {
    return <EmptyState title={state === "missing" ? tr("Cette page sera prête après la mise à jour de la base de données.", "ستكون هذه الصفحة جاهزة بعد تحديث قاعدة البيانات.", "This page will be ready after the database update.") : tr("Les exams n'ont pas pu être chargés.", "تعذر تحميل الفروض.", "The exams could not be loaded.")}
      action={<button type="button" className={btn.secondary} onClick={() => void load()}>{tr("Réessayer", "إعادة المحاولة", "Retry")}</button>} />;
  }

  const open = openId ? exams.find((e) => e.id === openId) : null;
  if (open) {
    return <PaperExamDetail key={open.id} exam={open} students={students} info={info} lang={lang} tr={tr} backTo={base} gradebookTo={`/rooms/${roomId}/gradebook`}
      onChange={(e) => setExams((l) => l.map((x) => (x.id === e.id ? e : x)))}
      onDeleted={() => { setExams((l) => l.filter((x) => x.id !== open.id)); navigate(base, { replace: true }); }} />;
  }

  const today = localDay();
  const term = termOf(today);
  const draft: PaperExamDraft = { title: `${tr("Devoir surveillé n°", "الفرض المحروس رقم", "Test no.")} ${exams.filter((e) => e.term === term).length + 1}`, exam_date: today, term, coef: 1, total: 20, items: [], zero_unjustified: true, exam_job_id: null };
  const create = async (d: PaperExamDraft) => {
    if (!accessStore.guard("gradebook.manage")) return;
    setBusy(true);
    try {
      const e = await createPaperExam({ ...d, room_id: roomId });
      setExams((l) => [e, ...l]);
      setCreating(false);
      navigate(`${base}?exam=${e.id}`, { replace: !!from });
    } catch (e) {
      console.error(e);
      toast.error(tr("L'exam n'a pas pu être créé.", "تعذر إنشاء الفرض.", "The exam could not be created."));
    } finally { setBusy(false); }
  };
  const cancel = () => { setCreating(false); if (from) navigate(base, { replace: true }); };

  return (
    <div className="space-y-5">
      <PageHeader title={tr("Exams sur papier", "الفروض الورقية", "Paper exams")}
        description={tr("Après l'exam : notez les absents, saisissez les points, remplissez le fichier Massar et imprimez le rapport.", "بعد الفرض: سجل الغائبين، أدخل النقط، املأ ملف مسار واطبع التقرير.", "After the exam: mark absences, enter points, fill the Massar file and print the report.")}
        actions={!creating && <button type="button" className={btn.primary} onClick={() => setCreating(true)}><Plus className="h-4 w-4" />{tr("Nouvel exam sur papier", "فرض ورقي جديد", "New paper exam")}</button>} />

      {creating && (
        <Section title={tr("Nouvel exam sur papier", "فرض ورقي جديد", "New paper exam")}>
          <PaperExamForm key={from || "new"} initial={draft} jobs={jobs} initialJob={from} busy={busy} submitLabel={tr("Créer et noter les absents", "إنشاء وتسجيل الغائبين", "Create and mark absences")} onSubmit={(d) => void create(d)} onCancel={cancel} tr={tr} />
        </Section>
      )}

      {exams.length === 0 ? !creating && (
        <EmptyState title={tr("Aucun exam sur papier dans cette classe", "لا يوجد فرض ورقي في هذا القسم", "No paper exam in this class")}
          description={tr("Ajoutez un devoir fait en classe : son barème peut venir d'un sujet créé dans « Exams proposés ».", "أضف فرضاً أنجز في القسم: يمكن أخذ سلم التنقيط من موضوع منجز في «الامتحانات المقترحة».", "Add a test taken in class: its scale can come from a paper created in Suggested exams.")} />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {exams.map((e) => (
            <li key={e.id}>
              <Link to={`${base}?exam=${e.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/40">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{e.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {new Date(`${e.exam_date}T12:00:00`).toLocaleDateString(tr("fr-FR", "ar-MA", "en-GB"), { day: "numeric", month: "long", year: "numeric" })}
                    {", "}{e.items.length ? tr(`${e.items.length} questions`, `عدد الأسئلة: ${e.items.length}`, `${e.items.length} questions`) : tr("note totale", "نقطة إجمالية", "total mark")}
                    {e.report ? `, ${tr("rapport rédigé", "التقرير محرر", "report written")}` : ""}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default RoomPaperExams;
