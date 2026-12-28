/**
 * Rapport d'un exam sur papier : quatre modèles, graphiques au choix, textes rédigés par l'IA à
 * partir de chiffres anonymes puis relus par le professeur, aperçu A4, impression et PDF.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, Loader2, Plus, Printer, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { AiProgress, useElapsed } from "@/components/ai/AiProgress";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import ReportScaler from "@/components/diagnostic/ReportScaler";
import { SAMPLE_CLASS_DATA } from "@/components/diagnostic/ReportCharts";
import { Field, Section, Segmented, btn, inputCls, textareaCls } from "@/components/page/PageKit";
import { accessStore, useAccess } from "@/contexts/AccessContext";
import { useAuth } from "@/contexts/AuthContext";
import { openPrintable } from "@/lib/appreciations";
import { useAiJob, waitMessage } from "@/lib/aiJobs";
import { aiErrorMessage } from "@/lib/teacherAi";
import { REVIEW_KEYS, isPresent, reportStep, type ReviewKey, type ReviewValue, updatePaperExam, type PaperExam, type PaperMark, type PaperReport, type PaperStats } from "@/lib/paperExams";
import { currentSchoolYear } from "@/lib/diagnosticStorage";
import { isQuestionChart, loadReportSettings, printableReport, saveReportSettings, type HeadField, type PaperChartType, type ReportModel, type ReportSettings } from "@/lib/paperReport";
import type { RoomStudent } from "@/lib/roomData";
import { cn } from "@/lib/utils";
import { dataFromNotes } from "@/components/diagnostic/ReportCharts";
import { agreeWithMarks, classLevel, draftReport, marksBasis, reportConflicts, resultRemarks } from "@/lib/paperRemarks";
import { PAPER_CHARTS, PaperChart, SAMPLE_RATES } from "./PaperCharts";
import { PaperReportDocument } from "./PaperReportDocument";

type Tr = (fr: string, ar: string, en: string) => string;
/** au-delà, l'IA ne répondra plus utilement : le professeur garde le texte préparé par l'application */
const GIVE_UP_MS = 90_000;
const withText = (r: PaperReport | null) => !!r && (!!r.summary.trim() || r.strengths.length + r.difficulties.length + r.plan.length + r.recommendations.length > 0);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.map((v) => String(v || "")).filter(Boolean) : []);

export function PaperReportPanel({ exam, stats, students, marks, info, lang, onReport, tr }: {
  exam: PaperExam; stats: PaperStats; students: RoomStudent[]; marks: Map<string, PaperMark>;
  info: { room: string; level: Record<"fr" | "ar", string>; subject: Record<"fr" | "ar", string>; teacher: string; school: string };
  lang: "fr" | "ar" | "en";
  onReport: (r: PaperReport) => void; tr: Tr;
}) {
  const { can } = useAccess();
  const [rlang, setRlang] = useState<"fr" | "ar">(exam.report?.lang || (lang === "ar" ? "ar" : "fr"));
  const [notes, setNotes] = useState(exam.report?.notes || "");
  const { user } = useAuth();
  const [settings, setSettings] = useState<ReportSettings>(() => loadReportSettings(user?.id));
  const [saved, setReport] = useState<PaperReport | null>(exam.report);
  // jamais de rapport vide : sans texte du professeur ni de l'IA, textes calculés à partir des notes
  const hasText = withText(saved);
  const report: PaperReport = hasText ? saved! : { ...saved, ...draftReport(stats, rlang, settings.model) };
  const shown = useRef(report);
  shown.current = report;
  const basis = marksBasis(stats);
  const outdated = hasText && !!report.basis && report.basis !== basis;
  const conflicts = hasText ? reportConflicts(report, stats) : [];
  const [aiError, setAiError] = useState("");
  /** heure de la demande faite sur cette page */
  const askedAt = useRef(0);
  const [view, setView] = useState<"preview" | "texts">("preview");
  const [exporting, setExporting] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);
  const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "error">("");
  const latest = useRef(saved);
  latest.current = saved;
  const dirty = useRef(false);
  const timer = useRef<number>(0);

  const save = async () => {
    const r = latest.current;
    if (!r || !dirty.current) return;
    dirty.current = false;
    setSaveState("saving");
    try {
      await updatePaperExam(exam.id, { report: r });
      onReport(r);
      setSaveState(dirty.current ? "saving" : "saved");
    } catch {
      dirty.current = true;
      setSaveState("error");
      toast.error(tr("Le rapport n'est pas enregistré. Vérifiez la connexion.", "لم يحفظ التقرير. تحقق من الاتصال.", "The report was not saved. Check your connection."));
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  const put = (v: PaperReport) => {
    const r = { ...v, at: new Date().toISOString() };
    latest.current = r; dirty.current = true;
    setReport(r); setSaveState("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveRef.current(), 900);
  };
  // changement d'onglet pendant la frappe : la dernière version part quand même
  useEffect(() => () => { window.clearTimeout(timer.current); void saveRef.current(); }, []);
  // avis et soutien seuls : le texte calculé n'est pas figé, il suit encore les notes et la langue
  const edit = (p: Partial<PaperReport>) => {
    const own = Object.keys(p).every((k) => k === "review" || k === "reviewNote" || k === "support");
    put({ ...(withText(latest.current) ? latest.current! : own ? { ...shown.current, summary: "", strengths: [], difficulties: [], plan: [], recommendations: [] } : { ...shown.current, basis }), ...p });
  };

  const job = useAiJob<{ report: any }, { lang: "fr" | "ar"; notes: string; basis?: string }>("exam_report", `paper:${exam.id}`, {
    giveUpMs: GIVE_UP_MS,
    onFinish: (j, restored) => {
      const res = j.results?.[0];
      const d = res?.data?.report;
      // un ancien échec n'est pas rappelé : le rapport a déjà un texte
      if (!res?.ok || !d) { if (!restored) setAiError(res?.error || j.error || "AI_ERROR"); return; }
      const l = j.meta?.lang || rlang;
      const remarks = strs(d.remarks);
      const { report: text, changed } = agreeWithMarks({
        remarks: remarks.length ? remarks : undefined,
        lang: l, notes: j.meta?.notes || "", basis: j.meta?.basis, summary: String(d.summary || ""), strengths: strs(d.strengths), recommendations: strs(d.recommendations),
        difficulties: (Array.isArray(d.difficulties) ? d.difficulties : []).map((x: any) => ({ question: String(x?.question || ""), errors: String(x?.errors || ""), cause: String(x?.cause || ""), remediation: String(x?.remediation || "") })),
        plan: (Array.isArray(d.plan) ? d.plan : []).map((x: any) => ({ period: String(x?.period || ""), content: String(x?.content || ""), target: String(x?.target || ""), activities: String(x?.activities || ""), indicators: String(x?.indicators || "") })),
      }, stats);
      // l'avis et le soutien ont pu changer avant le clic sur « Remplacer mon texte »
      const apply = () => { setRlang(l); put({ ...text, review: latest.current?.review, reviewNote: latest.current?.reviewNote, support: latest.current?.support }); };
      // texte retouché pendant ou après la demande : le professeur choisit
      const since = askedAt.current || Date.parse(j.created_at);
      if (withText(latest.current) && latest.current!.at && Date.parse(latest.current!.at) >= since) {
        if (restored) return;
        toast(tr("Le texte automatique est prêt. Vous avez modifié le rapport entre-temps.", "النص التلقائي جاهز. لقد عدلت التقرير في هذه الأثناء.", "The automatic text is ready. You edited the report in the meantime."), { duration: 60_000, action: { label: tr("Remplacer mon texte", "استبدال نصي", "Replace my text"), onClick: apply } });
        return;
      }
      apply();
      toast.success(tr("Rapport rédigé automatiquement. Relisez-le avant de l'imprimer.", "تم تحرير التقرير تلقائياً. راجعه قبل طباعته.", "Report written automatically. Review it before printing."),
        changed ? { description: tr(`Phrases automatiques écartées car contraires aux notes : ${changed}.`, `جمل حذفت لأنها تخالف النقط: ${changed}.`, `Automatic sentences dropped because they contradicted the marks: ${changed}.`) } : undefined);
    },
  });
  const elapsed = useElapsed(job.startedAt);

  const generate = async () => {
    if (!accessStore.guard("ai.exam_report")) return;
    if (hasText && !window.confirm(tr("Remplacer le texte actuel du rapport ?", "استبدال النص الحالي للتقرير؟", "Replace the current report text?"))) return;
    setAiError("");
    askedAt.current = Date.now();
    try {
      await job.start([reportStep({ exam, stats, lang: rlang, subject: info.subject[rlang], level: info.level[rlang], notes, classLevel: classLevel(stats) })], { meta: { lang: rlang, notes, basis } });
    } catch (e: any) {
      setAiError(e?.message || "AI_ERROR");
    }
  };
  const change = (p: Partial<ReportSettings>) => setSettings((v) => { const next = { ...v, ...p }; saveReportSettings(user?.id, next); return next; });
  const types = settings.types[settings.model];
  const setTypes = (l: PaperChartType[]) => change({ types: { ...settings.types, [settings.model]: l } });
  // changer de modèle ou d'école se voit tout de suite ; la saisie vide revient à la valeur de l'application
  const auto: Record<HeadField, string> = { academie: "", direction: "", school: info.school, teacher: info.teacher, year: currentSchoolYear(new Date(`${exam.exam_date}T12:00:00`)) };
  const head = Object.fromEntries((Object.keys(auto) as HeadField[]).map((k) => [k, settings.head[k] || auto[k]])) as Record<HeadField, string>;
  const fileName = `${tr("Rapport", "تقرير", "Report")} ${settings.model.slice(1)} - ${exam.title} - ${info.room}`.replace(/[\\/:*?"<>|]+/g, " ").trim();

  const print = () => {
    const root = docRef.current?.querySelector<HTMLElement>("#diagnostic-official-report");
    if (!root || !openPrintable(printableReport(root, fileName))) toast.error(tr("Autorisez les fenêtres pour imprimer le rapport.", "اسمح بالنوافذ المنبثقة لطباعة التقرير.", "Allow pop-ups to print the report."));
  };
  const downloadPdf = async () => {
    setExporting(true);
    try {
      // l'aperçu repasse en taille réelle le temps de la capture
      await new Promise((r) => setTimeout(r, 300));
      const { exportDiagnosticReportToPdf } = await import("@/lib/diagnosticPdfExporter");
      if (!(await exportDiagnosticReportToPdf("diagnostic-official-report", `${fileName}.pdf`))) throw new Error("PDF");
    } catch (e) {
      console.error(e);
      toast.error(tr("Le PDF n'a pas pu être créé. Utilisez « Imprimer » puis « Enregistrer au format PDF ».", "تعذر إنشاء ملف PDF. استعمل «طباعة» ثم «حفظ بصيغة PDF».", "The PDF could not be created. Use Print, then Save as PDF."));
    } finally { setExporting(false); }
  };

  if (!stats.graded) {
    return <p className="rounded-lg border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{tr("Le rapport apparaît dès qu'une première copie est entièrement corrigée.", "يظهر التقرير بعد تصحيح أول ورقة كاملة.", "The report appears once a first paper is fully marked.")}</p>;
  }

  const rdir = (report?.lang || rlang) === "ar" ? "rtl" : "ltr";
  const lines = (label: string, k: "strengths" | "recommendations") => (
    <Field label={label} hint={tr("Une idée par ligne.", "فكرة في كل سطر.", "One point per line.")}>
      <textarea dir={rdir} rows={3} className={textareaCls} value={(report?.[k] || []).join("\n")} onChange={(e) => edit({ [k]: e.target.value.split("\n") } as Partial<PaperReport>)} />
    </Field>
  );
  const table = <K extends "difficulties" | "plan">(k: K, cols: { f: string; label: string }[], empty: Record<string, string>, add: string) => {
    const list = (report?.[k] || []) as unknown as Record<string, string>[];
    const set = (l: Record<string, string>[]) => edit({ [k]: l } as unknown as Partial<PaperReport>);
    return (
      <div className="space-y-3">
        {list.map((row, i) => (
          <div key={i} className="flex items-start gap-2 rounded-md border p-3">
            <div className={cn("grid min-w-0 flex-1 gap-2", k === "plan" ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2")}>
              {cols.map((c) => <Field key={c.f} label={c.label}><textarea dir={rdir} rows={k === "plan" ? 2 : 3} className={textareaCls} value={row[c.f] || ""} onChange={(e) => set(list.map((x, j) => (j === i ? { ...x, [c.f]: e.target.value } : x)))} /></Field>)}
            </div>
            <button type="button" className={btn.icon} onClick={() => set(list.filter((_, j) => j !== i))} aria-label={tr("Retirer la ligne", "حذف السطر", "Remove row")}><X className="h-4 w-4" /></button>
          </div>
        ))}
        <button type="button" className={cn(btn.ghost, "h-8 px-2 text-xs")} onClick={() => set([...list, { ...empty }])}><Plus className="h-3.5 w-3.5" />{add}</button>
      </div>
    );
  };

  const models: { id: ReportModel; title: string; desc: string }[] = [
    { id: "m1", title: tr("Modèle 1", "النموذج 1", "Template 1"), desc: tr("Rapport administratif complet, avec signatures", "تقرير إداري كامل مع التوقيعات", "Full official report with signatures") },
    { id: "m2", title: tr("Modèle 2", "النموذج 2", "Template 2"), desc: tr("Tableau de bord court : chiffres clés et graphiques", "لوحة قيادة مختصرة: أرقام أساسية ومبيانات", "Short dashboard: key figures and charts") },
    { id: "m3", title: tr("Modèle 3", "النموذج 3", "Template 3"), desc: tr("Grille d'analyse : une ligne par question, constat et action", "شبكة تحليل: سطر لكل سؤال مع المعاينة والإجراء", "Analysis grid: one row per question, finding and action") },
    { id: "m4", title: tr("Modèle 4", "النموذج 4", "Template 4"), desc: tr("Carnet de soutien : groupes, fiches d'élèves, séances à cocher", "دفتر الدعم: الفئات وبطاقات التلاميذ وحصص للإنجاز", "Support booklet: groups, student cards, sessions to tick") },
  ];
  const hasQuestions = stats.items.some((x) => x.rate !== null);
  const autoRemarks = () => resultRemarks(stats, dataFromNotes(info.room, stats.enrolled, students.map((x) => marks.get(x.id)).filter((m): m is PaperMark => !!m && isPresent(m.status) && m.total !== null).map((m) => Math.round((m.total! / exam.total) * 2000) / 100)), report?.lang || rlang);
  const reviewLabel: Record<ReviewKey, string> = {
    length: tr("Longueur et durée", "الطول ومدة الإنجاز", "Length and time"), scale: tr("Barème et effort demandé", "التنقيط والجهد المطلوب", "Marks and effort"),
    wording: tr("Clarté des énoncés", "وضوح الأسئلة", "Clear wording"), order: tr("Ordre des questions", "ترتيب الأسئلة", "Order of questions"),
  };
  const card = "rounded-lg border bg-card p-4";
  const heading = (k: number, text: string) => <h3 className="mb-3 text-sm font-semibold">{k}. {text}</h3>;
  const headFields: { k: HeadField; label: string }[] = [
    { k: "academie", label: tr("Académie", "الأكاديمية", "Academy") }, { k: "direction", label: tr("Direction provinciale", "المديرية الإقليمية", "Provincial office") },
    { k: "school", label: tr("Établissement", "المؤسسة", "School") }, { k: "teacher", label: tr("Professeur", "الأستاذ(ة)", "Teacher") }, { k: "year", label: tr("Année scolaire", "السنة الدراسية", "School year") },
  ];
  const actions = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btn.primary} disabled={exporting || view !== "preview"} onClick={() => void downloadPdf()}>{exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{tr("Télécharger en PDF", "تحميل PDF", "Download PDF")}</button>
      <button type="button" className={btn.secondary} disabled={exporting || view !== "preview"} onClick={print}><Printer className="h-4 w-4" />{tr("Imprimer", "طباعة", "Print")}</button>
    </div>
  );

  return (
    <div className="space-y-4">
      {stats.pending > 0 && <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{tr(`${stats.pending} copie(s) ne sont pas encore entièrement corrigées : les résultats vont changer.`, `أوراق لم تصحح بالكامل بعد: ${stats.pending}. ستتغير النتائج.`, `${stats.pending} paper(s) are not fully marked yet: results will change.`)}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-3">
          <div className={card}>
            {heading(1, tr("Modèle", "النموذج", "Template"))}
            <div role="radiogroup" aria-label={tr("Modèle de rapport", "نموذج التقرير", "Report template")} className="grid grid-cols-2 gap-2">
              {models.map((m) => {
                const on = settings.model === m.id;
                return (
                  <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => change({ model: m.id })} className={cn("rounded-lg border-2 p-2.5 text-start transition-colors", on ? "border-primary bg-primary/5" : "border-border hover:border-primary/30")}>
                    <span className="flex items-center gap-1.5 text-xs font-semibold"><span className={cn("h-3.5 w-3.5 shrink-0 rounded-full border-2", on ? "border-primary bg-primary" : "border-border")} />{m.title}</span>
                    <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">{m.desc}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Segmented size="sm" ariaLabel={tr("Langue du rapport", "لغة التقرير", "Report language")} value={rlang} onChange={(l) => setRlang(l)} options={[{ value: "fr", label: "Français" }, { value: "ar", label: "العربية" }]} />
              <label className="flex items-center gap-2 text-xs"><Checkbox checked={settings.remarks} onCheckedChange={(v) => change({ remarks: !!v })} />{tr("Remarques et explications", "ملاحظات وشروح", "Remarks and explanations")}</label>
              {(settings.model === "m1" || settings.model === "m2") && <label className="flex items-center gap-2 text-xs"><Checkbox checked={settings.names} onCheckedChange={(v) => change({ names: !!v })} />{tr("Notes des élèves", "نقط التلاميذ", "Student marks")}</label>}
            </div>
          </div>

          <div className={card}>
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">2. {tr("Graphiques", "المبيانات", "Charts")}</h3>
              <label className="flex items-center gap-2 text-xs">{settings.charts ? tr("Inclus", "مدرجة", "Included") : tr("Sans graphiques", "بدون مبيانات", "No charts")}<Switch checked={settings.charts} onCheckedChange={(v) => change({ charts: v })} aria-label={tr("Inclure les graphiques", "إدراج المبيانات", "Include charts")} /></label></div>
            {settings.charts && (
              <div className="mt-3 space-y-3">
                <p className="text-xs text-muted-foreground">{tr("Choisissez un ou plusieurs types pour ce modèle.", "اختر نوعاً أو أكثر لهذا النموذج.", "Pick one or more types for this template.")}</p>
                {types.length > 1 && (
                  <ol className="space-y-1">
                    {types.map((c, i) => (
                      <li key={c} className="flex items-center justify-between gap-1 rounded-md border px-2 py-1 text-xs">
                        <span className="min-w-0 truncate">{i + 1}. {PAPER_CHARTS.find((x) => x.id === c)?.label[lang]}</span>
                        <span className="flex shrink-0">
                          <button type="button" className={cn(btn.icon, "h-6 w-6")} disabled={!i} onClick={() => setTypes(types.map((x, j) => (j === i - 1 ? types[i] : j === i ? types[i - 1] : x)))} aria-label={tr("Monter", "إلى الأعلى", "Move up")}><ArrowUp className="h-3 w-3" /></button>
                          <button type="button" className={cn(btn.icon, "h-6 w-6")} disabled={i === types.length - 1} onClick={() => setTypes(types.map((x, j) => (j === i + 1 ? types[i] : j === i ? types[i + 1] : x)))} aria-label={tr("Descendre", "إلى الأسفل", "Move down")}><ArrowDown className="h-3 w-3" /></button>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pe-1">
                  {PAPER_CHARTS.map((c) => {
                    const on = types.includes(c.id);
                    const off = isQuestionChart(c.id) && !hasQuestions;
                    return (
                      <button key={c.id} type="button" aria-pressed={on} disabled={off} title={off ? tr("Demande les points par question", "يتطلب نقط كل سؤال", "Needs points per question") : c.desc[lang]} onClick={() => setTypes(on ? types.filter((x) => x !== c.id) : [...types, c.id])}
                        className={cn("rounded-lg border-2 bg-white p-1.5 text-start text-black transition-colors disabled:opacity-40", on ? "border-primary" : "border-border hover:border-primary/30")}>
                        <span className="block h-14 overflow-hidden"><PaperChart type={c.id} data={SAMPLE_CLASS_DATA} rates={SAMPLE_RATES} lang={lang} palette={settings.palette} mini /></span>
                        <span className="mt-1 block text-[11px] font-medium leading-tight">{c.label[lang]}</span>
                      </button>
                    );
                  })}
                </div>
                {!hasQuestions && <p className="text-xs text-muted-foreground">{tr("Les graphiques par question demandent les points de chaque question.", "تتطلب مبيانات الأسئلة إدخال نقط كل سؤال.", "Question charts need the points of each question.")}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Segmented size="sm" ariaLabel={tr("Couleurs", "الألوان", "Colours")} value={settings.palette} onChange={(palette) => change({ palette })} options={[{ value: "color", label: tr("Couleurs", "ألوان", "Colour") }, { value: "mono", label: tr("Noir et blanc", "أبيض وأسود", "Black and white") }]} />
                  <label className="flex items-center gap-2 text-xs"><Checkbox checked={settings.numbered} onCheckedChange={(v) => change({ numbered: !!v })} />{tr("Numéroter", "ترقيم", "Number them")}</label>
                </div>
              </div>
            )}
          </div>

          <div className={card}>
            {heading(3, tr("Textes", "النصوص", "Texts"))}
            {!hasText && <p className="mb-2 text-xs">{tr("Un premier texte est déjà écrit à partir des notes. La rédaction automatique peut le détailler.", "كتب نص أولي انطلاقاً من النقط. يمكن للتحرير التلقائي تفصيله.", "A first text is already written from the marks. Automatic writing can add detail.")}</p>}
            <p className="mb-3 text-xs text-muted-foreground">{tr("Le service de rédaction automatique reçoit les énoncés et les taux de réussite, jamais les noms des élèves.", "تتلقى خدمة التحرير التلقائي نصوص الأسئلة ونسب النجاح فقط، دون أسماء التلاميذ.", "The automatic writing service gets the questions and success rates, never the students' names.")}</p>
            {job.busy ? (
              <>
              <AiProgress compact elapsed={elapsed} finishing={false} expected={35} title={tr("Rédaction du rapport", "تحرير التقرير", "Writing the report")}
                stages={[{ at: 0, label: tr("Lecture des résultats", "قراءة النتائج", "Reading the results") }, { at: 30, label: tr("Analyse des questions difficiles", "تحليل الأسئلة الصعبة", "Analysing the hard questions") }, { at: 65, label: tr("Plan de remédiation", "خطة المعالجة", "Remediation plan") }]}
                note={waitMessage(job.waitLeft, tr) || tr("Le rapport est déjà utilisable avec le texte affiché. La rédaction automatique a 90 secondes au plus pour le détailler.", "التقرير قابل للاستعمال بالنص المعروض. للتحرير التلقائي 90 ثانية على الأكثر لتفصيله.", "The report is already usable with the text shown. Automatic writing has 90 seconds at most to add detail.")} />
              <button type="button" className={cn(btn.secondary, "mt-3")} onClick={job.cancel}>{tr("Arrêter et garder le texte affiché", "إيقاف والاحتفاظ بالنص المعروض", "Stop and keep the text shown")}</button>
              </>
            ) : (
              <div className="space-y-3">
                <Field label={tr("Erreurs que vous avez vues dans les copies (facultatif)", "أخطاء لاحظتها في الأوراق (اختياري)", "Mistakes you noticed in the papers (optional)")}>
                  <textarea rows={2} maxLength={3000} className={textareaCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr("Exemple : beaucoup oublient le cas a = 0", "مثال: كثيرون نسوا الحالة a = 0", "Example: many forgot the case a = 0")} />
                </Field>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex flex-wrap gap-2">
                    {view === "preview" && <button type="button" className={btn.secondary} onClick={() => setView("texts")}>{tr("Modifier les textes", "تعديل النصوص", "Edit texts")}</button>}
                    <button type="button" className={btn.primary} disabled={!job.ready} onClick={() => void generate()}><Sparkles className="h-4 w-4" />{aiError ? tr("Réessayer la rédaction automatique", "إعادة التحرير التلقائي", "Try automatic writing again") : hasText ? tr("Rédiger à nouveau automatiquement", "إعادة التحرير التلقائي", "Write again automatically") : tr("Détailler automatiquement", "التفصيل تلقائياً", "Add detail automatically")}</button>
                  </div>
                </div>
                {aiError && (
                  <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    {aiErrorMessage(aiError, tr)} {tr("Votre rapport garde le texte affiché : vous pouvez le modifier et l'imprimer.", "يحتفظ تقريرك بالنص المعروض: يمكنك تعديله وطباعته.", "Your report keeps the text shown: you can edit and print it.")}
                  </p>
                )}
                {!can("ai.exam_report") && <p className="text-xs text-muted-foreground">{tr("La rédaction automatique n'est pas incluse dans votre offre ; vous pouvez modifier le texte vous-même.", "التحرير التلقائي غير متضمن في عرضك؛ يمكنك تعديل النص بنفسك.", "Automatic writing is not in your plan; you can edit the text yourself.")}</p>}
              </div>
            )}
            {report.lang !== rlang && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{tr("Les textes sont dans l'autre langue. Rédigez-les à nouveau pour les avoir dans la langue du rapport.", "النصوص محررة باللغة الأخرى. أعد تحريرها لتكون بلغة التقرير.", "The texts are in the other language. Write them again to match the report language.")}</p>}
          </div>

          <details className={card}>
            <summary className="cursor-pointer text-sm font-semibold">4. {tr("Informations de l'en-tête", "معلومات الترويسة", "Header information")}</summary>
            <div className="mt-3 space-y-2">
              {headFields.map((f) => <Field key={f.k} label={f.label}><input className={inputCls} dir="auto" value={settings.head[f.k] ?? ""} placeholder={auto[f.k]} onChange={(e) => change({ head: { ...settings.head, [f.k]: e.target.value } })} /></Field>)}
            </div>
          </details>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented ariaLabel={tr("Affichage", "العرض", "View")} value={view} onChange={(v) => setView(v)} options={[{ value: "preview", label: tr("Aperçu", "معاينة", "Preview") }, { value: "texts", label: tr("Modifier les textes", "تعديل النصوص", "Edit texts") }]} />
            {view === "preview" ? actions : saveState && <span className={cn("text-xs text-muted-foreground", saveState === "error" && "text-rose-600")}>{saveState === "saving" ? tr("Enregistrement…", "جار الحفظ…", "Saving…") : saveState === "saved" ? tr("Enregistré", "تم الحفظ", "Saved") : <button type="button" className="underline" onClick={() => void save()}>{tr("Non enregistré, réessayer", "لم يحفظ، أعد المحاولة", "Not saved, retry")}</button>}</span>}
          </div>
          {(outdated || conflicts.length > 0) && (
            <div role="alert" className="space-y-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {outdated && <p>{tr("Les notes ont changé depuis l'écriture de ce texte.", "تغيرت النقط بعد كتابة هذا النص.", "The marks have changed since this text was written.")}</p>}
              {conflicts.length > 0 && <><p>{tr("Ces phrases ne correspondent pas aux notes :", "هذه الجمل لا توافق النقط:", "These sentences do not match the marks:")}</p><ul dir={report.lang === "ar" ? "rtl" : "ltr"} className="list-disc space-y-0.5 ps-5">{conflicts.slice(0, 4).map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={cn(btn.secondary, "h-8 px-3 text-xs")} onClick={() => put({ ...report, ...draftReport(stats, rlang, settings.model), remarks: undefined, basis })}>{tr("Refaire le texte à partir des notes", "إعادة كتابة النص انطلاقاً من النقط", "Rewrite the text from the marks")}</button>
                {outdated && !conflicts.length && <button type="button" className={cn(btn.ghost, "h-8 px-3 text-xs")} onClick={() => put({ ...report, basis })}>{tr("Garder ce texte", "الاحتفاظ بهذا النص", "Keep this text")}</button>}
              </div>
            </div>
          )}
          {view === "preview" ? (
            <div ref={docRef} className="overflow-hidden rounded-lg border">
              <ReportScaler disabled={exporting}>
                <PaperReportDocument exam={exam} stats={stats} students={students} marks={marks} report={report} lang={rlang} settings={settings} head={head} room={info.room} level={info.level[rlang]} subject={info.subject[rlang]} />
              </ReportScaler>
            </div>
          ) : (
            <Section title={tr("Textes du rapport", "نصوص التقرير", "Report texts")} description={tr("Chaque modèle reprend les textes dont il a besoin.", "يأخذ كل نموذج النصوص التي يحتاجها.", "Each template uses the texts it needs.")}>
          <div className="space-y-5">
            <Field label={tr("Appréciation générale", "تقدير عام", "Overall assessment")}><textarea dir={rdir} rows={4} className={textareaCls} value={report?.summary || ""} onChange={(e) => edit({ summary: e.target.value })} /></Field>
            <Field label={tr("Remarques sur les résultats", "ملاحظات حول النتائج", "Remarks on the results")} hint={report?.remarks ? <button type="button" className="underline" onClick={() => edit({ remarks: undefined })}>{tr("Revenir aux remarques de l'application", "الرجوع إلى ملاحظات التطبيق", "Back to the app's remarks")}</button> : tr("Écrites par l'application à partir des notes. Une idée par ligne.", "يكتبها التطبيق انطلاقاً من النقط. فكرة في كل سطر.", "Written by the app from the marks. One point per line.")}>
              <textarea dir={rdir} rows={5} className={textareaCls} value={(report?.remarks || autoRemarks()).join("\n")} onChange={(e) => edit({ remarks: e.target.value.split("\n") })} />
            </Field>
            {lines(tr("Points acquis", "المكتسبات", "Strengths"), "strengths")}
            <div><h3 className="mb-2 text-sm font-medium">{tr("Erreurs, causes et remédiation", "الأخطاء والأسباب والمعالجة", "Mistakes, causes and remediation")}</h3>
              {table("difficulties", [{ f: "question", label: tr("Question et compétence", "السؤال والمهارة", "Question and skill") }, { f: "errors", label: tr("Erreurs", "الأخطاء", "Mistakes") }, { f: "cause", label: tr("Cause probable", "السبب المحتمل", "Likely cause") }, { f: "remediation", label: tr("Remédiation", "المعالجة", "Remediation") }], { question: "", errors: "", cause: "", remediation: "" }, tr("Ajouter une difficulté", "إضافة صعوبة", "Add a difficulty"))}</div>
            <div><h3 className="mb-1 text-sm font-medium">{tr("Votre avis sur le devoir, après la correction", "رأيك في الفرض بعد التصحيح", "Your view of the test, after marking")}</h3>
              <p className="mb-2 text-xs text-muted-foreground">{tr("Seules les lignes remplies paraissent dans le rapport.", "تظهر في التقرير الأسطر المملوءة فقط.", "Only the rows you fill in appear in the report.")}</p>
              <div className="space-y-2">
                {REVIEW_KEYS.map((k) => {
                  const v = report?.review?.[k] || { ok: "" as ReviewValue, note: "" };
                  const setR = (p: Partial<typeof v>) => edit({ review: { ...report?.review, [k]: { ...v, ...p } } });
                  return (
                    <div key={k} className="grid items-center gap-2 sm:grid-cols-[13rem_9rem_1fr]">
                      <span className="text-sm">{reviewLabel[k]}</span>
                      <select className={inputCls} value={v.ok} aria-label={reviewLabel[k]} onChange={(e) => setR({ ok: e.target.value as ReviewValue })}>
                        <option value="">{tr("Choisir", "اختر", "Choose")}</option><option value="yes">{tr("Adapté", "مناسب", "Suitable")}</option><option value="partly">{tr("En partie", "جزئياً", "Partly")}</option><option value="no">{tr("À revoir", "يحتاج إلى مراجعة", "To revise")}</option>
                      </select>
                      <input dir={rdir} className={inputCls} value={v.note} placeholder={tr("Remarque (facultatif)", "ملاحظة (اختياري)", "Remark (optional)")} onChange={(e) => setR({ note: e.target.value })} />
                    </div>
                  );
                })}
                <Field label={tr("Questions à modifier ou à supprimer", "أسئلة للتعديل أو الحذف", "Questions to change or remove")}><input dir={rdir} className={inputCls} value={report?.reviewNote || ""} onChange={(e) => edit({ reviewNote: e.target.value })} /></Field>
              </div></div>
            <div><h3 className="mb-2 text-sm font-medium">{tr("Soutien après la correction", "الدعم بعد التصحيح", "Support after the correction")}</h3>
              <div className="grid gap-2 sm:grid-cols-3">
                <Field label={tr("Date de correction en classe", "تاريخ التصحيح في القسم", "Date of correction in class")}><input type="date" className={inputCls} value={report?.support?.correction || ""} onChange={(e) => edit({ support: { ...report?.support, correction: e.target.value } })} /></Field>
                <Field label={tr("Type de soutien", "طبيعة الدعم", "Type of support")}><select className={inputCls} value={report?.support?.nature || ""} onChange={(e) => edit({ support: { ...report?.support, nature: e.target.value as any } })}>
                  <option value="">{tr("Choisir", "اختر", "Choose")}</option><option value="class">{tr("Toute la classe", "جماعي", "Whole class")}</option><option value="groups">{tr("Petits groupes", "مجموعات صغرى", "Small groups")}</option><option value="individual">{tr("Individuel", "فردي", "Individual")}</option></select></Field>
                <Field label={tr("Dates des séances", "تواريخ الحصص", "Session dates")}><input dir={rdir} className={inputCls} value={report?.support?.dates || ""} onChange={(e) => edit({ support: { ...report?.support, dates: e.target.value } })} /></Field>
              </div></div>
            <div><h3 className="mb-2 text-sm font-medium">{tr("Plan de remédiation", "خطة المعالجة", "Remediation plan")}</h3>
              {table("plan", [{ f: "period", label: tr("Période", "الفترة", "Period") }, { f: "content", label: tr("Contenu", "المضمون", "Content") }, { f: "target", label: tr("Élèves concernés", "الفئة المستهدفة", "Target students") }, { f: "activities", label: tr("Activités", "الأنشطة", "Activities") }, { f: "indicators", label: tr("Indicateur de réussite", "مؤشر النجاح", "Success indicator") }], { period: "", content: "", target: "", activities: "", indicators: "" }, tr("Ajouter une étape", "إضافة مرحلة", "Add a step"))}</div>
            {lines(tr("Recommandations", "توصيات", "Recommendations"), "recommendations")}
          </div>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
