/**
 * Réglages du rapport d'un exam sur papier : modèle, graphiques et informations de l'en-tête.
 * Gardés sur l'appareil, par professeur, pour retrouver ses choix à l'exam suivant.
 */
import { DEFAULT_DIAGNOSTIC_DATA, loadDiagnosticData } from "@/lib/diagnosticStorage";
import type { ChartPalette, ClassChartType } from "@/components/diagnostic/ReportCharts";

export type ReportModel = "m1" | "m2" | "m3" | "m4";
/** graphiques propres aux exams corrigés question par question */
export type QuestionChartType = "questions" | "exercises";
export type PaperChartType = ClassChartType | QuestionChartType;
export type HeadField = "academie" | "direction" | "school" | "teacher" | "year";
export const isQuestionChart = (t: PaperChartType): t is QuestionChartType => t === "questions" || t === "exercises";

export interface ReportSettings {
  model: ReportModel;
  charts: boolean;
  /** graphiques choisis pour chaque modèle, dans l'ordre d'affichage */
  types: Record<ReportModel, PaperChartType[]>;
  palette: ChartPalette;
  /** « Figure 1 : … » sous chaque graphique */
  numbered: boolean;
  /** remarques et explications calculées sous les tableaux et les graphiques */
  remarks: boolean;
  /** liste des notes à la fin des modèles 1 et 2 */
  names: boolean;
  /** informations corrigées par le professeur */
  head: Partial<Record<HeadField, string>>;
}

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  model: "m1", charts: true,
  types: { m1: ["bars", "questions"], m2: ["donut"], m3: ["questions", "exercises"], m4: ["pictogram"] },
  palette: "color", numbered: true, remarks: true, names: false, head: {},
};
const key = (userId?: string) => `paper_report_settings:${userId || ""}`;

export function loadReportSettings(userId?: string): ReportSettings {
  try {
    const s = JSON.parse(localStorage.getItem(key(userId)) || "null");
    if (s) return { ...DEFAULT_REPORT_SETTINGS, ...s, types: { ...DEFAULT_REPORT_SETTINGS.types, ...s.types }, head: s.head || {} };
  } catch { /* réglages illisibles : valeurs de départ */ }
  // académie et direction déjà saisies dans l'évaluation diagnostique, hors valeurs d'exemple
  const head: ReportSettings["head"] = {};
  try {
    const c = localStorage.getItem("diageval_pro_data_v1") ? loadDiagnosticData().config : null;
    (["academie", "direction"] as const).forEach((k) => { if (c?.[k] && c[k] !== DEFAULT_DIAGNOSTIC_DATA.config[k]) head[k] = c[k]; });
  } catch { /* rien à reprendre */ }
  return { ...DEFAULT_REPORT_SETTINGS, head };
}
export function saveReportSettings(userId: string | undefined, s: ReportSettings) {
  try { localStorage.setItem(key(userId), JSON.stringify(s)); } catch { /* stockage plein ou bloqué */ }
}

/** page à imprimer : seulement les feuilles A4 de l'aperçu */
export function printableReport(root: HTMLElement, title: string): string {
  const copy = root.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"].no-print').forEach((n) => n.remove());
  copy.querySelectorAll("img").forEach((i) => { i.src = new URL(i.getAttribute("src") || "", window.location.origin).href; });
  const doc = document.implementation.createHTMLDocument(title);
  return `<!doctype html><html lang="${root.dir === "rtl" ? "ar" : "fr"}"><head><meta charset="utf-8">${doc.head.innerHTML}<style>*,*::before,*::after{box-sizing:border-box}body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}p{margin:0}</style></head><body>${copy.outerHTML}<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},300)})</script></body></html>`;
}
