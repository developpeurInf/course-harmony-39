import { useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { EST_SUBJECTS } from "@/lib/establishment";
import { useT } from "@/views/admin/adminShared";

export interface Slot {
  id: string;
  class_id: string;
  class: string;
  room_id: string;
  subject: string | null;
  teacher_id: string | null;
  teacher: string | null;
  /** 1 = lundi … 7 = dimanche */
  weekday: number;
  start: string;
  end: string;
  place: string | null;
  /** 1 ou 2 = demi-groupe ; vide = classe entière */
  grp?: number | null;
}

export const DAYS: [string, string, string][] = [
  ["Lundi", "الاثنين", "Monday"], ["Mardi", "الثلاثاء", "Tuesday"], ["Mercredi", "الأربعاء", "Wednesday"],
  ["Jeudi", "الخميس", "Thursday"], ["Vendredi", "الجمعة", "Friday"], ["Samedi", "السبت", "Saturday"], ["Dimanche", "الأحد", "Sunday"],
];

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const HOUR = 56; // hauteur d'une heure, en pixels

/** Couleur stable par matière (teinte seulement : lisible en clair comme en sombre) */
const hue = (s: string) => {
  // matières courantes : teintes bien séparées ; les autres : teinte tirée du nom
  const known = EST_SUBJECTS.findIndex((x) => x.label.includes(s.trim()));
  if (known >= 0) return ((known * 4) % EST_SUBJECTS.length) * (360 / EST_SUBJECTS.length);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
};

export const subjectStyle = (name: string) => {
  const h = hue(name);
  return { backgroundColor: `hsla(${h}, 70%, 50%, 0.13)`, borderInlineStart: `3px solid hsl(${h}, 60%, 48%)` };
};

/**
 * Emploi du temps de la semaine : grille horaire sur grand écran, un jour à la fois sur téléphone.
 * `show` choisit la 2e ligne d'une séance : le professeur (classe, élève) ou la classe (professeur).
 */
export function Timetable({ slots, show, onSlot, onAdd }: {
  slots: Slot[];
  show: "teacher" | "class";
  onSlot?: (s: Slot) => void;
  onAdd?: (weekday: number, start: string) => void;
}) {
  const { L } = useT();
  const today = ((new Date().getDay() + 6) % 7) + 1;
  // du lundi au samedi ; le dimanche seulement s'il est utilisé
  const days = slots.some((s) => s.weekday === 7) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
  const [day, setDay] = useState(days.includes(today) ? today : 1);
  const from = Math.min(8, ...slots.map((s) => Math.floor(minutes(s.start) / 60)));
  const to = Math.max(18, ...slots.map((s) => Math.ceil(minutes(s.end) / 60)));
  const hours = useMemo(() => Array.from({ length: to - from }, (_, i) => from + i), [from, to]);

  // Vue générale (toutes les classes) : les séances simultanées se partagent la largeur
  const lanes = useMemo(() => {
    const out: Record<string, { at: number; of: number }> = {};
    for (const d of days) {
      const list = slots.filter((s) => s.weekday === d).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
      let group: Slot[] = [];
      let ends: number[] = [];
      const close = () => group.forEach((s) => { out[s.id].of = ends.length; });
      for (const s of list) {
        if (group.length && Math.max(...ends) <= minutes(s.start)) { close(); group = []; ends = []; }
        let lane = ends.findIndex((e) => e <= minutes(s.start));
        if (lane < 0) { lane = ends.length; ends.push(0); }
        ends[lane] = minutes(s.end);
        out[s.id] = { at: lane, of: 1 };
        group.push(s);
      }
      close();
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots]);

  const line2 = (s: Slot) => [s.grp ? L(`G${s.grp}`, `ف${s.grp}`, `G${s.grp}`) : "", show === "teacher" ? s.teacher : s.class].filter(Boolean).join(" · ");
  const color = (s: Slot) => subjectStyle(s.subject || s.class);
  const label = (s: Slot) => `${s.start} – ${s.end}, ${s.subject || ""}, ${s.class}, ${s.teacher || ""}${s.grp ? `, ${L("groupe", "الفوج", "group")} ${s.grp}` : ""}${s.place ? `, ${s.place}` : ""}`;

  return (
    <div>
      {/* Téléphone : un jour à la fois */}
      <div className="md:hidden">
        <div className="mb-3 flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label={L("Jour", "اليوم", "Day")}>
          {days.map((d) => (
            <button key={d} type="button" role="tab" aria-selected={day === d} onClick={() => setDay(d)}
              className={cn("h-9 flex-shrink-0 rounded-md px-3 text-sm font-medium", day === d ? "bg-primary text-primary-foreground" : "border bg-card text-muted-foreground")}>
              {L(...DAYS[d - 1])}
            </button>
          ))}
        </div>
        <ul className="space-y-2">
          {slots.filter((s) => s.weekday === day).sort((a, b) => a.start.localeCompare(b.start)).map((s) => (
            <li key={s.id}>
              <button type="button" disabled={!onSlot} onClick={() => onSlot?.(s)} style={color(s)} className="flex w-full items-start gap-3 rounded-md p-3 text-start">
                <span className="w-12 flex-shrink-0 text-xs font-semibold tabular-nums" dir="ltr">{s.start}<br /><span className="text-muted-foreground">{s.end}</span></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{s.subject}</span>
                  <span className="block text-xs text-muted-foreground">{line2(s)}</span>
                </span>
                {s.place && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{s.place}</span>}
              </button>
            </li>
          ))}
          {!slots.some((s) => s.weekday === day) && (
            <li className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{L("Aucune séance ce jour.", "لا توجد حصص في هذا اليوم.", "No lesson on this day.")}</li>
          )}
        </ul>
      </div>

      {/* Grand écran : la semaine */}
      <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
        <div className="grid min-w-[760px]" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
          <div className="border-b" />
          {days.map((d) => (
            <div key={d} className={cn("border-b border-s py-2 text-center text-xs font-semibold", d === today ? "text-primary" : "text-muted-foreground")}>{L(...DAYS[d - 1])}</div>
          ))}
          <div>
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR }} className="pe-2 pt-0.5 text-end text-2xs tabular-nums text-muted-foreground" dir="ltr">{String(h).padStart(2, "0")}:00</div>
            ))}
          </div>
          {days.map((d) => (
            <div key={d} className="relative border-s" style={{ height: hours.length * HOUR }}>
              {hours.map((h) => onAdd ? (
                <button key={h} type="button" onClick={() => onAdd(d, `${String(h).padStart(2, "0")}:00`)} style={{ height: HOUR }}
                  aria-label={L(`Ajouter une séance ${DAYS[d - 1][0]} à ${h} h`, `إضافة حصة يوم ${DAYS[d - 1][1]} على ${h}`, `Add a lesson on ${DAYS[d - 1][2]} at ${h}:00`)}
                  className="block w-full border-b border-border/50 hover:bg-primary/5" />
              ) : (
                <div key={h} style={{ height: HOUR }} className="border-b border-border/50" />
              ))}
              {slots.filter((s) => s.weekday === d).map((s) => {
                const lane = lanes[s.id] || { at: 0, of: 1 };
                return (
                  <button key={s.id} type="button" disabled={!onSlot} onClick={() => onSlot?.(s)} title={label(s)} aria-label={label(s)}
                    className="absolute overflow-hidden rounded-md bg-card text-start"
                    style={{
                      top: ((minutes(s.start) - from * 60) / 60) * HOUR + 1,
                      height: Math.max(20, ((minutes(s.end) - minutes(s.start)) / 60) * HOUR - 2),
                      insetInlineStart: `calc(${(lane.at / lane.of) * 100}% + 2px)`,
                      width: `calc(${100 / lane.of}% - 4px)`,
                    }}>
                    <span className="block h-full px-1.5 py-1" style={color(s)}>
                      <span className="block truncate text-xs font-semibold leading-tight">{s.subject}</span>
                      <span className="block truncate text-2xs leading-tight text-muted-foreground">{line2(s)}{s.place ? ` · ${s.place}` : ""}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
