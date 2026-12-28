import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Timetable, type Slot } from "@/components/establishment/Timetable";
import { db, PageTitle, useT } from "./admin/adminShared";

/** Emploi du temps du professeur ou de l'élève, préparé par la direction de l'établissement */
export default function MyTimetable() {
  const { L, rtl } = useT();
  const { user } = useAuth();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    db.rpc("my_timetable").then(({ data, error: e }: any) => {
      if (e) setError(e.message);
      setSlots(data || []);
    });
  }, []);

  return (
    <div dir={rtl ? "rtl" : "ltr"}>
      <PageTitle title={L("Emploi du temps", "استعمال الزمن", "Timetable")} subtitle={L("Préparé par la direction de votre établissement.", "أعدته إدارة مؤسستك.", "Prepared by your school's management.")} />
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
