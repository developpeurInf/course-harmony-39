import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightLeft, Download, FileUp, GraduationCap, KeyRound, Loader2, Plus, Printer, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { printCredentialCards } from "@/lib/credentialCards";
import { establishmentInvoke } from "@/lib/establishment";
import { type ImportedStudent, makeUsername, readStudentsFile, textToStudents } from "@/lib/studentImport";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { type Credential, CredentialsDialog, downloadCsv, Empty, Field, FormDialog, Loadable, mark, matches, selectCls, TextField, useRpc } from "./dirShared";
import type { DirClasses } from "./DirClasses";

export interface DirStudent {
  id: string; name: string; username: string | null; avatar_url: string | null; class_id: string | null; class: string | null; room: string | null;
  last_sign_in_at: string | null; pending: boolean; average: number | null; marks: number; absences: number;
}
const PAGE = 50;
const fold = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");

type ClassOption = { id: string; name: string };

/** Inscription : un élève, ou une liste Excel / collée. La colonne « Classe » du fichier est utilisée si elle existe. */
function AddStudents({ classes, classId, onClose, onDone }: { classes: ClassOption[]; classId: string; onClose: () => void; onDone: (c: Credential[]) => void }) {
  const { L, rtl } = useT();
  const [tab, setTab] = useState("one");
  const [cls, setCls] = useState(classId);
  const [f, setF] = useState({ name: "", username: "", password: "" });
  const [list, setList] = useState<ImportedStudent[]>([]);
  const [text, setText] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState<{ name: string; error: string }[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const classOf = (s: ImportedStudent) => (s.className && classes.find((c) => fold(c.name) === fold(s.className))?.id) || cls;
  const unknown = useMemo(() => [...new Set(list.map((s) => s.className).filter((n) => n && !classes.some((c) => fold(c.name) === fold(n))))], [list, classes]);

  const pick = async (x: File | undefined) => {
    if (file.current) file.current.value = "";
    if (!x) return;
    try {
      const rows = await readStudentsFile(x);
      setList(rows);
      setText("");
      if (!rows.length) toast.error(L("Aucun nom d'élève trouvé dans ce fichier.", "لم يتم العثور على أسماء في الملف.", "No student name found in this file."));
    } catch {
      toast.error(L("Fichier illisible (Excel ou CSV attendu).", "ملف غير مقروء (Excel أو CSV).", "Unreadable file (Excel or CSV expected)."));
    }
  };

  const submit = async () => {
    const taken = new Set<string>(list.map((s) => s.username.toLowerCase()).filter(Boolean));
    const src = tab === "one" ? [{ ...f, className: "" }] : list;
    const rows = src.map((s) => ({ name: s.name.trim(), username: s.username.trim() || makeUsername(s.name, taken), password: s.password, cls: tab === "one" ? cls : classOf(s) }));
    if (!rows.length) return;
    setProgress(0);
    setFailed([]);
    const done: Credential[] = [];
    const errors: { name: string; error: string }[] = [];
    let moved = 0;
    let sent = 0;
    // un appel par classe, 25 élèves à la fois
    const byClass = new Map<string, typeof rows>();
    rows.forEach((r) => byClass.set(r.cls, [...(byClass.get(r.cls) || []), r]));
    outer: for (const [c, group] of byClass) {
      for (let i = 0; i < group.length; i += 25) {
        const { data, error } = await establishmentInvoke("create_students", { class_id: c || null, students: group.slice(i, i + 25).map(({ name, username, password }) => ({ name, username, password })) });
        if (error) { errors.push({ name: L("Envoi interrompu", "توقف الإرسال", "Upload stopped"), error }); break outer; }
        (data.created || []).forEach((s: any) => done.push({ name: s.name, login: s.username, password: s.password }));
        moved += data.moved || 0;
        errors.push(...(data.errors || []));
        sent += Math.min(25, group.length - i);
        setProgress(sent);
      }
    }
    setProgress(null);
    if (moved) toast.success(L(`${moved} élève(s) déjà inscrit(s) placé(s) dans la classe`, `تم نقل ${moved} تلميذ مسجل إلى القسم`, `${moved} existing student(s) moved to the class`));
    setFailed(errors);
    if (done.length || moved) {
      if (tab === "one") setF({ name: "", username: "", password: "" });
      else setList(list.filter((s) => errors.some((e) => e.name === s.name)));
      onDone(done);
      if (!errors.length) onClose();
    }
  };
  const total = tab === "one" ? 1 : list.length;
  const busy = progress !== null;

  return (
    <FormDialog open wide={tab !== "one"} onClose={onClose} busy={busy} disabled={tab !== "one" && !list.length} onSubmit={() => void submit()}
      title={L("Inscrire des élèves", "تسجيل التلاميذ", "Enrol students")}
      submitLabel={busy ? `${progress}/${total}` : tab === "one" ? L("Inscrire", "تسجيل", "Enrol") : L(`Inscrire ${list.length} élève(s)`, `تسجيل ${list.length} تلميذ`, `Enrol ${list.length} student(s)`)}>
      <Tabs dir={rtl ? "rtl" : "ltr"} value={tab} onValueChange={setTab}>
        <TabsList className="w-full"><TabsTrigger className="flex-1" value="one">{L("Un élève", "تلميذ واحد", "One student")}</TabsTrigger><TabsTrigger className="flex-1" value="file">{L("Liste Excel ou collée", "لائحة Excel أو ملصقة", "Excel or pasted list")}</TabsTrigger></TabsList>
        <Field id="s-class" className="pt-3" label={L("Classe", "القسم", "Class")}>
          <select id="s-class" className={selectCls} value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="">{L("Sans classe pour l'instant", "بدون قسم حاليا", "No class for now")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <TabsContent value="one" className="space-y-4 pt-2">
          <TextField id="s-name" label={L("Nom complet", "الاسم الكامل", "Full name")} value={f.name} onChange={(v) => setF({ ...f, name: v })} required={tab === "one"} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="s-user" dir="ltr" autoComplete="off" label={L("Code Massar ou identifiant", "رمز مسار أو المعرف", "Massar code or username")} hint={L("Vide : créé à partir du nom.", "فارغ: ينشأ من الاسم.", "Empty: built from the name.")} value={f.username} onChange={(v) => setF({ ...f, username: v })} pattern="[A-Za-z0-9._\-]{3,60}" />
            <TextField id="s-pass" dir="ltr" autoComplete="off" label={L("Mot de passe (facultatif)", "كلمة المرور (اختياري)", "Password (optional)")} hint={L("Vide : généré.", "فارغ: يتم توليدها.", "Empty: generated.")} value={f.password} onChange={(v) => setF({ ...f, password: v })} />
          </div>
        </TabsContent>
        <TabsContent value="file" className="space-y-3 pt-2">
          <input ref={file} type="file" accept=".xlsx,.xls,.csv" className="sr-only" id="s-file" aria-label={L("Fichier Excel", "ملف Excel", "Excel file")} onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" variant="outline" className="w-full gap-2" onClick={() => file.current?.click()}><FileUp className="h-4 w-4" />{L("Choisir un fichier (liste Massar, Excel ou CSV)", "اختيار ملف (لائحة مسار أو Excel أو CSV)", "Choose a file (Massar list, Excel or CSV)")}</Button>
          <Field id="s-text" label={L("Ou collez les colonnes : code, nom, classe", "أو ألصق الأعمدة: الرمز، الاسم، القسم", "Or paste columns: code, name, class")}>
            <Textarea id="s-text" rows={3} value={text} onChange={(e) => { setText(e.target.value); setList(textToStudents(e.target.value)); }} placeholder={"D131234567 ; Imane El Fassi"} />
          </Field>
          {unknown.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-400">{L(`Classe(s) inconnue(s) dans le fichier : ${unknown.slice(0, 5).join(", ")}. Ces élèves iront dans la classe choisie ci-dessus.`, `أقسام غير معروفة: ${unknown.slice(0, 5).join("، ")}. سيوضع هؤلاء في القسم المختار أعلاه.`, `Unknown class(es) in the file: ${unknown.slice(0, 5).join(", ")}. These students go to the class chosen above.`)}</p>}
          {list.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-xs"><tr><th className="px-3 py-1.5 text-start">{L("Nom", "الاسم", "Name")}</th><th className="px-3 py-1.5 text-start">{L("Identifiant", "المعرف", "Username")}</th><th className="px-3 py-1.5 text-start">{L("Classe", "القسم", "Class")}</th></tr></thead>
                <tbody>{list.slice(0, 300).map((s, i) => <tr key={i} className="border-t"><td className="px-3 py-1.5">{s.name}</td><td dir="ltr" className="px-3 py-1.5 font-mono text-xs">{s.username || L("à créer", "سينشأ", "to create")}</td><td className="px-3 py-1.5">{classes.find((c) => c.id === classOf(s))?.name || "—"}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </TabsContent>
      </Tabs>
      {failed.length > 0 && (
        <ul role="alert" className="max-h-32 overflow-auto rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {failed.map((e, i) => <li key={i}><b>{e.name}</b> : {e.error}</li>)}
        </ul>
      )}
    </FormDialog>
  );
}

/** Liste des élèves (toute l'école, ou une classe) avec les actions groupées */
export function StudentsTable({ classId, className, archived, onChange }: { classId?: string; className?: string; archived?: boolean; onChange?: () => void }) {
  const { L, lang } = useT();
  const { dirCan } = useAccess();
  const navigate = useNavigate();
  const params = useSearchParams();
  const { ask, dialog } = useConfirm();
  const q = useRpc<DirStudent[]>("dir_students");
  const cl = useRpc<DirClasses>("dir_classes", {}, dirCan("dir.classes.view"));
  const [search, setSearch] = useState("");
  const [cls, setCls] = useState(classId || params.get("class") || "");
  const [state, setState] = useState(params.get("state") || "");
  const [sort, setSort] = useState("name");
  const [shown, setShown] = useState(PAGE);
  const [picked, setPicked] = useState<string[]>([]);
  const [add, setAdd] = useState(false);
  const [move, setMove] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const manage = dirCan("dir.students.manage");
  const results = dirCan("dir.results.view");
  const attendance = dirCan("dir.attendance.view");

  const all = q.data || [];
  // sans le droit de voir les classes, celles des élèves suffisent pour filtrer
  const classes: ClassOption[] = cl.data ? cl.data.classes.filter((c) => !c.archived)
    : [...new Map(all.filter((s) => s.class_id).map((s) => [s.class_id!, { id: s.class_id!, name: s.class || "" }])).values()];
  const rows = all.filter((s) => (!cls || (cls === "none" ? !s.class_id && !s.room : s.class_id === cls)) && matches(search, s.name, s.username)
    && (!state || (state === "never" ? !s.last_sign_in_at : state === "low" ? s.average !== null && s.average < 10 : s.absences > 0)))
    .sort((a, b) => (sort === "average" ? (b.average ?? -1) - (a.average ?? -1) : sort === "absences" ? b.absences - a.absences : sort === "recent" ? (b.last_sign_in_at || "").localeCompare(a.last_sign_in_at || "") : a.name.localeCompare(b.name, lang)));
  useEffect(() => { setShown(PAGE); setPicked([]); }, [cls, search, state]);

  const refresh = async () => { setPicked([]); await q.reload(); onChange?.(); };
  const chunks = async (action: string, ids: string[]) => {
    setBusy(true);
    const out: any[] = [];
    for (let i = 0; i < ids.length; i += 25) {
      const { data, error } = await establishmentInvoke(action, { student_ids: ids.slice(i, i + 25) });
      if (error) { toast.error(error); break; }
      (data.errors || []).forEach((e: any) => toast.error(`${e.name} : ${e.error}`));
      out.push(data);
    }
    setBusy(false);
    await refresh();
    return out;
  };
  const doMove = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_move_students", { p_students: picked, p_class: move || null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Élèves déplacés", "تم نقل التلاميذ", "Students moved"));
    setMove(null);
    await refresh();
  };
  const print = async () => {
    const { data, error } = await db.rpc("dir_student_passwords", { p_class: cls && cls !== "none" ? cls : null });
    if (error) { toast.error(error.message); return; }
    const ids = new Set((picked.length ? all.filter((s) => picked.includes(s.id)) : rows).map((s) => s.id));
    printCredentialCards((data || []).filter((s: any) => ids.has(s.id)), className || classes.find((c) => c.id === cls)?.name || "", lang);
  };
  const exportCsv = () => downloadCsv(`${L("eleves", "التلاميذ", "students")}${className ? `-${className}` : ""}`,
    [L("Nom", "الاسم", "Name"), L("Identifiant", "المعرف", "Username"), L("Classe", "القسم", "Class"), L("Moyenne /20", "المعدل /20", "Average /20"), L("Absences", "الغياب", "Absences"), L("Dernière connexion", "آخر دخول", "Last login")],
    rows.map((s) => [s.name, s.username, s.class || s.room, results ? mark(s.average, lang) : "", attendance ? s.absences : "", s.last_sign_in_at ? fmtDate(s.last_sign_in_at, lang) : ""]));

  const visible = rows.slice(0, shown);
  const allPicked = rows.length > 0 && rows.every((s) => picked.includes(s.id));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {classId && <h2 className="me-auto text-sm font-semibold">{L("Élèves", "التلاميذ", "Students")} ({rows.length})</h2>}
        <div className={`relative min-w-[180px] ${classId ? "" : "flex-1"}`}>
          <Search className="pointer-events-none absolute top-3 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="ps-9" aria-label={L("Rechercher un élève", "بحث عن تلميذ", "Search a student")} placeholder={L("Nom ou identifiant", "الاسم أو المعرف", "Name or username")} />
        </div>
        {!classId && <>
          <select value={cls} onChange={(e) => setCls(e.target.value)} className={`${selectCls} !w-auto max-w-[180px]`} aria-label={L("Classe", "القسم", "Class")}>
            <option value="">{L("Toutes les classes", "كل الأقسام", "All classes")}</option><option value="none">{L("Sans classe", "بدون قسم", "No class")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={state} onChange={(e) => setState(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Filtre", "تصفية", "Filter")}>
            <option value="">{L("Tous", "الكل", "All")}</option><option value="never">{L("Jamais connectés", "لم يتصلوا قط", "Never logged in")}</option>
            {results && <option value="low">{L("Moyenne sous 10", "معدل أقل من 10", "Average under 10")}</option>}{attendance && <option value="absent">{L("Avec absences", "مع غياب", "With absences")}</option>}
          </select>
        </>}
        <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Trier", "ترتيب", "Sort")}>
          <option value="name">{L("Par nom", "حسب الاسم", "By name")}</option>{results && <option value="average">{L("Par moyenne", "حسب المعدل", "By average")}</option>}
          {attendance && <option value="absences">{L("Par absences", "حسب الغياب", "By absences")}</option>}<option value="recent">{L("Par connexion", "حسب الدخول", "By login")}</option>
        </select>
        <Button variant="outline" className="gap-1.5" disabled={!rows.length} onClick={exportCsv}><Download className="h-4 w-4" />CSV</Button>
        {manage && <Button variant="outline" className="gap-1.5" disabled={!rows.length} onClick={() => void print()}><Printer className="h-4 w-4" />{L("Cartes", "البطاقات", "Cards")}</Button>}
        {manage && !archived && <Button className="gap-1.5" onClick={() => setAdd(true)}><Plus className="h-4 w-4" />{L("Inscrire", "تسجيل", "Enrol")}</Button>}
      </div>
      {picked.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-accent/50 px-3 py-2 text-sm">
          <span className="font-medium">{L(`${picked.length} sélectionné(s)`, `${picked.length} محدد`, `${picked.length} selected`)}</span>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          <Button size="sm" variant="outline" disabled={busy} className="gap-1.5" onClick={() => setMove("")}><ArrowRightLeft className="h-4 w-4" />{L("Changer de classe", "تغيير القسم", "Change class")}</Button>
          <Button size="sm" variant="outline" disabled={busy} className="gap-1.5" onClick={() => ask({
            title: L("Créer de nouveaux mots de passe ?", "إنشاء كلمات مرور جديدة؟", "Create new passwords?"), description: L("Les anciens ne marcheront plus.", "لن تعمل القديمة بعد الآن.", "The old ones will stop working."), confirmLabel: L("Créer", "إنشاء", "Create"),
            onConfirm: async () => { const out = await chunks("reset_student_passwords", picked); const list = out.flatMap((d) => d.reset || []); if (list.length) setCreds(list.map((s: any) => ({ name: s.name, login: s.username || "", password: s.password }))); },
          })}><KeyRound className="h-4 w-4" />{L("Mots de passe", "كلمات المرور", "Passwords")}</Button>
          <Button size="sm" variant="outline" disabled={busy} className="gap-1.5 text-destructive" onClick={() => ask({
            title: L(`Supprimer ${picked.length} élève(s) ?`, `حذف ${picked.length} تلميذ؟`, `Delete ${picked.length} student(s)?`), description: L("Leurs comptes, notes et copies sont supprimés définitivement.", "تحذف حساباتهم ونقطهم وأوراقهم نهائيا.", "Their accounts, marks and submitted work are deleted for good."), destructive: true, confirmLabel: L("Supprimer", "حذف", "Delete"),
            onConfirm: async () => { const out = await chunks("delete_students", picked); const n = out.reduce((a, d) => a + (d.deleted || 0), 0); if (n) toast.success(L(`${n} élève(s) supprimé(s)`, `تم حذف ${n} تلميذ`, `${n} student(s) deleted`)); },
          })}><Trash2 className="h-4 w-4" />{L("Supprimer", "حذف", "Delete")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])}>{L("Annuler", "إلغاء", "Clear")}</Button>
        </div>
      )}
      <Loadable q={q}>
        {rows.length === 0 ? <Empty icon={GraduationCap}>{all.length && (search || state || cls) ? L("Aucun élève ne correspond.", "لا يوجد تلميذ مطابق.", "No matching student.") : L("Aucun élève pour le moment.", "لا يوجد تلاميذ بعد.", "No students yet.")}</Empty> : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {manage && <th className="w-10 px-3 py-2"><input type="checkbox" className="h-5 w-5 accent-primary align-middle" checked={allPicked} aria-label={L("Tout sélectionner", "تحديد الكل", "Select all")} onChange={(e) => setPicked(e.target.checked ? rows.map((s) => s.id) : [])} /></th>}
                  <th className="px-3 py-2 text-start font-medium">{L("Élève", "التلميذ", "Student")}</th>
                  {!classId && <th className="px-3 py-2 text-start font-medium">{L("Classe", "القسم", "Class")}</th>}
                  {results && <th className="px-3 py-2 text-end font-medium">{L("Moyenne", "المعدل", "Average")}</th>}
                  {attendance && <th className="px-3 py-2 text-end font-medium">{L("Absences", "الغياب", "Absences")}</th>}
                  <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">{L("Dernière connexion", "آخر دخول", "Last login")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/40">
                    {manage && <td className="px-3 py-2"><input type="checkbox" className="h-5 w-5 accent-primary align-middle" checked={picked.includes(s.id)} aria-label={L(`Sélectionner ${s.name}`, `تحديد ${s.name}`, `Select ${s.name}`)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} /></td>}
                    <td className="px-3 py-2"><button type="button" className="text-start hover:text-primary" onClick={() => navigate(`/direction/students/${s.id}`)}><span className="block font-medium">{s.name}</span><span dir="ltr" className="block text-xs text-muted-foreground rtl:text-right">{s.username}</span></button></td>
                    {!classId && <td className="px-3 py-2">{(s.class || s.room) ? <bdi>{s.class || s.room}</bdi> : <span className="text-amber-700 dark:text-amber-400">{L("Sans classe", "بدون قسم", "No class")}</span>}</td>}
                    {results && <td className="px-3 py-2 text-end tabular-nums">{mark(s.average, lang)}</td>}
                    {attendance && <td className="px-3 py-2 text-end tabular-nums">{s.absences || "—"}</td>}
                    <td className="hidden px-3 py-2 text-xs text-muted-foreground sm:table-cell">{s.last_sign_in_at ? fmtDate(s.last_sign_in_at, lang) : L("Jamais", "أبدا", "Never")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > shown && <div className="mt-3 text-center"><Button variant="outline" onClick={() => setShown(shown + PAGE * 2)}>{L(`Afficher plus (${rows.length - shown})`, `عرض المزيد (${rows.length - shown})`, `Show more (${rows.length - shown})`)}</Button></div>}
      </Loadable>
      {add && <AddStudents classes={classes} classId={cls === "none" ? "" : cls} onClose={() => setAdd(false)} onDone={(c) => { if (c.length) setCreds(c); void refresh(); }} />}
      {move !== null && (
        <FormDialog open onClose={() => setMove(null)} busy={busy} onSubmit={() => void doMove()} submitLabel={L("Déplacer", "نقل", "Move")}
          title={L(`Changer la classe de ${picked.length} élève(s)`, `تغيير قسم ${picked.length} تلميذ`, `Change the class of ${picked.length} student(s)`)} description={L("Leurs notes et leurs copies sont conservées.", "تبقى نقطهم وأوراقهم محفوظة.", "Their marks and submitted work are kept.")}>
          <Field id="m-class" label={L("Nouvelle classe", "القسم الجديد", "New class")}>
            <select id="m-class" className={selectCls} value={move} onChange={(e) => setMove(e.target.value)}><option value="">{L("Sans classe", "بدون قسم", "No class")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
        </FormDialog>
      )}
      <CredentialsDialog items={creds} onClose={() => setCreds(null)} onPrint={() => printCredentialCards((creds || []).map((c) => ({ name: c.name, username: c.login, temporary_password: c.password })), className || "", lang)} />
      {dialog}
    </div>
  );
}

export default function DirStudents() {
  const { L } = useT();
  return (
    <div>
      <PageTitle title={L("Élèves", "التلاميذ", "Students")} subtitle={L("Tous les élèves inscrits dans l'établissement.", "كل التلاميذ المسجلين في المؤسسة.", "All the students enrolled in the school.")} />
      <StudentsTable />
    </div>
  );
}
