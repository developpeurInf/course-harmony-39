/** Exercices de remédiation générés par l'IA à partir des erreurs d'un quiz de l'élève */
import { useEffect, useRef, useState } from "react";
import { Lightbulb, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MathText } from "@/components/math/MathContent";
import { aiErrorMessage } from "@/lib/teacherAi";
import { useAiJob, waitMessage } from "@/lib/aiJobs";
import { useAuth } from "@/contexts/AuthContext";
import { useStudentFeatures } from "@/lib/studentFeatures";

type Tr = (fr: string, ar: string, en: string) => string;
interface Remediation {
  summary: string;
  exercises: { skill: string; statement: string; hint: string; answer: string }[];
}

export function RemediationButton({ submissionId, language, tr, size = "sm" }: { submissionId: string; language: string; tr: Tr; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Remediation | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const { user } = useAuth();
  const sf = useStudentFeatures(user?.id);

  // Préparés sur le serveur et gardés : fermer la fenêtre, changer de page ou d'appareil ne fait
  // rien perdre, et les mêmes exercices sont retrouvés en rouvrant (sans nouvel appel à l'IA).
  const job = useAiJob<{ remediation: Remediation }>("remediation", open ? `sub:${submissionId}` : "", {
    restoreDone: "always", maxAgeMs: 60 * 24 * 3600 * 1000,
    onFinish: (j, restored) => {
      const r = j.results?.[0];
      if (r?.ok && r.data?.remediation) { setData(r.data.remediation); return; }
      if (restored) { tried.current = false; return; }
      toast.error(aiErrorMessage(r?.error || j.error || "AI_ERROR", tr));
      setOpen(false);
    },
  });
  const busy = job.busy;
  const tried = useRef(false);
  useEffect(() => {
    if (!open || !job.ready || job.busy || data || tried.current) return;
    tried.current = true;
    job.start([{ submission_id: submissionId, language }]).catch((e: any) => {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
      setOpen(false);
    });
  }, [open, job.ready, job.busy, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = () => {
    tried.current = false;
    setOpen(true);
  };

  if (!sf?.remediation) return null;
  return (
    <>
      <Button size={size} variant="outline" className="gap-1.5" onClick={run}><Sparkles className="h-4 w-4 text-muted-foreground" />{tr("M'entraîner sur mes erreurs", "التدرب على أخطائي", "Practise my mistakes")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" />{tr("Exercices pour progresser", "تمارين للتقدم", "Exercises to improve")}</DialogTitle>
            <DialogDescription>{tr("Préparés automatiquement à partir de tes erreurs. Essaie d'abord seul, puis regarde l'indice et la correction.", "أعدت تلقائيا انطلاقا من أخطائك. حاول أولا وحدك ثم انظر إلى التلميح والتصحيح.", "Prepared automatically from your mistakes. Try alone first, then look at the hint and the answer.")}</DialogDescription>
          </DialogHeader>
          {busy || !data ? (
            <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" />{waitMessage(job.waitLeft, tr) || tr("Préparation des exercices…", "جارٍ إعداد التمارين…", "Preparing exercises…")}</div>
          ) : (
            <div className="space-y-3">
              <p className="rounded-lg bg-primary/5 p-3 text-sm"><MathText text={data.summary} /></p>
              {data.exercises.map((x, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <p className="text-xs font-semibold text-muted-foreground">{i + 1}. {x.skill}</p>
                  <MathText text={x.statement} className="mt-1 block text-sm" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => setShown(s => ({ ...s, [`h${i}`]: !s[`h${i}`] }))}><Lightbulb className="h-3.5 w-3.5" />{tr("Indice", "تلميح", "Hint")}</Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShown(s => ({ ...s, [`a${i}`]: !s[`a${i}`] }))}>{tr("Correction", "التصحيح", "Answer")}</Button>
                  </div>
                  {shown[`h${i}`] && <p className="mt-1 rounded bg-amber-50 p-2 text-sm dark:bg-amber-950/30"><MathText text={x.hint} /></p>}
                  {shown[`a${i}`] && <p className="mt-1 whitespace-pre-line rounded bg-emerald-50 p-2 text-sm dark:bg-emerald-950/30"><MathText text={x.answer} /></p>}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
