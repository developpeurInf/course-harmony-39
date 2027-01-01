// Supabase Edge Function : teacher-ai
// Outils IA pour les professeurs (Claude ou Gemini) :
//   action "quiz"        → questions de quiz (QCM, vrai/faux, réponse courte) à partir d'un cours
//   action "lesson_plan" → fiche pédagogique d'une séance (déroulement, activités, évaluation), sur un
//                          ou plusieurs cours d'une classe, ou seulement certaines parties de ces cours
//   action "course_parts"→ parties des cours choisis (d'après leurs documents), à cocher pour une fiche
//   action "omr"         → lecture de la photo d'une feuille-réponse de QCM (cases cochées)
//   action "exam"        → exam créé avec l'IA : chapitres choisis, exercices (QCM, vrai/faux, à rédiger)
//                          avec questions faciles / moyennes / difficiles et corrigés détaillés ; avec un
//                          exam modèle (body.model), exercices semblables au modèle, valeurs changées
//   action "exam_model"  → analyse d'un exam modèle (PDF ou photos) : exercices, types, nombre de questions
//   action "exam_job_start" / "exam_job_resume" → même génération d'exam, suivie dans la table ai_exam_jobs
//   action "job_start" / "job_resume" → n'importe quelle action ci-dessus en tâche de fond (table ai_jobs)
//   action "exam_report" → rapport d'un devoir passé sur papier : appréciation, difficultés par question,
//                          plan de remédiation (statistiques anonymes, aucun nom d'élève)
//   action "diagnostic"  → analyse d'une évaluation diagnostique : constats, propositions, analyse par
//                          ressource, besoins par groupe et plan de remédiation (statistiques
//                          anonymes + test de l'appli ou document ; aucun nom d'élève n'est envoyé)
//
// Le contenu du cours vient d'un texte collé et/ou d'un document du cours (PDF ou image,
// table course_materials) lu côté serveur : le professeur doit être propriétaire du cours.
//
// Secrets Supabase : GEMINI_API_KEY ou ANTHROPIC_API_KEY (l'un des deux).
//   AI_PROVIDER (optionnel) : "gemini" ou "anthropic" ; par défaut gemini si GEMINI_API_KEY existe.
//   TEACHER_AI_MODEL (optionnel) : défaut gemini-3.8-flash (Gemini) / claude-opus-5-5 (Anthropic).
//   GEMINI_FALLBACK_MODEL (optionnel) : modèle Gemini essayé quand le principal est saturé.
//   GEMINI_QUOTA_MODEL (optionnel) : modèle utilisé quand le quota du jour du principal est épuisé
//     (les quotas gratuits sont comptés par modèle) ; gemini-3.5-flash-lite par défaut, "" pour désactiver.
//   AI_TIME_BUDGET_MS (optionnel) : durée maximale d'une génération, 135000 par défaut.
// Habilitations : ai.quiz_generator / ai.lesson_plan / ai.omr ; par professeur et par jour :
// 40 générations (quiz, fiches) et 400 lectures de feuilles.
//
// Requête  : { action: "quiz" | "lesson_plan", language: "ar" | "fr", text?: string, material_id?: string, ...options }
// Réponse  : { quiz: {...} } | { plan: {...} } | { error: string }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.54.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const DAILY_LIMIT = { quiz: 40, lesson_plan: 40, course_parts: 60, exam_model: 40, omr: 400, diagnostic: 120, remediation: 6, exam: 40, exam_report: 30 } as const; // diagnostic : 4 parties par analyse
const MAX_TEXT = 60000;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const LANG = { ar: "Arabic (Modern Standard Arabic, as used in Moroccan schools)", fr: "French", en: "English" } as const;

const SYSTEM =
  "You assist teachers of the Moroccan education system (primary, collège, lycée). " +
  "You write classroom material that a teacher will review before use: precise, correct, adapted to the stated level, " +
  "using the official Moroccan curriculum vocabulary. Mathematical expressions are written in LaTeX between $...$. " +
  "Base the content strictly on the course material provided when there is one; do not invent facts outside it.";

// Remédiation pour l'élève : exercices ciblés sur ses erreurs d'un quiz
const REMEDIATION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "exercises"],
  properties: {
    summary: { type: "string" },
    exercises: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["skill", "statement", "hint", "answer"],
        properties: {
          skill: { type: "string" },
          statement: { type: "string" },
          hint: { type: "string" },
          answer: { type: "string" },
        },
      },
    },
  },
} as const;

const QUIZ_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "questions"],
  properties: {
    title: { type: "string" },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "type", "points", "options", "explanation"],
        properties: {
          question: { type: "string" },
          type: { type: "string", enum: ["multiple_choice", "true_false", "short_answer"] },
          points: { type: "integer" },
          options: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "is_correct"],
              properties: { text: { type: "string" }, is_correct: { type: "boolean" } },
            },
          },
          explanation: { type: "string" },
        },
      },
    },
  },
};

const OMR_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "sheet_number", "student_name", "answers"],
  properties: {
    readable: { type: "boolean" },
    sheet_number: { type: "string" },
    student_name: { type: "string" },
    answers: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["n", "marked", "doubtful"],
        properties: {
          n: { type: "integer" },
          marked: { type: "array", items: { type: "string" } },
          doubtful: { type: "boolean" },
        },
      },
    },
  },
};

const DIAG_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["appreciation", "summary", "observations", "propositions", "resources", "groups", "plan"],
  properties: {
    appreciation: { type: "string" },
    summary: { type: "string" },
    intro: { type: "string" },
    remark: { type: "string" },
    support: { type: "string" },
    exercises: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description"],
        properties: { title: { type: "string" }, description: { type: "string" } },
      },
    },
    observations: { type: "array", items: { type: "string" } },
    propositions: { type: "array", items: { type: "string" } },
    resources: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["resource", "mastery", "rate", "difficulties", "error_type", "remediation"],
        properties: {
          resource: { type: "string" },
          mastery: { type: "string", enum: ["acquired", "partial", "not_acquired"] },
          rate: { type: "integer" },
          difficulties: { type: "string" },
          error_type: { type: "string" },
          remediation: { type: "string" },
        },
      },
    },
    groups: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["band", "needs", "support_type", "activities"],
        properties: {
          band: { type: "string", enum: ["t1", "t2", "t3", "t4"] },
          needs: { type: "string" },
          support_type: { type: "string" },
          activities: { type: "string" },
        },
      },
    },
    plan: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["period", "content", "target", "activities", "indicators"],
        properties: {
          period: { type: "string" },
          content: { type: "string" },
          target: { type: "string" },
          activities: { type: "string" },
          indicators: { type: "string" },
        },
      },
    },
  },
};

const strList = { type: "array", items: { type: "string" } };
const REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "remarks", "strengths", "difficulties", "plan", "recommendations"],
  properties: {
    summary: { type: "string" },
    remarks: strList,
    strengths: strList,
    difficulties: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "errors", "cause", "remediation"],
        properties: { question: { type: "string" }, errors: { type: "string" }, cause: { type: "string" }, remediation: { type: "string" } },
      },
    },
    plan: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["period", "content", "target", "activities", "indicators"],
        properties: { period: { type: "string" }, content: { type: "string" }, target: { type: "string" }, activities: { type: "string" }, indicators: { type: "string" } },
      },
    },
    recommendations: strList,
  },
};

const PARTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["parts"],
  properties: {
    parts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["course", "title", "details"],
        properties: { course: { type: "string" }, title: { type: "string" }, details: { type: "string" } },
      },
    },
  },
} as const;

// Mots donnés en exemple dans la langue de la fiche : des exemples en anglais se retrouvaient tels quels dans les fiches en français.
const PLAN_WORDS = {
  fr: {
    phases: "mise en situation / découverte / construction / consolidation / évaluation", duration: "10 min",
    only: "N'écris aucun mot anglais (pas de « warm-up », « homework », « worksheet », « feedback »…) : toute la fiche est en français.",
  },
  ar: {
    phases: "التمهيد / الاكتشاف / البناء / الترسيخ / التقويم", duration: "10 د",
    only: "اكتب الجذاذة كلها بالعربية، دون أي كلمة فرنسية أو إنجليزية، باستثناء الرموز الرياضية.",
  },
} as const;

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "level", "duration", "competencies", "objectives", "prerequisites", "materials", "steps", "assessment", "homework", "remediation"],
  properties: {
    title: { type: "string" },
    level: { type: "string" },
    duration: { type: "string" },
    competencies: { type: "array", items: { type: "string" } },
    objectives: { type: "array", items: { type: "string" } },
    prerequisites: { type: "array", items: { type: "string" } },
    materials: { type: "array", items: { type: "string" } },
    steps: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["phase", "duration", "teacher", "students", "evaluation"],
        properties: {
          phase: { type: "string" },
          duration: { type: "string" },
          teacher: { type: "string" },
          students: { type: "string" },
          evaluation: { type: "string" },
        },
      },
    },
    assessment: { type: "string" },
    homework: { type: "string" },
    remediation: { type: "string" },
  },
};

const toBase64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// ---- Gemini (API REST generativelanguage) ----
// Le schéma JSON est converti au format « responseSchema » (sous-ensemble OpenAPI).
const toGeminiSchema = (s: any): any => {
  const out: any = { type: String(s.type).toUpperCase() };
  if (s.enum) out.enum = s.enum;
  if (s.items) out.items = toGeminiSchema(s.items);
  if (s.properties) {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toGeminiSchema(v)]));
    out.required = s.required;
    out.propertyOrdering = s.required;
  }
  return out;
};

/** Parties de l'analyse diagnostique, demandées séparément par l'appli (body.part) */
const DIAG_PARTS: Record<string, string[]> = {
  summary: ["appreciation", "summary", "observations", "propositions"],
  resources: ["resources"],
  groups: ["groups"],
  plan: ["plan"],
  report2: ["intro", "remark", "support"],
  exercises: ["exercises"],
};

/** Schéma restreint à certaines parties (sans part : deux moitiés indépendantes) */
function splitSchema(schema: any, part?: string): Record<string, unknown>[] {
  const halves = part && DIAG_PARTS[part] ? [DIAG_PARTS[part]] : [["appreciation", "summary", "observations", "propositions", "resources"], ["groups", "plan"]];
  return halves.map((keys) => ({
    ...schema,
    required: keys,
    properties: Object.fromEntries(keys.map((k) => [k, schema.properties[k]])),
  }));
}

class AiError extends Error {
  /** retryAfterMs : délai demandé par le fournisseur (429) ; code : AI_QUOTA quand le quota du jour est épuisé */
  constructor(public status: number, message: string, public retryAfterMs?: number, public code?: string) { super(message); }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Réponse 429 de Gemini : délai demandé (RetryInfo ou « retry in 9.4s ») et quota du jour épuisé ou non */
async function quotaInfo(res: Response) {
  const d = await res.clone().json().catch(() => ({}));
  const details: any[] = Array.isArray(d?.error?.details) ? d.error.details : [];
  const message = String(d?.error?.message || `Gemini HTTP ${res.status}`);
  let s = parseFloat(String(details.find((x) => String(x?.["@type"] || "").includes("RetryInfo"))?.retryDelay ?? ""));
  if (!Number.isFinite(s)) { const m = /retry in ([\d.]+)\s*s/i.exec(message); s = m ? parseFloat(m[1]) : NaN; }
  const ids = details.flatMap((x) => (Array.isArray(x?.violations) ? x.violations : [])).map((v: any) => String(v?.quotaId || ""));
  const daily = ids.some((q) => /PerDay/i.test(q)) && !ids.some((q) => /PerMinute/i.test(q));
  return { ms: Number.isFinite(s) ? Math.ceil(s * 1000) + 500 : undefined, daily, message };
}

async function callGemini(apiKey: string, model: string, content: any[], schema: Record<string, unknown>, deadline: number, maxTokens = 8192, quick = false) {
  const parts = content.map((b) => (b.type === "text" ? { text: b.text } : { inlineData: { mimeType: b.source.media_type, data: b.source.data } }));
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: toGeminiSchema(schema),
      maxOutputTokens: maxTokens,
      // Réflexion courte : reste sous les limites de temps / CPU des Edge Functions
      thinkingConfig: { thinkingLevel: Deno.env.get("GEMINI_THINKING") || "low" },
    },
  });
  // Durée limitée : chaque appel s'arrête avant la limite de la fonction (150 s sur l'offre
  // gratuite) pour renvoyer une erreur claire au lieu d'un arrêt brutal (546).
  const fallback = Deno.env.get("GEMINI_FALLBACK_MODEL");
  const useFallback = !!fallback && fallback !== model;
  const quotaModel = Deno.env.get("GEMINI_QUOTA_MODEL") ?? "gemini-3.5-flash-lite";
  const send = (m: string, maxMs = Infinity) => {
    const left = Math.min(deadline - Date.now(), maxMs);
    if (left < 8000) throw new AiError(504, "AI_TIMEOUT");
    return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: payload,
      signal: AbortSignal.timeout(left),
    }).catch((e) => {
      if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new AiError(504, "AI_TIMEOUT");
      throw e;
    });
  };
  // Modèle principal : avec un modèle de secours, on ne lui laisse que 60 s (lent = saturé).
  // Saturé (503) : nouvelles tentatives courtes. Limite par minute (429) : on attend le délai
  // demandé par Google (s'il reste assez de temps). Quota du jour épuisé : inutile de réessayer.
  let res: Response | null = null;
  if (quick) {
    // Demande courte attendue à l'écran : 25 s par modèle, puis l'autre modèle. Un modèle saturé
    // laisse souvent la demande sans réponse ; attendre toute la durée permise ne sert à rien.
    const backup = fallback || quotaModel;
    let last: unknown = new AiError(504, "AI_TIMEOUT");
    for (const m of backup && backup !== model ? [model, backup, backup] : [model, model]) {
      if (deadline - Date.now() < 8000) break;
      try {
        res = await send(m, 25000);
        // 404 : modèle retiré par Google ; les autres erreurs ne changeraient pas avec un autre essai
        if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
        console.log(`teacher-ai: ${m} ${res.status}`);
      } catch (e) {
        last = e;
        res = null;
        console.log(`teacher-ai: ${m} sans réponse`);
      }
      await sleep(1000);
    }
    if (!res) throw last;
  } else try {
    res = await send(model, useFallback ? 60000 : Infinity);
    for (const base of [2000, 5000, 5000]) {
      if (res.status !== 503 && res.status !== 429) break;
      let wait = base;
      if (res.status === 429) {
        const q = await quotaInfo(res);
        // Quota du jour épuisé : modèle de relais (son quota gratuit est séparé), sinon erreur
        if (q.daily) {
          if (!quotaModel || quotaModel === model) throw new AiError(429, q.message, q.ms, "AI_QUOTA");
          console.log(`teacher-ai: quota du jour de ${model} épuisé, essai de ${quotaModel}`);
          res = await send(quotaModel);
          break;
        }
        if (q.ms) wait = Math.min(q.ms, 60000);
      }
      if (deadline - Date.now() < wait + 30000) break;
      await sleep(wait);
      res = await send(model, useFallback ? 40000 : Infinity);
    }
  } catch (e) {
    if (!(e instanceof AiError && e.status === 504 && useFallback)) throw e;
    res = null;
  }
  if (!quick && useFallback && (!res || res.status === 503 || res.status === 429)) {
    console.log(`teacher-ai: ${model} ${res ? res.status : "trop lent"}, essai de ${fallback}`);
    res = await send(fallback!);
  }
  if (!res) throw new AiError(504, "AI_TIMEOUT");
  const q = res.status === 429 ? await quotaInfo(res) : null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiError(res.status, data?.error?.message || `Gemini HTTP ${res.status}`, q?.ms, q?.daily ? "AI_QUOTA" : undefined);
  }
  const cand = data?.candidates?.[0];
  const finish = cand?.finishReason;
  const text = (cand?.content?.parts || []).map((p: any) => p.text || "").join("");
  return {
    refused: !cand || finish === "SAFETY" || finish === "PROHIBITED_CONTENT" || finish === "BLOCKLIST",
    truncated: finish === "MAX_TOKENS",
    text,
    usage: { input_tokens: data?.usageMetadata?.promptTokenCount ?? null, output_tokens: data?.usageMetadata?.candidatesTokenCount ?? null },
  };
}

async function callAnthropic(apiKey: string, model: string, content: any[], schema: Record<string, unknown>) {
  // Import à la demande : le SDK n'est chargé que si Anthropic est utilisé
  const { default: Anthropic } = await import("npm:@anthropic-ai/sdk@1.3.0");
  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      messages: [{ role: "user", content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.APIError) throw new AiError(e.status ?? 502, e.message);
    throw e;
  }
  return {
    refused: response.stop_reason === "refusal",
    truncated: response.stop_reason === "max_tokens",
    text: response.content.map((b) => (b.type === "text" ? b.text : "")).join(""),
    usage: { input_tokens: response.usage?.input_tokens ?? null, output_tokens: response.usage?.output_tokens ?? null },
  };
}

/** Exercices de remédiation à partir des questions ratées d'une copie de quiz de l'élève */
async function remediation(admin: any, uid: string, body: any, provider: string, apiKey: string, deadline: number) {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", "remediation").gte("created_at", since);
  if ((count || 0) >= DAILY_LIMIT.remediation) return json({ error: "DAILY_LIMIT" }, 429);
  const { data: sub } = await admin.from("quiz_submissions").select("id, student_id, exam_id").eq("id", body?.submission_id).maybeSingle();
  if (!sub || sub.student_id !== uid) return json({ error: "ACCESS_DENIED" }, 403);
  const { data: exam } = await admin.from("exams").select("title, course_id").eq("id", sub.exam_id).maybeSingle();
  const { data: course } = exam?.course_id ? await admin.from("courses").select("title, professor_id").eq("id", exam.course_id).maybeSingle() : { data: null };
  if (course?.professor_id) {
    const { data: s } = await admin.from("app_settings").select("data").eq("id", 1).maybeSingle();
    if (s?.data?.features?.progress === false) return json({ error: "PERMISSION_DENIED" }, 403);
  }
  const { data: answers } = await admin.from("quiz_answers").select("question_id, is_correct, text_answer, selected_option_id").eq("submission_id", sub.id);
  const wrong = (answers || []).filter((a: any) => a.is_correct === false);
  if (!wrong.length) return json({ error: "NOTHING_TO_REMEDIATE" }, 400);
  const ids = wrong.map((a: any) => a.question_id);
  const [{ data: qs }, { data: opts }] = await Promise.all([
    admin.from("quiz_questions").select("id, question").in("id", ids),
    admin.from("quiz_options").select("id, question_id, option_text, is_correct").in("question_id", ids),
  ]);
  const strip = (h: string) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
  const lines = wrong.slice(0, 12).map((a: any, i: number) => {
    const q = (qs || []).find((x: any) => x.id === a.question_id);
    const right = (opts || []).filter((o: any) => o.question_id === a.question_id && o.is_correct).map((o: any) => strip(o.option_text)).join(" / ");
    const given = a.selected_option_id ? strip((opts || []).find((o: any) => o.id === a.selected_option_id)?.option_text) : strip(a.text_answer);
    return `${i + 1}. Question: ${strip(q?.question)}\n   Student answer: ${given || "(none)"}\n   Correct answer: ${right || "(open question)"}`;
  });
  const language: "ar" | "fr" | "en" = body?.language === "ar" ? "ar" : body?.language === "en" ? "en" : "fr";
  const prompt =
    `A student got these questions wrong in the quiz "${strip(exam?.title || "")}" (course: ${strip(course?.title || "")}).\n` + lines.join("\n") +
    `\n\nWrite in ${LANG[language]}, addressing the student directly and kindly. summary: two sentences naming the misunderstood notions. ` +
    "exercises: 3 to 6 short practice exercises, easier than or as hard as the missed questions, each targeting one missed notion (skill), " +
    "with a hint and the full worked answer. Do not repeat the quiz questions word for word.";
  const content = [{ type: "text", text: prompt }];
  const model = Deno.env.get("TEACHER_AI_MODEL") || (provider === "gemini" ? "gemini-3.8-flash" : "claude-opus-5-5");
  const r = provider === "gemini" ? await callGemini(apiKey, model, content, REMEDIATION_SCHEMA, deadline) : await callAnthropic(apiKey, model, content, REMEDIATION_SCHEMA);
  if (r.refused) return json({ error: "REFUSED" }, 422);
  if (r.truncated) return json({ error: "TOO_LONG" }, 422);
  await admin.from("ai_usage").insert({ user_id: uid, kind: "remediation", input_tokens: r.usage.input_tokens, output_tokens: r.usage.output_tokens }).then(() => undefined, () => undefined);
  return json({ remediation: JSON.parse(r.text) });
}

// ---- Exams créés avec l'IA (action "exam") ----
// Le professeur choisit les chapitres, puis pour chaque exercice : le type (QCM, vrai/faux, à rédiger)
// et le nombre de questions faciles / moyennes / difficiles. Un appel IA par exercice, quelques-uns à la fois.
const EXAM_EX_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "intro", "questions"],
  properties: {
    title: { type: "string" },
    intro: { type: "string" },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["difficulty", "text", "options", "correct", "solution"],
        properties: {
          difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
          text: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correct: { type: "integer" },
          solution: { type: "string" },
        },
      },
    },
  },
} as const;

type ExamExSpec = { type: "qcm" | "tf" | "open"; easy: number; medium: number; hard: number; chapters: string[]; model: number | null };

// Exam modèle donné par le professeur : PDF ou photos (4 fichiers au plus, environ 6,5 Mo en tout)
const MODEL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "chapters", "exercises"],
  properties: {
    title: { type: "string" },
    chapters: { type: "array", items: { type: "string" } },
    exercises: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "type", "easy", "medium", "hard", "summary"],
        properties: {
          title: { type: "string" },
          type: { type: "string", enum: ["qcm", "tf", "open"] },
          easy: { type: "integer" },
          medium: { type: "integer" },
          hard: { type: "integer" },
          summary: { type: "string" },
        },
      },
    },
  },
} as const;

function modelBlocks(body: any) {
  const out: any[] = [];
  let total = 0;
  for (const f of (Array.isArray(body?.model) ? body.model : []).slice(0, 4)) {
    const data = String(f?.data || "");
    const mime = String(f?.mime || "");
    if (!data || !/^(application\/pdf|image\/(jpeg|png|webp))$/.test(mime) || total + data.length > 9_000_000) continue;
    total += data.length;
    out.push(mime === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: mime, data } }
      : { type: "image", source: { type: "base64", media_type: mime, data } });
  }
  return out;
}

/** Analyse de l'exam modèle : exercices dans l'ordre, type, nombre de questions par difficulté */
async function examModelAi(admin: any, caller: any, uid: string, body: any, provider: string, apiKey: string, deadline: number) {
  const { data: allowed, error: permErr } = await caller.rpc("has_permission", { p_key: "ai.exam_generator" });
  if (!permErr && allowed === false) return json({ error: "PERMISSION_DENIED" }, 403);
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error: cntErr } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", "exam_model").gte("created_at", since);
  if (!cntErr && (count || 0) >= DAILY_LIMIT.exam_model) return json({ error: "DAILY_LIMIT" }, 429);
  const blocks = modelBlocks(body);
  if (!blocks.length) return json({ error: "NO_SOURCE" }, 400);
  const language: "ar" | "fr" = body?.language === "ar" ? "ar" : "fr";
  const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const prompt =
    `The attached file(s) are an exam given by a Moroccan ${clip(body?.subject, 80) || ""} teacher (level: ${clip(body?.level, 120) || "unspecified"}). ` +
    "Describe its structure so that a similar exam can be written. " +
    `title: the exam title (e.g. \"Devoir surveillé n°1\"). chapters: the lessons it covers, short titles in ${LANG[language]}. ` +
    "exercises: one entry per exercise, in order (8 at most). type: \"qcm\" if its questions are multiple-choice, \"tf\" if they are true/false statements, \"open\" otherwise (written exercise). " +
    "easy / medium / hard: the number of questions of the exercise (count each numbered question or sub-question such as 1), 2-a), 2-b) as one question, 15 at most in total) split by difficulty for that level. " +
    `title: short title of the exercise naming its notions, without the word Exercise. summary: one or two sentences in ${LANG[language]} on what it asks (object studied and the questions). ` +
    "If the files are not an exam, return an empty exercises array. Do NOT use LaTeX: write mathematics in plain Unicode.";
  const content = [...blocks, { type: "text", text: prompt }];
  const model = Deno.env.get("TEACHER_AI_MODEL") || (provider === "gemini" ? "gemini-3.8-flash" : "claude-opus-5-5");
  const r = provider === "gemini" ? await callGemini(apiKey, model, content, MODEL_SCHEMA, deadline, 4096) : await callAnthropic(apiKey, model, content, MODEL_SCHEMA);
  if (r.refused) return json({ error: "REFUSED" }, 422);
  if (r.truncated) return json({ error: "TOO_LONG" }, 422);
  const raw = JSON.parse(r.text);
  const n = (x: unknown) => Math.min(EXAM_MAX_QUESTIONS, Math.max(0, Math.floor(Number(x) || 0)));
  const exercises = (Array.isArray(raw?.exercises) ? raw.exercises : []).slice(0, EXAM_MAX_EXERCISES).map((e: any) => {
    const q = { easy: n(e?.easy), medium: n(e?.medium), hard: n(e?.hard) };
    if (q.easy + q.medium + q.hard < 1) q.medium = 1;
    while (q.easy + q.medium + q.hard > EXAM_MAX_QUESTIONS) { if (q.easy) q.easy--; else if (q.medium) q.medium--; else q.hard--; }
    return { title: clip(e?.title, 160), type: e?.type === "qcm" || e?.type === "tf" ? e.type : "open", ...q, summary: clip(e?.summary, 400) };
  });
  await admin.from("ai_usage").insert({ user_id: uid, kind: "exam_model", input_tokens: r.usage.input_tokens, output_tokens: r.usage.output_tokens }).then(() => undefined, () => undefined);
  return json({ model: { title: clip(raw?.title, 160), chapters: (Array.isArray(raw?.chapters) ? raw.chapters : []).slice(0, 12).map((c: unknown) => clip(c, 160)).filter(Boolean), exercises } });
}
const EXAM_MAX_EXERCISES = 8;
const EXAM_MAX_QUESTIONS = 15;

function examExercisePrompt(o: {
  language: "ar" | "fr"; level: string; subject: string; examKind: string; allChapters: string[];
  spec: ExamExSpec; index: number; all: ExamExSpec[]; notes: string; withDocs: boolean; withModel: boolean;
}) {
  const { spec } = o;
  const n = spec.easy + spec.medium + spec.hard;
  const typeLabel = (t: ExamExSpec["type"]) => (t === "qcm" ? "multiple-choice questions" : t === "tf" ? "true/false statements" : "a written problem with chained questions");
  const others = o.all.map((s, i) => i === o.index ? null : `exercise ${i + 1}: ${typeLabel(s.type)} on ${(s.chapters.length ? s.chapters : o.allChapters).join(" + ")}`).filter(Boolean);
  const kind =
    spec.type === "qcm"
      ? "Each question is a multiple-choice question with exactly 4 options in options (without letters or numbering), exactly one correct; correct is the 0-based index of the right option. Distractors are plausible and come from common student mistakes. intro may be empty or give shared data."
      : spec.type === "tf"
      ? 'Each question is a statement that is either true or false (text = the statement only, no "true or false?" wording). options must be an empty array; correct = 0 if the statement is TRUE, 1 if it is FALSE. Mix true and false statements (about half each). intro: one short instruction line.'
      : "This is a classic written exercise (exercice à rédiger) as in Moroccan lycée exams: intro gives the situation and the data (function, sequence, figure described in words, experimental data…), then the questions are chained and progressive, each one may use the results of the previous ones. options must be an empty array and correct = -1.";
  return (
    `You are an expert ${o.subject} teacher writing an official ${o.examKind} for Moroccan students, level: ${o.level}. ` +
    `Write ONLY exercise ${o.index + 1} of ${o.all.length}, in ${LANG[o.language]}. ` +
    (o.allChapters.length
      ? `Chapters (lessons) covered by this exercise: ${(spec.chapters.length ? spec.chapters : o.allChapters).join(" ; ")}. ` +
        `The whole exam covers: ${o.allChapters.join(" ; ")}. `
      : "Chapters: the same as the model exam. ") +
    (o.withModel && spec.model !== null
      ? (o.all.some((x, i) => i !== o.index && x.model === spec.model) ? "Another exercise of this exam follows the same model exercise: choose functions and values clearly different from the model and from any other version. " : "")
      : others.length ? `The other exercises of the exam are: ${others.join(" ; ")}. Do not overlap with them: pick different notions or skills. ` : "") +
    (o.withModel
      ? spec.model !== null
        ? `The teacher attached a MODEL exam (the attached file(s)). This exercise is modeled on exercise ${spec.model + 1} of the model. ` +
          (spec.type === "open"
            ? "Reproduce that exercise very closely: the same structure, the same questions in the same order, the same methods, skills and difficulty, so that a student who solved the model would recognise it immediately. " +
              "It must NOT be identical: change the functions, expressions, numbers, coefficients, parameters, values and data (and the context or names if any), keep the results reasonable (integer or simple values when the model has them), then solve everything again with the new values. "
            : "Write questions similar to the questions of that exercise: the same notions, the same kinds of questions, the same level of difficulty and the same style of options, " +
              "but new statements: change the functions, numbers and values, and do not copy any question word for word. ") +
          "If the model exercise has another type than the one requested below, turn its questions into that type. If more questions are requested than the model exercise has, add new questions in the same style after the model ones; if fewer, keep the most important ones. "
        : "The teacher attached a MODEL exam (the attached file(s)). This exercise is NOT in the model: write a new exercise in the same style, notation and level as the model. "
      : "") +
    `Type: ${typeLabel(spec.type)}. ` + kind + " " +
    `Write exactly ${n} questions: ${spec.easy} easy, then ${spec.medium} medium, then ${spec.hard} hard (in this order, set difficulty accordingly). ` +
    "easy = direct application of the course (definition, formula, simple calculation); medium = several steps or a classic method; hard = reasoning, synthesis or proof that distinguishes the best students, still within the official curriculum of that level. " +
    "title: a short title naming the notions (e.g. the chapter or the object studied), without the word Exercise. " +
    "solution: a detailed, correct, step-by-step solution written for students, simple and easy to follow, ending with the final result; for multiple choice and true/false, justify why (and why the false ones are wrong when useful). " +
    "Check every calculation twice: the statement, the options and the solution must be consistent and mathematically exact. " +
    "Mathematical expressions in LaTeX between $...$ (inline) or $$...$$ (display); never use Markdown, never use images. Tables may be written with a LaTeX array. " +
    "Do not number the questions yourself." +
    (o.notes ? ` Teacher's instructions: ${o.notes}` : "") +
    (o.withDocs ? " The attached documents are the course summaries of these chapters: stay within their content and notation." : "")
  );
}

/** Normalise un exercice renvoyé par l'IA selon le type demandé */
function normalizeExamExercise(raw: any, spec: ExamExSpec) {
  const qs = (Array.isArray(raw?.questions) ? raw.questions : []).map((q: any) => {
    let options: string[] = Array.isArray(q?.options) ? q.options.map((x: any) => String(x ?? "").trim()).filter(Boolean) : [];
    let correct = Number.isInteger(q?.correct) ? q.correct : -1;
    if (spec.type === "tf") { options = []; correct = correct === 1 ? 1 : 0; }
    else if (spec.type === "qcm") { options = options.slice(0, 5); if (correct < 0 || correct >= options.length) correct = 0; }
    else { options = []; correct = -1; }
    const difficulty = q?.difficulty === "hard" || q?.difficulty === "medium" ? q.difficulty : "easy";
    return { difficulty, text: String(q?.text || "").trim(), options, correct, solution: String(q?.solution || "").trim() };
  }).filter((q: any) => q.text && (spec.type !== "qcm" || q.options.length >= 2));
  return { type: spec.type, title: String(raw?.title || "").trim(), intro: String(raw?.intro || "").trim(), questions: qs };
}

/** Lit et valide une demande d'exam : chapitres, exercices, résumés de cours et exam modèle */
function prepareExam(body: any) {
  const language: "ar" | "fr" = body?.language === "ar" ? "ar" : "fr";
  const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const allChapters: string[] = (Array.isArray(body?.chapters) ? body.chapters : []).slice(0, 12).map((c: unknown) => clip(c, 160)).filter(Boolean);
  const modelDocs = modelBlocks(body);
  if (!allChapters.length && !modelDocs.length) return { error: "NO_SOURCE" as const };
  const specs: ExamExSpec[] = (Array.isArray(body?.exercises) ? body.exercises : []).slice(0, EXAM_MAX_EXERCISES).map((e: any) => {
    const k = (x: unknown) => Math.min(EXAM_MAX_QUESTIONS, Math.max(0, Math.floor(Number(x) || 0)));
    const s: ExamExSpec = {
      type: e?.type === "qcm" || e?.type === "tf" ? e.type : "open",
      easy: k(e?.easy), medium: k(e?.medium), hard: k(e?.hard),
      chapters: (Array.isArray(e?.chapters) ? e.chapters : []).map((c: unknown) => clip(c, 160)).filter((c: string) => allChapters.includes(c)),
      model: modelDocs.length && Number.isInteger(e?.model) && e.model >= 0 && e.model < 20 ? e.model : null,
    };
    return s;
  });
  if (!specs.length || specs.some((s) => s.easy + s.medium + s.hard < 1 || s.easy + s.medium + s.hard > EXAM_MAX_QUESTIONS)) return { error: "INVALID_EXAM" as const };
  // Résumés de cours (PDF) envoyés par l'appli, pour rester dans le programme et les notations
  const docs: any[] = [];
  let docBytes = 0;
  for (const d of (Array.isArray(body?.docs) ? body.docs : []).slice(0, 4)) {
    const data = String(d?.data || "");
    if (!data || data.length > 3_000_000 || docBytes + data.length > 8_000_000) continue;
    docBytes += data.length;
    docs.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
  }
  return { language, clip, allChapters, modelDocs, specs, docs };
}

type ExamPrep = Exclude<ReturnType<typeof prepareExam>, { error: string }>;
type ExamDone = { i: number; exercise?: ReturnType<typeof normalizeExamExercise>; usage?: { input_tokens: number | null; output_tokens: number | null }; error?: string; retryAfterMs?: number };

/** Rédige les exercices demandés (quelques-uns à la fois) ; onDone est appelé dès qu'un exercice est fini */
async function runExamExercises(body: any, prep: ExamPrep, indexes: number[], provider: string, apiKey: string, deadline: number, onDone?: (d: ExamDone) => Promise<void> | void) {
  const { language, clip, allChapters, modelDocs, specs, docs } = prep;
  const model = Deno.env.get("TEACHER_AI_MODEL") || (provider === "gemini" ? "gemini-3.8-flash" : "claude-opus-5-5");
  const examKind = body?.exam_type === "dm" ? "homework assignment (devoir maison)" : "in-class test (devoir surveillé)";
  const run = async (i: number) => {
    const prompt = examExercisePrompt({
      language, level: clip(body?.level, 120) || "unspecified", subject: clip(body?.subject, 80) || "unspecified", examKind,
      allChapters, spec: specs[i], index: i, all: specs, notes: clip(body?.notes, 1000), withDocs: docs.length > 0, withModel: modelDocs.length > 0,
    });
    const content = [...docs, ...modelDocs, { type: "text", text: prompt }];
    return provider === "gemini" ? await callGemini(apiKey, model, content, EXAM_EX_SCHEMA, deadline, 24576) : await callAnthropic(apiKey, model, content, EXAM_EX_SCHEMA);
  };
  // Quelques exercices à la fois (offre gratuite de Gemini : 5 demandes par minute) ; un échec
  // ne fait pas perdre les exercices réussis : ils sont renvoyés avec la liste de ceux à reprendre.
  const pool = Math.max(1, Number(Deno.env.get("EXAM_CONCURRENCY") || 4));
  const done: ExamDone[] = [];
  let next = 0;
  const worker = async () => {
    while (next < indexes.length) {
      const i = indexes[next++];
      let d: ExamDone;
      try {
        const r = await run(i);
        d = r.refused ? { i, error: "REFUSED" } : r.truncated ? { i, error: "TOO_LONG" } : { i, exercise: normalizeExamExercise(JSON.parse(r.text), specs[i]), usage: r.usage };
      } catch (e) {
        console.error(`teacher-ai exam ${i + 1}:`, e);
        const code = e instanceof AiError
          ? e.code === "AI_QUOTA" ? "AI_QUOTA" : e.status === 504 ? "AI_TIMEOUT" : [429, 503, 529].includes(e.status) ? "AI_BUSY" : "AI_ERROR"
          : "AI_ERROR";
        d = { i, error: code, retryAfterMs: e instanceof AiError ? e.retryAfterMs : undefined };
      }
      done.push(d);
      if (onDone) await Promise.resolve(onDone(d)).catch((e) => console.error("teacher-ai job:", e));
    }
  };
  await Promise.all(Array.from({ length: Math.min(pool, indexes.length) }, worker));
  return done;
}

async function examGuard(admin: any, caller: any, uid: string) {
  const { data: allowed, error: permErr } = await caller.rpc("has_permission", { p_key: "ai.exam_generator" });
  if (!permErr && allowed === false) return json({ error: "PERMISSION_DENIED" }, 403);
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error: cntErr } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", "exam").gte("created_at", since);
  if (!cntErr && (count || 0) >= DAILY_LIMIT.exam) return json({ error: "DAILY_LIMIT" }, 429);
  return null;
}

async function examAi(admin: any, caller: any, uid: string, body: any, provider: string, apiKey: string, deadline: number) {
  const denied = await examGuard(admin, caller, uid);
  if (denied) return denied;
  const prep = prepareExam(body);
  if ("error" in prep) return json({ error: prep.error }, 400);
  const { specs } = prep;
  // only : régénérer un seul exercice (index) ; indexes : reprendre les exercices qui ont échoué
  const valid = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < specs.length;
  const only = valid(body?.only) ? body.only as number : null;
  const wanted = Array.isArray(body?.indexes) ? [...new Set((body.indexes as unknown[]).filter(valid) as number[])] : [];
  const indexes = only !== null ? [only] : wanted.length ? wanted : specs.map((_, i) => i);
  const done = await runExamExercises(body, prep, indexes, provider, apiKey, deadline);
  const ok = done.filter((d) => d.exercise).sort((a, b) => a.i - b.i);
  const failed = done.filter((d) => d.error).sort((a, b) => a.i - b.i).map((d) => ({ index: d.i, error: d.error!, retry_after_ms: d.retryAfterMs ?? null }));
  if (!ok.length) {
    const f = failed[0];
    const status = f?.error === "AI_QUOTA" ? 429 : f?.error === "AI_BUSY" ? 503 : f?.error === "AI_TIMEOUT" ? 504 : f?.error === "REFUSED" || f?.error === "TOO_LONG" ? 422 : 502;
    return json({ error: f?.error || "AI_ERROR", retry_after_ms: f?.retry_after_ms ?? null }, status);
  }
  const usage = {
    input_tokens: ok.reduce((n, d) => n + (d.usage?.input_tokens || 0), 0),
    output_tokens: ok.reduce((n, d) => n + (d.usage?.output_tokens || 0), 0),
  };
  // Une reprise (resume) des exercices manquants ne compte pas comme un nouvel exam
  let countIt = true;
  if (body?.resume === true) {
    const recent = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: n } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", "exam").gte("created_at", recent);
    countIt = !n;
  }
  if (countIt) await admin.from("ai_usage").insert({ user_id: uid, kind: "exam", ...usage }).then(() => undefined, () => undefined);
  return json({ exam: { exercises: ok.map((d) => ({ index: d.i, ...d.exercise! })) }, failed });
}

// ---- Génération suivie sur le serveur (table ai_exam_jobs) ----
// L'appli démarre une tâche (exam_job_start) et lit son avancement dans la table : le professeur
// retrouve le même avancement après un rafraîchissement, dans un autre onglet ou sur un autre appareil.
// Les exercices refusés pour la limite par minute sont repris (exam_job_resume) après le délai demandé.
const JOB_MAX_ROUNDS = 4;
const JOB_STALE_MS = 170_000;

async function runExamJob(admin: any, jobId: string, body: any, indexes: number[], round: number, provider: string, apiKey: string, deadline: number) {
  try {
    const prep = prepareExam(body);
    if ("error" in prep) {
      await admin.from("ai_exam_jobs").update({ status: "failed", error: prep.error, model: null, finished_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", jobId);
      return;
    }
    const { data: row } = await admin.from("ai_exam_jobs").select("exercises").eq("id", jobId).maybeSingle();
    const exercises: any[] = Array.from({ length: prep.specs.length }, (_, i) => (Array.isArray(row?.exercises) ? row.exercises[i] ?? null : null));
    let chain = Promise.resolve();
    const done = await runExamExercises(body, prep, indexes, provider, apiKey, deadline, (d) => {
      if (!d.exercise) return;
      exercises[d.i] = d.exercise;
      const snapshot = exercises.slice();
      chain = chain.then(() => admin.from("ai_exam_jobs").update({ exercises: snapshot, updated_at: new Date().toISOString() }).eq("id", jobId)).then(() => undefined);
      return chain;
    });
    await chain;
    const failed = done.filter((d) => d.error).map((d) => ({ index: d.i, error: d.error!, retry_after_ms: d.retryAfterMs ?? null }));
    const missing = exercises.map((e, i) => (e ? -1 : i)).filter((i) => i >= 0);
    const retry = failed.filter((f) => f.error === "AI_BUSY" || f.error === "AI_TIMEOUT");
    const now = Date.now();
    const patch: Record<string, unknown> = { failed, updated_at: new Date(now).toISOString() };
    if (!missing.length) Object.assign(patch, { status: "done", model: null, finished_at: patch.updated_at, error: null });
    else if (retry.length && round + 1 < JOB_MAX_ROUNDS) {
      const wait = Math.min(65000, Math.max(12000, ...retry.map((f) => f.retry_after_ms || 0)));
      Object.assign(patch, { status: "waiting", retry_at: new Date(now + wait).toISOString(), error: retry[0].error });
    } else Object.assign(patch, { status: exercises.some(Boolean) ? "done" : "failed", model: null, finished_at: patch.updated_at, error: failed[0]?.error || "AI_ERROR" });
    await admin.from("ai_exam_jobs").update(patch).eq("id", jobId);
    const usage = {
      input_tokens: done.reduce((n, d) => n + (d.usage?.input_tokens || 0), 0),
      output_tokens: done.reduce((n, d) => n + (d.usage?.output_tokens || 0), 0),
    };
    if (round === 0) await admin.from("ai_usage").insert({ user_id: body.__uid, kind: "exam", ...usage }).then(() => undefined, () => undefined);
  } catch (e) {
    console.error("teacher-ai job:", e);
    await admin.from("ai_exam_jobs").update({ status: "waiting", retry_at: new Date(Date.now() + 15000).toISOString(), error: "AI_ERROR", updated_at: new Date().toISOString() }).eq("id", jobId).then(() => undefined, () => undefined);
  }
}

function background(p: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p);
}

async function examJobStart(admin: any, caller: any, uid: string, body: any, provider: string, apiKey: string, deadline: number) {
  const denied = await examGuard(admin, caller, uid);
  if (denied) return denied;
  const prep = prepareExam(body);
  if ("error" in prep) return json({ error: prep.error }, 400);
  const { model, docs, setup, scope, ...request } = body || {};
  const { data: job, error } = await admin.from("ai_exam_jobs").insert({
    user_id: uid, room_id: /^[0-9a-f-]{36}$/i.test(String(body?.room_id || "")) ? body.room_id : null,
    scope: String(scope || "").slice(0, 80), status: "running", total: prep.specs.length,
    request, setup: setup ?? null, model: { model: model || [], docs: docs || [] },
    exercises: prep.specs.map(() => null),
  }).select("id").single();
  if (error || !job) return json({ error: "JOB_UNAVAILABLE" }, 503);
  background(runExamJob(admin, job.id, { ...body, __uid: uid }, prep.specs.map((_, i) => i), 0, provider, apiKey, deadline));
  return json({ job_id: job.id });
}

async function examJobResume(admin: any, uid: string, body: any, provider: string, apiKey: string, deadline: number) {
  const id = String(body?.job_id || "");
  const { data: job } = await admin.from("ai_exam_jobs").select("id, user_id, status, retry_at, updated_at, rounds, request, model, exercises").eq("id", id).maybeSingle();
  if (!job || job.user_id !== uid) return json({ error: "ACCESS_DENIED" }, 403);
  const now = Date.now();
  const due = job.status === "waiting" && (!job.retry_at || Date.parse(job.retry_at) <= now + 1500);
  const stale = job.status === "running" && Date.parse(job.updated_at) < now - JOB_STALE_MS;
  if (!due && !stale) return json({ status: job.status });
  // Une seule reprise à la fois, même si plusieurs onglets ou appareils la demandent
  const { data: claimed } = await admin.from("ai_exam_jobs").update({ status: "running", rounds: (job.rounds || 0) + 1, updated_at: new Date().toISOString() })
    .eq("id", id).eq("status", job.status).eq("updated_at", job.updated_at).select("id").maybeSingle();
  if (!claimed) return json({ status: "running" });
  const full = { ...(job.request || {}), model: job.model?.model || [], docs: job.model?.docs || [], __uid: uid };
  const missing = (Array.isArray(job.exercises) ? job.exercises : []).map((e: unknown, i: number) => (e ? -1 : i)).filter((i: number) => i >= 0);
  background(runExamJob(admin, id, full, missing, (job.rounds || 0) + 1, provider, apiKey, deadline));
  return json({ status: "running" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  // Marge sous la limite de durée des Edge Functions (150 s sur l'offre gratuite)
  const deadline = Date.now() + Number(Deno.env.get("AI_TIME_BUDGET_MS") || 135000);
  try {
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    const provider = Deno.env.get("AI_PROVIDER") === "anthropic" || !geminiKey ? "anthropic" : "gemini";
    const apiKey = provider === "gemini" ? geminiKey : anthropicKey;
    if (!apiKey) return json({ error: "AI_NOT_CONFIGURED" }, 503);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const caller = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    // Lire le corps d'abord : une réponse envoyée avant la fin de l'envoi d'un gros fichier (PDF, photos)
    // reste bloquée jusqu'à la limite de durée, et le navigateur voit une 503 sans en-têtes CORS.
    const body = await req.json().catch(() => null);
    const { data: who } = await caller.auth.getUser();
    const uid = who?.user?.id;
    if (!uid) return json({ error: "NOT_AUTHENTICATED" }, 401);
    if (!body) return json({ error: "INVALID_BODY" }, 400);
    const { data: prof } = await admin.from("profiles").select("role").eq("id", uid).maybeSingle();
    const ctx: Ctx = { admin, caller, uid, role: prof?.role, provider, apiKey };
    if (body?.action === "job_start") return await aiJobStart(ctx, body);
    if (body?.action === "job_resume") return await aiJobResume(ctx, body);
    return await handleAction(ctx, body, deadline);
  } catch (error) {
    return errorResponse(error);
  }
});

type Ctx = { admin: any; caller: any; uid: string; role?: string; provider: string; apiKey: string };

function errorResponse(error: unknown) {
  console.error(error);
  if (error instanceof AiError && error.status === 504) return json({ error: "AI_TIMEOUT" }, 504);
  if (error instanceof AiError && error.code === "AI_QUOTA") return json({ error: "AI_QUOTA", detail: String(error.message).slice(0, 300) }, 429);
  if (error instanceof AiError && (error.status === 429 || error.status === 503 || error.status === 529)) return json({ error: "AI_BUSY", retry_after_ms: error.retryAfterMs ?? null, detail: String(error.message).slice(0, 300) }, 503);
  if (error instanceof AiError) return json({ error: "AI_ERROR", status: error.status, detail: String((error as Error).message).slice(0, 300) }, 502);
  return json({ error: String((error as Error)?.message || error) }, 500);
}

/** Traite une action (appel direct, ou une étape d'une tâche suivie dans ai_jobs) */
async function handleAction(ctx: Ctx, body: any, deadline: number): Promise<Response> {
  const { admin, caller, uid, provider, apiKey } = ctx;
  const prof = { role: ctx.role };
  try {
    if (body?.action === "remediation") {
      if (prof?.role !== "student") return json({ error: "STUDENTS_ONLY" }, 403);
      // Fonction accordée par l'offre du professeur de l'élève (absente avant migration : autorisée)
      const { data: okForStudent, error: sfErr } = await caller.rpc("student_teacher_can", { p_key: "student.remediation_ai" });
      if (!sfErr && okForStudent === false) return json({ error: "PERMISSION_DENIED" }, 403);
      return await remediation(admin, uid, body, provider, apiKey, deadline);
    }
    if (prof?.role !== "professor") return json({ error: "PROFESSORS_ONLY" }, 403);
    if (body?.action === "exam") return await examAi(admin, caller, uid, body, provider, apiKey, deadline);
    if (body?.action === "exam_model") return await examModelAi(admin, caller, uid, body, provider, apiKey, deadline);
    if (body?.action === "exam_job_start") return await examJobStart(admin, caller, uid, body, provider, apiKey, deadline);
    if (body?.action === "exam_job_resume") return await examJobResume(admin, uid, body, provider, apiKey, deadline);

    if (body?.material_id && body?.action === "omr") delete body.material_id;
    const action = body?.action;
    if (action !== "quiz" && action !== "lesson_plan" && action !== "course_parts" && action !== "omr" && action !== "diagnostic" && action !== "exam_report") return json({ error: "INVALID_ACTION" }, 400);
    const language: "ar" | "fr" | "en" = body?.language === "ar" ? "ar" : body?.language === "en" && action === "diagnostic" ? "en" : "fr";

    const perm = action === "quiz" ? "ai.quiz_generator" : action === "omr" ? "ai.omr" : action === "diagnostic" ? "ai.diagnostic" : action === "exam_report" ? "ai.exam_report" : "ai.lesson_plan"; // course_parts : fiches
    const { data: allowed, error: permErr } = await caller.rpc("has_permission", { p_key: perm });
    if (!permErr && allowed === false) return json({ error: "PERMISSION_DENIED" }, 403);

    // Limite quotidienne (si la table existe)
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count, error: cntErr } = await admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("kind", action).gte("created_at", since);
    if (!cntErr && (count || 0) >= DAILY_LIMIT[action as keyof typeof DAILY_LIMIT]) return json({ error: "DAILY_LIMIT" }, 429);

    // Contenu du cours : texte collé + document (PDF / image) du professeur
    const text = String(body?.text || "").slice(0, MAX_TEXT).trim();
    const content: any[] = [];
    // Un document (material_id) ou plusieurs (material_ids, fiches sur plusieurs cours : 3 au plus, 20 Mo en tout)
    const materialIds: string[] = [...new Set([
      ...(Array.isArray(body?.material_ids) ? body.material_ids : []),
      ...(body?.material_id ? [body.material_id] : []),
    ].map((x: unknown) => String(x || "")).filter(Boolean))].slice(0, action === "lesson_plan" || action === "course_parts" ? 3 : 1);
    let fileBytes = 0;
    for (const id of materialIds) {
      const { data: m } = await admin.from("course_materials").select("file_path, file_name, course_id").eq("id", id).maybeSingle();
      if (!m) return json({ error: "MATERIAL_NOT_FOUND" }, 404);
      const { data: c } = await admin.from("courses").select("professor_id").eq("id", m.course_id).maybeSingle();
      if (c?.professor_id !== uid) return json({ error: "ACCESS_DENIED" }, 403);
      if (/^https?:\/\//i.test(m.file_path)) {
        if (materialIds.length === 1) return json({ error: "UNSUPPORTED_MATERIAL" }, 400);
        continue;
      }
      const { data: file, error: dlErr } = await admin.storage.from("course-materials").download(m.file_path);
      if (dlErr || !file) return json({ error: "MATERIAL_DOWNLOAD_FAILED" }, 502);
      const cap = action === "diagnostic" ? MAX_FILE_BYTES / 2 : MAX_FILE_BYTES;
      if (file.size > cap) return json({ error: "MATERIAL_TOO_LARGE" }, 413);
      if (fileBytes + file.size > cap) continue;
      fileBytes += file.size;
      const data = toBase64(await file.arrayBuffer());
      const name = `${m.file_path} ${m.file_name}`.toLowerCase();
      if (/\.pdf\b/.test(name)) {
        content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
      } else {
        const ext = (/\.(png|jpe?g|gif|webp)\b/.exec(name)?.[1] || "png").replace("jpg", "jpeg");
        content.push({ type: "image", source: { type: "base64", media_type: `image/${ext}`, data } });
      }
    }
    // Cours de la classe choisis par le professeur (titre + description) et parties retenues
    const clipS = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
    const courseList: { title: string; description: string }[] = (Array.isArray(body?.courses) ? body.courses : []).slice(0, 8)
      .map((c: any) => ({ title: clipS(c?.title ?? c, 200), description: clipS(c?.description, 400) })).filter((c: { title: string }) => c.title);
    const partList: string[] = (Array.isArray(body?.parts) ? body.parts : []).slice(0, 30).map((x: unknown) => clipS(x, 300)).filter(Boolean);
    const courseBlock = courseList.length
      ? "\n\n<courses>\n" + courseList.map((c, i) => `${i + 1}. ${c.title}${c.description ? ` — ${c.description}` : ""}`).join("\n") + "\n</courses>"
      : "";
    if (!text && !content.length && action === "quiz") return json({ error: "NO_SOURCE" }, 400);

    let prompt: string;
    let schema: Record<string, unknown>;
    if (action === "omr") {
      // Photo de la feuille (JPEG en base64, compressée par le navigateur)
      const image = String(body?.image || "");
      if (!image || image.length > 7_000_000) return json({ error: "NO_SOURCE" }, 400);
      const layout: number[] = (Array.isArray(body?.options_per_question) ? body.options_per_question : []).slice(0, 100).map((x: unknown) => Math.min(6, Math.max(2, Number(x) || 4)));
      if (!layout.length) return json({ error: "NO_SOURCE" }, 400);
      content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } });
      prompt =
        "This is a photo of a student's multiple-choice answer sheet. " +
        `It has ${layout.length} numbered rows; row n has the boxes ${layout.map((k, i) => `${i + 1}: ${"ABCDEF".slice(0, k).split("").join(" ")}`).join("; ")}. ` +
        "For each row, list the letters whose box is clearly filled, crossed or ticked by the student. " +
        "A box that was crossed out and then circled or redone counts as the student's final choice; scribbled-out marks do not count. " +
        "Leave marked empty when the row has no mark. Set doubtful to true when a row is ambiguous (faint mark, two marks where one may be erased). " +
        'sheet_number: the printed sheet number (after "N°" or "#"), digits only, or "" if absent. ' +
        'student_name: the name printed or handwritten on the sheet, or "". ' +
        "readable: false if the photo is not an answer sheet or is too blurry to read; then answers may be empty. " +
        "Return one entry per row, n from 1 to " + layout.length + ".";
      schema = OMR_SCHEMA;
    } else if (action === "quiz") {
      const count = Math.min(30, Math.max(1, Number(body?.count) || 10));
      const types: string[] = Array.isArray(body?.types) && body.types.length ? body.types : ["multiple_choice", "true_false"];
      prompt =
        `Write a quiz of exactly ${count} questions in ${LANG[language]} about the course material provided` +
        (text ? " (pasted text below)" : "") + ". " +
        `Level: ${String(body?.level || "unspecified").slice(0, 80)}. Difficulty: ${String(body?.difficulty || "mixed").slice(0, 40)}. ` +
        `Allowed question types: ${types.join(", ")}. ` +
        "multiple_choice: 4 options, exactly one correct, plausible distractors based on common student mistakes. " +
        `true_false: exactly two options, "True" and "False" (in English, these exact words), one correct. ` +
        "short_answer: options must be an empty array; put the expected answer in explanation. " +
        "points: 1 for easy questions, 2 for harder ones. explanation: one short sentence justifying the right answer, for the teacher. " +
        "Cover the whole material, from recall to application. title: a short quiz title." +
        (text ? `\n\n<course>\n${text}\n</course>` : "");
      schema = QUIZ_SCHEMA;
    } else if (action === "diagnostic") {
      // Statistiques anonymes calculées par l'appli (aucun nom d'élève)
      const stats = JSON.stringify(body?.stats ?? {}).slice(0, 12000);
      const exercises: { title: string; description: string; rate?: number | null }[] = (Array.isArray(body?.exercises) ? body.exercises : [])
        .slice(0, 20)
        .map((e: any) => ({ title: String(e?.title || "").slice(0, 120), description: String(e?.description || "").slice(0, 400), rate: Number.isFinite(Number(e?.rate)) && e?.rate !== null && e?.rate !== "" ? Math.max(0, Math.min(100, Math.round(Number(e.rate)))) : null }));
      // Test passé dans l'appli : questions et taux de réussite réels par question
      let examBlock = "";
      if (body?.exam_id) {
        const { data: ex } = await admin.from("exams").select("title, course_id").eq("id", body.exam_id).maybeSingle();
        if (!ex) return json({ error: "EXAM_NOT_FOUND" }, 404);
        const { data: c } = await admin.from("courses").select("professor_id").eq("id", ex.course_id).maybeSingle();
        if (c?.professor_id !== uid) return json({ error: "ACCESS_DENIED" }, 403);
        const { data: qs } = await admin.from("quiz_questions").select("id, question, points, question_order").eq("exam_id", body.exam_id).order("question_order").limit(60);
        const ids = (qs || []).map((q: any) => q.id);
        const rates: Record<string, { got: number; max: number; n: number }> = {};
        if (ids.length) {
          const { data: ans } = await admin.from("quiz_answers").select("question_id, is_correct, points_earned").in("question_id", ids).limit(20000);
          const pts: Record<string, number> = Object.fromEntries((qs || []).map((q: any) => [q.id, Number(q.points) || 1]));
          for (const a of ans || []) {
            const r = (rates[a.question_id] ||= { got: 0, max: 0, n: 0 });
            const max = pts[a.question_id] || 1;
            r.n++;
            r.max += max;
            r.got += a.points_earned != null ? Math.max(0, Math.min(max, Number(a.points_earned))) : a.is_correct ? max : 0;
          }
        }
        examBlock = `\n\n<app_test title="${String(ex.title || "").replace(/"/g, "'").slice(0, 150)}">\n` +
          (qs || []).map((q: any, i: number) => {
            const r = rates[q.id];
            const rate = r && r.max ? `${Math.round((r.got / r.max) * 100)}% success over ${r.n} answers` : "no answers";
            return `Q${i + 1} (${rate}): ${String(q.question || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300)}`;
          }).join("\n") + "\n</app_test>";
      }
      prompt =
        `Analyse the results of a diagnostic assessment (التقويم التشخيصي) of the Moroccan education system and write the teacher's report content in ${LANG[language]}. ` +
        `Subject: ${String(body?.subject || "unspecified").slice(0, 80)}. Level: ${String(body?.level || "unspecified").slice(0, 120)}. ` +
        "Score bands used by the ministry: t1 = struggling (المتعثرون, score ≤ 8/20), t2 = keeping up (المسايرون, 8–12), t3 = good (المتفوقون, 12–14), t4 = excellent (المتميزون, 14–20). " +
        "Base every statement on the data below; do not invent numbers. " +
        "resources: one entry per exercise / resource listed (in the same order); when a success rate is given (teacher's or measured in the app test), copy it into rate; " +
        "otherwise estimate it from the class results and the difficulty of the item, and say \"estimated\" in difficulties. mastery: acquired ≥ 70%, partial 40–69%, not_acquired < 40%. " +
        "difficulties: the observed gaps (1–2 sentences). error_type: nature of the error (conceptual, procedural / calculation, methodological, reading of the statement, prerequisite from previous years…). remediation: a concrete targeted activity. " +
        "groups: exactly 4 entries t1..t4 with the needs of each group, the type of support (immediate / integrated in lessons / institutional / outside class time) and 2–3 concrete activities. " +
        "plan: 4 to 6 rows of a remediation plan over the first weeks (period such as \"Semaine 1\" / \"الأسبوع 1\", content, target group, activities and materials, success indicators). " +
        "observations: 4 to 6 findings; propositions: 4 to 6 remediation proposals. " +
        (language === "ar"
          ? "appreciation: one adjective (or two words) that completes the sentence \"النتائج المحصل عليها ___\" (feminine, e.g. ضعيفة، متوسطة، مستحسنة). "
          : language === "en"
          ? "appreciation: one adjective (or two words) that completes \"The results obtained are ___\" (e.g. weak, moderate, satisfactory). "
          : "appreciation: one adjective (or two words), masculine plural, that completes \"Les résultats obtenus sont ___\" (e.g. faibles, moyens, satisfaisants). ") +
        `intro: 2–3 sentences introducing the report (start of the ${String(body?.context?.year || "").slice(0, 20)} school year, diagnostic period ${String(body?.context?.period || "").slice(0, 60)}, prior learning assessed in the first lessons) ending with a colon before the list of classes. ` +
        "remark: one sentence on student absence during the test, using the absence rate from the statistics. " +
        "support: one paragraph (4–5 sentences) on the support and remediation methods adopted after the test (correction sessions, reminders, integrated support in each lesson, extra sessions). " +
        "exercises: one entry per exercise of the test document or app test, title such as \"Exercice 1\" / \"التمرين 1\" / \"Exercise 1\" and a short description of the resources it assesses. " +
        "summary: 2–3 sentences. Keep every string short (at most 2 sentences). Do NOT use LaTeX: write mathematics in plain Unicode (x², √x, ≤, ≥, π, f(x))." +
        `\n\n<class_statistics>\n${stats}\n</class_statistics>` +
        `\n\n<exercises>\n${exercises.map((e, i) => `${i + 1}. ${e.title} — ${e.description}${e.rate !== null && e.rate !== undefined ? ` (teacher's success rate: ${e.rate}%)` : ""}`).join("\n") || "(none listed)"}\n</exercises>` +
        examBlock +
        (text ? `\n\n<teacher_notes>\n${text}\n</teacher_notes>` : "") +
        (content.length ? "\n\nThe attached document is the diagnostic test or the related course." : "") +
        (DIAG_PARTS[String(body?.part || "")] ? `\n\nWrite ONLY these fields now: ${DIAG_PARTS[String(body.part)].join(", ")}. Be concise.` : "");
      schema = DIAG_SCHEMA;
    } else if (action === "exam_report") {
      // Devoir passé sur papier : résultats calculés par l'appli (aucun nom d'élève)
      const num = (x: unknown) => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
      const questions = (Array.isArray(body?.questions) ? body.questions : []).slice(0, 60).map((q: any) => ({
        label: clipS(q?.label, 30), text: clipS(q?.text, 600), points: num(q?.points), success_pct: num(q?.success_pct), zero_count: num(q?.zero_count),
      }));
      const stats = JSON.stringify(body?.stats ?? {}).slice(0, 8000);
      if (!num(body?.stats?.graded)) return json({ error: "NO_SOURCE" }, 400);
      prompt =
        `Write, in ${LANG[language]}, the teacher's report on a written test taken on paper by a class of the Moroccan education system. ` +
        `Subject: ${clipS(body?.subject, 80) || "unspecified"}. Level: ${clipS(body?.level, 120) || "unspecified"}. Test: ${clipS(body?.exam?.title, 200)}. ` +
        "Use only the figures below; do not invent any number, topic or student. Marks are out of 20; success_pct is the share of the available points obtained by the class on a question. " +
        "summary: 2–3 sentences assessing the class results (mean, pass rate, spread, absences if any). " +
        "remarks: 3 to 5 remarks that explain the figures to a reader who was not in class: what the gap between mean and median shows, how spread out the marks are, which group of students needs support first, what the absences change; each remark cites the figure it explains and does not repeat the summary. " +
        "strengths: 1 to 3 short points on what is acquired (questions with a success rate of 70 % or more); empty array if there is none. " +
        "difficulties: the least successful questions, below 60 %, at most 5, hardest first; empty array if there is none. question: its label exactly as given followed by the skill assessed when the question text shows it; " +
        "errors: the errors observed by the teacher when the notes mention them, otherwise the usual errors on this kind of question, worded as probable and not as observed; cause: the likely reason for these errors (missing prerequisite, confusion between two notions, calculation, reading of the question, lack of time), worded as probable unless the notes state it; remediation: one concrete targeted activity. " +
        "plan: 2 to 4 rows of a remediation plan over the next sessions (period, content, target group such as students below 8/20, activities, measurable success indicator). " +
        "recommendations: 2 to 4 short practical points for the teacher. " +
        (questions.length ? "" : "There is no per-question detail: difficulties must be an empty array, and the plan stays general. ") +
        "Keep every string short (at most 2 sentences), in the sober tone of a school report. Do NOT use LaTeX: write mathematics in plain Unicode (x², √x, ≤, ≥, π, f(x))." +
        `\n\n<class_statistics>\n${stats}\n</class_statistics>` +
        (questions.length ? `\n\n<questions>\n${questions.map((q: any) => JSON.stringify(q)).join("\n")}\n</questions>` : "") +
        (body?.notes ? `\n\n<teacher_notes>\n${String(body.notes).slice(0, 3000)}\n</teacher_notes>` : "");
      schema = REPORT_SCHEMA;
    } else if (action === "course_parts") {
      if (!courseList.length && !content.length && !text) return json({ error: "NO_SOURCE" }, 400);
      prompt =
        `List the parts of the course(s) below, in ${LANG[language]}, so that a teacher can pick the part(s) a lesson will cover. ` +
        `Level: ${clipS(body?.level, 120) || "unspecified"}. ` +
        (content.length
          ? "The attached documents are the course documents: follow their structure and order (sections and sub-sections: definitions, properties, theorems, methods, applications), keep their numbering (e.g. \"1) ...\", \"II- ...\") and their wording. "
          : "There is no course document: propose the usual parts of these lessons in the official Moroccan curriculum for that level, in the usual teaching order. ") +
        "Give 3 to 12 parts per course, each one small enough for one or two sessions. " +
        "course: the course title exactly as listed below (or the document title if no list); title: the short title of the part; details: one short line on what the part contains. " +
        "Do NOT use LaTeX: write mathematics in plain Unicode (x², √x, ≤, ℝ, f(x))." +
        courseBlock +
        (text ? `\n\n<course>\n${text}\n</course>` : "");
      schema = PARTS_SCHEMA;
    } else {
      const planWords = PLAN_WORDS[language === "ar" ? "ar" : "fr"];
      const topic = String(body?.topic || "").slice(0, 300).trim();
      if (!topic && !text && !content.length && !courseList.length) return json({ error: "NO_SOURCE" }, 400);
      prompt =
        `Write a lesson plan (fiche pédagogique / جذاذة) in ${LANG[language]} for one lesson. ` +
        `Topic: ${topic || (courseList.length ? courseList.map((c) => c.title).join(" + ") : "the course material provided")}. Level: ${String(body?.level || "unspecified").slice(0, 120)}. ` +
        `Duration: ${Math.min(240, Math.max(15, Number(body?.duration) || 55))} minutes. ` +
        (courseList.length > 1 ? "The lesson covers several courses (listed below): plan one coherent session that links them. " : "") +
        (partList.length
          ? `The lesson covers ONLY these parts of the course${courseList.length > 1 ? "s" : ""}: ${partList.map((x, i) => `(${i + 1}) ${x}`).join(" ; ")}. Do not plan the other parts; the prerequisites may refer to them. `
          : courseList.length ? "The lesson covers the whole course content. " : "") +
        (body?.notes ? `Teacher's notes: ${String(body.notes).slice(0, 1000)}. ` : "") +
        "Follow the Moroccan competency-based approach: competencies, measurable objectives, prerequisites, teaching materials, " +
        `then steps (phase name such as ${planWords.phases}, duration written like "${planWords.duration}", ` +
        "what the teacher does, what the students do, formative evaluation for that step). " +
        "Step durations must add up to the lesson duration. End with the final assessment, homework and a remediation idea for struggling students. " +
        `LANGUAGE: every value (title, level, duration, phase names, materials, activities, evaluation, homework, remediation) must be entirely in ${LANG[language]}, ` +
        `even when the topic, the notes or the course documents are in another language: translate them. ${planWords.only}` +
        (content.length ? " The attached documents are the course documents: use their content, examples and notation." : "") +
        courseBlock +
        (text ? `\n\n<course>\n${text}\n</course>` : "");
      schema = PLAN_SCHEMA;
    }
    content.push({ type: "text", text: prompt });

    const model = Deno.env.get("TEACHER_AI_MODEL") || (provider === "gemini" ? "gemini-3.8-flash" : "claude-opus-5-5");
    const call = (sch: Record<string, unknown>) => (provider === "gemini" ? callGemini(apiKey, model, content, sch, action === "exam_report" ? Math.min(deadline, Date.now() + 70_000) : deadline, 8192, action === "exam_report") : callAnthropic(apiKey, model, content, sch));
    // Analyse diagnostique : deux demandes plus courtes en parallèle (constats + ressources /
    // groupes + plan) pour rester sous la limite de durée des Edge Functions.
    const parts = action === "diagnostic" ? await Promise.all(splitSchema(schema, String(body?.part || "")).map(call)) : [await call(schema)];

    if (parts.some((r) => r.refused)) return json({ error: "REFUSED" }, 422);
    if (parts.some((r) => r.truncated)) return json({ error: "TOO_LONG" }, 422);
    const parsed = Object.assign({}, ...parts.map((r) => JSON.parse(r.text)));
    const result = {
      usage: {
        input_tokens: parts.reduce((n, r) => n + (r.usage.input_tokens || 0), 0),
        output_tokens: parts.reduce((n, r) => n + (r.usage.output_tokens || 0), 0),
      },
    };

    await admin.from("ai_usage").insert({
      user_id: uid,
      kind: action,
      input_tokens: result.usage.input_tokens,
      output_tokens: result.usage.output_tokens,
    }).then(() => undefined, () => undefined);

    return json(action === "quiz" ? { quiz: parsed } : action === "omr" ? { sheet: parsed } : action === "diagnostic" ? { analysis: parsed } : action === "exam_report" ? { report: parsed } : action === "course_parts" ? { parts: parsed.parts || [] } : { plan: parsed });
  } catch (error) {
    return errorResponse(error);
  }
}

// ---- Tâches suivies sur le serveur (table ai_jobs) ----
// Tous les traitements IA de l'appli (analyse d'exam modèle, fiches, quiz, diagnostic, lecture de
// QCM papier, remédiation) peuvent tourner ici en tâche de fond : l'appli lit l'avancement dans la
// table, si bien qu'un rafraîchissement, un changement de page ou d'appareil ne fait rien perdre.
// Une tâche = une ou plusieurs étapes (par ex. les parties d'une analyse diagnostique), chacune étant
// une demande ordinaire à cette fonction. La limite par minute de l'IA met la tâche en attente
// (status waiting, retry_at) ; l'appli demande la reprise (job_resume) une fois le délai passé.
const AI_JOB_KINDS = new Set(["quiz", "lesson_plan", "course_parts", "diagnostic", "remediation", "exam_model", "omr", "exam_report"]);
const AI_JOB_MAX_TRIES = 3;
const AI_JOB_STALE_MS = 170_000;

async function aiJobStart(ctx: Ctx, body: any) {
  const kind = String(body?.kind || "");
  if (!AI_JOB_KINDS.has(kind)) return json({ error: "INVALID_ACTION" }, 400);
  const steps: any[] = (Array.isArray(body?.steps) ? body.steps : []).slice(0, 12);
  if (!steps.length) return json({ error: "NO_SOURCE" }, 400);
  if (JSON.stringify(steps).length > 12_000_000) return json({ error: "MATERIAL_TOO_LARGE" }, 413);
  const parallel = Math.min(6, Math.max(1, Math.floor(Number(body?.parallel) || 1)));
  const { data: job, error } = await ctx.admin.from("ai_jobs").insert({
    user_id: ctx.uid, kind, scope: String(body?.scope || "").slice(0, 200), status: "running", total: steps.length,
    meta: body?.meta ?? null, payload: { steps, parallel, keep: body?.keep_payload === true },
    results: steps.map(() => null), tries: steps.map(() => 0),
  }).select("id").single();
  if (error || !job) { console.error("teacher-ai ai_jobs:", error); return json({ error: "JOB_UNAVAILABLE" }, 503); }
  background(runAiJob(ctx, job.id));
  return json({ job_id: job.id });
}

async function aiJobResume(ctx: Ctx, body: any) {
  const id = String(body?.job_id || "");
  const { data: job } = await ctx.admin.from("ai_jobs").select("id, user_id, status, retry_at, updated_at").eq("id", id).maybeSingle();
  if (!job || job.user_id !== ctx.uid) return json({ error: "ACCESS_DENIED" }, 403);
  const now = Date.now();
  const due = job.status === "waiting" && (!job.retry_at || Date.parse(job.retry_at) <= now + 1500);
  const stale = job.status === "running" && Date.parse(job.updated_at) < now - AI_JOB_STALE_MS;
  if (!due && !stale) return json({ status: job.status });
  // Une seule reprise à la fois, même si plusieurs onglets ou appareils la demandent
  const { data: claimed } = await ctx.admin.from("ai_jobs").update({ status: "running", updated_at: new Date().toISOString() })
    .eq("id", id).eq("status", job.status).eq("updated_at", job.updated_at).select("id").maybeSingle();
  if (!claimed) return json({ status: "running" });
  background(runAiJob(ctx, id));
  return json({ status: "running" });
}

async function runAiJob(ctx: Ctx, id: string) {
  const { admin } = ctx;
  const started = Date.now();
  const deadline = started + Number(Deno.env.get("AI_TIME_BUDGET_MS") || 135000);
  try {
    const { data: job } = await admin.from("ai_jobs").select("kind, payload, results, tries").eq("id", id).maybeSingle();
    if (!job?.payload?.steps) return;
    const steps: any[] = job.payload.steps;
    const results: any[] = steps.map((_, i) => (Array.isArray(job.results) ? job.results[i] ?? null : null));
    const tries: number[] = steps.map((_, i) => (Array.isArray(job.tries) ? Number(job.tries[i]) || 0 : 0));
    const todo = results.map((r, i) => (r ? -1 : i)).filter((i) => i >= 0);
    let waitMs = 0;
    let chain = Promise.resolve();
    const save = () => {
      const snap = { results: results.slice(), tries: tries.slice(), updated_at: new Date().toISOString() };
      chain = chain.then(() => admin.from("ai_jobs").update(snap).eq("id", id)).then(() => undefined, () => undefined);
      return chain;
    };
    let next = 0;
    const worker = async () => {
      while (next < todo.length) {
        // pas assez de temps pour une étape de plus : elle sera faite à la reprise
        if (deadline - Date.now() < 45_000) return;
        const i = todo[next++];
        let res: Response;
        try { res = await handleAction(ctx, { ...steps[i], action: job.kind }, deadline); }
        catch (e) { res = errorResponse(e); }
        const data = await res.json().catch(() => ({ error: "AI_ERROR" }));
        tries[i]++;
        if (res.ok && !data?.error) results[i] = { ok: true, data };
        else if ((data?.error === "AI_BUSY" || data?.error === "AI_TIMEOUT") && tries[i] < (job.kind === "exam_report" ? 1 : AI_JOB_MAX_TRIES)) { // rapport : l'autre modèle a déjà été essayé
          waitMs = Math.max(waitMs, Math.min(65000, Math.max(12000, Number(data?.retry_after_ms) || 0)));
        } else results[i] = { ok: false, error: String(data?.error || "AI_ERROR") };
        await save();
      }
    };
    await Promise.all(Array.from({ length: Math.min(job.payload.parallel || 1, Math.max(1, todo.length)) }, worker));
    await chain;
    const now = new Date();
    const left = results.filter((r) => !r).length;
    const patch: Record<string, unknown> = { results, tries, updated_at: now.toISOString() };
    if (left) Object.assign(patch, { status: "waiting", retry_at: new Date(now.getTime() + waitMs).toISOString(), error: waitMs ? "AI_BUSY" : null });
    else {
      const ok = results.some((r) => r?.ok);
      Object.assign(patch, {
        status: ok ? "done" : "failed", error: ok ? null : results[0]?.error || "AI_ERROR", finished_at: now.toISOString(),
        ...(job.payload.keep ? {} : { payload: null }),
      });
    }
    await admin.from("ai_jobs").update(patch).eq("id", id);
  } catch (e) {
    console.error("teacher-ai ai_job:", e);
    await admin.from("ai_jobs").update({ status: "waiting", retry_at: new Date(Date.now() + 15000).toISOString(), updated_at: new Date().toISOString() }).eq("id", id).then(() => undefined, () => undefined);
  }
}
