import { useEffect, useState } from "react";
import { ArrowLeftRight, CalendarClock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Timetable, type Slot } from "@/components/establishment/Timetable";
import { db, PageTitle, useT } from "./admin/adminShared";
import type { Sub } from "@/lib/timetable/substitutes";

/** Emploi du temps du professeur ou de l'élève, préparé par la direction de l'établissement */
export default function MyTimetable() {
  const { L, rtl, lang } = useT();
  const { user } = useAuth();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState("");
  const [subs, setSubs] = useState<Sub[]>([]);

  useEffect(() => {
    db.rpc("my_timetable").then(({ data, error: e }: any) => {
      if (e) setError(e.message);
      setSlots(data || []);
    });
    // facultatif : l'emploi du temps reste affiché si cette lecture échoue
    db.rpc("my_substitutions").then(({ data }: any) => setSubs(data || []));
  }, []);

  return (
    <div dir={rtl ? "rtl" : "ltr"}>
      <PageTitle title={L("Emploi du temps", "استعمال الزمن", "Timetable")} subtitle={L("Préparé par la direction de votre établissement.", "أعدته إدارة مؤسستك.", "Prepared by your school's management.")} />
      {subs.length > 0 && (
        <section className="mb-4 rounded-lg border bg-card p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><ArrowLeftRight className="h-4 w-4 text-primary" />{L("Remplacements à venir", "التعويضات القادمة", "Upcoming substitutions")}</h2>
          <ul className="space-y-1.5 text-sm">{subs.map((s) => (
            <li key={s.id}>
              <b>{new Date(`${s.day}T12:00:00`).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long" })}, <span dir="ltr">{s.start} – {s.end}</span></b>
              {" "}{[s.class, s.subject, s.grp ? L(`Groupe ${s.grp}`, `الفوج ${s.grp}`, `Group ${s.grp}`) : "", s.place].filter(Boolean).join(" · ")}
              {" : "}{s.substitute ? L(`${s.substitute} remplace ${s.absent || ""}`, `${s.substitute} يعوض ${s.absent || ""}`, `${s.substitute} replaces ${s.absent || ""}`) : L("séance annulée", "الحصة ملغاة", "lesson cancelled")}
            </li>))}</ul>
        </section>
      )}
      {!slots ? (
        <div className="h-64 animate-pulse rounded-lg bg-muted/40" />
      ) : error ? (
        <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>
      ) : slots.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          <CalendarClock className="mx-auto mb-2 h-8 w-8 opacity-50" />
          {L("L'emploi du temps n'est pas encore publié.", "لم يُنشر استعمال الزمن بعد.", "The timetable has not been published yet.")}
        </div>
      ) : (
        <Timetable slots={slots} show={user?.role === "student" ? "teacher" : "class"} />
      )}
    </div>
  );
}
