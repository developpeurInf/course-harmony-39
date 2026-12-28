/**
 * Importer les notes d'un exam depuis un fichier Excel : chaque ligne est associée à un élève par
 * son code Massar, sinon par son nom. Les élèves présents d'un seul côté sont signalés, et rien
 * n'est enregistré avant la vérification du professeur.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Segmented, btn, inputCls } from "@/components/page/PageKit";
import { emptyMark, itemLabel, type PaperExam, type PaperMark } from "@/lib/paperExams";
import { downloadMarksTemplate, markIsEmpty, matchRows, readMarksFile, readRow, sameMark, type ImportChoice, type MarksSheet } from "@/lib/paperImport";
import type { RoomStudent } from "@/lib/roomData";
import { cn } from "@/lib/utils";

type Tr = (fr: string, ar: string, en: string) => string;
const fmt = (v: number) => String(v).replace(".", ",");

export function MarksImportDialog({ open, onOpenChange, exam, students, marks, lang, onImport, tr }: {
  open: boolean; onOpenChange: (o: boolean) => void;
  exam: PaperExam; students: RoomStudent[]; marks: Map<string, PaperMark>; lang: "fr" | "ar" | "en";
  onImport: (rows: { studentId: string; mark: PaperMark }[]) => void; tr: Tr;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<MarksSheet | null>(null);
  const [choice, setChoice] = useState<ImportChoice | null>(null);
  const [manual, setManual] = useState<Record<number, string>>({});
  const [overwrite, setOverwrite] = useState(false);
  const [missingAbsent, setMissingAbsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setSheet(null); setChoice(null); setManual({}); setOverwrite(false); setMissingAbsent(false); setError(""); } }, [open]);

  const load = async (f?: File) => {
    if (!f) return;
    setBusy(true); setError("");
    try {
      const s = await readMarksFile(f, students, exam);
      const items = s.itemCols.length > 0 && s.itemCols.some((c) => c >= 0 && s.rows.some((r) => r.cells[c]));
      setSheet(s); setManual({}); setOverwrite(false); setMissingAbsent(false);
      setChoice({ mode: items ? "items" : "total", totalCol: s.totalCol, totalOn20: s.totalOn20, statusCol: s.statusCol, itemCols: s.itemCols });
    } catch (e: any) {
      setSheet(null); setChoice(null);
      const m = e?.message;
      if (!["NO_STUDENTS", "NO_MARKS", "TOO_BIG", "UNREADABLE"].includes(m)) console.error(e);
      setError(m === "NO_STUDENTS" ? tr("Aucune colonne de noms ou de codes Massar trouvée dans ce fichier.", "لم يتم العثور على عمود للأسماء أو لرموز مسار في هذا الملف.", "No name or Massar code column found in this file.")
        : m === "NO_MARKS" ? tr("Les élèves sont trouvés, mais aucune colonne de notes. Ajoutez une colonne intitulée « Note ».", "تم العثور على التلاميذ دون أي عمود للنقط. أضف عموداً بعنوان «النقطة».", "Students were found, but no marks column. Add a column titled “Mark”.")
        : m === "TOO_BIG" ? tr("Ce fichier est trop lourd (15 Mo au maximum).", "هذا الملف كبير جداً (15 ميغابايت كحد أقصى).", "This file is too large (15 MB maximum).")
        : tr("Ce fichier ne s'ouvre pas. Utilisez un fichier Excel (.xlsx, .xls) ou CSV, sans mot de passe.", "تعذر فتح هذا الملف. استعمل ملف Excel (.xlsx أو .xls) أو CSV بدون كلمة مرور.", "This file cannot be opened. Use an Excel (.xlsx, .xls) or CSV file without a password."));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const lines = useMemo(() => {
    if (!sheet || !choice) return [];
    return matchRows(sheet.rows, students, manual).map((m) => {
      const v = readRow(m.row, choice, exam);
      const old = m.student ? marks.get(m.student.id) : undefined;
      const usable = !!m.student && !m.duplicate && !!v.mark;
      const same = usable && !!old && sameMark(old, v.mark!);
      return { ...m, ...v, old, usable, same, differs: usable && !same && !markIsEmpty(old) };
    });
  }, [sheet, choice, students, manual, exam, marks]);

  const inFile = new Set(lines.map((l) => l.student?.id).filter(Boolean));
  const onlyApp = sheet ? students.filter((s) => !inFile.has(s.id)) : [];
  const onlyExcel = lines.filter((l) => !l.student && !l.skipped);
  const problems = lines.filter((l) => l.student && (l.duplicate || l.invalid.length > 0 || l.nameDiffers));
  const conflicts = lines.filter((l) => l.differs);
  const toSave = lines.filter((l) => l.usable && !l.same && (!l.differs || overwrite));
  const noMark = lines.filter((l) => l.student && !l.duplicate && !l.mark && !l.invalid.length).length;
  const absentees = missingAbsent ? onlyApp.filter((s) => markIsEmpty(marks.get(s.id))) : [];
  const count = toSave.length + absentees.length;

  const shown = (m: PaperMark | null | undefined) => {
    if (!m) return "—";
    if (m.status === "absent") return tr("Absent", "غائب", "Absent");
    if (m.status === "excused") return tr("Justifié", "غياب مبرر", "Justified");
    if (m.total !== null) return fmt(m.total);
    return m.points.some((p) => p !== null) ? tr("incomplète", "غير كاملة", "incomplete") : "—";
  };
  const save = () => {
    onImport([
      ...toSave.map((l) => ({ studentId: l.student!.id, mark: l.mark! })),
      ...absentees.map((s) => ({ studentId: s.id, mark: { ...emptyMark(exam.items.length), status: "absent" as const } })),
    ]);
    onOpenChange(false);
  };
  const set = (p: Partial<ImportChoice>) => setChoice((c) => (c ? { ...c, ...p } : c));
  const assign = (row: number, id: string) => setManual((m) => ({ ...m, [row]: id }));
  const colOptions = (sheet?.columns || []).filter((c) => c.kind === "number" || c.kind === "other")
    .map((c) => <option key={c.index} value={c.index}>{c.label || tr(`Colonne ${c.index + 1}`, `العمود ${c.index + 1}`, `Column ${c.index + 1}`)}</option>);
  const picker = (l: (typeof lines)[number]) => (
    <select className={cn(inputCls, "h-8 w-full sm:w-56")} value={l.student?.id || ""} onChange={(e) => assign(l.row.row, e.target.value)} aria-label={tr(`Élève pour ${l.row.name || l.row.code}`, `التلميذ المقابل لـ ${l.row.name || l.row.code}`, `Student for ${l.row.name || l.row.code}`)}>
      <option value="">{tr("Ne pas importer", "عدم الاستيراد", "Do not import")}</option>
      {students.filter((s) => !inFile.has(s.id) || s.id === l.student?.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
  const box = "rounded-lg border";
  const warn = "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40";
  const who = (l: (typeof lines)[number]) => <span className="min-w-0"><bdi className="text-sm font-medium">{l.row.name || l.row.code}</bdi>{l.row.name && l.row.code && <span className="ms-1.5 text-[11px] text-muted-foreground" dir="ltr">{l.row.code}</span>}<span className="block text-xs text-muted-foreground">{tr(`Ligne ${l.row.row}, note : ${shown(l.mark)}`, `السطر ${l.row.row}، النقطة: ${shown(l.mark)}`, `Row ${l.row.row}, mark: ${shown(l.mark)}`)}</span></span>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("Importer les notes depuis Excel", "استيراد النقط من Excel", "Import marks from Excel")}</DialogTitle>
          <DialogDescription>
            {tr("Chaque note est associée à l'élève par son code Massar, sinon par son nom. Vous vérifiez avant d'enregistrer.",
              "تربط كل نقطة بالتلميذ حسب رمز مسار، وإلا حسب الاسم. يمكنك المراجعة قبل الحفظ.",
              "Each mark is linked to the student by Massar code, or by name. You check before saving.")}
          </DialogDescription>
        </DialogHeader>

        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void load(e.target.files?.[0])} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void load(e.dataTransfer.files?.[0]); }}
          className="flex w-full items-center gap-3 rounded-lg border border-dashed px-4 py-4 text-start transition-colors hover:bg-muted/50">
          {busy ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" /> : <FileSpreadsheet className="h-5 w-5 shrink-0 text-muted-foreground" />}
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{sheet ? <bdi>{sheet.fileName}</bdi> : tr("Choisir le fichier Excel des notes", "اختر ملف Excel الخاص بالنقط", "Choose the Excel marks file")}</span>
            <span className="block text-xs text-muted-foreground">{sheet ? tr(`${sheet.rows.length} élèves dans le fichier. Cliquez pour changer de fichier.`, `عدد التلاميذ في الملف: ${sheet.rows.length}. انقر لتغيير الملف.`, `${sheet.rows.length} students in the file. Click to change it.`) : tr("Votre propre fichier ou celui à remplir ci-dessous (.xlsx, .xls, .csv).", "ملفك الخاص أو الملف الجاهز أسفله (.xlsx أو .xls أو .csv).", "Your own file or the one below (.xlsx, .xls, .csv).")}</span>
          </span>
        </button>
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        {!sheet && (
          <button type="button" className={cn(btn.secondary, "justify-self-start")} onClick={() => void downloadMarksTemplate(exam, students, marks, lang).catch((e) => { console.error(e); toast.error(tr("Le fichier n'a pas pu être créé.", "تعذر إنشاء الملف.", "The file could not be created.")); })}>
            <Download className="h-4 w-4" />{tr("Télécharger le fichier à remplir, avec les noms de la classe", "تنزيل ملف للملء بأسماء القسم", "Download a file to fill, with the class names")}
          </button>
        )}

        {sheet && choice && (
          <div className="min-w-0 space-y-4">
            <div className="space-y-3">
              {exam.items.length > 0 && <Segmented ariaLabel={tr("Notes du fichier", "النقط في الملف", "Marks in the file")} value={choice.mode} onChange={(mode) => set({ mode })}
                options={[{ value: "items", label: tr("Par question", "حسب السؤال", "By question") }, { value: "total", label: tr("Note totale", "النقطة الإجمالية", "Total mark") }]} />}
              {choice.mode === "items" ? (
                <details open={choice.itemCols.some((c) => c < 0)} className="text-sm">
                  <summary className="cursor-pointer text-muted-foreground">{tr(`${choice.itemCols.filter((c) => c >= 0).length} question(s) sur ${exam.items.length} trouvées dans le fichier`, `الأسئلة الموجودة في الملف: ${choice.itemCols.filter((c) => c >= 0).length} من ${exam.items.length}`, `${choice.itemCols.filter((c) => c >= 0).length} of ${exam.items.length} question(s) found in the file`)}</summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {exam.items.map((it, i) => (
                      <Field key={i} label={`${itemLabel(it, lang)} (/${fmt(it.pts)})`}>
                        <select className={cn(inputCls, "h-8")} value={choice.itemCols[i]} onChange={(e) => set({ itemCols: choice.itemCols.map((c, j) => (j === i ? Number(e.target.value) : c)) })}>
                          <option value={-1}>{tr("Aucune colonne", "لا يوجد عمود", "No column")}</option>{colOptions}
                        </select>
                      </Field>
                    ))}
                  </div>
                </details>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={tr("Colonne de la note", "عمود النقطة", "Mark column")}>
                    <select className={inputCls} value={choice.totalCol} onChange={(e) => set({ totalCol: Number(e.target.value) })}>
                      <option value={-1}>{tr("Choisir la colonne", "اختر العمود", "Choose the column")}</option>{colOptions}
                    </select>
                  </Field>
                  {exam.total !== 20 && (
                    <Field label={tr("Dans le fichier, les notes sont", "النقط في الملف", "In the file, marks are")}>
                      <select className={inputCls} value={choice.totalOn20 ? "20" : "t"} onChange={(e) => set({ totalOn20: e.target.value === "20" })}>
                        <option value="t">{tr(`sur ${fmt(exam.total)}`, `على ${fmt(exam.total)}`, `out of ${fmt(exam.total)}`)}</option>
                        <option value="20">{tr("sur 20", "على 20", "out of 20")}</option>
                      </select>
                    </Field>
                  )}
                </div>
              )}
            </div>

            <dl className="grid grid-cols-3 gap-2 text-center">
              {([[inFile.size, tr("élèves associés", "تلاميذ تم ربطهم", "students matched")], [onlyExcel.length, tr("seulement dans Excel", "في Excel فقط", "only in Excel")], [onlyApp.length, tr("seulement dans l'application", "في التطبيق فقط", "only in the app")]] as [number, string][]).map(([v, k], i) => (
                <div key={i} className={cn(box, "p-2", i > 0 && v > 0 && warn)}><dd className="text-xl font-semibold tabular-nums">{v}</dd><dt className="text-xs text-muted-foreground">{k}</dt></div>
              ))}
            </dl>

            {onlyExcel.length > 0 && (
              <section className={cn(box, warn, "p-3")}>
                <h3 className="text-sm font-semibold">{tr("Dans Excel, mais pas dans l'application", "في Excel وليسوا في التطبيق", "In Excel but not in the app")} ({onlyExcel.length})</h3>
                <p className="text-xs text-muted-foreground">{tr("Ces notes ne seront pas importées, sauf si vous choisissez l'élève correspondant.", "لن تستورد هذه النقط إلا إذا اخترت التلميذ المقابل.", "These marks will not be imported unless you pick the matching student.")}</p>
                <ul className="mt-2 max-h-60 divide-y divide-amber-200 overflow-y-auto dark:divide-amber-900">
                  {onlyExcel.map((l) => (
                    <li key={l.row.row} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      {who(l)}
                      <span className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        {l.close && <button type="button" className={cn(btn.secondary, "h-8 text-xs")} onClick={() => assign(l.row.row, l.close!.id)}><Check className="h-3.5 w-3.5" />{tr("C'est", "هو", "This is")} <bdi>{l.close.name}</bdi></button>}
                        {picker(l)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {onlyApp.length > 0 && (
              <section className={cn(box, warn, "p-3")}>
                <h3 className="text-sm font-semibold">{tr("Dans l'application, mais pas dans Excel", "في التطبيق وليسوا في Excel", "In the app but not in Excel")} ({onlyApp.length})</h3>
                <p className="mt-1 text-sm">{onlyApp.map((s, i) => <span key={s.id}>{i > 0 && tr(", ", "، ", ", ")}<bdi>{s.name}</bdi></span>)}</p>
                {onlyApp.some((s) => markIsEmpty(marks.get(s.id))) && <label className="mt-2 flex items-center gap-2 text-sm"><Checkbox checked={missingAbsent} onCheckedChange={(v) => setMissingAbsent(!!v)} />{tr("Les noter absents à cet exam", "تسجيلهم غائبين في هذا الفرض", "Mark them absent for this exam")}</label>}
              </section>
            )}
            {problems.length > 0 && (
              <section className={cn(box, warn, "p-3")}>
                <h3 className="text-sm font-semibold">{tr("À vérifier", "للمراجعة", "To check")} ({problems.length})</h3>
                <ul className="mt-1 max-h-60 divide-y divide-amber-200 overflow-y-auto dark:divide-amber-900">
                  {problems.map((l) => (
                    <li key={l.row.row} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="min-w-0">{who(l)}<span className="block text-xs text-amber-900 dark:text-amber-200">
                        {l.duplicate ? tr(`Deux lignes pour ${l.student!.name} : gardez-en une seule, l'autre sur « Ne pas importer ».`, `سطران للتلميذ ${l.student!.name}: احتفظ بواحد واختر «عدم الاستيراد» للآخر.`, `Two rows for ${l.student!.name}: keep one, set the other to “Do not import”.`)
                          : l.invalid.length ? <>{tr("Note refusée, elle ne sera pas importée : ", "نقطة مرفوضة ولن تستورد: ", "Mark refused, it will not be imported: ")}<bdi>{l.invalid.join(" ; ")}</bdi></>
                          : tr(`Le code est celui de ${l.student!.name}, mais le nom est différent.`, `الرمز يخص ${l.student!.name} لكن الاسم مختلف.`, `The code belongs to ${l.student!.name}, but the name is different.`)}
                      </span></span>
                      {(l.duplicate || l.nameDiffers) && picker(l)}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {conflicts.length > 0 && (
              <label className={cn("flex items-start gap-2 rounded-md border p-3 text-sm", warn)}>
                <Checkbox className="mt-0.5" checked={overwrite} onCheckedChange={(v) => setOverwrite(!!v)} />
                <span>{tr(`${conflicts.length} élève(s) ont déjà une autre note ou une absence dans l'application. Cochez pour les remplacer.`, `لدى بعض التلاميذ نقطة أخرى أو غياب مسجل في التطبيق (${conflicts.length}). ضع علامة للاستبدال.`, `${conflicts.length} student(s) already have a different mark or an absence in the app. Tick to replace them.`)}</span>
              </label>
            )}

            <div className="max-h-72 overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-xs text-muted-foreground"><tr>
                  <th className="px-3 py-2 text-start font-medium">{tr("Dans Excel", "في Excel", "In Excel")}</th>
                  <th className="px-3 py-2 text-start font-medium">{tr("Dans l'application", "في التطبيق", "In the app")}</th>
                  <th className="px-3 py-2 text-center font-medium"><bdi>{tr(`Note /${fmt(exam.total)}`, `النقطة /${fmt(exam.total)}`, `Mark /${fmt(exam.total)}`)}</bdi></th>
                </tr></thead>
                <tbody className="divide-y">
                  {lines.filter((l) => l.student || l.skipped).map((l) => (
                    <tr key={l.row.row}>
                      <td className="px-3 py-1.5"><bdi>{l.row.name || l.row.code}</bdi></td>
                      <td className="px-3 py-1.5">{l.how !== "code" && l.how !== "name" ? picker(l) : <><bdi>{l.student!.name}</bdi> <span className="text-[11px] text-muted-foreground">{l.how === "code" ? tr("par code", "بالرمز", "by code") : tr("par nom", "بالاسم", "by name")}</span></>}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-center tabular-nums">
                        {l.differs && <span className={cn("me-1.5 text-muted-foreground", overwrite && "line-through")}>{shown(l.old)}</span>}
                        {l.usable && (!l.differs || overwrite) ? <strong>{shown(l.mark)}</strong> : !l.differs && <span className="text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {noMark > 0 && <p className="text-xs text-muted-foreground">{tr(`${noMark} élève(s) sans note dans le fichier : rien ne change pour eux.`, `تلاميذ بدون نقطة في الملف: ${noMark}. لن يتغير شيء بالنسبة لهم.`, `${noMark} student(s) without a mark in the file: nothing changes for them.`)}</p>}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tr("Annuler", "إلغاء", "Cancel")}</Button>
          {sheet && <Button className="gap-1.5" onClick={save} disabled={busy || !count}><Upload className="h-4 w-4" />{count ? tr(`Enregistrer ${count} élève(s)`, `حفظ ${count} تلميذ`, `Save ${count} student(s)`) : tr("Rien à enregistrer", "لا شيء للحفظ", "Nothing to save")}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
