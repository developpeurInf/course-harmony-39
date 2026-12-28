/**
 * Appels à la fonction Edge « teacher-ai » (Claude) : génération de quiz et fiches pédagogiques.
 */
import { supabase } from "@/integrations/supabase/client";
import { getMaterialKind, type CourseMaterialLike } from "@/lib/courseMedia";

export interface AiQuizQuestion {
  question: string;
  type: "multiple_choice" | "true_false" | "short_answer";
  points: number;
  options: { text: string; is_correct: boolean }[];
  explanation: string;
}

export interface LessonPlan {
  title: string;
  level: string;
  duration: string;
  competencies: string[];
  objectives: string[];
  prerequisites: string[];
  materials: string[];
  steps: { phase: string; duration: string; teacher: string; students: string; evaluation: string }[];
  assessment: string;
  homework: string;
  remediation: string;
}

/** Partie d'un cours proposée par l'IA (action course_parts) */
export interface CoursePart {
  course: string;
  title: string;
  details: string;
}

type Tr = (fr: string, ar: string, en: string) => string;

/** Message lisible pour un code d'erreur renvoyé par la fonction */
export function aiErrorMessage(code: string, tr: Tr) {
  switch (code) {
    case "AI_NOT_CONFIGURED": return tr("La génération automatique n'est pas encore configurée. Contactez l'administrateur.", "التوليد التلقائي غير مهيأ بعد. اتصل بالمسؤول.", "Automatic generation is not configured yet. Contact the administrator.");
    case "PERMISSION_DENIED": return tr("Cette fonction n'est pas incluse dans votre offre.", "هذه الميزة غير متضمنة في عرضك.", "This feature is not included in your plan.");
    case "DAILY_LIMIT": return tr("Limite quotidienne de générations atteinte. Réessayez demain.", "تم بلوغ الحد اليومي. أعد المحاولة غداً.", "Daily limit reached. Try again tomorrow.");
    case "MATERIAL_TOO_LARGE": return tr("Document trop lourd (20 Mo maximum).", "الوثيقة كبيرة جداً (20 م.ب كحد أقصى).", "Document too large (20 MB max).");
    case "NO_SOURCE": return tr("Choisissez un document du cours ou collez un texte.", "اختر وثيقة من الدرس أو ألصق نصاً.", "Pick a course document or paste some text.");
    case "REFUSED": return tr("Ce contenu n'a pas pu être traité automatiquement.", "تعذرت معالجة هذا المحتوى تلقائياً.", "This content could not be processed automatically.");
    case "TOO_LONG": return tr("Le texte généré était trop long. Réessayez (ou réduisez le document).", "النص المولد طويل جداً. أعد المحاولة.", "The generated text was too long. Try again.");
    case "EXAM_NOT_FOUND": return tr("Test introuvable.", "الاختبار غير موجود.", "Test not found.");
    case "AI_TIMEOUT": return tr("La génération automatique a pris trop de temps (serveur saturé). Réessayez dans quelques minutes.", "استغرق التوليد التلقائي وقتاً طويلاً (الخادم مشغول). أعد المحاولة بعد دقائق.", "Automatic generation took too long (server busy). Try again in a few minutes.");
    case "NOTHING_TO_REMEDIATE": return tr("Aucune erreur dans ce quiz : bravo !", "لا توجد أخطاء في هذا الاختبار: أحسنت!", "No mistakes in this quiz: well done!");
    case "STUDENTS_ONLY": return tr("Réservé aux élèves.", "خاص بالتلاميذ.", "Students only.");
    case "AI_BUSY": return tr("Le service de génération automatique est surchargé ou sa limite gratuite est atteinte. Réessayez dans quelques minutes.", "خدمة التوليد التلقائي مشغولة أو تم بلوغ حدها المجاني. أعد المحاولة بعد دقائق.", "The automatic generation service is busy or its free limit is reached. Try again in a few minutes.");
    case "AI_QUOTA": return tr("Quota de génération automatique atteint pour aujourd'hui. Réessayez demain.", "تم استنفاد حصة التوليد التلقائي لهذا اليوم. أعد المحاولة غداً.", "Today's automatic generation quota is used up. Try again tomorrow.");
    default: return tr("La génération a échoué. Réessayez.", "فشل التوليد. أعد المحاولة.", "Generation failed. Try again.");
  }
}

export async function callTeacherAi<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("teacher-ai", { body });
  if (error) {
    // Corps de l'erreur HTTP : { error: "CODE" }
    let code = "AI_ERROR";
    let retryAfterMs = NaN;
    try {
      const ctx: any = (error as any).context;
      const j = ctx && typeof ctx.json === "function" ? await ctx.json() : null;
      if (j?.error) code = j.error;
      if (j?.retry_after_ms) retryAfterMs = Number(j.retry_after_ms);
      if (j?.detail) console.error("teacher-ai:", j.status, j.detail);
      if (j?.code && !j?.error) console.error("teacher-ai:", j.code, j.message);
    } catch {
      /* corps illisible */
    }
    if (/Failed to send|not found|404/i.test(String(error.message)) && code === "AI_ERROR") code = "AI_NOT_CONFIGURED";
    const err = new Error(code) as Error & { retryAfterMs?: number };
    if (Number.isFinite(retryAfterMs)) err.retryAfterMs = retryAfterMs;
    throw err;
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

/**
 * Appel avec reprise automatique, comme pour les exams : quand la limite de demandes par minute
 * est atteinte (AI_BUSY) ou que l'IA est saturée (AI_TIMEOUT), on attend le délai demandé par
 * Google (12 à 65 s) en affichant un compte à rebours via onWait, puis on réessaie. Le quota du
 * jour épuisé (AI_QUOTA) et les autres erreurs sont renvoyés tout de suite.
 */
export async function callTeacherAiRetry<T>(body: Record<string, unknown>, onWait: (secondsLeft: number | null) => void, attempts = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await callTeacherAi<T>(body);
    } catch (e: any) {
      const code = String(e?.message || "");
      if (i >= attempts - 1 || (code !== "AI_BUSY" && code !== "AI_TIMEOUT")) throw e;
      const ms = Math.min(65000, Math.max(Number(e?.retryAfterMs) || 0, 12000));
      for (let left = Math.ceil(ms / 1000); left > 0; left--) {
        onWait(left);
        await new Promise((r) => setTimeout(r, 1000));
      }
      onWait(null);
    }
  }
}

/** Documents d'un cours utilisables par l'IA (PDF et images) */
export async function loadAiMaterials(courseIds: string[]) {
  if (!courseIds.length) return [] as (CourseMaterialLike & { course_id: string })[];
  const { data } = await supabase.from("course_materials").select("id, file_name, file_path, file_size, course_id").in("course_id", courseIds);
  return ((data || []) as any[]).filter((m) => ["pdf", "image"].includes(getMaterialKind(m))) as (CourseMaterialLike & { course_id: string })[];
}
