/**
 * Rapport d'un exam sur papier, en quatre modèles qui n'ont pas la même présentation :
 * 1. rapport administratif, sur les pages A4 de l'évaluation diagnostique (en-tête en trois cases,
 *    sections numérotées, signatures) ; 2, 3 et 4 : voir PaperReportLayouts.
 * Chaque ligne de tableau est un bloc : un long tableau passe à la page suivante.
 */
import React from "react";
import { OfficialHeader, OfficialPages, OfficialSignatures, ROMAN, useReportFooter } from "@/components/diagnostic/OfficialReportKit";
import { SCHEME_T2, dataFromNotes } from "@/components/diagnostic/ReportCharts";
import { DEFAULT_DIAGNOSTIC_DATA, type DiagnosticConfig } from "@/lib/diagnosticStorage";
import { chartReading, questionRemarks, resultRemarks, testRemarks } from "@/lib/paperRemarks";
import { REVIEW_KEYS, isPresent, itemLabel, r2, type PaperExam, type PaperMark, type PaperReport, type PaperStats } from "@/lib/paperExams";
import { isQuestionChart, type HeadField, type PaperChartType, type ReportSettings } from "@/lib/paperReport";
import type { RoomStudent } from "@/lib/roomData";
import { PaperChart, paperChartLabel, ratesOf } from "./PaperCharts";
import { LayoutPages, boardBlocks, folderBlocks, gridBlocks, type Block, type ReportContext } from "./PaperReportLayouts";

/** couleur des graphiques par question, accordée à chaque mise en page */
const ACCENT = { m2: "#16324f", m3: "#1b5e3f", m4: "#7a2e4d" };
type Cell = React.ReactNode | { v: React.ReactNode; cls?: string; bg?: string };
const isCell = (c: Cell): c is { v: React.ReactNode; cls?: string; bg?: string } => !!c && typeof c === "object" && "v" in (c as object);

/** acquis à partir de 70 %, en cours d'acquisition à partir de 40 % */
export const masteryOf = (rate: number) => (rate >= 70 ? "ok" : rate >= 40 ? "mid" : "ko");

export function PaperReportDocument({ exam, stats: s, students, marks, report: r, lang, settings, head, room, level, subject }: {
  exam: PaperExam; stats: PaperStats; students: RoomStudent[]; marks: Map<string, PaperMark>; report: PaperReport | null;
  lang: "fr" | "ar"; settings: ReportSettings; head: Record<HeadField, string>; room: string; level: string; subject: string;
}) {
  const t = (fr: string, ar: string) => (lang === "ar" ? ar : fr);
  const footer = useReportFooter(lang);
  const n = (v: number | null) => (v === null ? "—" : String(r2(v)).replace(".", ","));
  const pct = (v: number | null) => (v === null ? "—" : <span dir="ltr">{`${Math.round(v)} %`}</span>);
  const { model } = settings;

  const on20 = (id: string) => { const m = marks.get(id); return m && isPresent(m.status) && m.total !== null ? r2((m.total / exam.total) * 20) : null; };
  const data = dataFromNotes(room, s.enrolled, students.map((x) => on20(x.id)).filter((v): v is number => v !== null));
  const rates = ratesOf(s, lang);
  const share = (k: number) => (data.present ? (k / data.present) * 100 : null);
  const colors = settings.palette === "mono" ? ["#ffffff", "#f0f0f0", "#e0e0e0", "#d0d0d0"] : ["#fbd5b5", "#ffe699", "#c5e0b3", "#bdd7ee"];
  const bands = SCHEME_T2.long[lang];
  const date = new Date(`${exam.exam_date}T12:00:00`).toLocaleDateString(lang === "ar" ? "ar-MA" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });

  const config: DiagnosticConfig = { ...DEFAULT_DIAGNOSTIC_DATA.config, academie: head.academie, direction: head.direction, lycee: head.school, nom_enseignant: head.teacher, matiere: subject, annee_scolaire: head.year };
  const blocks: Block[] = [];
  let sec = 0;
  const title = (text: string) => <div className="or-section"><span className="or-roman">{[...ROMAN, "IX", "X", "XI"][sec++]}.</span> <u>{text}</u></div>;
  const cols = (w: number[]) => <colgroup>{w.map((x, i) => <col key={i} style={{ width: `${x}%` }} />)}</colgroup>;
  const tr = (cells: Cell[], th = false) => <tr>{cells.map((c, i) => {
    const Tag = th ? "th" : "td";
    return isCell(c) ? <Tag key={i} className={c.cls} style={c.bg ? { background: c.bg } : undefined}>{c.v}</Tag> : <Tag key={i}>{c}</Tag>;
  })}</tr>;
  const table = (heading: React.ReactNode, w: number[], hd: Cell[], rows: Cell[][]) => {
    // le titre et les intitulés restent avec la première ligne
    blocks.push({ keep: true, node: <>{heading}<table className="or-table">{cols(w)}<thead>{tr(hd, true)}</thead></table></> });
    rows.forEach((row, i) => blocks.push({ node: <table className="or-table" style={{ marginTop: "-1px", marginBottom: i === rows.length - 1 ? "2.5mm" : 0 }}>{cols(w)}<tbody>{tr(row)}</tbody></table> }));
  };
  const paras = (text: string) => text.split(/\n+/).filter((x) => x.trim());
  const textSection = (name: string, text: string) => {
    const p = paras(text);
    p.forEach((x, i) => blocks.push({ node: <>{i === 0 && title(name)}<p className="or-para">{x}</p></> }));
  };
  const listSection = (name: string, list: string[]) => {
    const l = list.filter((x) => x.trim());
    l.forEach((x, i) => blocks.push({ node: <>{i === 0 && title(name)}<ul className="or-list" style={{ listStyle: "disc" }}><li>{x}</li></ul></> }));
  };
  const start = (v: React.ReactNode): Cell => ({ v, cls: "or-start or-top" });

  // ---------- graphiques ----------
  let fig = 0;
  const chosen = settings.charts ? settings.types[model] : [];
  const charts = (which: (c: PaperChartType) => boolean) => chosen.filter(which).forEach((type) => {
    if (type === "questions" && !rates.questions.length) return;
    if (type === "exercises" && !rates.exercises.length) return;
    fig += 1;
    const reading = settings.remarks ? chartReading(type, s, data, lang) : "";
    blocks.push({ node: <div className="or-figure"><PaperChart type={type} data={data} rates={rates} lang={lang} palette={settings.palette} /><div className="or-caption">{settings.numbered && <b>{t("Figure", "شكل")} {fig} : </b>}{paperChartLabel(type, lang)}{reading && <><br />{t("Lecture", "قراءة")} : {reading}</>}</div></div> });
  });
  const classCharts = () => charts((c) => !isQuestionChart(c));
  const questionCharts = () => charts(isQuestionChart);

  // ---------- parties communes ----------
  const identity = () => blocks.push({ node: <div className="or-highlight">
    <b><bdi>{exam.title}</bdi></b>, {t(exam.term === "S1" ? "1er semestre" : "2e semestre", exam.term === "S1" ? "الدورة الأولى" : "الدورة الثانية")} · {date}
    <br />{t("Classe", "القسم")} : <b><bdi>{room}</bdi></b>{level && <> · {t("Niveau", "المستوى")} : <b>{level}</b></>} · {t("Noté sur", "سلم التنقيط على")} <b>{n(exam.total)}</b>
  </div> });
  const results = () => table(title(t("Résultats de la classe", "نتائج القسم")), [16, 14, 20, 16, 17, 17],
    [t("Inscrits", "المسجلون"), t("Notés", "المصححة أوراقهم"), t("Absents (dont justifiés)", "الغائبون (منهم بمبرر)"), t("Moyenne /20", "المعدل /20"), t("Note la plus basse", "أدنى نقطة"), t("Note la plus haute", "أعلى نقطة")],
    [[s.enrolled, s.graded, s.absent + s.excused ? `${s.absent + s.excused} (${s.excused})` : 0, { v: n(s.mean), cls: "or-bold" }, n(s.min), n(s.max)]]);
  const distribution = (heading: React.ReactNode) => table(heading, [20, 16, 16, 16, 16, 16],
    [t("Note /20", "النقطة /20"), ...bands.map((v, i) => ({ v, bg: colors[i] })), t("10 ou plus", "10 فأكثر")],
    [[{ v: t("Élèves", "عدد التلاميذ"), cls: "or-bold" }, ...data.bands, data.success], [{ v: t("Pourcentage", "النسبة"), cls: "or-bold" }, ...data.bands.map((k) => pct(share(k))), pct(share(data.success))]]);
  const questions = (heading: string) => {
    const label = { ok: t("Acquis", "متحكم فيه"), mid: t("En cours d'acquisition", "في طور التحكم"), ko: t("Non acquis", "غير متحكم فيه") };
    const list = s.items.filter((x) => x.rate !== null);
    if (!list.length) {
      blocks.push({ node: <>{title(heading)}<p className="or-para or-muted">{t("Les copies ont une note totale seulement : la réussite par question n'est pas connue.", "أدخلت النقط الإجمالية فقط: نسبة النجاح حسب السؤال غير معروفة.")}</p></> });
      return;
    }
    table(title(heading), [15, 31, 11, 13, 13, 17], [t("Question", "السؤال"), t("Exercice", "التمرين"), t("Barème", "التنقيط"), t("Réussite", "النجاح"), t("Élèves à zéro", "الحاصلون على 0"), t("Maîtrise", "درجة التحكم")],
      list.map((x) => { const m = masteryOf(x.rate!); return [itemLabel(x.item, lang), start(x.item.exTitle || t(`Exercice ${x.item.ex}`, `التمرين ${x.item.ex}`)), n(x.item.pts), { v: pct(x.rate), cls: "or-bold" }, x.zero, { v: label[m], cls: `or-bold${settings.palette === "mono" ? "" : ` or-${m}`}` }]; }));
    blocks.push({ node: <p className="or-para or-muted" style={{ fontSize: "9pt" }}>{t("Réussite : points obtenus sur points possibles. Acquis à partir de 70 %, en cours d'acquisition de 40 à 69 %.", "النجاح: النقط المحصلة من النقط الممكنة. متحكم فيه ابتداء من 70٪، في طور التحكم من 40 إلى 69٪.")}</p> });
  };
  const difficulties = () => { const l = (r?.difficulties || []).filter((d) => d.question || d.errors || d.cause || d.remediation); const why = l.some((d) => d.cause); if (l.length) table(title(t("Erreurs relevées, causes et remédiation", "الأخطاء المرصودة وأسبابها ومعالجتها")), why ? [20, 27, 26, 27] : [28, 36, 36], [t("Question et compétence", "السؤال والمهارة"), t("Erreurs", "الأخطاء"), ...(why ? [t("Cause probable", "السبب المحتمل")] : []), t("Remédiation", "المعالجة")], l.map((d) => [start(d.question), start(d.errors), ...(why ? [start(d.cause)] : []), start(d.remediation)])); };
  const remarkBox = (list: string[]) => {
    const l = list.filter((x) => x.trim());
    if (!settings.remarks || !l.length) return;
    l.forEach((x, i) => blocks.push({ keep: i === 0 && l.length > 1, node: <>{i === 0 && <div className="or-class-title">{t("Remarques", "ملاحظات")}</div>}<ul className="or-list" style={{ listStyle: "disc" }}><li>{x}</li></ul></> }));
  };
  // textes du professeur dans l'autre langue : les remarques calculées restent dans la langue du rapport
  const own = r && r.lang === lang ? r : null;
  const resultNotes = () => remarkBox(own?.remarks || resultRemarks(s, data, lang));
  const review = () => {
    const crit = { length: t("Longueur du devoir et durée", "تناسب طول الفرض مع مدة الإنجاز"), scale: t("Barème et effort demandé", "تناسب التنقيط مع الجهد المطلوب"), wording: t("Clarté des énoncés et des consignes", "وضوح الأسئلة والتعليمات"), order: t("Ordre et progression des questions", "ترتيب الأسئلة وتدرجها") };
    const val = { yes: t("Adapté", "مناسب"), partly: t("En partie", "جزئياً"), no: t("À revoir", "يحتاج إلى مراجعة") };
    const rows = REVIEW_KEYS.filter((k) => r?.review?.[k]?.ok || r?.review?.[k]?.note.trim());
    const auto = settings.remarks ? testRemarks(s, lang) : [];
    const change = (r?.reviewNote || "").trim();
    if (!rows.length && !auto.length && !change) return;
    const head = title(t("Analyse du devoir après la correction", "تحليل الفرض بعد التصحيح"));
    if (rows.length) table(head, [36, 16, 48], [t("Critère", "المعيار"), t("Avis", "الرأي"), t("Remarque du professeur", "ملاحظة الأستاذ(ة)")], rows.map((k) => { const v = r!.review![k]!; return [start(crit[k]), { v: v.ok ? val[v.ok] : "—", cls: "or-bold" }, start(v.note)]; }));
    [...auto, ...(change ? [`${t("Questions à modifier ou à supprimer", "أسئلة للتعديل أو الحذف")} : ${change}`] : [])].forEach((x, i) => blocks.push({ node: <>{i === 0 && !rows.length && head}<ul className="or-list" style={{ listStyle: "disc" }}><li>{x}</li></ul></> }));
  };
  const plan = () => { const l = (r?.plan || []).filter((p) => Object.values(p).some(Boolean)); const sup = r?.support;
    const day = (v?: string) => (v ? new Date(`${v}T12:00:00`).toLocaleDateString(lang === "ar" ? "ar-MA" : "fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
    const kind = { class: t("avec toute la classe", "جماعي"), groups: t("en petits groupes", "في مجموعات صغرى"), individual: t("individuel", "فردي") };
    const facts = [sup?.correction && [t("Correction en classe", "التصحيح في القسم"), day(sup.correction)], sup?.nature && [t("Soutien", "طبيعة الدعم"), kind[sup.nature]], sup?.dates?.trim() && [t("Séances de soutien", "حصص الدعم"), sup.dates]].filter(Boolean) as string[][];
    if (!l.length && !facts.length) return;
    const heading = <>{title(t("Soutien après la correction", "الدعم التربوي بعد التصحيح"))}{facts.length > 0 && <p className="or-para">{facts.map(([k, v], i) => <React.Fragment key={k}>{i > 0 && " · "}{k} : <b><bdi>{v}</bdi></b></React.Fragment>)}</p>}</>;
    if (!l.length) blocks.push({ node: heading });
    else table(heading, [14, 21, 19, 26, 20], [t("Période", "الفترة"), t("Contenu", "المضمون"), t("Élèves concernés", "الفئة المستهدفة"), t("Activités", "الأنشطة"), t("Indicateur de réussite", "مؤشر النجاح")], l.map((p) => [start(p.period), start(p.content), start(p.target), start(p.activities), start(p.indicators)])); };
  const markText = (id: string) => { const m = marks.get(id); return m?.status === "absent" ? t("Absent", "غائب") : m?.status === "excused" ? t("Justifié", "غياب مبرر") : n(on20(id)); };
  const nameList = () => {
    if (!settings.names || !students.length) return;
    const half = Math.ceil(students.length / 2);
    const side = (i: number): Cell[] => (students[i] ? [i + 1, { v: <bdi>{students[i].name}</bdi>, cls: "or-start" }, { v: markText(students[i].id), cls: "or-bold" }] : ["", "", ""]);
    const hd = [t("N°", "ر.ت"), t("Élève", "التلميذ"), t("Note /20", "النقطة /20")];
    table(title(t("Notes des élèves", "نقط التلاميذ")), [6, 31, 13, 6, 31, 13], [...hd, ...hd], Array.from({ length: half }, (_, i) => [...side(i), ...side(i + half)]));
  };

  // ---------- modèle 1 ----------
  if (model === "m1") {
    blocks.push({ node: <OfficialHeader config={config} lang={lang} title={t("Rapport du devoir surveillé", "تقرير الفرض المحروس")} /> });
    identity(); results(); distribution(null);
    blocks.push({ node: <p className="or-para">{t("Médiane", "الوسيط")} : <b>{n(s.median)}</b>. {t("Les absents ne sont pas comptés dans la moyenne.", "لا يحتسب الغائبون في المعدل.")}</p> });
    resultNotes(); classCharts();
    if (rates.questions.length) questions(t("Réussite par question", "نسبة النجاح حسب السؤال"));
    if (rates.questions.length) remarkBox(questionRemarks(s, lang));
    questionCharts();
    textSection(t("Appréciation générale", "تقدير عام"), r?.summary || "");
    listSection(t("Points acquis", "المكتسبات"), r?.strengths || []);
    difficulties(); review(); plan();
    listSection(t("Recommandations", "توصيات"), r?.recommendations || []);
    nameList();
  }
  // jamais les signatures seules sur une page
  if (blocks.length) blocks[blocks.length - 1].keep = true;
  blocks.push({ node: <OfficialSignatures config={config} lang={lang} /> });

  // tout ce qui change la hauteur des blocs relance la mise en page
  const contentKey = JSON.stringify([lang, settings, head, exam.title, exam.term, exam.exam_date, exam.total, exam.items, room, level, subject, r, students.map((x) => [x.name, marks.get(x.id)]), footer]);
  if (model !== "m1") {
    const ctx: ReportContext = {
      t, n, lang, settings, exam, s, r, data, students, marks, on20, head, room, level, subject, date, colors,
      charts: chosen.filter((c) => (c !== "questions" || rates.questions.length > 0) && (c !== "exercises" || rates.exercises.length > 0)),
      chart: (type) => ({ figure: <PaperChart type={type} data={data} rates={rates} lang={lang} palette={settings.palette} accent={settings.palette === "mono" ? undefined : ACCENT[model]} />, label: paperChartLabel(type, lang), reading: settings.remarks ? chartReading(type, s, data, lang).replace(/^./, (x) => x.toUpperCase()) : "" }),
    };
    const own = model === "m2" ? boardBlocks(ctx) : model === "m3" ? gridBlocks(ctx) : folderBlocks(ctx);
    return <LayoutPages theme={model} ctx={ctx} blocks={own} contentKey={contentKey} footerText={footer} />;
  }
  return <OfficialPages lang={lang} blocks={blocks} contentKey={contentKey} footerText={footer} keepWithNext={(i) => !!blocks[i].keep} renderBlock={(b, k) => <div key={k} style={{ display: "flex", flexDirection: "column" }}>{b.node}</div>} />;
}
