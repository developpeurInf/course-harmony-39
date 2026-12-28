/**
 * Mises en page des modèles 2, 3 et 4 du rapport d'un exam sur papier. Chacune a sa police, son
 * en-tête, ses titres et sa façon de montrer les résultats, pour que deux rapports de modèles
 * différents ne se ressemblent pas :
 * 2. tableau de bord (bandeau, chiffres clés, barre de répartition) ;
 * 3. grille d'analyse (une ligne par question, étapes numérotées) ;
 * 4. dossier de suivi (une fiche par groupe et par élève, carnet à cocher).
 * Le modèle 1, au format administratif, est dans PaperReportDocument.
 */
import React from "react";
import { useAppSettings } from "@/contexts/AppSettingsContext";
import { SCHEME_T2, type ClassChartData } from "@/components/diagnostic/ReportCharts";
import { briefFacts, questionOf, questionRemarks, testRemarks } from "@/lib/paperRemarks";
import { REVIEW_KEYS, isPresent, itemLabel, type PaperExam, type PaperMark, type PaperReport, type PaperStats } from "@/lib/paperExams";
import { type HeadField, type PaperChartType, type ReportSettings } from "@/lib/paperReport";
import { getReportBranding, reportImgCrossOrigin } from "@/lib/reportBranding";
import type { RoomStudent } from "@/lib/roomData";

export interface Block { node: React.ReactNode; keep?: boolean }
export interface ReportContext {
  t: (fr: string, ar: string) => string;
  /** nombre avec virgule, « — » si absent */
  n: (v: number | null) => string;
  lang: "fr" | "ar"; settings: ReportSettings; exam: PaperExam; s: PaperStats; r: PaperReport | null; data: ClassChartData;
  students: RoomStudent[]; marks: Map<string, PaperMark>; on20: (id: string) => number | null;
  head: Record<HeadField, string>; room: string; level: string; subject: string; date: string;
  /** couleurs des quatre tranches de notes */
  colors: string[];
  /** graphiques choisis qui ont des données */
  charts: PaperChartType[];
  chart: (type: PaperChartType) => { figure: React.ReactNode; label: string; reading: string };
}
type Theme = "m2" | "m3" | "m4";

/** Pages A4 avec pagination mesurée ; mêmes id et classe de page que les autres rapports, pour le PDF et l'impression */
export function LayoutPages({ theme, ctx, blocks, contentKey, footerText }: { theme: Theme; ctx: ReportContext; blocks: Block[]; contentKey: string; footerText?: string }) {
  const { lang, settings, exam, room } = ctx;
  const measure = React.useRef<HTMLDivElement>(null);
  const [pages, setPages] = React.useState<Block[][] | null>(null);
  const [fonts, setFonts] = React.useState(0);
  React.useEffect(() => { document.fonts?.ready.then(() => setFonts((v) => v + 1)).catch(() => undefined); }, []);
  React.useLayoutEffect(() => {
    const body = measure.current?.querySelector(".pp-body");
    if (!body) return;
    // 297 mm moins les marges du haut (10) et du bas (15), avec 1 mm de sécurité
    const available = (271 * 96) / 25.4;
    const heights = Array.from(body.children).map((el) => {
      const cs = window.getComputedStyle(el);
      return (el as HTMLElement).offsetHeight + parseFloat(cs.marginTop || "0") + parseFloat(cs.marginBottom || "0");
    });
    const out: Block[][] = [[]];
    let used = 0;
    blocks.forEach((b, i) => {
      // un titre reste avec le bloc suivant, même quand plusieurs titres se suivent
      let need = heights[i] || 0;
      for (let k = i; blocks[k]?.keep && k + 1 < blocks.length; k++) need += heights[k + 1] || 0;
      if (used + need > available && out[out.length - 1].length) { out.push([]); used = 0; }
      out[out.length - 1].push(b);
      used += heights[i] || 0;
    });
    setPages(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey, fonts]);
  const render = (b: Block, k: number) => <div key={k} className="pp-block">{b.node}</div>;
  const list = pages || [blocks];
  return (
    <div id="diagnostic-official-report" className="diagnostic-print-root text-black bg-muted py-6 print:py-0 print:bg-white flex flex-col items-center" dir={lang === "ar" ? "rtl" : "ltr"}>
      <style>{css(theme, settings.palette === "mono")}</style>
      <div ref={measure} aria-hidden="true" className="no-print" style={{ position: "absolute", visibility: "hidden", pointerEvents: "none", left: -10000, top: 0 }}>
        <div className={`diag-a4-page pp-${theme}`} style={{ height: "auto", maxHeight: "none", minHeight: 0 }}><div className="pp-body">{blocks.map(render)}</div></div>
      </div>
      {list.map((page, i) => (
        <div key={i} className={`diag-a4-page pp-${theme}`}>
          {theme === "m3" && <div className="pp-strip" />}
          <div className="pp-body">{page.map(render)}</div>
          <div className="pp-foot"><span><bdi>{exam.title}</bdi> · <bdi>{room}</bdi></span>{footerText && <span className="pp-foot-text">{footerText}</span>}<span dir="ltr">{i + 1} / {list.length}</span></div>
        </div>
      ))}
    </div>
  );
}

function useBrand(ctx: ReportContext) {
  const { settings } = useAppSettings();
  return getReportBranding(ctx.lang, settings);
}
function Logo({ ctx }: { ctx: ReportContext }) {
  const { logoUrl } = useBrand(ctx);
  return logoUrl ? <img src={logoUrl} crossOrigin={reportImgCrossOrigin(logoUrl)} alt="" className="pp-logo" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : null;
}
/** ministère, académie, direction : lignes remplies seulement */
function Authority({ ctx }: { ctx: ReportContext }) {
  const b = useBrand(ctx);
  return <>{[b.headerTitle, b.headerSubtitle, ctx.head.academie, ctx.head.direction].filter(Boolean).map((x, i) => <div key={i}>{x}</div>)}</>;
}
const School = ({ ctx }: { ctx: ReportContext }) => { const b = useBrand(ctx); return <bdi>{ctx.head.school || b.schoolName}</bdi>; };

const termOf = ({ exam, t }: ReportContext) => t(exam.term === "S1" ? "1er semestre" : "2e semestre", exam.term === "S1" ? "الدورة الأولى" : "الدورة الثانية");
const full = (l: string[] | undefined) => (l || []).filter((x) => x.trim());
const Percent = ({ v }: { v: number }) => <span dir="ltr">{Math.round(v)} %</span>;
const pairs = <T,>(l: T[], by = 2) => Array.from({ length: Math.ceil(l.length / by) }, (_, i) => l.slice(i * by, i * by + by));
const shortMark = (ctx: ReportContext, id: string) => { const m = ctx.marks.get(id); return m?.status === "absent" ? ctx.t("abs.", "غائب") : m?.status === "excused" ? ctx.t("just.", "مبرر") : ctx.n(ctx.on20(id)); };
const ownText = (ctx: ReportContext) => (ctx.r && ctx.r.lang === ctx.lang ? ctx.r : null);

// ---------------------------------------------------------------- modèle 2
function BoardHeader({ ctx }: { ctx: ReportContext }) {
  const { t, head, exam, room, level, subject, date, n } = ctx;
  return (
    <div className="bd-head">
      <div className="bd-top"><div className="bd-auth"><Logo ctx={ctx} /><div><Authority ctx={ctx} /></div></div><div className="bd-school"><b><School ctx={ctx} /></b><br />{head.year}</div></div>
      <div className="bd-band">
        <div><div className="bd-kicker">{t("Résultats de la classe", "نتائج القسم")} <bdi>{room}</bdi></div><div className="bd-title"><bdi>{exam.title}</bdi></div></div>
        <div className="bd-meta">{subject}{level && <><br />{level}</>}<br />{date}, {termOf(ctx)}<br />{t("Noté sur", "سلم التنقيط على")} {n(exam.total)} · <bdi>{head.teacher}</bdi></div>
      </div>
    </div>
  );
}

export function boardBlocks(ctx: ReportContext): Block[] {
  const { t, n, s, r, data, colors, settings, students, head, lang } = ctx;
  const out: Block[] = [{ node: <BoardHeader ctx={ctx} /> }];
  const title = (x: string) => <div className="bd-h">{x}</div>;
  const kpi = [
    { v: n(s.mean), u: "/20", l: t("Moyenne de la classe", "معدل القسم"), big: true },
    { v: s.passRate === null ? "—" : `${Math.round(s.passRate)}`, u: "%", l: t("ont 10/20 ou plus", "حصلوا على 10/20 فأكثر") },
    { v: n(s.max), u: "/20", l: t("Meilleure note", "أعلى نقطة") },
    { v: n(s.min), u: "/20", l: t("Note la plus basse", "أدنى نقطة") },
    { v: `${s.graded}`, u: `/${s.enrolled}`, l: t("copies notées", "أوراق مصححة") },
  ];
  out.push({ node: <div className="bd-kpis">{kpi.map((k) => <div key={k.l} className={k.big ? "bd-kpi bd-kpi-main" : "bd-kpi"}><div className="bd-num" dir="ltr">{k.v}<small>{k.u}</small></div><div className="bd-lab">{k.l}</div></div>)}</div> });

  out.push({ node: <div>{title(t("Où se situent les élèves", "كيف يتوزع التلاميذ"))}
    <div className="bd-bar" dir={lang === "ar" ? "rtl" : "ltr"}>{data.bands.map((k, i) => (k ? <div key={i} style={{ width: `${(k / data.present) * 100}%`, background: colors[i] }}>{k}</div> : null))}</div>
    <div className="bd-key">{data.bands.map((k, i) => <span key={i}><i style={{ background: colors[i] }} />{SCHEME_T2.long[lang][i]} : <b>{k}</b></span>)}</div></div> });

  if (r?.summary.trim()) out.push({ node: <div className="bd-quote"><b>{t("Bilan", "الحصيلة")}</b>{r.summary.split(/\n+/).filter((x) => x.trim()).map((x, i) => <p key={i}>{x}</p>)}</div> });

  const facts = settings.remarks ? full(ownText(ctx)?.remarks || briefFacts(s, lang)) : [];
  const chartCard = (c: PaperChartType, i: number) => { const x = ctx.chart(c); return <div className="bd-card"><div className="bd-h">{settings.numbered && ctx.charts.length > 1 ? `${i + 1}. ` : ""}{x.label}</div>{x.figure}{x.reading && <p className="bd-read">{x.reading}</p>}</div>; };
  const factCard = <div className="bd-card"><div className="bd-h">{t("À retenir", "أهم الخلاصات")}</div><ul className="bd-facts">{facts.map((x, i) => <li key={i}>{x}</li>)}</ul></div>;
  // pleine largeur : les légendes des graphiques restent lisibles une fois imprimées
  ctx.charts.forEach((c, i) => out.push({ node: chartCard(c, i) }));
  if (facts.length) out.push({ node: factCard });

  if (settings.names && students.length) {
    out.push({ keep: true, node: title(t("Notes par élève", "نقط التلاميذ")) });
    pairs(students, 3).forEach((row) => out.push({ node: <div className="bd-names">{[0, 1, 2].map((k) => (row[k] ? <div key={k}><bdi>{row[k].name}</bdi><b>{shortMark(ctx, row[k].id)}</b></div> : <div key={k} className="bd-none" />))}</div> }));
  }
  // jamais la signature seule sur une page
  out[out.length - 1].keep = true;
  out.push({ node: <div className="bd-sign"><div>{t("Le professeur", "الأستاذ(ة)")} : <b><bdi>{head.teacher}</bdi></b></div><div>{t("Vu par la direction", "اطلعت عليه الإدارة")}</div></div> });
  return out;
}

// ---------------------------------------------------------------- modèle 3
function GridHeader({ ctx }: { ctx: ReportContext }) {
  const { t, head, exam, room, level, subject, date, s, n } = ctx;
  const line = (k: string, v: React.ReactNode) => <div><span>{k}</span><b>{v || "—"}</b></div>;
  return (
    <div className="gr-head">
      <div className="gr-name"><div className="gr-over">{t("Analyse pédagogique", "تحليل بيداغوجي")}</div><div className="gr-title">{t("Ce que la classe maîtrise,", "ما يتحكم فيه القسم")}<br />{t("ce qu'il faut reprendre", "وما ينبغي استدراكه")}</div><div className="gr-auth"><Authority ctx={ctx} /></div></div>
      <div className="gr-info">
        {line(t("Devoir", "الفرض"), <bdi>{exam.title}</bdi>)}{line(t("Date", "التاريخ"), date)}{line(t("Classe", "القسم"), <><bdi>{room}</bdi>{level && ` · ${level}`}</>)}
        {line(t("Matière", "المادة"), subject)}{line(t("Professeur", "الأستاذ(ة)"), <bdi>{head.teacher}</bdi>)}{line(t("Établissement", "المؤسسة"), <School ctx={ctx} />)}{line(t("Copies, moyenne", "الأوراق، المعدل"), <span dir="ltr">{s.graded} · {n(s.mean)}/20</span>)}
      </div>
    </div>
  );
}

export function gridBlocks(ctx: ReportContext): Block[] {
  const { t, n, s, r, settings, lang } = ctx;
  const out: Block[] = [{ node: <GridHeader ctx={ctx} /> }];
  let k = 0;
  const title = (x: string) => <div className="gr-h"><span>{(lang === "ar" ? "أبجدهوزح" : "ABCDEFGH")[k++]}</span>{x}</div>;
  const list = s.items.filter((x) => x.rate !== null);
  const diff = (r?.difficulties || []).filter((d) => d.question || d.errors || d.cause || d.remediation);
  const used = new Set<number>();
  const W = ["22%", "18%", "33%", "27%"];
  const row = (key: React.Key, a: React.ReactNode, b: React.ReactNode, c: React.ReactNode, d: React.ReactNode, cls = "") => <div key={key} className={`gr-row ${cls}`}>{[a, b, c, d].map((x, i) => <div key={i} style={{ width: W[i] }}>{x}</div>)}</div>;
  const what = (d: (typeof diff)[number] | undefined) => d && <>{d.errors && <div>{d.errors}</div>}{d.cause && <div className="gr-why">{d.cause}</div>}</>;

  if (list.length || diff.length) {
    out.push({ keep: true, node: <>{title(t("Grille d'analyse des questions", "شبكة تحليل الأسئلة"))}{row("h", t("Question", "السؤال"), t("Réussite", "النجاح"), t("Constat", "المعاينة"), t("À faire", "الإجراء المقترح"), "gr-th")}</> });
    list.forEach((x) => {
      const i = diff.findIndex((d, j) => !used.has(j) && questionOf(d.question, s) === x);
      if (i >= 0) used.add(i);
      const d = i >= 0 ? diff[i] : undefined;
      const m = x.rate! >= 70 ? "ok" : x.rate! >= 40 ? "mid" : "ko";
      // une autre rédaction de la question (compétence évaluée) reste visible
      const skill = d ? d.question.replace(itemLabel(x.item, "fr"), "").replace(itemLabel(x.item, "ar"), "").replace(/^[\s:،,.–-]+/, "") : "";
      out.push({ node: row("q", <><b>{itemLabel(x.item, lang)}</b><div className="gr-small"><bdi>{skill || x.item.exTitle}</bdi> ({n(x.item.pts)} {t("pt", "ن")})</div></>,
        <><div className="gr-meter" dir="ltr"><div className={`gr-${m}`} style={{ width: `${Math.max(2, x.rate!)}%` }} /></div><b><Percent v={x.rate!} /></b> <span className="gr-small">{m === "ok" ? t("acquis", "متحكم فيه") : m === "mid" ? t("en cours", "في طور التحكم") : t("non acquis", "غير متحكم فيه")}</span></>,
        what(d) || (m === "ok" ? <span className="gr-small">{t("Pas de difficulté générale", "لا توجد صعوبة عامة")}</span> : x.zero ? <span className="gr-small">{t(`Copies à zéro : ${x.zero} sur ${x.n}`, `أوراق حصلت على صفر: ${x.zero} من أصل ${x.n}`)}</span> : null),
        d?.remediation || (m === "ok" ? <span className="gr-small">{t("Entretenir par des rappels", "المحافظة عليه بالتذكير")}</span> : null)) });
    });
    diff.forEach((d, j) => { if (!used.has(j)) out.push({ node: row("d", <b>{d.question}</b>, "—", what(d), d.remediation) }); });
  }
  if (!list.length) out.push({ node: <p className="gr-note">{t("Les copies ont une note totale seulement : saisissez les points de chaque question pour remplir la grille.", "أدخلت النقط الإجمالية فقط: أدخل نقط كل سؤال لملء الشبكة.")}</p> });
  if (!list.length && r?.summary.trim()) out.push({ node: <p className="gr-text">{r.summary}</p> });

  const good = full(r?.strengths), read = settings.remarks ? questionRemarks(s, lang) : [];
  if (good.length || read.length) out.push({ node: <>{title(t("Lecture de la grille", "قراءة الشبكة"))}<div className="gr-two">
    {read.length > 0 && <div className="gr-read">{read.map((x, i) => <p key={i}>{x}</p>)}</div>}
    {good.length > 0 && <div className="gr-good"><b>{t("Acquis à entretenir", "مكتسبات ينبغي المحافظة عليها")}</b>{good.map((x, i) => <div key={i}>✓ {x}</div>)}</div>}
  </div></> });

  ctx.charts.forEach((c, i) => { const x = ctx.chart(c); out.push({ node: <>{i === 0 && title(t("En images", "بالمبيانات"))}<div className="gr-fig"><div className="gr-cap"><b>{settings.numbered ? `${i + 1}. ` : ""}{x.label}</b>{x.reading && <p>{x.reading}</p>}</div><div className="gr-pic">{x.figure}</div></div></> }); });

  const plan = (r?.plan || []).filter((p) => Object.values(p).some(Boolean));
  if (plan.length) {
    const h = title(t("Étapes de remédiation", "مراحل المعالجة"));
    plan.forEach((p, i) => out.push({ node: <>{i === 0 && h}<div className="gr-step"><div className="gr-dot">{i + 1}</div><div><b>{p.period}</b>{p.target && <span className="gr-small"> · {p.target}</span>}<div>{[p.content, p.activities].filter(Boolean).join(t(" : ", ": "))}</div>{p.indicators && <div className="gr-why">{t("Réussi si", "مؤشر النجاح")} : {p.indicators}</div>}</div></div></> }));
  }

  const crit = { length: t("Longueur et durée", "الطول والمدة"), scale: t("Barème", "التنقيط"), wording: t("Énoncés", "صياغة الأسئلة"), order: t("Progression", "التدرج") };
  const val = { yes: t("adapté", "مناسب"), partly: t("en partie adapté", "مناسب جزئياً"), no: t("à revoir", "يحتاج إلى مراجعة") };
  const rows = REVIEW_KEYS.filter((x) => r?.review?.[x]?.ok || r?.review?.[x]?.note.trim());
  const notes = [...(settings.remarks ? testRemarks(s, lang) : []), ...((r?.reviewNote || "").trim() ? [`${t("À modifier ou à supprimer", "للتعديل أو الحذف")} : ${r!.reviewNote}`] : [])];
  if (rows.length || notes.length) out.push({ node: <>{title(t("Retour sur le sujet", "مراجعة موضوع الفرض"))}{rows.length > 0 && <div className="gr-tiles">{rows.map((x) => { const v = r!.review![x]!; return <div key={x}><span>{crit[x]}</span><b>{v.ok ? val[v.ok] : "—"}</b>{v.note && <p>{v.note}</p>}</div>; })}</div>}{notes.map((x, i) => <p key={i} className="gr-text">{x}</p>)}</> });
  const tips = full(r?.recommendations);
  if (tips.length) out.push({ node: <>{title(t("Pour la suite", "للمتابعة"))}{tips.map((x, i) => <div key={i} className="gr-tip">{lang === "ar" ? "←" : "→"} {x}</div>)}</> });
  out[out.length - 1].keep = true;
  out.push({ node: <div className="gr-sign"><div>{t("Établi par", "أنجزه")} <b><bdi>{ctx.head.teacher}</bdi></b></div><div>{t("Observations de l'inspecteur", "ملاحظات المفتش")}</div></div> });
  return out;
}

// ---------------------------------------------------------------- modèle 4
function FolderHeader({ ctx }: { ctx: ReportContext }) {
  const { t, head, exam, room, subject, date } = ctx;
  return (
    <div className="fo-head">
      <Logo ctx={ctx} /><div className="fo-auth"><Authority ctx={ctx} /></div>
      <div className="fo-title">{t("Carnet de soutien", "دفتر الدعم")}</div>
      <div className="fo-class"><bdi>{room}</bdi> · {subject}</div>
      <div className="fo-line">{t("D'après", "انطلاقاً من")} <bdi>{exam.title}</bdi>, {date} · <School ctx={ctx} /> · {head.year}</div>
    </div>
  );
}

export function folderBlocks(ctx: ReportContext): Block[] {
  const { t, n, s, r, students, marks, on20, colors, exam, lang, settings, head } = ctx;
  const out: Block[] = [{ node: <FolderHeader ctx={ctx} /> }];
  const title = (x: string) => <div className="fo-h">{x}</div>;
  const groups = [0, 1, 2, 3].map((b) => students.map((x) => ({ x, v: on20(x.id) })).filter((y): y is { x: RoomStudent; v: number } => y.v !== null && SCHEME_T2.classify(y.v) === b).sort((a, c) => a.v - c.v));
  const info = [
    { name: t("Groupe 1 : reprendre les bases", "الفئة 1: استدراك الأساسيات"), todo: t("Refaire les exemples du cours avec le professeur, puis un exercice très guidé.", "إعادة أمثلة الدرس مع الأستاذ(ة) ثم تمرين موجه.") },
    { name: t("Groupe 2 : consolider", "الفئة 2: التثبيت"), todo: t("S'exercer à deux sur des questions proches de celles du devoir.", "التمرن في ثنائيات على أسئلة قريبة من أسئلة الفرض.") },
    { name: t("Groupe 3 : renforcer", "الفئة 3: التقوية"), todo: t("Résoudre des exercices à plusieurs étapes et rédiger les justifications.", "حل تمارين متعددة المراحل مع تحرير التعليلات.") },
    { name: t("Groupe 4 : approfondir", "الفئة 4: التعميق"), todo: t("Chercher un problème plus difficile, ou aider un camarade.", "البحث في مسألة أصعب أو مساعدة زميل.") },
  ];
  out.push({ node: <div className="fo-tabs">{groups.map((g, i) => <div key={i} style={{ background: colors[i] }}><b>{g.length}</b><span>{SCHEME_T2.long[lang][i]}</span></div>)}</div> });
  groups.forEach((g, i) => {
    if (!g.length) return;
    // un groupe nombreux passe à la page suivante sans couper une ligne de noms
    out.push({ keep: true, node: <div className="fo-group" style={{ background: colors[i] }}><b>{info[i].name}</b><span>{info[i].todo}</span></div> });
    pairs(g, 3).forEach((row, j, all) => out.push({ node: <div className={`fo-names${j === all.length - 1 ? " fo-last" : ""}`}>{[0, 1, 2].map((q) => <div key={q}>{row[q] && <><bdi>{row[q].x.name}</bdi><b>{n(row[q].v)}</b></>}</div>)}</div> }));
  });
  const away = students.filter((x) => { const m = marks.get(x.id); return m && !isPresent(m.status); });
  if (away.length) out.push({ node: <div className="fo-away"><b>{t("Absents, à évaluer plus tard", "غائبون، يقومون لاحقاً")} :</b> {away.map((x, i) => <React.Fragment key={x.id}>{i > 0 && t(", ", "، ")}<bdi>{x.name}</bdi></React.Fragment>)}</div> });

  ctx.charts.forEach((c, i) => { const x = ctx.chart(c); out.push({ node: <div className="fo-fig">{x.figure}<div>{settings.numbered && ctx.charts.length > 1 ? `${i + 1}. ` : ""}{x.label}{x.reading && `. ${x.reading}`}</div></div> }); });

  // moins de la moitié des points de la question : à retravailler avec l'élève
  const weak = students.map((x) => ({ x, v: on20(x.id), q: exam.items.filter((it, i) => { const p = marks.get(x.id)?.points[i]; return p !== null && p !== undefined && p < it.pts / 2; }) })).filter((y) => y.v !== null && y.v < 10 && y.q.length).sort((a, c) => a.v! - c.v!);
  if (weak.length) {
    out.push({ keep: true, node: <>{title(t("Fiches des élèves à suivre", "بطاقات التلاميذ الذين يحتاجون إلى تتبع"))}<p className="fo-hint">{t("Questions où l'élève a moins de la moitié des points.", "الأسئلة التي حصل فيها التلميذ على أقل من نصف النقط.")}</p></> });
    pairs(weak).forEach((two) => out.push({ node: <div className="fo-cards">{[0, 1].map((i) => (two[i] ? <div key={i} className="fo-card"><div><b><bdi>{two[i].x.name}</bdi></b><span dir="ltr">{n(two[i].v)}/20</span></div><p>{two[i].q.map((q, j) => <i key={j}>{itemLabel(q, lang)}</i>)}</p></div> : <div key={i} className="fo-empty" />))}</div> }));
  }
  const plan = (r?.plan || []).filter((p) => Object.values(p).some(Boolean)), sup = r?.support;
  const day = (v?: string) => (v ? new Date(`${v}T12:00:00`).toLocaleDateString(lang === "ar" ? "ar-MA" : "fr-FR", { day: "numeric", month: "long" }) : "");
  const dates = [sup?.correction && `${t("Correction", "التصحيح")} : ${day(sup.correction)}`, sup?.dates?.trim() && `${t("Séances", "الحصص")} : ${sup.dates}`].filter(Boolean).join(" · ");
  if (plan.length) {
    out.push({ keep: true, node: <>{title(t("Séances à cocher", "حصص للإنجاز"))}{dates && <p className="fo-hint">{dates}</p>}</> });
    plan.forEach((p, i) => out.push({ node: <div className="fo-check"><span className="fo-box" /><div><b>{p.target || p.period}</b><div>{[p.content, p.activities].filter(Boolean).join(t(" : ", ": "))}</div></div><div className="fo-date">{t("Date", "التاريخ")} : ____ / ____<br />{t("Bilan", "الحصيلة")} : __________</div></div> }));
  }
  out[out.length - 1].keep = true;
  out.push({ node: <div className="fo-sign">{t("Suivi assuré par", "يشرف على التتبع")} <b><bdi>{head.teacher}</bdi></b> · {t("Signature", "التوقيع")} : ____________________</div> });
  return out;
}

// ---------------------------------------------------------------- styles
function css(theme: Theme, mono: boolean) {
  const c = {
    m2: mono ? { main: "#222222", soft: "#f1f1f1", line: "#c8c8c8" } : { main: "#16324f", soft: "#eaf1f7", line: "#c3d2df" },
    m3: mono ? { main: "#333333", soft: "#f3f3f3", line: "#bdbdbd" } : { main: "#1b5e3f", soft: "#eef6f1", line: "#b7d0c3" },
    m4: mono ? { main: "#2b2b2b", soft: "#f4f4f4", line: "#cccccc" } : { main: "#7a2e4d", soft: "#fbf3f6", line: "#e3c9d4" },
  }[theme];
  const font = { m2: "'Segoe UI', Arial, 'Noto Sans Arabic', sans-serif", m3: "Calibri, Carlito, 'Sakkal Majalla', 'Noto Naskh Arabic', Arial, sans-serif", m4: "Georgia, 'Traditional Arabic', 'Noto Naskh Arabic', serif" }[theme];
  const base = `
    @page { size: A4 portrait; margin: 0; }
    @media print {
      nav, header, aside, .no-print, [data-no-print], button { display: none !important; }
      body, html { margin: 0 !important; padding: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      .diag-a4-page { box-shadow: none !important; margin: 0 !important; height: 297mm !important; page-break-after: always !important; break-after: page !important; }
      .diag-a4-page:last-child { page-break-after: auto !important; break-after: auto !important; }
    }
    .pdf-export-mode { padding: 0 !important; margin: 0 !important; background: #fff !important; }
    .pdf-export-mode .diag-a4-page { margin: 0 !important; box-shadow: none !important; height: 296.5mm !important; min-height: 296.5mm !important; max-height: 296.5mm !important; page-break-after: always !important; break-after: page !important; }
    .pdf-export-mode .diag-a4-page:last-child { page-break-after: auto !important; break-after: auto !important; }
    .diag-a4-page { width: 210mm; height: 297mm; min-height: 297mm; max-height: 297mm; padding: 10mm 13mm 15mm; margin: 0 auto 30px auto; background: #fff; box-sizing: border-box; color: #1c1c1c; overflow: hidden; box-shadow: 0 4px 18px rgba(0,0,0,0.18); position: relative; font-family: ${font}; font-size: 10pt; line-height: 1.4; }
    .diag-a4-page *, .diag-a4-page { letter-spacing: 0; }
    .pp-body p { margin: 0; }
    .pp-block { display: flow-root; }
    .pp-body svg { width: 100%; height: auto; font-family: ${font} !important; }
    .pp-logo { max-height: 13mm; max-width: 62mm; width: auto; height: auto; object-fit: contain; }
    .pp-foot { position: absolute; left: 13mm; right: 13mm; bottom: 5mm; display: flex; justify-content: space-between; gap: 4mm; font-size: 7.5pt; color: #666; line-height: 1.2; }
    .pp-foot-text { flex: 1; text-align: center; white-space: pre-line; max-height: 6mm; overflow: hidden; }
  `;
  if (theme === "m2") return `${base}
    .bd-top { display: flex; justify-content: space-between; align-items: center; min-height: 13mm; margin-bottom: 3mm; font-size: 7.5pt; line-height: 1.3; color: #444; }
    .bd-auth { display: flex; align-items: center; gap: 3mm; } .bd-school { text-align: end; font-size: 9pt; }
    .bd-band { margin: 0 -13mm 5mm; padding: 6mm 13mm; background: ${c.main}; color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 8mm; }
    .bd-kicker { font-size: 10pt; opacity: .85; } .bd-title { font-size: 20pt; font-weight: 700; line-height: 1.2; }
    .bd-meta { text-align: end; font-size: 9pt; line-height: 1.5; flex-shrink: 0; max-width: 75mm; }
    .bd-kpis { display: flex; gap: 3mm; margin-bottom: 5mm; }
    .bd-kpi { flex: 1; background: ${c.soft}; padding: 3mm; border-radius: 2mm; } .bd-kpi-main { flex: 1.5; background: ${c.main}; color: #fff; }
    .bd-num { font-size: 19pt; font-weight: 700; line-height: 1.15; text-align: left; } [dir=rtl] .bd-num { text-align: right; } .bd-kpi-main .bd-num { font-size: 26pt; } .bd-num small { font-size: 10pt; font-weight: 400; margin-inline-start: 1mm; }
    .bd-lab { font-size: 8.5pt; margin-top: 1mm; }
    .bd-h { font-size: 11pt; font-weight: 700; color: ${c.main}; margin-bottom: 2mm; }
    .bd-bar { display: flex; height: 9mm; border-radius: 2mm; overflow: hidden; } .bd-bar div { text-align: center; line-height: 9mm; font-weight: 700; }
    .bd-key { display: flex; flex-wrap: wrap; gap: 1mm 6mm; font-size: 8.5pt; margin: 2mm 0 5mm; } .bd-key i { display: inline-block; width: 3mm; height: 3mm; margin-inline-end: 1.5mm; border: 0.5px solid #888; }
    .bd-quote { background: ${c.soft}; border-radius: 2mm; padding: 4mm 5mm; margin-bottom: 5mm; font-size: 10.5pt; } .bd-quote b { color: ${c.main}; }
    .bd-card { border: 1px solid ${c.line}; border-radius: 2mm; padding: 3mm 4mm; margin-bottom: 4mm; } .bd-card svg { width: 82%; margin: 0 auto; } .bd-read { font-size: 8.5pt; color: #444; margin-top: 2mm !important; }
    .bd-facts { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 0 6mm; } .bd-facts li { width: calc(50% - 3mm); box-sizing: border-box; padding: 1.6mm 0; border-top: 1px solid ${c.line}; font-size: 9.5pt; }
    .bd-names { display: flex; gap: 5mm; } .bd-names > div { flex: 1; min-width: 0; display: flex; justify-content: space-between; gap: 2mm; padding: 1mm 0; border-bottom: 1px solid ${c.line}; font-size: 9pt; } .bd-names > .bd-none { border: 0; }
    .bd-sign { display: flex; justify-content: space-between; margin-top: 3mm; min-height: 16mm; font-size: 9.5pt; }
  `;
  if (theme === "m3") return `${base}
    .pp-m3 { padding-inline-start: 19mm; } .pp-strip { position: absolute; top: 0; bottom: 0; inset-inline-start: 0; width: 7mm; background: ${c.main}; } .pp-m3 .pp-foot { left: 19mm; right: 13mm; } [dir=rtl] .pp-m3 .pp-foot { left: 13mm; right: 19mm; }
    .gr-head { display: flex; justify-content: space-between; gap: 8mm; padding-bottom: 5mm; border-bottom: 1px solid ${c.main}; }
    .gr-name { flex: 1; } .gr-over { color: ${c.main}; font-weight: 700; font-size: 11pt; } .gr-title { font-size: 19pt; line-height: 1.2; margin: 1mm 0 3mm; } .gr-auth { font-size: 8pt; color: #555; line-height: 1.35; }
    .gr-info { width: 82mm; font-size: 9.5pt; } .gr-info div { display: flex; gap: 3mm; padding: 0.5mm 0; } .gr-info span { color: #555; } .gr-info div > span { width: 30mm; flex-shrink: 0; } .gr-info b span { color: inherit; width: auto; }
    .gr-h { display: flex; align-items: center; gap: 3mm; font-size: 13pt; font-weight: 700; margin: 6mm 0 2.5mm; } .gr-h > span { background: ${c.main}; color: #fff; width: 7mm; height: 7mm; line-height: 7mm; text-align: center; font-size: 11pt; }
    .gr-row { display: flex; border-bottom: 1px solid ${c.line}; font-size: 9.5pt; line-height: 1.35; } .gr-row > div { padding: 1.8mm 2mm; box-sizing: border-box; min-width: 0; overflow-wrap: break-word; } .gr-row > div:first-child { padding-inline-start: 0; }
    .gr-th { color: ${c.main}; font-weight: 700; border-bottom: 1.5px solid ${c.main}; }
    .gr-small { font-size: 8.5pt; color: #555; } .gr-why { color: #555; font-style: italic; }
    .gr-meter { height: 3mm; background: #e6e6e6; margin: 1mm 0; } .gr-meter div { height: 100%; } .gr-ok { background: ${mono ? "#333" : "#2e8b57"}; } .gr-mid { background: ${mono ? "#888" : "#e0a100"}; } .gr-ko { background: ${mono ? "#bbb" : "#c8452f"}; }
    .gr-two { display: flex; gap: 7mm; } .gr-read { flex: 1.5; } .gr-read p { margin-bottom: 1.5mm; } .gr-good { flex: 1; background: ${c.soft}; padding: 3mm 4mm; align-self: flex-start; }
    .gr-fig { display: flex; gap: 5mm; align-items: center; padding: 2mm 0; } .gr-cap { width: 42mm; flex-shrink: 0; font-size: 9pt; } .gr-pic { flex: 1; min-width: 0; }
    .gr-step { display: flex; gap: 4mm; padding: 1.5mm 0; } .gr-dot { width: 7mm; height: 7mm; line-height: 7mm; flex-shrink: 0; border-radius: 50%; background: ${c.main}; color: #fff; text-align: center; font-weight: 700; }
    .gr-tiles { display: flex; flex-wrap: wrap; gap: 3mm; margin-bottom: 2mm; } .gr-tiles > div { width: calc(50% - 1.5mm); box-sizing: border-box; background: ${c.soft}; padding: 2.5mm 3.5mm; } .gr-tiles span { color: #555; margin-inline-end: 2mm; }
    .gr-text { margin-bottom: 1.5mm !important; } .gr-note { font-style: italic; color: #555; margin-top: 4mm !important; } .gr-tip { padding: 0.6mm 0; }
    .gr-sign { display: flex; justify-content: space-between; border-top: 1px solid ${c.main}; margin-top: 7mm; padding-top: 2mm; min-height: 20mm; } .gr-sign > div { width: 48%; }
  `;
  return `${base}
    .fo-head { text-align: center; margin-bottom: 5mm; } .fo-head .pp-logo { display: block; margin: 0 auto 1mm; } .fo-auth { font-size: 8pt; color: #555; line-height: 1.3; }
    .fo-title { font-size: 27pt; color: ${c.main}; line-height: 1.25; margin-top: 3mm; } .fo-class { font-size: 13pt; } .fo-line { font-size: 9pt; color: #555; margin-top: 1mm; }
    .fo-tabs { display: flex; justify-content: center; gap: 5mm; margin-bottom: 6mm; } .fo-tabs div { width: 30mm; height: 30mm; box-sizing: border-box; border-radius: 50%; text-align: center; padding-top: 6mm; } .fo-tabs b { display: block; font-size: 18pt; line-height: 1.1; } .fo-tabs span { font-size: 8.5pt; }
    .fo-group { border-radius: 4mm 4mm 0 0; padding: 2.5mm 5mm; } .fo-group b { display: block; font-size: 12pt; } .fo-group span { font-size: 9.5pt; font-style: italic; }
    .fo-names { display: flex; gap: 6mm; padding: 0 5mm; border: solid ${c.line}; border-width: 0 1px; } .fo-names > div { flex: 1; min-width: 0; display: flex; justify-content: space-between; gap: 2mm; padding: 1mm 0; font-size: 9.5pt; }
    .fo-last { border-width: 0 1px 1px; border-radius: 0 0 4mm 4mm; margin-bottom: 4mm; padding-bottom: 1.5mm; }
    .fo-away { margin-bottom: 4mm; font-size: 9.5pt; } .fo-fig { margin: 2mm auto 5mm; width: 150mm; text-align: center; font-size: 9pt; font-style: italic; color: #444; }
    .fo-h { font-size: 15pt; color: ${c.main}; text-align: center; margin: 3mm 0 1mm; } .fo-hint { text-align: center; font-size: 9pt; font-style: italic; color: #555; margin-bottom: 3mm !important; }
    .fo-cards { display: flex; gap: 4mm; margin-bottom: 3mm; } .fo-cards > div { flex: 1; min-width: 0; } .fo-card { background: ${c.soft}; border: 1px solid ${c.line}; border-radius: 4mm; padding: 2.5mm 4mm; } .fo-card > div { display: flex; justify-content: space-between; gap: 2mm; } .fo-card p { margin-top: 1mm; } .fo-card i { display: inline-block; font-style: normal; font-size: 8.5pt; background: #fff; border: 1px solid ${c.line}; border-radius: 3mm; padding: 0 2mm; margin: 0.6mm 0; margin-inline-end: 1.2mm; }
    .fo-check { display: flex; gap: 4mm; align-items: flex-start; padding: 2.5mm 0; border-bottom: 1px dashed ${c.line}; font-size: 9.5pt; } .fo-check > div:nth-child(2) { flex: 1; } .fo-box { width: 5mm; height: 5mm; box-sizing: border-box; border: 1.5px solid ${c.main}; border-radius: 1mm; flex-shrink: 0; margin-top: 0.5mm; } .fo-date { white-space: nowrap; color: #555; line-height: 1.8; }
    .fo-sign { text-align: center; margin-top: 7mm; }
  `;
}
