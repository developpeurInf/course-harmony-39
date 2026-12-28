/**
 * Remplir le fichier Massar : le professeur dépose le fichier Excel exporté de Massar, choisit la
 * colonne, vérifie l'aperçu, puis télécharge le même fichier avec les notes. L'association se fait
 * par code Massar, jamais par l'ordre des lignes.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, inputCls } from "@/components/page/PageKit";
import { downloadBlob } from "@/lib/download";
import { fillMassarFile, normCode, readMassarFile, type MassarSheet } from "@/lib/massarFile";
import type { RoomStudent } from "@/lib/roomData";
import { cn } from "@/lib/utils";

type Tr = (fr: string, ar: string, en: string) => string;
export interface MassarSource {
  key: string;
  label: string;
  /** note sur 20 ; null = à laisser vide dans Massar (absent, copie non corrigée) */
  get: (studentId: string) => number | null;
}
const round = (v: number) => Math.round(v * 100) / 100;
const fmt = (v: number) => String(round(v)).replace(".", ",");

export function MassarFillDialog({ open, onOpenChange, students, sources, initialSource, tr }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  students: RoomStudent[];
  sources: MassarSource[];
  initialSource?: string;
  tr: Tr;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<MassarSheet | null>(null);
  const [col, setCol] = useState("");
  const [src, setSrc] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [manual, setManual] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSheet(null); setCol(""); setOverwrite(false); setManual({});
    setSrc(initialSource || sources[0]?.key || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSource]);

  const source = sources.find((s) => s.key === src);

  const load = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const s = await readMassarFile(f, students.map((x) => x.username || ""));
      setSheet(s); setManual({}); setOverwrite(false);
      // une seule colonne de notes : choisie d'office ; sinon le professeur choisit
      const hint = s.columns.filter((c) => c.suggested);
      setCol(hint.length === 1 ? hint[0].col : s.columns.length === 1 ? s.columns[0].col : "");
    } catch (e: any) {
      setSheet(null);
      toast.error(e?.message === "NO_CODES"
        ? tr("Aucun code Massar trouvé dans ce fichier. Choisissez le fichier de notes exporté de Massar.", "لم يتم العثور على أي رمز مسار في هذا الملف. اختر ملف النقط المصدر من مسار.", "No Massar code found in this file. Pick the marks file exported from Massar.")
        : tr("Ce fichier ne s'ouvre pas. Il faut le fichier Excel (.xlsx) exporté de Massar.", "تعذر فتح هذا الملف. المطلوب ملف Excel (.xlsx) المصدر من مسار.", "This file cannot be opened. Use the Excel file (.xlsx) exported from Massar."));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const byCode = useMemo(() => new Map(students.filter((s) => s.username).map((s) => [normCode(s.username), s])), [students]);
  const lines = useMemo(() => (sheet?.rows || []).map((r) => {
    const auto = byCode.get(r.code);
    const st = auto || students.find((s) => s.id === manual[r.row]);
    const note = st && source ? source.get(st.id) : null;
    const old = col ? sheet!.cells.get(`${col}${r.row}`) || "" : "";
    const differs = old !== "" && note !== null && Math.abs(Number(old.replace(",", ".")) - round(note)) > 0.001;
    return { ...r, auto: !!auto, st, note, old, differs };
  }), [sheet, byCode, manual, source, col, students]);

  const conflicts = lines.filter((l) => l.differs).length;
  const toWrite = lines.filter((l) => l.note !== null && (!l.differs || overwrite));
  const used = new Set(lines.map((l) => l.st?.id).filter(Boolean));
  const notInFile = students.filter((s) => !used.has(s.id));
  const unknown = lines.filter((l) => !l.st).length;
  const empty = lines.filter((l) => l.st && l.note === null).length;

  const download = async () => {
    if (!sheet || !col || !toWrite.length) return;
    setBusy(true);
    try {
      const blob = await fillMassarFile(sheet, col, new Map(toWrite.map((l) => [l.row, round(l.note as number)])));
      await downloadBlob(blob, sheet.fileName);
      toast.success(tr(`${toWrite.length} notes écrites. Importez maintenant ce fichier dans Massar.`, `تمت كتابة ${toWrite.length} نقطة. استورد الآن هذا الملف في مسار.`, `${toWrite.length} marks written. Now import this file into Massar.`));
    } catch (e) {
      console.error(e);
      toast.error(tr("Le fichier n'a pas pu être rempli.", "تعذر ملء الملف.", "The file could not be filled."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("Remplir le fichier Massar", "ملء ملف مسار", "Fill the Massar file")}</DialogTitle>
          <DialogDescription>
            {tr("Dans Massar, exportez le fichier Excel des notes de cette classe, puis déposez-le ici. Chaque note est placée grâce au code Massar de l'élève.",
              "من مسار، صدّر ملف Excel لنقط هذا القسم ثم ضعه هنا. توضع كل نقطة حسب رمز مسار الخاص بالتلميذ.",
              "In Massar, export this class's Excel marks file, then add it here. Each mark is placed using the student's Massar code.")}
          </DialogDescription>
        </DialogHeader>

        <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={(e) => void load(e.target.files?.[0])} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void load(e.dataTransfer.files?.[0]); }}
          className="flex w-full items-center gap-3 rounded-lg border border-dashed px-4 py-4 text-start transition-colors hover:bg-muted/50">
          {busy ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" /> : <FileSpreadsheet className="h-5 w-5 shrink-0 text-muted-foreground" />}
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{sheet ? <bdi>{sheet.fileName}</bdi> : tr("Choisir le fichier exporté de Massar", "اختر الملف المصدر من مسار", "Choose the file exported from Massar")}</span>
            <span className="block text-xs text-muted-foreground">
              {sheet ? tr(`${sheet.rows.length} élèves dans le fichier. Cliquez pour changer de fichier.`, `عدد التلاميذ في الملف: ${sheet.rows.length}. انقر لتغيير الملف.`, `${sheet.rows.length} students in the file. Click to change it.`)
                : tr("Le fichier reste sur votre appareil.", "يبقى الملف على جهازك.", "The file stays on your device.")}
            </span>
          </span>
        </button>

        {sheet && (
          <div className="min-w-0 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {sources.length > 1 && (
                <Field label={tr("Notes à écrire", "النقط المراد كتابتها", "Marks to write")}>
                  <select className={inputCls} value={src} onChange={(e) => setSrc(e.target.value)}>
                    {sources.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </Field>
              )}
              <Field label={tr("Colonne du fichier Massar", "عمود ملف مسار", "Massar file column")}>
                <select className={inputCls} value={col} onChange={(e) => { setCol(e.target.value); setOverwrite(false); }}>
                  <option value="">{tr("Choisir la colonne", "اختر العمود", "Choose the column")}</option>
                  {sheet.columns.map((c) => <option key={c.col} value={c.col}>{`${c.col} : ${c.header || tr("sans titre", "بدون عنوان", "untitled")}${c.filled ? ` (${tr(`${c.filled} déjà remplies`, `${c.filled} مملوءة`, `${c.filled} filled`)})` : ""}`}</option>)}
                </select>
              </Field>
            </div>
            {!sheet.columns.length && <p className="text-sm text-rose-600">{tr("Aucune colonne de notes trouvée dans ce fichier.", "لم يتم العثور على عمود للنقط في هذا الملف.", "No marks column found in this file.")}</p>}

            {col && (
              <>
                <p className="text-sm">
                  <strong>{tr(`${toWrite.length} notes prêtes à écrire`, `النقط الجاهزة للكتابة: ${toWrite.length}`, `${toWrite.length} marks ready to write`)}</strong>
                  {empty > 0 && <span className="text-muted-foreground">{tr(`, ${empty} laissées vides (absents ou copies non corrigées)`, `، تركت فارغة: ${empty} (غياب أو أوراق غير مصححة)`, `, ${empty} left empty (absent or not marked yet)`)}</span>}
                </p>

                {conflicts > 0 && (
                  <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <Checkbox className="mt-0.5" checked={overwrite} onCheckedChange={(v) => setOverwrite(!!v)} />
                    <span>{tr(`${conflicts} case(s) contiennent déjà une autre note. Cochez pour les remplacer ; sinon elles restent telles quelles.`, `خانات تحتوي على نقطة مختلفة: ${conflicts}. ضع علامة لاستبدالها، وإلا تبقى كما هي.`, `${conflicts} cell(s) already hold a different mark. Tick to replace them; otherwise they stay as they are.`)}</span>
                  </label>
                )}
                {(unknown > 0 || notInFile.length > 0) && (
                  <div className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-1">
                      {unknown > 0 && <p>{tr(`${unknown} ligne(s) du fichier ne correspondent à aucun code de la classe : associez-les à la main dans le tableau.`, `أسطر في الملف لا توافق أي رمز في القسم: ${unknown}. اربطها يدوياً في الجدول.`, `${unknown} row(s) in the file match no code in this class: match them by hand in the table.`)}</p>}
                      {notInFile.length > 0 && <p>{tr("Élèves de la classe absents du fichier : ", "تلاميذ القسم غير الموجودين في الملف: ", "Students not in the file: ")}{notInFile.slice(0, 12).map((s) => s.name).join(", ")}{notInFile.length > 12 ? "…" : ""}</p>}
                    </div>
                  </div>
                )}

                <div className="max-h-64 overflow-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-start font-medium">{tr("Dans le fichier Massar", "في ملف مسار", "In the Massar file")}</th>
                        <th className="px-3 py-2 text-start font-medium">{tr("Dans la classe", "في القسم", "In the class")}</th>
                        <th className="px-3 py-2 text-center font-medium">{tr("Note /20", "النقطة /20", "Mark /20")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {[...lines].sort((a, b) => Number(a.auto) - Number(b.auto) || a.row - b.row).map((l) => (
                        <tr key={l.row} className={cn(!l.st && "bg-amber-50/60 dark:bg-amber-950/20")}>
                          <td className="px-3 py-1.5"><bdi>{l.name}</bdi> <span className="text-[11px] text-muted-foreground" dir="ltr">{l.code}</span></td>
                          <td className="px-3 py-1.5">
                            {l.auto ? <bdi>{l.st!.name}</bdi> : (
                              <select className={cn(inputCls, "h-8")} value={manual[l.row] || ""} onChange={(e) => setManual((m) => ({ ...m, [l.row]: e.target.value }))}
                                aria-label={tr(`Élève pour ${l.code}`, `التلميذ المقابل لـ ${l.code}`, `Student for ${l.code}`)}>
                                <option value="">{tr("Non associé", "غير مرتبط", "Not matched")}</option>
                                {students.filter((s) => !used.has(s.id) || s.id === manual[l.row]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                              </select>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-center tabular-nums" dir="ltr">
                            {l.differs && <span className={cn("text-muted-foreground", overwrite && "me-1.5 line-through")}>{l.old}</span>}
                            {l.note !== null && (!l.differs || overwrite) ? <strong>{fmt(l.note)}</strong> : l.differs ? null : <span className="text-muted-foreground">{l.old || "—"}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tr("Fermer", "إغلاق", "Close")}</Button>
          <Button className="gap-1.5" onClick={() => void download()} disabled={busy || !col || !toWrite.length}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {tr("Télécharger le fichier rempli", "تنزيل الملف المملوء", "Download the filled file")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
