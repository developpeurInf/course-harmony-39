/**
 * Graphiques du rapport d'un exam sur papier : ceux de l'évaluation diagnostique, plus la réussite
 * par question et par exercice. Tout est en SVG, comme eux, pour l'impression et le PDF.
 */
import React from "react";
import { CLASS_CHARTS, ClassChart, chartLabel, type ChartPalette, type ClassChartData } from "@/components/diagnostic/ReportCharts";
import type { PaperStats } from "@/lib/paperExams";
import { isQuestionChart, type PaperChartType, type QuestionChartType } from "@/lib/paperReport";

type Lang = "fr" | "ar" | "en";
type L3 = Record<Lang, string>;
const QUESTION_CHARTS: { id: QuestionChartType; label: L3; desc: L3 }[] = [
  { id: "questions", label: { fr: "Réussite par question", ar: "النجاح حسب السؤال", en: "Success by question" }, desc: { fr: "Points obtenus sur points possibles, question par question", ar: "النقط المحصلة من النقط الممكنة لكل سؤال", en: "Points earned out of points available, per question" } },
  { id: "exercises", label: { fr: "Réussite par exercice", ar: "النجاح حسب التمرين", en: "Success by exercise" }, desc: { fr: "Une colonne par exercice", ar: "عمود لكل تمرين", en: "One column per exercise" } },
];
export const PAPER_CHARTS: { id: PaperChartType; label: L3; desc: L3 }[] = [...QUESTION_CHARTS, ...CLASS_CHARTS];
export const paperChartLabel = (t: PaperChartType, lang: Lang) => (isQuestionChart(t) ? QUESTION_CHARTS.find((c) => c.id === t)!.label[lang] : chartLabel(t, lang));

export interface QuestionRates { questions: { label: string; rate: number }[]; exercises: { label: string; rate: number }[] }
export const ratesOf = (s: PaperStats, lang: Lang): QuestionRates => ({
  questions: s.items.filter((x) => x.rate !== null).map((x) => ({ label: lang === "ar" ? `ت${x.item.ex} س${x.item.q}` : `Ex${x.item.ex} Q${x.item.q}`, rate: x.rate! })),
  exercises: s.exercises.filter((x) => x.rate !== null).map((x) => ({ label: lang === "ar" ? `تمرين ${x.ex}` : lang === "en" ? `Exercise ${x.ex}` : `Exercice ${x.ex}`, rate: x.rate! })),
});
export const SAMPLE_RATES: QuestionRates = {
  questions: [92, 74, 38, 66, 51].map((rate, i) => ({ label: `Q${i + 1}`, rate })),
  exercises: [81, 56, 40].map((rate, i) => ({ label: `Ex${i + 1}`, rate })),
};

const FILL = { color: "#2f5597", mono: "#555555" };
const FONT = "'Times New Roman', 'Amiri', serif";
const Svg = ({ h, w = 640, mini, children }: { h: number; w?: number; mini?: boolean; children: React.ReactNode }) => (
  <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={mini ? "100%" : undefined} preserveAspectRatio="xMidYMid meet" style={{ display: "block", fontFamily: FONT }} xmlns="http://www.w3.org/2000/svg" direction="ltr">{children}</svg>
);
/** libellé arabe avec chiffres : direction explicite, sinon l'ordre des nombres change */
const rtl = (s: string) => (/[\u0600-\u06ff]/.test(s) ? ({ direction: "rtl", unicodeBidi: "embed" } as any) : {});

function QuestionChart({ type, rates, palette, mini, accent }: { type: QuestionChartType; rates: QuestionRates; palette: ChartPalette; mini?: boolean; accent?: string }) {
  const fill = accent || FILL[palette];
  const pct = (v: number) => `${Math.round(v)}%`;
  if (type === "exercises") {
    const list = rates.exercises, base = 142, top = 22, x0 = 40, w = mini ? 360 : 590;
    const step = w / Math.max(1, list.length), bw = Math.min(64, step * 0.6);
    return (
      <Svg h={170} w={mini ? 410 : 640} mini={mini}>
        {[0, 50, 100].map((v) => <g key={v}><line x1={x0} x2={x0 + w} y1={base - ((base - top) * v) / 100} y2={base - ((base - top) * v) / 100} stroke={v ? "#ddd" : "#000"} strokeWidth={0.7} />{!mini && <text x={x0 - 5} y={base - ((base - top) * v) / 100 + 4} fontSize={10.5} textAnchor="end">{v}%</text>}</g>)}
        {list.map((e, i) => {
          const h = ((base - top) * e.rate) / 100, x = x0 + step * i + (step - bw) / 2;
          return <g key={i}><rect x={x} y={base - h} width={bw} height={h} fill={fill} />{!mini && <><text x={x + bw / 2} y={base - h - 5} fontSize={12} fontWeight="bold" textAnchor="middle">{pct(e.rate)}</text><text x={x + bw / 2} y={base + 16} fontSize={11.5} textAnchor="middle" {...rtl(e.label)}>{e.label}</text></>}</g>;
        })}
      </Svg>
    );
  }
  // au-delà de 12 questions : deux colonnes, pour tenir dans la page
  const list = rates.questions, cols = !mini && list.length > 12 ? 2 : 1;
  const per = Math.ceil(list.length / cols), rowH = mini ? 30 : 17, cw = (mini ? 410 : 640) / cols, lab = mini ? 10 : 62;
  const bar = cw - lab - (mini ? 20 : 54);
  return (
    <Svg h={mini ? 170 : per * rowH + 6} w={mini ? 410 : 640} mini={mini}>
      {list.map((q, i) => {
        const x = Math.floor(i / per) * cw, y = (i % per) * rowH + (mini ? 14 : 4), h = mini ? 20 : 11;
        return (
          <g key={i}>
            {!mini && <text x={x + lab - 8} y={y + 9.5} fontSize={11} textAnchor={/[\u0600-\u06ff]/.test(q.label) ? "start" : "end"} {...rtl(q.label)}>{q.label}</text>}
            <rect x={x + lab} y={y} width={bar} height={h} fill="#efefef" />
            <rect x={x + lab} y={y} width={(bar * q.rate) / 100} height={h} fill={fill} />
            {!mini && <text x={x + lab + bar + 6} y={y + 9.5} fontSize={11} fontWeight="bold">{pct(q.rate)}</text>}
          </g>
        );
      })}
    </Svg>
  );
}

export function PaperChart({ type, data, rates, lang, palette, mini, accent }: { type: PaperChartType; data: ClassChartData; rates: QuestionRates; lang: Lang; palette: ChartPalette; mini?: boolean; accent?: string }) {
  return isQuestionChart(type) ? <QuestionChart type={type} rates={rates} palette={palette} mini={mini} accent={accent} /> : <ClassChart type={type} data={data} lang={lang} palette={palette} mini={mini} />;
}
