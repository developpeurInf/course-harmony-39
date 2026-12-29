import { useAccess } from "@/contexts/AccessContext";
import { toast } from "sonner";
import { downloadBlob } from "@/lib/download";
import { DAYS, type Slot } from "@/components/establishment/Timetable";
import { useT } from "@/views/admin/adminShared";
import { toMin, toTime, type Config, type Period } from "@/lib/timetable/model";
import { printDocument, printHtml, sheets, toExcel, type Lesson, type ViewKind } from "@/lib/timetable/output";

interface Args { lessons: Lesson[]; cfg: Pick<Config, "grid">; periods: Period[] }

/** Impression et Excel, avec le nom et le logo de l'établissement */
export function useOutput() {
  const { L, rtl } = useT();
  const { access } = useAccess();
  const school = access?.establishment?.name || "";
  const group = (g: number) => L(`Groupe ${g}`, `الفوج ${g}`, `Group ${g}`);
  const unit = L("h par semaine", "س في الأسبوع", "h per week");
  const text = () => ({ days: DAYS.map((d) => L(...d)), group, dir: (rtl ? "rtl" : "ltr") as "rtl" | "ltr", school, logo: access?.establishment?.logo_url, heading: L("Emploi du temps", "استعمال الزمن", "Timetable") });
  return {
    school, group,
    print: ({ lessons, cfg, periods, kind, only }: Args & { kind: ViewKind; only?: string }) => {
      const list = sheets(lessons, kind, unit).filter((s) => !only || s.title === only);
      if (!list.length) { toast.error(L("Rien à imprimer.", "لا شيء للطباعة.", "Nothing to print.")); return; }
      printDocument(printHtml(list, cfg as Config, periods, text()));
    },
    excel: async ({ lessons, cfg, periods }: Args) => {
      try {
        const blob = await toExcel([
          { kind: "class", label: L("Classes", "الأقسام", "Classes"), sheets: sheets(lessons, "class", unit) },
          { kind: "teacher", label: L("Professeurs", "الأساتذة", "Teachers"), sheets: sheets(lessons, "teacher", unit) },
          { kind: "place", label: L("Salles", "القاعات", "Rooms"), sheets: sheets(lessons, "place", unit) },
        ], cfg as Config, periods, text(), [L("Classe", "القسم", "Class"), L("Groupe", "الفوج", "Group"), L("Matière", "المادة", "Subject"), L("Professeur", "الأستاذ", "Teacher"), L("Jour", "اليوم", "Day"), L("Début", "البداية", "Start"), L("Fin", "النهاية", "End"), L("Salle", "القاعة", "Room")]);
        await downloadBlob(blob, `${L("emploi-du-temps", "استعمال-الزمن", "timetable")}.xlsx`);
      } catch (e) { toast.error((e as Error).message); }
    },
  };
}

/** Emploi publié → séances imprimables. Sans réglages (ou séances saisies à la main), la grille est déduite des heures. */
export function publishedLessons(slots: Slot[], cfg: Config | null): Args {
  const grids = cfg ? [cfg.grid.periods, cfg.grid.alt] : [];
  let periods = grids.find((g) => g.length && slots.every((s) => g.some((p) => p.s === s.start) && g.some((p) => p.e === s.end)));
  if (!periods) {
    const cuts = [...new Set(slots.flatMap((s) => [toMin(s.start), toMin(s.end)]))].sort((a, b) => a - b);
    periods = cuts.slice(0, -1).map((c, i) => ({ s: toTime(c), e: toTime(cuts[i + 1]) })).filter((p) => slots.some((s) => s.start < p.e && s.end > p.s));
  }
  const ps = periods;
  const days = [...new Set([...(cfg?.grid.days || [1, 2, 3, 4, 5, 6]), ...slots.map((s) => s.weekday)])].sort();
  return {
    periods: ps, cfg: { grid: { days, periods: ps, alt: [], closed: [] } },
    lessons: slots.map((s) => {
      const p = ps.findIndex((x) => x.s === s.start), q = ps.findIndex((x) => x.e === s.end);
      return { key: s.id, class_id: s.class_id, class: s.class, room_id: s.room_id, subject: s.subject || "", teacher_id: s.teacher_id || "", teacher: s.teacher || "", day: s.weekday, p, len: q - p + 1, start: s.start, end: s.end, place: s.place || "", grp: (s.grp || 0) as 0 | 1 | 2 };
    }).filter((l) => l.p >= 0 && l.len > 0),
  };
}
