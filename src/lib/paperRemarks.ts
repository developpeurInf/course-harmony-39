/**
 * Remarques et explications du rapport d'un exam sur papier, écrites à partir des chiffres :
 * le professeur a un texte juste sans rien rédiger, et peut le remplacer par le sien.
 */
import type { ClassChartData } from "@/components/diagnostic/ReportCharts";
import { itemLabel, r2, type PaperStats } from "@/lib/paperExams";
import type { PaperChartType } from "@/lib/paperReport";

type Lang = "fr" | "ar";
const say = (lang: Lang) => (fr: string, ar: string) => (lang === "ar" ? ar : fr);
const n = (v: number) => String(r2(v)).replace(".", ",");
const pct = (v: number) => `${Math.round(v)} %`;
const pupils = (k: number, lang: Lang) => (lang === "ar" ? (k === 1 ? "تلميذ واحد" : k === 2 ? "تلميذان" : k <= 10 ? `${k} تلاميذ` : `${k} تلميذاً`) : `${k} élève${k > 1 ? "s" : ""}`);

export function resultRemarks(s: PaperStats, d: ClassChartData, lang: Lang): string[] {
  const t = say(lang);
  if (s.mean === null || s.median === null || !d.present) return [];
  const m = s.mean;
  const level = m >= 14 ? t("bon", "جيد") : m >= 12 ? t("assez bon", "مستحسن") : m >= 10 ? t("moyen", "متوسط") : m >= 8 ? t("insuffisant", "دون المتوسط") : t("faible", "ضعيف");
  const out = [t(`La moyenne est de ${n(m)}/20 : le niveau général de la classe à ce devoir est ${level}. ${pupils(d.success, lang)} sur ${d.present} (${pct((d.success / d.present) * 100)}) ${d.success > 1 ? "ont" : "a"} 10/20 ou plus.`,
    `بلغ المعدل ${n(m)}/20: المستوى العام للقسم في هذا الفرض ${level}. عدد الحاصلين على 10/20 فأكثر: ${d.success} من أصل ${d.present} (${pct((d.success / d.present) * 100)}).`)];
  const gap = m - s.median;
  if (d.present >= 5) out.push(gap >= 1
    ? t(`La médiane (${n(s.median)}) est plus basse que la moyenne : au moins la moitié des élèves ont ${n(s.median)} ou moins, les meilleures notes relèvent la moyenne.`, `الوسيط (${n(s.median)}) أقل من المعدل: نصف التلاميذ على الأقل حصلوا على ${n(s.median)} فأقل، والنقط الأعلى ترفع المعدل.`)
    : gap <= -1 ? t(`La médiane (${n(s.median)}) est plus haute que la moyenne : au moins la moitié des élèves ont ${n(s.median)} ou plus, les notes les plus basses font baisser la moyenne.`, `الوسيط (${n(s.median)}) أعلى من المعدل: نصف التلاميذ على الأقل حصلوا على ${n(s.median)} فأكثر، والنقط الأدنى تخفض المعدل.`)
      : t(`La médiane (${n(s.median)}) est proche de la moyenne : la moyenne représente bien la classe.`, `الوسيط (${n(s.median)}) قريب من المعدل: المعدل يعبر جيداً عن مستوى القسم.`));
  if (d.sd !== null && d.present >= 5) {
    const spread = `${n(d.min!)} ${t("à", "إلى")} ${n(d.max!)}`;
    out.push(d.sd >= 4.5 ? t(`Les notes vont de ${spread} : la classe est hétérogène, un travail par groupes de besoin est utile.`, `تتراوح النقط من ${spread}: القسم غير متجانس، ومن المفيد العمل بفئات حسب الحاجيات.`)
      : d.sd <= 2.5 ? t(`Les notes vont de ${spread} et sont proches les unes des autres : la classe est homogène.`, `تتراوح النقط من ${spread} وهي متقاربة: القسم متجانس.`)
        : t(`Les notes vont de ${spread}, avec des écarts modérés entre les élèves.`, `تتراوح النقط من ${spread} مع فوارق متوسطة بين التلاميذ.`));
  }
  if (d.bands[0]) out.push(t(`${pupils(d.bands[0], lang)} ${d.bands[0] > 1 ? "ont" : "a"} moins de 5/20 : un soutien prioritaire est nécessaire.`, `عدد الحاصلين على أقل من 5/20: ${d.bands[0]}. الدعم ذو أولوية لهذه الفئة.`));
  if (s.absent + s.excused) out.push(t(`Absents : ${s.absent + s.excused}, dont ${s.excused} avec justification.${s.excused ? " Un devoir de rattrapage est à prévoir pour les absences justifiées." : ""}`, `الغائبون: ${s.absent + s.excused}، منهم ${s.excused} بمبرر.${s.excused ? " يبرمج فرض استدراكي للغائبين بمبرر." : ""}`));
  if (s.pending) out.push(t(`Copies pas encore notées : ${s.pending}. Ces résultats sont provisoires.`, `أوراق لم تصحح بعد: ${s.pending}. هذه النتائج مؤقتة.`));
  return out;
}

const labels = (list: PaperStats["items"], lang: Lang) => {
  const shown = list.slice(0, 6).map((x) => `${itemLabel(x.item, lang)} (${pct(x.rate!)})`).join(lang === "ar" ? "، " : ", ");
  return list.length > 6 ? `${shown}…` : shown;
};

export function questionRemarks(s: PaperStats, lang: Lang): string[] {
  const t = say(lang);
  const q = s.items.filter((x) => x.rate !== null);
  if (!q.length) return [];
  const up = [...q].sort((a, b) => b.rate! - a.rate!);
  const good = up.filter((x) => x.rate! >= 70), weak = up.filter((x) => x.rate! < 40).reverse(), mid = q.length - good.length - weak.length;
  const zero = q.filter((x) => x.n >= 3 && x.zero / x.n >= 1 / 3).sort((a, b) => b.zero / b.n - a.zero / a.n);
  const out = [t(`Sur ${q.length} questions : ${good.length} acquises, ${mid} en cours d'acquisition, ${weak.length} non acquises.`, `من أصل ${q.length} من الأسئلة: متحكم فيها ${good.length}، في طور التحكم ${mid}، غير متحكم فيها ${weak.length}.`)];
  if (good.length) out.push(t(`Questions les mieux réussies : ${labels(good, lang)}.`, `الأسئلة الأكثر نجاحاً: ${labels(good, lang)}.`));
  if (weak.length) out.push(t(`Questions à reprendre en priorité pendant la correction en classe : ${labels(weak, lang)}.`, `أسئلة لها الأولوية أثناء التصحيح في القسم: ${labels(weak, lang)}.`));
  if (zero.length) out.push(t(`Au moins un tiers des copies ont zéro à : ${zero.slice(0, 6).map((x) => itemLabel(x.item, lang)).join(", ")}. À vérifier : question non traitée faute de temps, ou notion non comprise.`, `ثلث الأوراق على الأقل حصلت على صفر في: ${zero.slice(0, 6).map((x) => itemLabel(x.item, lang)).join("، ")}. ينبغي التحقق: هل لم ينجز السؤال لضيق الوقت أم لعدم فهم المفهوم.`));
  return out;
}

/** questions dont l'énoncé, la place ou le barème sont à revoir */
export function testRemarks(s: PaperStats, lang: Lang): string[] {
  const t = say(lang);
  const q = s.items.filter((x) => x.rate !== null && x.n >= 5);
  const hard = q.filter((x) => x.rate! < 25).sort((a, b) => a.rate! - b.rate!), easy = q.filter((x) => x.rate! > 95);
  const out: string[] = [];
  if (hard.length) out.push(t(`Moins de 25 % de réussite : ${labels(hard, lang)}. Vérifier si la consigne était claire, le temps suffisant et la notion assez travaillée en classe.`, `نسبة النجاح أقل من 25٪: ${labels(hard, lang)}. ينبغي التحقق من وضوح التعليمة وكفاية الوقت والتمرن الكافي على المفهوم في القسم.`));
  if (easy.length) out.push(t(`Presque tous les élèves ont réussi : ${labels(easy, lang)}. Ces questions vérifient les bases mais ne distinguent pas les niveaux.`, `نجح فيها جل التلاميذ: ${labels(easy, lang)}. تقيس هذه الأسئلة الأساسيات لكنها لا تميز بين المستويات.`));
  return out;
}

/** une phrase pour lire chaque graphique */
export function chartReading(type: PaperChartType, s: PaperStats, d: ClassChartData, lang: Lang): string {
  const t = say(lang);
  if (type === "questions" || type === "exercises") {
    const list = (type === "questions" ? s.items.map((x) => ({ l: itemLabel(x.item, lang), r: x.rate })) : s.exercises.map((x) => ({ l: t(`exercice ${x.ex}`, `التمرين ${x.ex}`), r: x.rate }))).filter((x): x is { l: string; r: number } => x.r !== null).sort((a, b) => a.r - b.r);
    const lo = list[0], hi = list[list.length - 1];
    if (list.length < 2 || Math.round(lo.r) === Math.round(hi.r)) return "";
    return t(`réussite la plus haute pour ${hi.l} (${pct(hi.r)}), la plus basse pour ${lo.l} (${pct(lo.r)}).`, `أعلى نسبة نجاح في ${hi.l} (${pct(hi.r)}) وأدناها في ${lo.l} (${pct(lo.r)}).`);
  }
  if (!d.present) return "";
  if (type === "gauge") return t(`${pct((d.success / d.present) * 100)} des élèves ont 10/20 ou plus.`, `${pct((d.success / d.present) * 100)} من التلاميذ حصلوا على 10/20 فأكثر.`);
  if (type === "boxplot") return t(`la moitié des élèves ont une note entre ${n(d.q1!)} et ${n(d.q3!)}.`, `نصف التلاميذ نقطهم بين ${n(d.q1!)} و ${n(d.q3!)}.`);
  if (type === "ogive") return t(`${pct(((d.present - d.success) / d.present) * 100)} des élèves ont moins de 10/20.`, `${pct(((d.present - d.success) / d.present) * 100)} من التلاميذ حصلوا على أقل من 10/20.`);
  const max = Math.max(...d.bands), top = d.bands.map((k, i) => (k === max ? d.scheme.long[lang][i].toLowerCase() : "")).filter(Boolean);
  return top.length > 1 ? t(`les tranches les plus nombreuses sont « ${top.join(" » et « ")} », avec ${pupils(max, lang)} chacune.`, `الفئات الأكثر عدداً هي «${top.join("» و«")}»: ${pupils(max, lang)} في كل فئة.`)
    : t(`la tranche la plus nombreuse est « ${top[0]} », avec ${pupils(max, lang)}.`, `الفئة الأكثر عدداً هي «${top[0]}»: ${pupils(max, lang)}.`);
}
