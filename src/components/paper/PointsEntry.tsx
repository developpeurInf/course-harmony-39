/**
 * Saisie des notes, au choix : les points de chaque question, ou directement la note totale.
 * Par question : sur ordinateur, un tableau élèves × questions (Entrée passe à la question
 * suivante) ; sur téléphone, une copie à la fois avec des boutons 0, la moitié, tout.
 * La note est calculée seule et part au carnet quand la copie est complète.
 */
import { memo, useEffect, useState, type KeyboardEvent } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { MathText } from "@/components/math/MathContent";
import { Segmented, btn, inputCls } from "@/components/page/PageKit";
import type { RoomStudent } from "@/lib/roomData";
import { emptyMark, hasPoints, isDirect, isPresent, itemLabel, parsePoints, partialSum, r2, sumPoints, type PaperExam, type PaperMark } from "@/lib/paperExams";
import { cn } from "@/lib/utils";

type Tr = (fr: string, ar: string, en: string) => string;
type Lang = "fr" | "ar" | "en";
const num = (v: number | null) => (v === null ? "" : String(r2(v)).replace(".", ","));

/** case de points : texte libre pendant la frappe, contrôlé à la sortie */
function PointCell({ value, max, onSave, label, className, tr }: { value: number | null; max: number; onSave: (v: number | null) => void; label: string; className?: string; tr: Tr }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (raw: string) => {
    const v = /^[+*]$/.test(raw.trim()) ? max : parsePoints(raw, max);
    if (v === undefined) {
      toast.error(tr(`Points entre 0 et ${num(max)}.`, `النقط بين 0 و ${num(max)}.`, `Points from 0 to ${num(max)}.`));
      setDraft(null);
      return;
    }
    setDraft(null);
    if (v !== value) onSave(v);
  };
  return (
    <input className={cn("h-8 w-14 rounded-md border bg-background text-center text-sm tabular-nums outline-none focus:ring-2 focus:ring-primary", className)}
      data-cell inputMode="decimal" dir="ltr" aria-label={label} value={draft ?? num(value)}
      onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (draft !== null) commit(draft); }} />
  );
}

/** Entrée : question suivante ; flèches haut et bas : élève précédent ou suivant */
function moveFocus(e: KeyboardEvent<HTMLElement>) {
  if (!(e.target as HTMLElement).matches("[data-cell]")) return;
  const all = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>("[data-cell]"));
  const i = all.indexOf(e.target as HTMLInputElement);
  const perRow = (e.target as HTMLElement).closest("tr")?.querySelectorAll("[data-cell]").length || 1;
  const next = e.key === "Enter" ? i + 1 : e.key === "ArrowDown" ? i + perRow : e.key === "ArrowUp" ? i - perRow : -1;
  if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  if (all[next]) all[next].focus(); else (e.target as HTMLElement).blur();
}

const withPoint = (m: PaperMark, i: number, v: number | null): PaperMark => {
  const points = m.points.map((p, k) => (k === i ? v : p));
  return { ...m, points, total: sumPoints(points) };
};
const zeroBlanks = (m: PaperMark): PaperMark => { const points = m.points.map((p) => p ?? 0); return { ...m, points, total: sumPoints(points) }; };

const statusText = (m: PaperMark, tr: Tr) => (m.status === "absent" ? tr("Absent", "غائب", "Absent") : m.status === "excused" ? tr("Absence justifiée", "غياب مبرر", "Justified absence") : "");

const Row = memo(function Row({ student, mark, exam, byTotal, lang, onMark, tr }: { student: RoomStudent; mark: PaperMark; exam: PaperExam; byTotal: boolean; lang: Lang; onMark: (id: string, m: PaperMark) => void; tr: Tr }) {
  const here = isPresent(mark.status);
  const started = hasPoints(mark);
  return (
    <tr className="hover:bg-muted/30">
      <td className="sticky start-0 z-10 max-w-[12rem] truncate bg-card px-3 py-1 font-medium"><bdi>{student.name}</bdi></td>
      {!here ? (
        <td colSpan={byTotal ? 1 : exam.items.length} className="px-3 py-1.5 text-sm text-muted-foreground">{statusText(mark, tr)}</td>
      ) : byTotal ? (
        <td className="px-1 py-1 text-center">
          {started ? <span className="text-sm"><strong className="tabular-nums" dir="ltr">{mark.total !== null ? num(mark.total) : `${num(partialSum(mark.points))}…`}</strong> <span className="text-xs text-muted-foreground">{tr("saisie par question", "حسب الأسئلة", "entered by question")}</span></span>
            : <PointCell className="w-20" value={mark.total} max={exam.total} tr={tr} label={student.name} onSave={(v) => onMark(student.id, { ...mark, total: v })} />}
        </td>
      ) : isDirect(mark) ? (
        <td colSpan={exam.items.length} className="px-3 py-1 text-sm text-muted-foreground">{tr("Note totale donnée directement.", "أدخلت النقطة الإجمالية مباشرة.", "Total mark given directly.")}{" "}
          <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onMark(student.id, { ...mark, total: null })}>{tr("Effacer et saisir par question", "حذفها والإدخال حسب الأسئلة", "Clear it and enter by question")}</button></td>
      ) : exam.items.map((it, i) => (
        <td key={i} className={cn("px-1 py-1 text-center", i > 0 && exam.items[i - 1].ex !== it.ex && "border-s")}>
          <PointCell value={mark.points[i]} max={it.pts} tr={tr} label={`${student.name}, ${itemLabel(it, lang)}`} onSave={(v) => onMark(student.id, withPoint(mark, i, v))} />
        </td>
      ))}
      {!byTotal && (
        <td className="whitespace-nowrap border-s px-3 py-1 text-center tabular-nums" dir="ltr">
          {!here ? "" : mark.total !== null ? <strong>{num(mark.total)}</strong> : started ? (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              {num(partialSum(mark.points))}…
              <button type="button" tabIndex={-1} className="rounded border px-1.5 py-0.5 text-[11px] hover:bg-muted hover:text-foreground" onClick={() => onMark(student.id, zeroBlanks(mark))}>{tr("vides = 0", "الفارغ = 0", "blanks = 0")}</button>
            </span>
          ) : <span className="text-muted-foreground">—</span>}
        </td>
      )}
    </tr>
  );
});

export function PointsEntry({ exam, students, marks, onMark, lang, tr }: {
  exam: PaperExam; students: RoomStudent[]; marks: Map<string, PaperMark>; onMark: (id: string, m: PaperMark) => void; lang: Lang; tr: Tr;
}) {
  const n = exam.items.length;
  // choix du professeur ; au retour, on reprend la façon de saisir déjà utilisée
  const [mode, setMode] = useState<"question" | "total">(() => { const l = [...marks.values()]; return l.some(isDirect) && !l.some(hasPoints) ? "total" : "question"; });
  const byTotal = n === 0 || mode === "total";
  const get = (id: string) => marks.get(id) || emptyMark(n);
  const [empties] = useState(() => new Map<string, PaperMark>());
  // même objet d'un rendu à l'autre pour les élèves sans saisie (lignes non redessinées)
  const stable = (id: string) => { const m = marks.get(id); if (m) return m; if (!empties.has(id)) empties.set(id, emptyMark(n)); return empties.get(id)!; };
  const here = students.filter((s) => isPresent(get(s.id).status));
  const done = here.filter((s) => get(s.id).total !== null).length;

  const exs = [...new Set(exam.items.map((i) => i.ex))].map((ex) => ({ ex, items: exam.items.filter((i) => i.ex === ex) }));

  // téléphone : une copie à la fois
  const [cur, setCur] = useState("");
  useEffect(() => {
    if (!cur || !here.some((s) => s.id === cur)) setCur((here.find((s) => get(s.id).total === null) || here[0])?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here.length]);
  const idx = here.findIndex((s) => s.id === cur);
  const st = here[idx];
  const m = st ? get(st.id) : null;

  return (
    <div className="space-y-3">
      {n > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Segmented<"question" | "total"> ariaLabel={tr("Façon de saisir", "طريقة الإدخال", "Entry mode")} value={mode} onChange={setMode}
            options={[{ value: "question", label: tr("Par question", "حسب الأسئلة", "By question") }, { value: "total", label: tr("Note totale", "النقطة الإجمالية", "Total mark") }]} />
          {mode === "total" && <span className="text-xs text-muted-foreground">{tr("Plus rapide, mais le rapport ne montrera pas la réussite par question pour ces copies.", "أسرع، لكن التقرير لن يبين نسبة النجاح حسب السؤال لهذه الأوراق.", "Faster, but the report will not show success by question for these papers.")}</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{tr(`${done} copies corrigées sur ${here.length}`, `الأوراق المصححة: ${done} من ${here.length}`, `${done} of ${here.length} papers marked`)}</span>
        <span className="hidden text-xs text-muted-foreground md:inline">{byTotal ? tr("Entrée : élève suivant.", "Entrée: التلميذ الموالي.", "Enter: next student.") : tr("Entrée : question suivante. « + » : tous les points. Laissez vide ce qui n'est pas encore corrigé.", "Entrée: السؤال الموالي. « + »: كل النقط. اترك فارغاً ما لم يصحح بعد.", "Enter: next question. “+”: full points. Leave blank what is not marked yet.")}</span>
      </div>

      <div className="hidden max-h-[70vh] overflow-auto rounded-lg border bg-card md:block" onKeyDown={moveFocus}>
        <table className="w-full min-w-max text-sm">
          <thead className="sticky top-0 z-20 bg-muted text-xs">
            {!byTotal && (
              <tr>
                <th className="sticky start-0 z-10 bg-muted" />
                {exs.map((e) => <th key={e.ex} colSpan={e.items.length} className="max-w-[12rem] truncate border-s px-2 pt-2 text-center font-semibold" title={e.items[0].exTitle}>{tr("Ex.", "ت", "Ex.")} {e.ex}{e.items[0].exTitle && e.items.length > 1 ? ` : ${e.items[0].exTitle}` : ""}</th>)}
                <th className="border-s" />
              </tr>
            )}
            <tr>
              <th className="sticky start-0 z-10 bg-muted px-3 py-2 text-start font-semibold">{tr("Élève", "التلميذ", "Student")}</th>
              {!byTotal ? exam.items.map((it, i) => (
                <th key={i} className={cn("px-1 py-2 text-center font-medium", (i === 0 || exam.items[i - 1].ex !== it.ex) && "border-s")}>{tr("Q", "س", "Q")}{it.q}<div className="font-normal text-muted-foreground" dir="ltr">/{num(it.pts)}</div></th>
              )) : <th className="px-2 py-2 text-center font-semibold">{tr("Note", "النقطة", "Mark")} <span dir="ltr">/{num(exam.total)}</span></th>}
              {!byTotal && <th className="border-s px-3 py-2 text-center font-semibold">{tr("Note", "النقطة", "Mark")}<div className="font-normal text-muted-foreground" dir="ltr">/{num(exam.total)}</div></th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {students.map((s) => <Row key={s.id} student={s} mark={stable(s.id)} exam={exam} byTotal={byTotal} lang={lang} onMark={onMark} tr={tr} />)}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {!st || !m ? <p className="text-sm text-muted-foreground">{tr("Aucun élève présent.", "لا يوجد أي تلميذ حاضر.", "No student present.")}</p> : (
          <>
            <div className="flex items-center gap-2">
              <button type="button" className={cn(btn.secondary, "h-11 w-11 shrink-0 px-0")} disabled={idx <= 0} onClick={() => setCur(here[idx - 1].id)} aria-label={tr("Copie précédente", "الورقة السابقة", "Previous paper")}><ChevronLeft className="h-5 w-5 rtl:rotate-180" /></button>
              <select className={cn(inputCls, "h-11 min-w-0 flex-1")} value={cur} onChange={(e) => setCur(e.target.value)} aria-label={tr("Élève", "التلميذ", "Student")}>
                {here.map((s) => { const x = get(s.id); return <option key={s.id} value={s.id}>{s.name}{x.total !== null ? ` (${num(x.total)})` : ""}</option>; })}
              </select>
              <button type="button" className={cn(btn.secondary, "h-11 w-11 shrink-0 px-0")} disabled={idx >= here.length - 1} onClick={() => setCur(here[idx + 1].id)} aria-label={tr("Copie suivante", "الورقة الموالية", "Next paper")}><ChevronRight className="h-5 w-5 rtl:rotate-180" /></button>
            </div>
            {byTotal && hasPoints(m) ? (
              <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">{tr("Cette copie est saisie par question.", "هذه الورقة مدخلة حسب الأسئلة.", "This paper is entered by question.")}</p>
            ) : !byTotal && isDirect(m) ? (
              <div className="space-y-2 rounded-lg border bg-card p-4 text-sm text-muted-foreground"><p>{tr("Note totale donnée directement.", "أدخلت النقطة الإجمالية مباشرة.", "Total mark given directly.")}</p>
                <button type="button" className={btn.secondary} onClick={() => onMark(st.id, { ...m, total: null })}>{tr("Effacer et saisir par question", "حذفها والإدخال حسب الأسئلة", "Clear it and enter by question")}</button></div>
            ) : byTotal ? (
              <div className="flex items-center justify-center gap-2 rounded-lg border bg-card p-4 text-lg" dir="ltr"><PointCell key={cur} className="h-12 w-28 text-lg" value={m.total} max={exam.total} tr={tr} label={st.name} onSave={(v) => onMark(st.id, { ...m, total: v })} />/ {num(exam.total)}</div>
            ) : (
              <ul className="divide-y rounded-lg border bg-card">
                {exam.items.map((it, i) => (
                  <li key={i} className="space-y-1.5 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{itemLabel(it, lang)}</span>
                      <span className="flex items-center gap-1" dir="ltr">
                        {[...new Set([0, r2(it.pts / 2), it.pts])].map((v) => (
                          <button key={v} type="button" aria-pressed={m.points[i] === v} onClick={() => onMark(st.id, withPoint(m, i, v))}
                            className={cn("h-10 min-w-[2.75rem] rounded-md border px-2 text-sm tabular-nums", m.points[i] === v ? "border-primary bg-primary text-primary-foreground" : "bg-background")}>{num(v)}</button>
                        ))}
                        <PointCell key={`${cur}-${i}`} className="h-10 w-14" value={m.points[i]} max={it.pts} tr={tr} label={`${st.name}, ${itemLabel(it, lang)}`} onSave={(v) => onMark(st.id, withPoint(m, i, v))} />
                      </span>
                    </div>
                    {it.text && <div dir="auto" className="line-clamp-2 text-xs text-muted-foreground"><MathText text={it.text} /></div>}
                  </li>
                ))}
              </ul>
            )}
            <div className="sticky bottom-0 flex items-center justify-between gap-2 rounded-lg border bg-card p-3 shadow-sm">
              <span className="text-sm">{tr("Note", "النقطة", "Mark")} : <strong className="text-lg tabular-nums" dir="ltr">{num(m.total ?? partialSum(m.points))}/{num(exam.total)}</strong></span>
              {!byTotal && m.total === null && hasPoints(m) ? <button type="button" className={btn.secondary} onClick={() => onMark(st.id, zeroBlanks(m))}>{tr("Vides = 0", "الفارغ = 0", "Blanks = 0")}</button>
                : m.total !== null && idx < here.length - 1 ? <button type="button" className={btn.primary} onClick={() => setCur(here[idx + 1].id)}><Check className="h-4 w-4" />{tr("Copie suivante", "الورقة الموالية", "Next paper")}</button> : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
