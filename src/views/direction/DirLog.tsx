import { useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { db, PageTitle, useT } from "@/views/admin/adminShared";
import { Empty, Loadable } from "./dirShared";

interface Entry { id: number; action: string; target: string | null; details: Record<string, any> | null; at: string; by: string | null }

const ACTIONS: Record<string, [string, string, string]> = {
  "settings.update": ["a modifié les réglages", "عدّل الإعدادات", "changed the settings"],
  "teacher.create": ["a créé le professeur", "أنشأ حساب الأستاذ", "created the teacher"],
  "teacher.update": ["a modifié le professeur", "عدّل الأستاذ", "edited the teacher"],
  "teacher.password": ["a changé le mot de passe du professeur", "غيّر كلمة مرور الأستاذ", "reset the password of the teacher"],
  "teacher.remove": ["a retiré le professeur", "حذف الأستاذ", "removed the teacher"],
  "teacher.permissions": ["a réglé les habilitations de", "ضبط صلاحيات", "set the permissions of"],
  "teacher.attach": ["a rattaché le professeur", "ألحق الأستاذ", "attached the teacher"],
  "teacher.detach": ["a détaché le professeur", "فصل الأستاذ", "detached the teacher"],
  "team.create": ["a créé le membre de la direction", "أنشأ عضو الإدارة", "created the management member"],
  "team.update": ["a modifié le membre de la direction", "عدّل عضو الإدارة", "edited the management member"],
  "team.password": ["a changé le mot de passe de", "غيّر كلمة مرور", "reset the password of"],
  "team.remove": ["a retiré de la direction", "حذف من الإدارة", "removed from management"],
  "team.permissions": ["a réglé les droits de", "ضبط صلاحيات", "set the rights of"],
  "member.suspend": ["a suspendu", "أوقف", "suspended"],
  "member.reactivate": ["a réactivé", "أعاد تفعيل", "reactivated"],
  "class.create": ["a créé la classe", "أنشأ القسم", "created the class"],
  "class.update": ["a modifié la classe", "عدّل القسم", "edited the class"],
  "class.delete": ["a supprimé la classe", "حذف القسم", "deleted the class"],
  "class.archive": ["a archivé la classe", "أرشف القسم", "archived the class"],
  "class.restore": ["a restauré la classe", "استعاد القسم", "restored the class"],
  "class.assign": ["a affecté un professeur à", "أسند أستاذا إلى", "assigned a teacher to"],
  "class.unassign": ["a retiré l'affectation", "أزال الإسناد", "removed the assignment"],
  "class.reassign": ["a changé le professeur de", "غيّر أستاذ", "changed the teacher of"],
  "class.link": ["a rattaché une classe à", "ربط قسما بـ", "linked a class to"],
  "student.create": ["a inscrit", "سجّل", "enrolled"],
  "student.update": ["a renommé l'élève", "غيّر اسم التلميذ", "renamed the student"],
  "student.move": ["a déplacé des élèves vers", "نقل تلاميذ إلى", "moved students to"],
  "student.password": ["a changé le mot de passe de", "غيّر كلمة مرور", "reset the password of"],
  "student.delete": ["a supprimé", "حذف", "deleted"],
  "students.modules": ["a réglé les modules des élèves", "ضبط وحدات التلاميذ", "set the students' modules"],
  "announce.send": ["a envoyé l'annonce", "أرسل الإعلان", "sent the announcement"],
  "timetable.publish": ["a publié un nouvel emploi du temps", "نشر استعمال زمن جديدا", "published a new timetable"],
  "escort.create": ["a créé l'accompagnateur", "أنشأ حساب المرافق", "created the escort"],
  "escort.update": ["a modifié l'accompagnateur", "عدّل المرافق", "edited the escort"],
  "escort.password": ["a changé le mot de passe de l'accompagnateur", "غيّر كلمة مرور المرافق", "reset the password of the escort"],
  "escort.remove": ["a retiré l'accompagnateur", "حذف المرافق", "removed the escort"],
  "driver.create": ["a créé le chauffeur", "أنشأ حساب السائق", "created the driver"],
  "driver.update": ["a modifié le chauffeur", "عدّل السائق", "edited the driver"],
  "driver.password": ["a changé le mot de passe du chauffeur", "غيّر كلمة مرور السائق", "reset the password of the driver"],
  "driver.remove": ["a retiré le chauffeur", "حذف السائق", "removed the driver"],
  "transport.settings": ["a modifié les réglages du transport", "عدّل إعدادات النقل", "changed the transport settings"],
  "transport.vehicle.create": ["a ajouté le véhicule", "أضاف المركبة", "added the vehicle"],
  "transport.vehicle.update": ["a modifié le véhicule", "عدّل المركبة", "edited the vehicle"],
  "transport.vehicle.delete": ["a retiré le véhicule", "حذف المركبة", "removed the vehicle"],
  "transport.device": ["a changé la clé GPS du véhicule", "غيّر مفتاح GPS للمركبة", "changed the GPS key of the vehicle"],
  "transport.circuit.create": ["a créé le circuit", "أنشأ المسار", "created the route"],
  "transport.circuit.update": ["a modifié le circuit", "عدّل المسار", "edited the route"],
  "transport.circuit.delete": ["a supprimé le circuit", "حذف المسار", "deleted the route"],
  "transport.assign": ["a placé des élèves au transport", "وزع تلاميذ على النقل", "placed students on transport"],
  "transport.remove": ["a retiré des élèves du transport", "أزال تلاميذ من النقل", "removed students from transport"],
  "transport.override": ["a changé le remplacement du jour du circuit", "غيّر تعويض اليوم للمسار", "changed today's replacement for the route"],
  "transport.trip.end": ["a terminé le trajet", "أنهى الرحلة", "ended the trip"],
  "transport.trip.reset": ["a effacé un trajet du jour du circuit", "مسح رحلة اليوم للمسار", "erased today's trip of the route"],
  "admin.create": ["a créé l'établissement", "أنشأ المؤسسة", "created the school"],
  "admin.update": ["a modifié l'abonnement ou les limites", "عدّل الاشتراك أو الحدود", "changed the subscription or limits"],
};

export default function DirLog() {
  const { L, lang } = useT();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const load = async (before?: number) => {
    const { data, error: e } = await db.rpc("dir_log", { p_before: before ?? null });
    if (e) { setError(e.message); if (before) toast.error(e.message); return; }
    setError(null);
    setRows((r) => (before ? [...(r || []), ...data] : data));
    setMore(data.length === 60);
  };
  useEffect(() => { void load(); }, []);
  const extra = (r: Entry) => {
    const d = r.details || {};
    if (d.from || d.to) return `${d.from || "?"} → ${d.to || "?"}`;
    const n = d.created ?? d.count ?? d.recipients;
    return [d.teacher, d.subject, d.reason, typeof n === "number" ? L(`${n} personne(s)`, `${n} شخص`, `${n} person(s)`) : ""].filter(Boolean).join(" · ");
  };
  return (
    <div>
      <PageTitle title={L("Journal", "السجل", "Activity log")} subtitle={L("Qui a fait quoi dans l'établissement.", "من قام بماذا في المؤسسة.", "Who did what in the school.")} />
      <Loadable q={{ data: rows, error, reload: () => void load() }}>
        {rows?.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1"><b>{r.by || L("Système", "النظام", "System")}</b> {ACTIONS[r.action] ? L(...ACTIONS[r.action]) : r.action} {r.target && <b>{r.target}</b>}{extra(r) && <span className="block text-xs text-muted-foreground">{extra(r)}</span>}</span>
                <time className="text-xs text-muted-foreground" dateTime={r.at}>{new Date(r.at).toLocaleString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short" })}</time>
              </li>
            ))}
          </ul>
        ) : <Empty icon={ScrollText}>{L("Aucune action enregistrée.", "لا عمليات مسجلة.", "Nothing recorded yet.")}</Empty>}
        {more && <div className="mt-3 text-center"><Button variant="outline" onClick={() => void load(rows![rows!.length - 1].id)}>{L("Plus ancien", "الأقدم", "Older")}</Button></div>}
      </Loadable>
    </div>
  );
}
