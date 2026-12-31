import { BellOff, BellRing, Clock, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { dayMonth, mins } from "@/lib/transport/format";
import { whatsappLink } from "@/lib/whatsapp";
import type { TabProps } from "../DirTransport";
import { Empty, Loadable, Panel, useRpc } from "../dirShared";

interface Row { id: string; late: number; trips: number; absent: number; avg_s: number | null; last_at: string | null; notified: boolean }

/** Ponctualité sur 30 jours : qui fait attendre le véhicule, et quels parents reçoivent les notifications */
export function LateTab({ data, go }: TabProps) {
  const { L } = useT();
  const q = useRpc<Row[]>("dir_transport_late");
  const rows = (q.data || []).flatMap((r) => { const s = data.students.find((x) => x.id === r.id); return s ? [{ ...r, s }] : []; });
  const late = rows.filter((r) => r.late || r.absent).sort((a, b) => b.late - a.late || b.absent - a.absent);
  const silent = rows.filter((r) => !r.notified);
  const text = (r: (typeof late)[number]) => L(
    `Bonjour, ${r.s.name} a été en retard ${r.late} fois au transport scolaire ces 30 derniers jours. Merci d'être prêt quelques minutes avant l'heure : les autres élèves attendent aussi.`,
    `السلام عليكم، تأخر ${r.s.name} عن النقل المدرسي ${r.late} مرات خلال 30 يوما الأخيرة. المرجو الاستعداد قبل الموعد ببضع دقائق: باقي التلاميذ ينتظرون أيضا.`,
    `Hello, ${r.s.name} has been late for school transport ${r.late} times in the last 30 days. Please be ready a few minutes early: other students are waiting too.`);
  return (
    <Loadable q={q} className="h-64">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {late.length === 0 ? <Empty icon={Clock}>{L("Aucun retard ces 30 derniers jours.", "لا تأخر خلال 30 يوما الأخيرة.", "No lateness in the last 30 days.")}</Empty> : (
          <Panel className="self-start" title={L("Retards et absences non prévenues, 30 jours", "التأخرات والغيابات دون إشعار، 30 يوما", "Lateness and unannounced absences, 30 days")}>
            <ul className="-my-3 divide-y">{late.map((r) => { const wa = r.late > 0 ? whatsappLink(r.s.parent_phone, text(r)) : null; return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                <div className="min-w-[10rem] flex-1"><p className="font-medium">{r.s.name}</p><p className="text-xs text-muted-foreground">{[r.s.class, data.circuits.find((c) => c.id === r.s.circuit_id)?.name].filter(Boolean).join(" · ")}</p></div>
                <p className={cn("tabular-nums", r.late >= data.settings.late_alert && "font-semibold text-red-700 dark:text-red-400")}>{L(`${r.late} ${r.late > 1 ? "retards" : "retard"} sur ${r.trips} ${r.trips > 1 ? "trajets" : "trajet"}`, `${r.late} تأخر من ${r.trips} رحلات`, `late ${r.late} of ${r.trips} trips`)}{r.avg_s !== null && <span className="block text-xs font-normal text-muted-foreground">{L("attente moyenne", "متوسط الانتظار", "average wait")} {mins(r.avg_s)} min · {L("dernier le", "الأخير", "last on")} {dayMonth(r.last_at!)}</span>}</p>
                {r.absent > 0 && <p className="text-xs text-muted-foreground">{L(`${r.absent} ${r.absent > 1 ? "absences non prévenues" : "absence non prévenue"}`, `غياب دون إشعار: ${r.absent}`, `${r.absent} unannounced`)}</p>}
                {wa && <Button asChild size="sm" variant="outline" className="gap-1.5"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5 text-emerald-600" />{L("Rappeler au parent", "تذكير ولي الأمر", "Remind the parent")}</a></Button>}
              </li>); })}</ul>
          </Panel>)}
        <Panel className="self-start" title={L("Notifications des parents", "إشعارات الآباء", "Parents' notifications")}>
          <p className="flex items-center gap-2 text-sm"><BellRing className="h-4 w-4 text-emerald-600" /><b className="tabular-nums">{rows.length - silent.length} / {rows.length}</b> {L("élèves dont un parent est abonné", "تلاميذ لديهم ولي أمر مشترك", "students with a subscribed parent")}</p>
          {silent.length > 0 && <div className="mt-3 border-t pt-3 text-sm"><p className="flex items-center gap-2 font-medium"><BellOff className="h-4 w-4 text-muted-foreground" />{L("Pas encore abonnés", "غير مشتركين بعد", "Not subscribed yet")}</p><p className="mt-1 text-muted-foreground">{silent.slice(0, 12).map((r) => r.s.name).join(", ")}{silent.length > 12 && ` +${silent.length - 12}`}</p>
            <p className="mt-2 text-xs text-muted-foreground">{L("Envoyez-leur leur lien de suivi : ils touchent « Activer les notifications ».", "أرسلوا لهم رابط التتبع: يلمسون «تفعيل الإشعارات».", "Send them their tracking link: they tap \"Turn on notifications\".")}</p><Button size="sm" variant="outline" className="mt-2" onClick={() => go("students")}>{L("Envoyer les liens", "إرسال الروابط", "Send the links")}</Button></div>}
        </Panel>
      </div>
    </Loadable>
  );
}
