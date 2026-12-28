"use client";
/**
 * Cours / Exercices / Exams proposés d'une classe : catalogue de documents originaux
 * rangé selon le programme officiel, filtré par le niveau et la matière de la classe.
 * Le niveau et la matière sont ceux de la classe (rooms.level / rooms.subject). Sans la
 * migration, ils sont devinés depuis le nom et modifiables (mémorisés sur cet appareil).
 * Chaque PDF reçoit en tête, sur chaque page, le professeur à gauche, le lycée à droite et le
 * numéro de chapitre au centre. Ce numéro suit l'ordre choisi par le professeur (réorganisable).
 */
import { lazyPanel } from "@/lib/lazyDialog";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "@/lib/router";
import { useCourses } from "@/contexts/CourseContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, ListOrdered, RotateCcw, ClipboardCheck, Download, FileText, Lightbulb, Loader2, NotebookText, Pencil, Search, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ClassSetupDialog } from "@/components/classes/ClassSetupDialog";
import { useTeacherSchool } from "@/lib/proposed/teacherSchool";
import { fileNameOf, stampedPdfUrl } from "@/lib/proposed/stamp";
import { chapterLabel, useChapterOrder, type NumberedChapter } from "@/lib/proposed/order";
import { EmptyState, Field, PageHeader, PageTabs, Section, Segmented, Tag, btn, inputCls } from "@/components/page/PageKit";
import { cn } from "@/lib/utils";
import {
  KIND_LABEL, LEVELS, SUBJECTS, guessFromRoom,
  type LevelKey, type ProposedDoc, type ProposedKind, type SubjectKey,
} from "@/lib/proposed/catalog";

// Fenêtres chargées à la demande (voir src/lib/lazyDialog.tsx)
const ExamGenerator = lazyPanel(() => import("@/components/proposed/ExamGenerator").then((m) => ({ default: m.ExamGenerator })));
const AiExamBuilder = lazyPanel(() => import("@/components/proposed/AiExamBuilder").then((m) => ({ default: m.AiExamBuilder })));

const KIND_ICON = { course: BookOpen, exercise: FileText, exam: ClipboardCheck } as const;
/** page de chaque type de document, pour passer de l'un à l'autre */
const KIND_PATH: Record<ProposedKind, string> = { course: "proposed-courses", exercise: "proposed-exercises", exam: "proposed-exams" };
const KINDS: ProposedKind[] = ["course", "exercise", "exam"];
/** colonnes de documents : même largeur sur chaque ligne pour que les cases restent alignées */
const DOC_GRID: Record<ProposedKind, string> = {
  course: "sm:grid-cols-3 lg:w-[564px]",
  exercise: "sm:grid-cols-2 lg:w-[440px]",
  exam: "sm:grid-cols-2 lg:w-[440px]",
};

/** nom court et icône d'un document dans sa case */
function docFace(d: ProposedDoc): { icon: typeof BookOpen; label: [string, string, string] } {
  if (d.kind === "course") {
    if (d.variant === "full") return { icon: BookOpen, label: ["Cours complet", "درس كامل", "Full course"] };
    if (d.variant === "astuces") return { icon: Lightbulb, label: ["À surveiller", "نقط للانتباه", "Watch out"] };
    return { icon: NotebookText, label: ["Résumé", "ملخص", "Summary"] };
  }
  if (d.kind === "exercise") {
    if (d.variant === "astuces") return { icon: Lightbulb, label: ["Astuces", "حيل وطرق سريعة", "Tips"] };
    return { icon: FileText, label: d.withSolution ? ["Exercices corrigés", "تمارين مصححة", "Solved exercises"] : ["Exercices", "تمارين", "Exercises"] };
  }
  return { icon: ClipboardCheck, label: d.withSolution ? ["Sujet corrigé", "موضوع مع التصحيح", "Paper with solution"] : ["Sujet", "موضوع", "Paper"] };
}
const storeKey = (roomId: string) => `proposed:${roomId}`;

function readChoice(roomId: string): { level?: LevelKey; subject?: SubjectKey } {
  try { return JSON.parse(localStorage.getItem(storeKey(roomId)) || "{}"); } catch { return {}; }
}

export default function ProposedResources({ kind }: { kind: ProposedKind }) {
  const { roomId = "" } = useParams<{ roomId: string }>();
  const { rooms } = useCourses();
  const { language } = useLanguage();
  const L = (v: [string, string, string]) => (language === "ar" ? v[1] : language === "en" ? v[2] : v[0]);
  const tr = (fr: string, ar: string, en: string) => L([fr, ar, en]);
  const room = rooms.find((r) => r.id === roomId);
  const { user } = useAuth();
  const teacherSchool = useTeacherSchool(user?.id);
  const school = room?.school_name || teacherSchool;
  /** la base a les colonnes niveau / matière */
  const fromDb = room ? room.level !== undefined : false;
  const [setupOpen, setSetupOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [previewName, setPreviewName] = useState<string>("");
  const [reorder, setReorder] = useState(false);
  /** Exams proposés : créer avec l'IA, banque vérifiée ou sujets prêts (mémorisé) */
  const [examTab, setExamTab] = useState<"ai" | "bank" | "docs">(() => {
    try { const v = localStorage.getItem("proposed:examTab"); return v === "bank" || v === "docs" ? v : "ai"; } catch { return "ai"; }
  });
  const chooseExamTab = (v: "ai" | "bank" | "docs") => { setExamTab(v); try { localStorage.setItem("proposed:examTab", v); } catch { /* stockage indisponible */ } };

  const open = async (d: ProposedDoc, c: NumberedChapter, mode: "view" | "download") => {
    setBusy(d.file + mode);
    const url = await stampedPdfUrl(d.file, user?.name, school, chapterLabel(c));
    setBusy(null);
    if (mode === "view") { setPreviewUrl(url); setPreview(d); setPreviewName(`ch${c.num}-${fileNameOf(d.file)}`); return; }
    const a = document.createElement("a");
    a.href = url; a.download = `ch${c.num}-${fileNameOf(d.file)}`;
    document.body.appendChild(a); a.click(); a.remove();
  };

  const [level, setLevel] = useState<LevelKey | "">("");
  const [subject, setSubject] = useState<SubjectKey | "">("");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<ProposedDoc | null>(null);
  /** chapitre ouvert depuis une autre page (?ch=…) : on le fait défiler et on le met en évidence */
  const [focusCh, setFocusCh] = useState<string>("");
  useEffect(() => {
    try { setFocusCh(new URLSearchParams(window.location.search).get("ch") || ""); } catch { /* pas de fenêtre */ }
  }, []);

  useEffect(() => {
    if (fromDb) { setLevel((room?.level as LevelKey) || ""); setSubject((room?.subject as SubjectKey) || ""); return; }
    const saved = readChoice(roomId);
    const guess = guessFromRoom(room?.name, room?.description);
    setLevel(saved.level || guess.level || "");
    setSubject(saved.subject || guess.subject || "pc");
  }, [roomId, room?.name, room?.description, room?.level, room?.subject, fromDb]);

  const save = (l: LevelKey | "", s: SubjectKey | "") => {
    setLevel(l); setSubject(s);
    try { localStorage.setItem(storeKey(roomId), JSON.stringify({ level: l || undefined, subject: s || undefined })); } catch { /* stockage indisponible */ }
  };

  /** chapitres dans l'ordre du professeur : le numéro affiché est celui tamponné dans les PDF */
  const order = useChapterOrder(user?.id, level, subject);
  const chapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return order.chapters.filter((c) => !q || c.title.toLowerCase().includes(q) || c.part.toLowerCase().includes(q));
  }, [order.chapters, query]);

  useEffect(() => { if (focusCh && kind === "exam") setExamTab("docs"); }, [focusCh, kind]);
  useEffect(() => {
    if (!focusCh || chapters.length === 0) return;
    const el = document.getElementById(`ch-${focusCh}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusCh, chapters.length]);

  const countOf = (k: ProposedKind) => chapters.reduce((n, c) => n + (c.docs || []).filter((d) => d.kind === k).length, 0);
  const ready = chapters.reduce((n, c) => n + (c.docs || []).filter((d) => d.kind === kind).length, 0);

  const levelLabel = level ? L(LEVELS.find((l) => l.key === level)?.label ?? ["", "", ""]) : "";
  const subjectLabel = subject ? L(SUBJECTS.find((x) => x.key === subject)?.label ?? ["", "", ""]) : "";
  const showList = kind !== "exam" || examTab === "docs";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6">
      <div className="space-y-4">
        <PageHeader
          title={L(KIND_LABEL[kind])}
          description={kind === "exam"
            ? tr("Créez un sujet automatiquement, assemblez un devoir à partir de la banque vérifiée ou téléchargez un sujet prêt.", "أنشئ موضوعا تلقائياً، أو ركب فرضا من البنك المراجع، أو حمل موضوعا جاهزا.", "Create a paper automatically, build one from the verified bank, or download a ready-made paper.")
            : tr("Documents prêts à l'emploi selon le programme officiel, pour le niveau et la matière de cette classe.", "وثائق جاهزة وفق البرنامج الرسمي، حسب مستوى ومادة هذا القسم.", "Ready-to-use documents following the official curriculum for this class's level and subject.")}
          meta={fromDb ? (<>
            <span className="font-medium text-foreground">{room?.name}</span>
            {levelLabel && <span>{levelLabel}</span>}
            {subjectLabel && <span>{subjectLabel}</span>}
            {school && <span>{school}</span>}
            <button type="button" onClick={() => setSetupOpen(true)} className="inline-flex items-center gap-1 text-primary hover:underline">
              <Pencil className="h-3 w-3" />{tr("Modifier", "تعديل", "Edit")}
            </button>
          </>) : undefined}
        />
        <PageTabs ariaLabel={tr("Documents proposés", "الوثائق المقترحة", "Suggested documents")} active={kind}
          items={KINDS.map((k) => {
            const KI = KIND_ICON[k];
            return { key: k, to: `/rooms/${roomId}/${KIND_PATH[k]}`, label: L(KIND_LABEL[k]), icon: <KI className="h-4 w-4" />, count: level && k !== "exam" ? countOf(k) : undefined };
          })} />
      </div>

      {!fromDb && (
        <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
          <Field label={tr("Niveau", "المستوى", "Level")}>
            <select value={level} onChange={(e) => save(e.target.value as LevelKey, subject)} className={inputCls}>
              <option value="">{tr("Choisir le niveau", "اختر المستوى", "Choose level")}</option>
              {LEVELS.map((l) => <option key={l.key} value={l.key}>{L(l.label)}</option>)}
            </select>
          </Field>
          <Field label={tr("Matière", "المادة", "Subject")}>
            <select value={subject} onChange={(e) => save(level, e.target.value as SubjectKey)} className={inputCls}>
              {SUBJECTS.map((x) => <option key={x.key} value={x.key}>{L(x.label)}</option>)}
            </select>
          </Field>
        </div>
      )}

      {kind === "exam" && level && subject && (
        <div className="space-y-4">
          <Segmented value={examTab} onChange={chooseExamTab} ariaLabel={tr("Mode de création", "طريقة الإنشاء", "Creation mode")}
            options={[
              { value: "ai", label: tr("Créer automatiquement", "إنشاء تلقائياً", "Create automatically") },
              { value: "bank", label: tr("Banque d'exercices vérifiés", "بنك التمارين المراجعة", "Verified exercise bank") },
              { value: "docs", label: tr("Sujets prêts", "مواضيع جاهزة", "Ready-made papers") },
            ]} />
          {examTab === "ai" && <AiExamBuilder level={level} subject={subject} chapters={order.chapters} teacher={user?.name} school={school} roomName={room?.name} roomId={room ? roomId : undefined} />}
          {examTab === "bank" && <ExamGenerator level={level} subject={subject} chapters={order.chapters} teacher={user?.name} school={school} roomName={room?.name} />}
        </div>
      )}

      {!showList ? null : !level ? (
        <EmptyState
          title={tr("Niveau et matière non définis", "المستوى والمادة غير محددين", "Level and subject not set")}
          description={tr("Indiquez le niveau et la matière de la classe pour voir les documents proposés.", "حدد مستوى ومادة القسم لعرض الوثائق المقترحة.", "Set the class level and subject to see suggested documents.")}
          action={fromDb && <button type="button" onClick={() => setSetupOpen(true)} className={btn.primary}>{tr("Choisir le niveau et la matière", "اختيار المستوى والمادة", "Set level and subject")}</button>} />
      ) : (
        <Section
          title={tr("Programme", "البرنامج", "Curriculum")}
          description={<>
            {tr(`${order.chapters.length} chapitres · ${ready} documents`, `${order.chapters.length} درسا · ${ready} وثيقة متاحة`, `${order.chapters.length} chapters · ${ready} documents`)}
            {order.custom && <> · {tr("ordre personnalisé", "ترتيب شخصي", "custom order")}</>}
          </>}
          actions={<>
            {!reorder && (
              <span className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Rechercher un chapitre", "ابحث عن درس", "Search a chapter")} aria-label={tr("Rechercher un chapitre", "ابحث عن درس", "Search a chapter")} className={cn(inputCls, "w-56 ps-8")} />
              </span>
            )}
            {reorder && order.custom && (
              <button type="button" onClick={order.reset} className={btn.ghost}><RotateCcw className="h-4 w-4" />{tr("Ordre du programme", "ترتيب البرنامج", "Curriculum order")}</button>
            )}
            <button type="button" onClick={() => { setReorder((v) => !v); setQuery(""); }} aria-pressed={reorder} className={reorder ? btn.primary : btn.secondary}>
              <ListOrdered className="h-4 w-4" />{reorder ? tr("Terminer", "إنهاء", "Done") : tr("Réordonner", "إعادة الترتيب", "Reorder")}
            </button>
          </>}
          bodyClassName="p-0">
          {reorder && (
            <p className="border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
              {tr("Déplacez les chapitres avec les flèches. Le numéro choisi est imprimé en tête de chaque page du cours complet, du résumé et des exercices de ce chapitre.",
                "رتّب الدروس بالأسهم. يُطبع الرقم المختار في أعلى كل صفحة من الدرس الكامل والملخص والتمارين.",
                "Move chapters with the arrows. The number is printed at the top of every page of the chapter's full course, summary and exercises.")}
            </p>
          )}
          {chapters.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {query ? tr("Aucun chapitre ne correspond.", "لا يوجد درس مطابق.", "No matching chapter.") : tr("Le programme de cette matière arrive bientôt.", "برنامج هذه المادة قريبا.", "This subject's curriculum is coming soon.")}
            </p>
          ) : (
            <ul className="divide-y">
              {chapters.map((c, idx) => {
                const docs = (c.docs || []).filter((d) => d.kind === kind);
                const others = KINDS.filter((k) => k !== kind).map((k) => ({ k, n: (c.docs || []).filter((d) => d.kind === k).length })).filter((o) => o.n > 0);
                  return (
                    <li key={c.id} id={`ch-${c.id}`} className={`flex scroll-mt-24 flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6 ${focusCh === c.id ? "bg-primary/5 ring-2 ring-inset ring-primary/40" : ""}`}>
                      <span className="flex min-w-0 items-start gap-3 lg:flex-1">
                        {reorder && !query && (
                          <span className="flex flex-col">
                            <button type="button" disabled={idx === 0} onClick={() => order.move(c.id, -1)} aria-label={tr("Monter", "إلى الأعلى", "Move up")} className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-accent disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                            <button type="button" disabled={idx === chapters.length - 1} onClick={() => order.move(c.id, 1)} aria-label={tr("Descendre", "إلى الأسفل", "Move down")} className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-accent disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                          </span>
                        )}
                        <span className="mt-0.5 inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded border bg-background px-1 text-xs font-medium tabular-nums text-muted-foreground">{c.num}</span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium">{c.title}</span>
                        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          <span>{c.part}</span>
                          {others.map(({ k, n }) => (
                            <Link key={k} to={`/rooms/${roomId}/${KIND_PATH[k]}?ch=${encodeURIComponent(c.id)}`} className="inline-flex min-h-[28px] items-center gap-1 text-primary hover:underline">
                              {L(KIND_LABEL[k])} ({n})<ArrowRight className="h-3 w-3 rtl:rotate-180" />
                            </Link>
                          ))}
                        </span>
                      </span>
                      </span>
                      {reorder ? null : docs.length === 0 ? (
                        <Tag className="w-fit">{tr("Bientôt", "قريبا", "Soon")}</Tag>
                      ) : (
                        <div className={cn("grid w-full gap-2 lg:shrink-0", DOC_GRID[kind])}>
                          {docs.map((d) => {
                            const face = docFace(d);
                            const label = L(face.label);
                            const Icon = busy === d.file + "view" ? Loader2 : face.icon;
                            return (
                              <div key={d.file} className="flex min-w-0 overflow-hidden rounded-md border bg-background transition-colors focus-within:border-primary/50 hover:border-primary/50">
                                <button type="button" disabled={!!busy} onClick={() => open(d, c, "view")} title={`${tr("Voir", "عرض", "View")} · ${d.title}`} aria-label={`${tr("Voir", "عرض", "View")} : ${d.title}`}
                                  className="flex h-10 min-w-0 flex-1 items-center gap-2 ps-3 pe-2 text-start text-sm font-medium text-foreground outline-none transition-colors hover:bg-primary/5 hover:text-primary focus-visible:bg-primary/5 focus-visible:text-primary disabled:pointer-events-none">
                                  <Icon className={cn("h-4 w-4 shrink-0 text-primary", busy === d.file + "view" && "animate-spin")} />
                                  <span className="truncate">{label}</span>
                                </button>
                                <button type="button" disabled={!!busy} onClick={() => open(d, c, "download")} title={tr("Télécharger le PDF", "تحميل PDF", "Download PDF")} aria-label={`${tr("Télécharger le PDF", "تحميل PDF", "Download PDF")} : ${d.title}`}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center border-s text-muted-foreground outline-none transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:bg-primary focus-visible:text-primary-foreground disabled:pointer-events-none">
                                  {busy === d.file + "download" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  );
              })}
            </ul>
          )}
        </Section>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/70 p-2 sm:p-6" role="dialog" aria-modal="true" aria-label={preview.title}>
          <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-background">
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
              <span className="truncate text-sm font-semibold">{preview.title}</span>
              <div className="flex items-center gap-2">
                <a href={previewUrl || preview.file} download={previewName || fileNameOf(preview.file)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-sm"><Download className="h-4 w-4" />PDF</a>
                <button type="button" onClick={() => setPreview(null)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-accent" aria-label={tr("Fermer", "إغلاق", "Close")}><X className="h-5 w-5" /></button>
              </div>
            </div>
            <iframe src={previewUrl || preview.file} title={preview.title} className="h-full w-full flex-1" />
          </div>
        </div>
      )}

      {fromDb && <ClassSetupDialog open={setupOpen} onOpenChange={setSetupOpen} onlyRoomId={roomId} />}
    </div>
  );
}
