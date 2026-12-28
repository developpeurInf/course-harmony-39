/**
 * Fiche d'un exam sur papier : titre, date, semestre, coefficient et barème. Le barème vient d'un
 * sujet créé avec l'IA, ou se tape exercice par exercice (« 1 ; 1,5 ; 2 »), ou se réduit à la note totale.
 */
import { useMemo, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Segmented, btn, inputCls } from "@/components/page/PageKit";
import type { ExamJob } from "@/lib/proposed/aiExam";
import { itemsFromJob, parseScale, r2, termOf, type PaperExam, type PaperItem } from "@/lib/paperExams";
import { cn } from "@/lib/utils";

type Tr = (fr: string, ar: string, en: string) => string;
export type PaperExamDraft = Pick<PaperExam, "title" | "exam_date" | "term" | "coef" | "total" | "items" | "zero_unjustified" | "exam_job_id">;
type Mode = "job" | "scale" | "total";
interface ExRow { title: string; raw: string }

const num = (v: number) => String(r2(v)).replace(".", ",");
const rowsOf = (items: PaperItem[]): ExRow[] => {
  const m = new Map<number, ExRow>();
  items.forEach((it) => {
    const e = m.get(it.ex) || { title: it.exTitle || "", raw: "" };
    e.raw = e.raw ? `${e.raw} ; ${num(it.pts)}` : num(it.pts);
    m.set(it.ex, e);
  });
  return [...m.values()];
};

export function PaperExamForm({ initial, jobs = [], initialJob, usedPoints, submitLabel, busy, onSubmit, onCancel, tr }: {
  initial: PaperExamDraft;
  jobs?: ExamJob[];
  initialJob?: string | null;
  /** modification : points déjà saisis, le plus haut par question (le nombre de questions est alors figé) */
  usedPoints?: { count: number; max: number[]; total: number } | null;
  submitLabel: string;
  busy: boolean;
  onSubmit: (d: PaperExamDraft) => void;
  onCancel: () => void;
  tr: Tr;
}) {
  const first = jobs.find((j) => j.id === initialJob);
  const [title, setTitle] = useState(initial.title);
  const [date, setDate] = useState(initial.exam_date);
  const [term, setTerm] = useState(initial.term);
  const [coef, setCoef] = useState(num(initial.coef));
  const [zero, setZero] = useState(initial.zero_unjustified);
  const [mode, setMode] = useState<Mode>(first ? "job" : initial.items.length || !usedPoints ? "scale" : "total");
  const [jobId, setJobId] = useState(first?.id || "");
  // questions d'origine : leur énoncé est gardé tant que le nombre de questions ne change pas
  const [source, setSource] = useState<PaperItem[]>(first ? itemsFromJob(first) : initial.items);
  const [rows, setRows] = useState<ExRow[]>(() => rowsOf(first ? itemsFromJob(first) : initial.items).concat(first || initial.items.length ? [] : [{ title: "", raw: "" }]));
  const [total, setTotal] = useState(num(initial.total));
  const [tried, setTried] = useState(false);

  const pickJob = (id: string) => {
    setJobId(id);
    const j = jobs.find((x) => x.id === id);
    const it = j ? itemsFromJob(j) : [];
    setSource(it); setRows(rowsOf(it));
  };
  const setMode_ = (m: Mode) => {
    setMode(m);
    if (m === "job") pickJob(jobId || jobs[0]?.id || "");
    if (m === "scale") { setSource([]); setRows((r) => (r.length ? r : [{ title: "", raw: "" }])); }
  };

  const parsed = rows.map((r) => (r.raw.trim() ? parseScale(r.raw) : []));
  const bad = parsed.map((p) => p === null);
  const items = useMemo<PaperItem[]>(() => {
    let ex = 0;
    const list = parsed.flatMap((p, i) => {
      if (!p?.length) return [];
      ex += 1;
      return p.map((pts, j) => ({ ex, q: j + 1, pts, ...(rows[i].title.trim() ? { exTitle: rows[i].title.trim().slice(0, 120) } : {}) }));
    });
    return list.length === source.length ? list.map((it, k) => ({ ...it, ...(source[k].text ? { text: source[k].text } : {}) })) : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, source]);
  const sum = mode === "total" ? Number(total.replace(",", ".")) : r2(items.reduce((a, i) => a + i.pts, 0));
  const c = Number(coef.replace(",", "."));

  const locked = !!usedPoints?.count;
  const problem = !title.trim() ? tr("Donnez un titre au devoir.", "أدخل عنوان الفرض.", "Give the test a title.")
    : !date ? tr("Choisissez la date du devoir.", "اختر تاريخ الفرض.", "Pick the test date.")
    : !(c >= 0 && c <= 20) || !coef.trim() ? tr("Le coefficient doit être un nombre entre 0 et 20.", "يجب أن يكون المعامل عدداً بين 0 و20.", "The weight must be a number from 0 to 20.")
    : mode !== "total" && bad.some(Boolean) ? tr("Écrivez les points de chaque question séparés par « ; », par exemple 1 ; 1,5 ; 2.", "اكتب نقط كل سؤال مفصولة بـ « ; »، مثلاً 1 ; 1,5 ; 2.", "Write the points of each question separated by “;”, for example 1 ; 1.5 ; 2.")
    : !(sum > 0) ? tr("Le barème est vide.", "سلم التنقيط فارغ.", "The marking scale is empty.")
    : locked && mode !== "total" && items.length !== usedPoints!.max.length ? tr(`Des points sont déjà saisis : gardez ${usedPoints!.max.length} questions.`, `تم إدخال نقط من قبل: احتفظ بنفس عدد الأسئلة (${usedPoints!.max.length}).`, `Points are already entered: keep ${usedPoints!.max.length} questions.`)
    : locked && (sum < usedPoints!.total || mode !== "total" && items.some((it, i) => it.pts < usedPoints!.max[i])) ? tr("Un élève a déjà plus de points que ce nouveau barème.", "لدى تلميذ نقط أكثر من هذا السلم الجديد.", "A student already has more points than this new scale.")
    : null;

  const submit = () => {
    setTried(true);
    if (problem) return;
    onSubmit({ title: title.trim(), exam_date: date, term, coef: c, total: sum, items: mode === "total" ? [] : items, zero_unjustified: zero, exam_job_id: mode === "job" ? jobId || null : usedPoints ? initial.exam_job_id : null });
  };
  const jobLabel = (j: ExamJob) => {
    const d = new Date(j.created_at).toLocaleDateString(tr("fr-FR", "ar-MA", "en-GB"), { day: "numeric", month: "short" });
    const topics = (j.setup?.chapterTitles?.length ? j.setup.chapterTitles : j.setup?.modelChapters || []).join(", ");
    return `${d} : ${topics || j.setup?.modelTitle || tr("sujet généré", "موضوع منجز", "generated paper")}`.slice(0, 110);
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={tr("Titre", "العنوان", "Title")} className="sm:col-span-2 lg:col-span-1"><input className={inputCls} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={tr("Date du devoir", "تاريخ الفرض", "Test date")}><input type="date" className={inputCls} value={date} onChange={(e) => { setDate(e.target.value); if (e.target.value) setTerm(termOf(e.target.value)); }} /></Field>
        <Field label={tr("Semestre", "الدورة", "Term")}>
          <select className={inputCls} value={term} onChange={(e) => setTerm(e.target.value as "S1" | "S2")}>
            <option value="S1">{tr("1er semestre", "الدورة الأولى", "Semester 1")}</option>
            <option value="S2">{tr("2e semestre", "الدورة الثانية", "Semester 2")}</option>
          </select>
        </Field>
        <Field label={tr("Coefficient dans le carnet", "المعامل في دفتر النقط", "Weight in the gradebook")}><input className={inputCls} inputMode="decimal" value={coef} onChange={(e) => setCoef(e.target.value)} /></Field>
      </div>

      <div className="space-y-3">
        {!locked && (
          <Segmented<Mode> ariaLabel={tr("Barème", "سلم التنقيط", "Marking scale")} value={mode} onChange={setMode_}
            options={[
              ...(jobs.length ? [{ value: "job" as Mode, label: tr("Barème d'un sujet créé", "سلم موضوع منجز", "From a generated paper") }] : []),
              { value: "scale", label: tr("Points par question", "النقط حسب السؤال", "Points per question") },
              { value: "total", label: tr("Note totale seulement", "النقطة الإجمالية فقط", "Total mark only") },
            ]} />
        )}
        {mode === "job" && !locked && jobs.length > 0 && (
          <Field label={tr("Sujet", "الموضوع", "Paper")}>
            <select className={inputCls} value={jobId} onChange={(e) => pickJob(e.target.value)}>
              {jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
            </select>
          </Field>
        )}
        {mode === "total" ? (
          <Field label={tr("Noté sur", "على", "Out of")} className="max-w-[10rem]"
            hint={tr("Sans points par question, le rapport n'indique pas les questions difficiles.", "بدون نقط حسب السؤال لا يحدد التقرير الأسئلة الصعبة.", "Without points per question, the report cannot show the hard questions.")}>
            <input className={inputCls} inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
          </Field>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">{tr("Pour chaque exercice, écrivez les points de ses questions dans l'ordre, séparés par « ; ».", "لكل تمرين، اكتب نقط أسئلته بالترتيب مفصولة بـ « ; ».", "For each exercise, write the points of its questions in order, separated by “;”.")}</p>
            {rows.map((r, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="w-24 shrink-0 text-sm">{tr("Exercice", "التمرين", "Exercise")} {i + 1}</span>
                <input className={cn(inputCls, "min-w-[10rem] flex-1", bad[i] && "border-rose-500")} dir="ltr" value={r.raw} placeholder="1 ; 1,5 ; 2" aria-invalid={bad[i]}
                  aria-label={tr(`Points de l'exercice ${i + 1}`, `نقط التمرين ${i + 1}`, `Points of exercise ${i + 1}`)}
                  onChange={(e) => setRows((l) => l.map((x, k) => (k === i ? { ...x, raw: e.target.value } : x)))} />
                <input className={cn(inputCls, "min-w-[8rem] flex-1")} value={r.title} placeholder={tr("Thème (facultatif)", "الموضوع (اختياري)", "Topic (optional)")}
                  aria-label={tr(`Thème de l'exercice ${i + 1}`, `موضوع التمرين ${i + 1}`, `Topic of exercise ${i + 1}`)}
                  onChange={(e) => setRows((l) => l.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
                <span className="w-14 text-end text-xs tabular-nums text-muted-foreground" dir="ltr">{parsed[i]?.length ? `${num(parsed[i]!.reduce((a, b) => a + b, 0))} pts` : ""}</span>
                {!locked && <button type="button" className={btn.icon} disabled={rows.length === 1} onClick={() => setRows((l) => l.filter((_, k) => k !== i))} aria-label={tr("Retirer l'exercice", "حذف التمرين", "Remove exercise")}><X className="h-4 w-4" /></button>}
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!locked ? <button type="button" className={cn(btn.ghost, "h-8 px-2 text-xs")} onClick={() => setRows((l) => [...l, { title: "", raw: "" }])}><Plus className="h-3.5 w-3.5" />{tr("Ajouter un exercice", "إضافة تمرين", "Add an exercise")}</button> : <span />}
              <p className="text-sm">{tr("Total", "المجموع", "Total")} : <strong className="tabular-nums" dir="ltr">{num(sum)}</strong>
                {sum > 0 && sum !== 20 && <span className="ms-2 text-xs text-amber-700 dark:text-amber-300">{tr("Les notes seront ramenées sur 20 pour Massar.", "ستحول النقط إلى 20 من أجل مسار.", "Marks will be converted to /20 for Massar.")}</span>}
              </p>
            </div>
          </div>
        )}
      </div>

      <label className="flex items-start gap-2 text-sm">
        <Checkbox className="mt-0.5" checked={zero} onCheckedChange={(v) => setZero(!!v)} />
        <span>{tr("Une absence non justifiée compte zéro", "الغياب غير المبرر يحتسب صفراً", "An unjustified absence counts as zero")}
          <span className="block text-xs text-muted-foreground">{tr("Une absence justifiée reste sans note, en attendant le devoir de rattrapage.", "الغياب المبرر يبقى بدون نقطة في انتظار فرض الاستدراك.", "A justified absence stays without a mark until the make-up test.")}</span>
        </span>
      </label>

      {tried && problem && <p role="alert" className="text-sm text-rose-600">{problem}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={btn.secondary} onClick={onCancel}>{tr("Annuler", "إلغاء", "Cancel")}</button>
        <button type="submit" className={btn.primary} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{submitLabel}</button>
      </div>
    </form>
  );
}
