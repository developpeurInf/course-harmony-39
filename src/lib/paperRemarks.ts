/**
 * Remarques et explications du rapport d'un exam sur papier, écrites à partir des chiffres :
 * le professeur a un texte juste sans rien rédiger, et peut le remplacer par le sien.
 */
import type { ClassChartData } from "@/components/diagnostic/ReportCharts";
import { itemLabel, r2, type PaperReport, type PaperStats } from "@/lib/paperExams";
import type { PaperChartType, ReportModel } from "@/lib/paperReport";

type Lang = "fr" | "ar";
const say = (lang: Lang) => (fr: string, ar: string) => (lang === "ar" ? ar : fr);
const n = (v: number) => String(r2(v)).replace(".", ",");
const pct = (v: number) => `${Math.round(v)} %`;
const pupils = (k: number, lang: Lang) => (lang === "ar" ? (k === 1 ? "تلميذ واحد" : k === 2 ? "تلميذان" : k <= 10 ? `${k} تلاميذ` : `${k} تلميذاً`) : `${k} élève${k > 1 ? "s" : ""}`);

/**
 * Niveau de la classe, de 0 (faible) à 4 (bon). La moyenne seule ne suffit pas : quelques bonnes notes
 * la relèvent. Une classe où moins de la moitié des élèves ont 10/20 n'est donc jamais dite « moyenne ».
 */
export function classLevel(s: Pick<PaperStats, "mean" | "passRate">): number {
  const m = s.mean ?? 0, p = s.passRate ?? 0;
  return Math.min(m >= 14 ? 4 : m >= 12 ? 3 : m >= 10 ? 2 : m >= 8 ? 1 : 0, p >= 70 ? 4 : p >= 50 ? 2 : 1);
}
const LEVELS: Record<Lang, string[]> = { fr: ["faible", "insuffisant", "moyen", "assez bon", "bon"], ar: ["ضعيف", "دون المتوسط", "متوسط", "مستحسن", "جيد"] };

export function resultRemarks(s: PaperStats, d: ClassChartData, lang: Lang): string[] {
  const t = say(lang);
  if (s.mean === null || s.median === null || !d.present) return [];
  const m = s.mean;
  const level = LEVELS[lang][classLevel(s)];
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

/** faits courts du tableau de bord : seulement des chiffres, sans jugement */
export function briefFacts(s: PaperStats, lang: Lang): string[] {
  const t = say(lang);
  if (s.mean === null || s.median === null || s.passRate === null) return [];
  const above = Math.round((s.passRate / 100) * s.graded);
  const q = s.items.filter((x) => x.rate !== null).sort((a, b) => a.rate! - b.rate!);
  return [
    t(`${above} sur ${s.graded} : copies à 10/20 ou plus.`, `${above} من أصل ${s.graded}: أوراق حصلت على 10/20 فأكثر.`),
    t(`Note du milieu : la moitié des copies a ${n(s.median)} ou moins.`, `النقطة الوسطى: نصف الأوراق حصل على ${n(s.median)} فأقل.`),
    t(`Écart entre la note la plus haute et la plus basse : ${n(s.max! - s.min!)} points.`, `الفرق بين أعلى نقطة وأدنى نقطة: ${n(s.max! - s.min!)}.`),
    ...(q.length > 1 ? [t(`Question la moins réussie : ${itemLabel(q[0].item, lang)} (${pct(q[0].rate!)}).`, `السؤال الأقل نجاحاً: ${itemLabel(q[0].item, lang)} (${pct(q[0].rate!)}).`)] : []),
    ...(s.absent + s.excused ? [t(`Absents : ${s.absent + s.excused}.`, `الغائبون: ${s.absent + s.excused}.`)] : []),
    ...(s.pending ? [t(`Copies à finir de corriger : ${s.pending}.`, `أوراق لم يكتمل تصحيحها: ${s.pending}.`)] : []),
  ];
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

/**
 * Textes du rapport préparés sans IA, à partir des seuls chiffres : le rapport n'est jamais vide,
 * même quand l'IA ne répond pas. Rien n'est affirmé sur les erreurs, que l'application n'a pas vues.
 */
export function draftReport(s: PaperStats, lang: Lang, model: ReportModel = "m1"): PaperReport {
  const t = say(lang);
  // chaque modèle a ses propres phrases, pas seulement sa mise en page
  const pick = <T,>(m1: T, m3: T, m4: T) => (model === "m3" ? m3 : model === "m4" ? m4 : m1);
  const out: PaperReport = { lang, summary: "", strengths: [], difficulties: [], plan: [], recommendations: [] };
  if (s.mean === null || s.passRate === null || !s.graded) return out;
  const q = s.items.filter((x) => x.rate !== null);
  const name = (x: PaperStats["items"][number]) => {
    const text = (x.item.text || "").replace(/\s+/g, " ").trim();
    // un énoncé avec des formules LaTeX coupé au milieu serait illisible
    const title = text && text.length <= 90 && !/[$\\]/.test(text) ? text : x.item.exTitle || "";
    return title ? `${itemLabel(x.item, lang)} : ${title}` : itemLabel(x.item, lang);
  };
  const good = q.filter((x) => x.rate! >= 70).sort((a, b) => b.rate! - a.rate!);
  const weak = q.filter((x) => x.rate! < 60).sort((a, b) => a.rate! - b.rate!).slice(0, 5);
  // bandes de paperStats : 0-5, 5-8, 8-10, 10-12, 12-14, 14-16, 16-20
  const count = (from: number, to: number) => s.bands.filter((b) => b.from >= from && b.to <= to).reduce((a, b) => a + b.n, 0);
  const low = count(0, 8), mid = count(8, 12), high = count(12, 20);

  const level = classLevel(s);
  const verdict = [
    t("Les résultats de la classe sont faibles : une remédiation est nécessaire avant de poursuivre.", "نتائج القسم ضعيفة: من الضروري إنجاز حصص للمعالجة قبل متابعة الدروس."),
    t("Les résultats de la classe sont insuffisants : des séances de soutien sont nécessaires.", "نتائج القسم دون المتوسط: من الضروري برمجة حصص للدعم."),
    t("Les résultats de la classe sont moyens et peuvent progresser avec un soutien ciblé.", "نتائج القسم متوسطة ويمكن تحسينها بدعم موجه."),
    t("Les résultats de la classe sont assez bons.", "نتائج القسم مستحسنة."),
    t("Les résultats de la classe sont bons.", "نتائج القسم جيدة."),
  ][level];
  out.summary = [verdict,
    t(`La moyenne est de ${n(s.mean)}/20 et ${pct(s.passRate)} des élèves notés ont 10/20 ou plus.`, `بلغ المعدل ${n(s.mean)}/20، وحصل ${pct(s.passRate)} من التلاميذ المصححة أوراقهم على 10/20 فأكثر.`),
    weak.length ? t(`Les questions à retravailler en premier : ${weak.slice(0, 3).map((x) => itemLabel(x.item, lang)).join(", ")}.`, `الأسئلة التي ينبغي العمل عليها أولاً: ${weak.slice(0, 3).map((x) => itemLabel(x.item, lang)).join("، ")}.`) : ""].filter(Boolean).join(" ");

  if (model === "m2") out.summary = [
    [t("Classe en difficulté sur ce devoir.", "واجه القسم صعوبات في هذا الفرض."), t("Devoir difficile pour la moitié de la classe ou plus.", "كان الفرض صعباً على نصف القسم أو أكثر."), t("Classe partagée sur ce devoir.", "نتائج متباينة داخل القسم."), t("Devoir plutôt réussi.", "أنجز الفرض بشكل مقبول."), t("Devoir réussi par la classe.", "وفق القسم في هذا الفرض.")][level],
    low ? t(`Le soutien concerne d'abord les élèves sous 8/20 : ils sont ${low}.`, `يوجه الدعم أولاً إلى الحاصلين على أقل من 8/20، وعددهم ${low}.`) : t("Aucun élève n'a moins de 8/20.", "لم يحصل أي تلميذ على أقل من 8/20."),
  ].join(" ");

  out.strengths = good.length ? good.slice(0, 4).map((x) => `${name(x)} (${pct(x.rate!)})`)
    // sans détail par question, rien ne prouve un acquis dans une classe en difficulté
    : !q.length && level >= 2 && high ? [t(`Élèves ayant 12/20 ou plus : ${high} sur ${s.graded}.`, `عدد الحاصلين على 12/20 فأكثر: ${high} من أصل ${s.graded}.`)] : [];

  out.difficulties = weak.map((x) => {
    const zeros = x.n ? x.zero / x.n : 0;
    return {
      question: name(x),
      // la grille du modèle 3 affiche déjà le taux de réussite
      errors: model === "m3" ? (x.zero ? t(`Copies à zéro : ${x.zero} sur ${x.n}.`, `أوراق حصلت على صفر: ${x.zero} من أصل ${x.n}.`) : t("Réponses incomplètes ou en partie fausses.", "أجوبة ناقصة أو خاطئة جزئياً."))
        : t(`${pct(x.rate!)} de réussite${x.zero ? ` ; ${x.zero} copie${x.zero > 1 ? "s" : ""} sur ${x.n} à zéro` : ""}.`, `نسبة النجاح ${pct(x.rate!)}${x.zero ? `؛ عدد الأوراق الحاصلة على صفر: ${x.zero} من أصل ${x.n}` : ""}.`),
      cause: zeros >= 1 / 3 ? pick(t("À vérifier sur les copies : question non traitée faute de temps, ou notion non comprise.", "ينبغي التحقق من الأوراق: سؤال لم ينجز لضيق الوقت أو مفهوم غير مستوعب."), t("Manque de temps ou notion à revoir : les copies le diront.", "ضيق الوقت أو مفهوم يحتاج إلى مراجعة: تحسم الأوراق في ذلك."), t("À voir avec les élèves concernés.", "يناقش مع التلاميذ المعنيين."))
        : pick(t("À vérifier sur les copies : méthode connue en partie, ou réponse incomplète.", "ينبغي التحقق من الأوراق: طريقة غير متحكم فيها كلياً أو جواب غير تام."), t("Méthode ou rédaction à préciser en relisant les copies.", "الطريقة أو التحرير: يحدد ذلك بإعادة قراءة الأوراق."), t("À voir avec les élèves concernés.", "يناقش مع التلاميذ المعنيين.")),
      remediation: x.rate! < 40 ? pick(t("Reprendre la notion en classe avec un exemple résolu, puis un exercice semblable.", "إعادة تناول المفهوم في القسم بمثال محلول ثم تمرين مماثل."), t("Réexpliquer depuis le début, puis vérifier avec une question flash.", "الشرح من جديد ثم التحقق بسؤال سريع."), t("Atelier en petit groupe avec le professeur.", "ورشة في مجموعة صغرى مع الأستاذ(ة)."))
        : pick(t("Corriger la question en détail, puis donner un exercice court d'application.", "تصحيح السؤال بتفصيل ثم اقتراح تمرين تطبيقي قصير."), t("Comparer une copie juste et une copie fausse, puis s'exercer.", "مقارنة جواب صحيح بجواب خاطئ ثم التمرن."), t("Entraînement à deux sur une question proche.", "تمرن ثنائي على سؤال قريب.")),
    };
  });

  const focus = weak.length ? weak.slice(0, 3).map((x) => itemLabel(x.item, lang)).join(t(", ", "، ")) : t("Notions du devoir", "مفاهيم الفرض");
  out.plan = [
    { period: t("Séance de correction", "حصة التصحيح"), content: focus, target: t("Toute la classe", "جميع التلاميذ"), activities: pick(t("Correction collective, chaque élève reprend ses erreurs", "تصحيح جماعي، يصحح كل تلميذ أخطاءه"), t("chaque question est refaite au tableau par un élève", "يعيد تلميذ حل كل سؤال على السبورة"), t("chacun refait sa copie au propre", "يعيد كل تلميذ تحرير ورقته")), indicators: t("Chaque élève a corrigé sa copie", "صحح كل تلميذ ورقته") },
    ...(low ? [{ period: t("Séance suivante", "الحصة الموالية"), content: t(`${focus} : bases`, `${focus}: الأساسيات`), target: t(`Moins de 8/20 (${pupils(low, lang)})`, `أقل من 8/20 (${pupils(low, lang)})`), activities: pick(t("Exercices guidés en petit groupe", "تمارين موجهة في مجموعة صغرى"), t("exemple résolu ensemble, puis essai seul", "مثال يحل جماعياً ثم محاولة فردية"), t("fiche d'exercices simples avec aide", "ورقة تمارين بسيطة مع المساعدة")), indicators: t("70 % de réussite à un exercice semblable", "نجاح بنسبة 70 % في تمرين مماثل") }] : []),
    ...(mid ? [{ period: t("Séance suivante", "الحصة الموالية"), content: t(`${focus} : entraînement`, `${focus}: تمرن`), target: t(`De 8 à moins de 12/20 (${pupils(mid, lang)})`, `من 8 إلى أقل من 12/20 (${pupils(mid, lang)})`), activities: pick(t("Exercices d'application en binômes", "تمارين تطبيقية ثنائية"), t("série courte avec correction immédiate", "سلسلة قصيرة مع تصحيح فوري"), t("exercices proches de ceux du devoir", "تمارين قريبة من تمارين الفرض")), indicators: t("Exercice réussi sans aide", "إنجاز التمرين دون مساعدة") }] : []),
    ...(high ? [{ period: t("Séance suivante", "الحصة الموالية"), content: t("Approfondissement", "التعميق"), target: t(`12/20 et plus (${pupils(high, lang)})`, `12/20 فأكثر (${pupils(high, lang)})`), activities: pick(t("Problème plus difficile, ou aide aux camarades", "مسألة أصعب أو مساعدة الزملاء"), t("question ouverte à rédiger seul", "سؤال مفتوح يحرر فردياً"), t("problème de recherche au choix", "مسألة للبحث حسب الاختيار")), indicators: t("Solution rédigée et justifiée", "حل محرر ومعلل") }] : []),
  ];
  out.recommendations = [
    t("Rendre les copies et faire la correction en classe.", "إرجاع الأوراق وإنجاز التصحيح في القسم."),
    ...(low ? [t("Prévoir une courte évaluation après le soutien pour vérifier les progrès.", "برمجة تقويم قصير بعد الدعم للتحقق من التقدم.")] : []),
    ...(s.excused ? [t("Organiser le rattrapage des élèves absents avec justification.", "تنظيم الفرض الاستدراكي للغائبين بمبرر.")] : []),
  ];
  return out;
}

// ---------- accord entre le texte et les notes ----------
const has = (text: string, re: RegExp) => re.test(text);
const NEGATED = /(peu|pas|guère|moins|loin d'être|jamais|sans être)\s+(très\s+|vraiment\s+|assez\s+)?(satisfais\S*|bons?|bonnes?|excellents?|réussis?|maîtris\S*)|insatisfais\S*|(غير|ليست|ليس|دون)\s+(ال)?(مرضي|جيد|ممتاز|كاف)\S*/gi;
const PRAISE = /satisfais|excellent|remarquable|très bien|très bons?|bonne maîtrise|bien maîtris|bon niveau|bons résultats|résultats[^.]{0,40}\bbons\b|niveau[^.]{0,40}\bbon\b|réussite générale|مرضي|ممتاز|متميز|نتائج[^.،]{0,25}جيد|مستوى[^.،]{0,25}جيد|تحكم جيد/i;
const BLAME = /(résultats|niveau|classe|moyenne)[^.]{0,40}(faible|insuffisant|médiocre|alarmant|catastroph|préoccupant)|(نتائج|مستوى|المعدل)[^.،]{0,30}(ضعيف|دون المتوسط|غير كاف|متدن)/i;
const num = (v: string) => Number(v.replace(",", "."));

/** la phrase contredit les notes : ton trop favorable ou trop sévère, ou chiffre qui n'est pas celui de la classe */
export function contradicts(text: string, s: PaperStats): boolean {
  if (!text.trim() || s.mean === null || !s.graded) return false;
  const level = classLevel(s);
  if (level <= 1 && has(text.replace(NEGATED, " "), PRAISE)) return true;
  if (level >= 3 && has(text, BLAME)) return true;
  const near = (list: (number | null)[], v: number, gap: number) => list.some((x) => x !== null && Math.abs(x - v) <= gap);
  const marks = [s.mean, s.median, s.min, s.max, 0, 5, 8, 10, 12, 14, 15, 16, 20];
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)?)\s*\/\s*20(?!\d)/g)) if (!near(marks, num(m[1]), 0.11)) return true;
  // « moyenne de 12 » sans « /20 »
  for (const m of text.matchAll(/(?:moyenne|المعدل)\s*(?:de la classe|générale|العام)?\s*(?:est|était|:)?\s*(?:de|d'|à|هو)?\s*(\d+(?:[.,]\d+)?)(?!\s*%|\d)/gi)) if (!near([s.mean], num(m[1]), 0.51)) return true;
  const share = (k: number, of: number) => (of ? (k / of) * 100 : null);
  let sum = 0;
  const cumul = s.bands.map((b) => share((sum += b.n), s.graded));
  const rates = [s.passRate, ...s.bands.map((b) => share(b.n, s.graded)), ...cumul, share(s.absent + s.excused, s.enrolled), share(s.absent, s.enrolled), share(s.excused, s.enrolled), share(s.graded, s.enrolled), ...s.items.map((x) => x.rate), ...s.items.map((x) => share(x.zero, x.n)), ...s.exercises.map((x) => x.rate)];
  const known = [...rates, ...rates.map((x) => (x === null ? null : 100 - x)), 0, 25, 40, 50, 60, 70, 100];
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)?)\s*[%٪]/g)) if (!near(known, num(m[1]), 1.01)) return true;
  return false;
}

export const questionOf = (text: string, s: PaperStats) => s.items.find((x) => {
  const re = (l: string) => new RegExp(`${l.replace(/\s*·\s*/g, "\\s*·?\\s*")}(?!\\d)`, "i");
  return re(itemLabel(x.item, "fr")).test(text) || re(itemLabel(x.item, "ar")).test(text);
});

/** point fort sans preuve dans les notes : question citée sous 70 %, ou aucune question acquise */
export function falseStrength(text: string, s: PaperStats): boolean {
  if (!text.trim()) return false;
  const known = s.items.filter((x) => x.rate !== null);
  if (!known.length) return classLevel(s) <= 1 || contradicts(text, s);
  const q = questionOf(text, s);
  return q ? q.rate !== null && q.rate < 69.5 : !known.some((x) => x.rate! >= 69.5) || contradicts(text, s);
}
/** difficulté citée pour une question que la classe a réussie */
export const falseDifficulty = (d: PaperReport["difficulties"][number], s: PaperStats) => { const q = questionOf(d.question, s); return !!q && q.rate !== null && q.rate >= 69.5; };

/** texte de l'IA accordé aux notes : les phrases contredites sont remplacées par celles de l'application, ou retirées */
export function agreeWithMarks(r: PaperReport, s: PaperStats): { report: PaperReport; changed: number } {
  let changed = 0;
  const keep = <T,>(l: T[], bad: (x: T) => boolean) => l.filter((x) => { const b = bad(x); if (b) changed++; return !b; });
  const draft = draftReport(s, r.lang);
  const out: PaperReport = { ...r,
    strengths: keep(r.strengths, (x) => falseStrength(x, s)),
    difficulties: keep(r.difficulties, (x) => falseDifficulty(x, s) || contradicts(x.errors, s)),
    recommendations: keep(r.recommendations, (x) => contradicts(x, s)),
  };
  const remarks = keep(r.remarks || [], (x) => contradicts(x, s));
  out.remarks = remarks.length ? remarks : undefined;
  if (contradicts(r.summary, s)) { out.summary = draft.summary; changed++; }
  if (!out.strengths.length) out.strengths = draft.strengths;
  if (!out.difficulties.length) out.difficulties = draft.difficulties;
  if (!out.recommendations.length) out.recommendations = draft.recommendations;
  return { report: out, changed };
}

/** phrases du rapport que les notes contredisent, à montrer au professeur */
export const reportConflicts = (r: PaperReport, s: PaperStats): string[] => [
  // l'appréciation est lue phrase par phrase, pour montrer seulement celle qui pose problème
  ...[...r.summary.split(/(?<=[.!?؟])\s+/), ...(r.remarks || []), ...r.recommendations].filter((x) => contradicts(x, s)),
  ...r.strengths.filter((x) => falseStrength(x, s)),
  ...r.difficulties.filter((x) => falseDifficulty(x, s)).map((x) => x.question),
];

/** empreinte des résultats sur lesquels un texte a été écrit */
export const marksBasis = (s: PaperStats) => [s.mean, s.median, s.graded, s.absent, s.excused, s.passRate === null ? "" : Math.round(s.passRate), ...s.items.map((x) => (x.rate === null ? "" : Math.round(x.rate)))].join("|");
