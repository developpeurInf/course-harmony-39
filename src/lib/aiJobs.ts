"use client";
/**
 * Traitements IA suivis sur le serveur (table ai_jobs, fonction teacher-ai).
 *
 * L'appli démarre une tâche (job_start) puis lit son avancement dans la table toutes les 2 s :
 * le traitement continue sur le serveur même si le professeur change de page, rafraîchit ou ouvre
 * l'application sur un autre appareil, et il y retrouve le même avancement. Quand l'IA demande
 * d'attendre (limite de demandes par minute), la tâche passe « en attente » et l'appli demande la
 * reprise (job_resume) à la fin du délai.
 *
 * Une tâche contient une ou plusieurs étapes (par ex. les parties d'une analyse diagnostique) ;
 * chaque étape est une demande ordinaire à teacher-ai et son résultat est rangé dans `results`.
 */
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { callTeacherAi } from "@/lib/teacherAi";

export type AiJobKind = "quiz" | "lesson_plan" | "course_parts" | "diagnostic" | "remediation" | "exam_model" | "omr" | "exam_report";
export type AiJobStatus = "running" | "waiting" | "done" | "failed";
export interface AiJobResult<T = any> { ok: boolean; data?: T; error?: string }
export interface AiJob<T = any, M = any> {
  id: string;
  kind: AiJobKind;
  scope: string;
  status: AiJobStatus;
  total: number;
  meta: M | null;
  results: (AiJobResult<T> | null)[];
  error: string | null;
  retry_at: string | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

const COLS = "id, kind, scope, status, total, meta, results, error, retry_at, created_at, updated_at, finished_at";
// table récente : pas encore dans les types générés de Supabase
const table = () => (supabase as any).from("ai_jobs");

export const isActiveJob = (j: Pick<AiJob, "status"> | null | undefined) => !!j && (j.status === "running" || j.status === "waiting");
export const jobDone = (j: Pick<AiJob, "results"> | null | undefined) => (j?.results || []).filter(Boolean).length;

export async function startAiJob(
  kind: AiJobKind,
  steps: Record<string, unknown>[],
  opts: { scope: string; meta?: unknown; parallel?: number; keepPayload?: boolean },
): Promise<string> {
  const r = await callTeacherAi<{ job_id: string }>({
    action: "job_start", kind, steps, scope: opts.scope, meta: opts.meta ?? null, parallel: opts.parallel ?? 1, keep_payload: !!opts.keepPayload,
  });
  if (!r?.job_id) throw new Error("AI_ERROR");
  return r.job_id;
}

export async function fetchAiJob<T = any, M = any>(id: string): Promise<AiJob<T, M> | null> {
  const { data } = await table().select(COLS).eq("id", id).maybeSingle();
  return (data as AiJob<T, M>) || null;
}

/** tâches de ce type pour ce sujet (cours, classe, quiz…), de la plus récente à la plus ancienne */
export async function listAiJobs<T = any, M = any>(kind: AiJobKind, scope: string, opts: { limit?: number; sinceMs?: number } = {}): Promise<AiJob<T, M>[]> {
  let q = table().select(COLS).eq("kind", kind).eq("scope", scope).order("created_at", { ascending: false }).limit(opts.limit ?? 20);
  if (opts.sinceMs) q = q.gte("created_at", new Date(Date.now() - opts.sinceMs).toISOString());
  const { data } = await q;
  return (data as AiJob<T, M>[]) || [];
}

/** données envoyées au départ (gardées seulement si keepPayload), par ex. les photos à relire */
export async function fetchAiJobPayload(id: string): Promise<{ steps: Record<string, any>[] } | null> {
  const { data } = await table().select("payload").eq("id", id).maybeSingle();
  return (data?.payload as { steps: Record<string, any>[] }) || null;
}

export async function resumeAiJob(id: string): Promise<void> {
  await callTeacherAi({ action: "job_resume", job_id: id });
}

/** réglages ou retouches du professeur gardés avec la tâche (seule colonne qu'il peut modifier) */
export async function updateAiJobMeta(id: string, meta: unknown): Promise<void> {
  await table().update({ meta }).eq("id", id);
}

export async function deleteAiJob(id: string): Promise<void> {
  await table().delete().eq("id", id);
}

const SEEN = (id: string) => `aiJob:seen:${id}`;
const seen = (id: string) => { try { return localStorage.getItem(SEEN(id)) === "1"; } catch { return false; } };
const markSeen = (id: string) => { try { localStorage.setItem(SEEN(id), "1"); } catch { /* stockage indisponible */ } };

/** Lecture de l'avancement toutes les 2 s, et reprise demandée quand le délai d'attente est passé */
export function useJobPolling<T = any, M = any>(id: string | null, onUpdate: (j: AiJob<T, M>) => void, onEnd: (j: AiJob<T, M>) => void) {
  const upd = useRef(onUpdate);
  const end = useRef(onEnd);
  upd.current = onUpdate;
  end.current = onEnd;
  useEffect(() => {
    if (!id) return;
    let stop = false;
    let resuming = false;
    const tick = async () => {
      if (stop) return;
      const j = await fetchAiJob<T, M>(id).catch(() => null);
      if (stop || !j) return;
      if (!isActiveJob(j)) { stop = true; end.current(j); return; }
      upd.current(j);
      const due = j.status === "waiting" && (!j.retry_at || Date.parse(j.retry_at) <= Date.now());
      const stale = j.status === "running" && Date.now() - Date.parse(j.updated_at) > 175_000;
      if ((due || stale) && !resuming) {
        resuming = true;
        void resumeAiJob(j.id).catch(() => undefined).finally(() => { resuming = false; });
      }
    };
    void tick();
    const t = window.setInterval(() => void tick(), 2000);
    return () => { stop = true; window.clearInterval(t); };
  }, [id]);
}

/**
 * Une tâche à la fois pour un sujet donné (scope). Au chargement, une tâche en cours est reprise
 * (avancement affiché), et une tâche finie pendant l'absence du professeur est livrée à onFinish
 * avec restored = true (une fois par appareil, ou à chaque chargement avec restoreDone: "always").
 */
export function useAiJob<T = any, M = any>(
  kind: AiJobKind,
  scope: string,
  opts: {
    onFinish: (job: AiJob<T, M>, restored: boolean) => void; maxAgeMs?: number; restoreDone?: "once" | "always" | "never";
    /** attente maximale : au-delà, la tâche est abandonnée et livrée à onFinish en échec (AI_TIMEOUT) */
    giveUpMs?: number;
  },
) {
  const [job, setJob] = useState<AiJob<T, M> | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  /** false tant que la recherche d'une tâche en cours ou finie n'est pas terminée */
  const [ready, setReady] = useState(false);
  const finish = useRef(opts.onFinish);
  finish.current = opts.onFinish;
  const maxAge = opts.maxAgeMs ?? 6 * 3600 * 1000;
  const restoreDone = opts.restoreDone ?? "once";
  const giveUp = opts.giveUpMs;

  useEffect(() => {
    setJob(null); setId(null); setStartedAt(null); setReady(false);
    if (!scope) return;
    let gone = false;
    listAiJobs<T, M>(kind, scope, { limit: 1, sinceMs: maxAge }).then(([j]) => {
      if (gone) return;
      setReady(true);
      if (!j) return;
      if (isActiveJob(j) && giveUp && Date.now() - Date.parse(j.created_at) > giveUp) {
        // tâche restée bloquée lors d'une visite précédente : elle ne redémarre pas
        void deleteAiJob(j.id).catch(() => undefined);
      } else if (isActiveJob(j)) {
        setJob(j); setId(j.id); setStartedAt(Math.min(Date.now(), Date.parse(j.created_at) || Date.now()));
      } else if (restoreDone === "always" || (restoreDone === "once" && !seen(j.id))) {
        markSeen(j.id);
        finish.current(j, true);
      }
    }).catch(() => { if (!gone) setReady(true); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, scope]);

  useJobPolling<T, M>(id, setJob, (j) => {
    setJob(null); setId(null); setStartedAt(null);
    markSeen(j.id);
    finish.current(j, false);
  });

  /** abandonne la tâche en cours : son résultat ne sera pas utilisé */
  const cancel = () => {
    if (!id) return;
    void deleteAiJob(id).catch(() => undefined);
    setJob(null); setId(null); setStartedAt(null);
  };
  useEffect(() => {
    if (!giveUp || !id || !startedAt) return;
    const t = window.setTimeout(() => {
      const j = job;
      cancel();
      if (j) finish.current({ ...j, status: "failed", error: "AI_TIMEOUT", results: j.results.map((r) => r || { ok: false, error: "AI_TIMEOUT" }) }, false);
    }, Math.max(0, startedAt + giveUp - Date.now()));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, startedAt, giveUp, job]);

  const start = async (steps: Record<string, unknown>[], o: { meta?: M; parallel?: number; keepPayload?: boolean } = {}) => {
    setStarting(true); setStartedAt(Date.now());
    try {
      const jid = await startAiJob(kind, steps, { scope, ...o });
      const now = new Date().toISOString();
      setJob({ id: jid, kind, scope, status: "running", total: steps.length, meta: o.meta ?? null, results: steps.map(() => null), error: null, retry_at: null, created_at: now, updated_at: now, finished_at: null });
      setId(jid);
      return jid;
    } catch (e) {
      setStartedAt(null);
      throw e;
    } finally {
      setStarting(false);
    }
  };

  // compte à rebours affiché pendant l'attente
  const [, tick] = useState(0);
  const waiting = job?.status === "waiting";
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [waiting]);
  const waitLeft = job?.status === "waiting" && job.retry_at ? Math.max(0, Math.ceil((Date.parse(job.retry_at) - Date.now()) / 1000)) : null;
  return { job, ready, busy: starting || !!id, startedAt, done: jobDone(job), total: job?.total || 0, waitLeft, start, cancel };
}

/** Message d'attente commun (IA surchargée ou limite de demandes), avec compte à rebours */
export function waitMessage(left: number | null, tr: (fr: string, ar: string, en: string) => string) {
  if (left === null) return null;
  return left > 0
    ? tr(`Le service de génération automatique est surchargé ou sa limite gratuite est atteinte. Nouvel essai dans ${left} s.`, `خدمة التوليد التلقائي مشغولة أو تم بلوغ حدها المجاني. محاولة جديدة بعد ${left} ث.`, `The automatic generation service is busy or its free limit is reached. Trying again in ${left} s.`)
    : tr("Reprise en cours…", "جار الاستئناف…", "Resuming…");
}
