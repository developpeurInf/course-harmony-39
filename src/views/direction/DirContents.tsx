import { useEffect, useRef, useState } from "react";
import { BookOpen, CheckCircle2, EyeOff, FileText, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fileUrl } from "@/lib/classDocuments";
import { formatFileSize, getMaterialUrl } from "@/lib/courseMedia";
import { renderMathInElement } from "@/lib/mathRender";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { Empty, Loadable, mark, selectCls, useRpc } from "./dirShared";
import type { DirClasses } from "./DirClasses";
import type { DirTeacher } from "./DirTeachers";

const KINDS: Record<string, [string, string, string]> = {
  course: ["Cours", "الدروس", "Courses"], exercise: ["Exercices", "التمارين", "Exercises"], quiz: ["Quiz", "الاختبارات", "Quizzes"],
  exam: ["Examens", "الامتحانات", "Exams"], homework: ["Devoirs maison", "الفروض المنزلية", "Homework"], example: ["Exemples de devoirs", "نماذج الفروض", "Sample exams"],
};
const ONE: Record<string, [string, string, string]> = {
  course: ["Cours", "درس", "Course"], exercise: ["Exercice", "تمرين", "Exercise"], quiz: ["Quiz", "اختبار", "Quiz"],
  exam: ["Examen", "امتحان", "Exam"], homework: ["Devoir", "فرض", "Homework"], example: ["Exemple", "نموذج", "Sample"],
};
export function KindBadge({ kind }: { kind: string }) {
  const { L } = useT();
  return <span className="w-20 flex-shrink-0 rounded-md bg-muted px-2 py-1 text-center text-[11px] font-semibold text-muted-foreground">{ONE[kind] ? L(...ONE[kind]) : kind}</span>;
}

/** Texte enrichi du professeur, nettoyé, avec les formules */
function Rich({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { void renderMathInElement(ref.current); }, [html]);
  return <div ref={ref} dir="auto" className="prose prose-sm max-w-none break-words dark:prose-invert" dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}

function Detail({ kind, id, onOpen, onClose }: { kind: string; id: string; onOpen: (kind: string, id: string) => void; onClose: () => void }) {
  const { L, lang, rtl } = useT();
  const q = useRpc<any>("dir_content_detail", { p_kind: kind, p_id: id });
  const d = q.data && q.data.id === id ? q.data : null;
  const openPrivate = async (f: any) => {
    // la fenêtre est ouverte tout de suite : Safari bloque celles ouvertes après une attente
    const w = window.open("", "_blank");
    try {
      const url = await fileUrl({ file_path: f.path, file_name: f.name });
      if (w) { w.opener = null; w.location.href = url; } else window.location.href = url;
    } catch {
      w?.close();
      toast.error(L("Fichier indisponible", "الملف غير متاح", "File unavailable"));
    }
  };
  const fileCls = "flex w-full items-center gap-2 rounded-md border px-3 py-2 text-start text-sm hover:bg-muted/50";
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent dir={rtl ? "rtl" : "ltr"} className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle dir="auto">{d?.title || L("Chargement…", "جار التحميل…", "Loading…")}</DialogTitle>
          <DialogDescription>{d ? [d.teacher, d.room, d.course, fmtDate(d.created_at, lang)].filter(Boolean).join(" · ") : ""}</DialogDescription>
        </DialogHeader>
        <Loadable q={{ ...q, data: d }}>
          {d && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <KindBadge kind={d.kind} />
                {!d.visible && <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"><EyeOff className="h-3.5 w-3.5" />{L("Masqué aux élèves", "مخفي عن التلاميذ", "Hidden from students")}</span>}
                {d.due && <span className="rounded-md bg-muted px-2 py-1">{L("Échéance", "الأجل", "Due")} : {fmtDate(d.due, lang)}</span>}
                {d.duration ? <span className="rounded-md bg-muted px-2 py-1">{d.duration} min</span> : null}
                {d.readers !== undefined && <span className="rounded-md bg-muted px-2 py-1">{L(`${d.readers} lecteur(s)`, `${d.readers} قارئ`, `${d.readers} reader(s)`)}</span>}
                {d.submitted !== undefined && <span className="rounded-md bg-muted px-2 py-1">{L(`${d.submitted} copie(s)`, `${d.submitted} ورقة`, `${d.submitted} submission(s)`)}{d.graded !== undefined && d.submitted > 0 ? L(`, ${d.graded} corrigée(s)`, `، ${d.graded} مصححة`, `, ${d.graded} graded`) : ""}</span>}
                {d.average !== undefined && d.average !== null && <span className="rounded-md bg-muted px-2 py-1 font-semibold">{L("Moyenne", "المعدل", "Average")} : {mark(d.average, lang)} / 20</span>}
              </div>
              {d.description && <Rich html={d.description} />}
              {(d.files?.length > 0 || d.private_files?.length > 0 || d.pdf_url) && (
                <div className="space-y-1.5">
                  {(d.files || []).map((f: any) => <a key={f.path} className={fileCls} href={getMaterialUrl({ file_path: f.path, file_name: f.name } as any)} target="_blank" rel="noopener noreferrer"><FileText className="h-4 w-4 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-xs text-muted-foreground">{formatFileSize(f.size)}</span></a>)}
                  {(d.private_files || []).map((f: any) => <button type="button" key={f.path} className={fileCls} onClick={() => void openPrivate(f)}><FileText className="h-4 w-4 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-xs text-muted-foreground">{f.role === "correction" || f.role === "solution" ? L("Corrigé", "التصحيح", "Correction") : formatFileSize(f.size)}</span></button>)}
                  {d.pdf_url && <a className={fileCls} href={getMaterialUrl({ file_path: d.pdf_url, file_name: "pdf" } as any)} target="_blank" rel="noopener noreferrer"><FileText className="h-4 w-4 text-muted-foreground" />PDF</a>}
                </div>
              )}
              {d.items?.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-sm font-semibold">{L("Exercices et quiz de ce cours", "تمارين واختبارات هذا الدرس", "Exercises and quizzes of this course")}</h3>
                  <ul className="divide-y rounded-md border">{d.items.map((i: any) => <li key={i.id}><button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-start text-sm hover:bg-muted/50" onClick={() => onOpen(i.kind, i.id)}><KindBadge kind={i.kind} /><span className="flex-1 truncate">{i.title}</span>{!i.visible && <EyeOff className="h-4 w-4 text-muted-foreground" aria-label={L("Masqué", "مخفي", "Hidden")} />}</button></li>)}</ul>
                </div>
              )}
              {d.questions?.length > 0 && (
                <ol className="space-y-3">
                  {d.questions.map((x: any, i: number) => (
                    <li key={i} className="rounded-md border p-3">
                      <div className="mb-1 flex justify-between gap-3 text-xs text-muted-foreground"><span>{L("Question", "السؤال", "Question")} {i + 1} · {x.points} pt</span>{x.success !== null && <span>{L(`${x.success} % de réussite`, `${x.success}% نجاح`, `${x.success}% correct`)}</span>}</div>
                      <Rich html={x.question || ""} />
                      <ul className="mt-2 space-y-1 text-sm">{(x.options || []).map((o: any, j: number) => <li key={j} className={cn("flex items-start gap-2 rounded px-2 py-1", o.correct && "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200")}>{o.correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" aria-label={L("Bonne réponse", "جواب صحيح", "Correct answer")} /> : <span className="w-4 flex-shrink-0" />}<Rich html={o.text || ""} /></li>)}</ul>
                    </li>
                  ))}
                </ol>
              )}
              {!d.description && !d.files?.length && !d.private_files?.length && !d.questions?.length && !d.items?.length && !d.pdf_url && <p className="text-sm text-muted-foreground">{L("Ce contenu est vide.", "هذا المحتوى فارغ.", "This item is empty.")}</p>}
            </div>
          )}
        </Loadable>
      </DialogContent>
    </Dialog>
  );
}

const PAGE = 30;

/** Tous les contenus des professeurs, en lecture seule */
export default function DirContents() {
  const { L, lang } = useT();
  const { dirCan } = useAccess();
  const params = useSearchParams();
  const navigate = useNavigate();
  const [kind, setKind] = useState("");
  const [teacher, setTeacher] = useState(params.get("teacher") || "");
  const [cls, setCls] = useState(params.get("class") || "");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<{ kind: string; id: string } | null>(() => { const o = params.get("open")?.split(":"); return o?.length === 2 ? { kind: o[0], id: o[1] } : null; });
  useEffect(() => { const t = setTimeout(() => { setSearch(text); setPage(0); }, 300); return () => clearTimeout(t); }, [text]);
  const teachers = useRpc<DirTeacher[]>("dir_teachers", {}, dirCan("dir.teachers.view"));
  const classes = useRpc<DirClasses>("dir_classes", {}, dirCan("dir.classes.view"));
  const q = useRpc<{ total: number; counts: Record<string, number>; rows: any[] }>("dir_contents", { p_kind: kind || null, p_teacher: teacher || null, p_class: cls || null, p_search: search || null, p_limit: PAGE, p_offset: page * PAGE });
  const counts = q.data?.counts || {};
  const pages = Math.ceil((q.data?.total || 0) / PAGE);
  const close = () => { setOpen(null); if (params.get("open")) { navigate("/direction/contents", { replace: true }); } };

  return (
    <div>
      <PageTitle title={L("Cours et évaluations", "الدروس والتقويمات", "Courses & assessments")} subtitle={L("Tout ce que les professeurs publient, en lecture seule.", "كل ما ينشره الأساتذة، للاطلاع فقط.", "Everything teachers publish, read-only.")} />
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label={L("Type de contenu", "نوع المحتوى", "Content type")}>
        {["", ...Object.keys(KINDS)].map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setPage(0); }} className={cn("h-9 flex-shrink-0 rounded-md px-3 text-sm font-medium", kind === k ? "bg-primary text-primary-foreground" : "border bg-card text-muted-foreground hover:text-foreground")}>
            {k ? L(...KINDS[k]) : L("Tout", "الكل", "All")} <span className="tabular-nums opacity-80">{k ? counts[k] || 0 : Object.values(counts).reduce((a, b) => a + b, 0)}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-3 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
          <Input value={text} onChange={(e) => setText(e.target.value)} className="ps-9" aria-label={L("Rechercher un titre", "بحث عن عنوان", "Search a title")} placeholder={L("Titre", "العنوان", "Title")} />
        </div>
        {teachers.data && <select value={teacher} onChange={(e) => { setTeacher(e.target.value); setPage(0); }} className={`${selectCls} !w-auto max-w-[200px]`} aria-label={L("Professeur", "الأستاذ", "Teacher")}><option value="">{L("Tous les professeurs", "كل الأساتذة", "All teachers")}</option>{teachers.data.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
        {classes.data && <select value={cls} onChange={(e) => { setCls(e.target.value); setPage(0); }} className={`${selectCls} !w-auto max-w-[200px]`} aria-label={L("Classe", "القسم", "Class")}><option value="">{L("Toutes les classes", "كل الأقسام", "All classes")}</option>{classes.data.classes.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      </div>
      <Loadable q={q}>
        {q.data?.rows.length === 0 ? <Empty icon={BookOpen}>{L("Aucun contenu trouvé.", "لا يوجد محتوى.", "No content found.")}</Empty> : (
          <ul className={cn("divide-y rounded-lg border bg-card", q.loading && "opacity-60")}>
            {q.data?.rows.map((r) => (
              <li key={r.kind + r.id}><button type="button" onClick={() => setOpen({ kind: r.kind, id: r.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-start text-sm hover:bg-muted/40">
                <KindBadge kind={r.kind} />
                <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 font-medium"><span className="truncate" dir="auto">{r.title}</span>{!r.visible && <EyeOff className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" aria-label={L("Masqué aux élèves", "مخفي عن التلاميذ", "Hidden from students")} />}</span><span className="block truncate text-xs text-muted-foreground">{r.teacher} · {r.room}</span></span>
                <span className="hidden text-end text-xs text-muted-foreground sm:block">{fmtDate(r.created_at, lang)}<br />{r.kind === "course" ? L(`${r.count} lecteur(s)`, `${r.count} قارئ`, `${r.count} reader(s)`) : ["homework", "example"].includes(r.kind) ? "" : L(`${r.count} copie(s)`, `${r.count} ورقة`, `${r.count} submission(s)`)}</span>
              </button></li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <div className="mt-3 flex items-center justify-center gap-3 text-sm">
            <Button variant="outline" size="sm" disabled={!page} onClick={() => setPage(page - 1)}>{L("Précédent", "السابق", "Previous")}</Button>
            <span className="tabular-nums">{q.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : `${page + 1} / ${pages}`}</span>
            <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>{L("Suivant", "التالي", "Next")}</Button>
          </div>
        )}
      </Loadable>
      {open && <Detail key={open.kind + open.id} kind={open.kind} id={open.id} onOpen={(k, i) => setOpen({ kind: k, id: i })} onClose={close} />}
    </div>
  );
}
