/** Sorties : impression, Excel et fichier FET */
import { halfDays, type Config, type Placement, type SchoolClass } from "./model";

/** Séance telle qu'elle est affichée et publiée */
export interface Lesson {
  key: string; class_id: string; class: string; room_id: string; subject: string; teacher_id: string; teacher: string;
  day: number; p: number; len: number; start: string; end: string; place: string; grp: 0 | 1 | 2; lock?: boolean;
}

export function toLessons(list: Placement[], cfg: Config, classes: SchoolClass[], periods = cfg.grid.periods): Lesson[] {
  const rooms = new Map(classes.flatMap((c) => c.rooms.map((r) => [r.id, { c, r }] as const)));
  const places = new Map(cfg.places.map((p) => [p.id, p.name]));
  return list.flatMap((x) => {
    const f = rooms.get(x.room), a = periods[x.p], b = periods[x.p + x.len - 1];
    if (!f || !a || !b) return [];
    return [{ key: x.a, class_id: f.c.id, class: f.c.name, room_id: x.room, subject: f.r.subject || "", teacher_id: f.r.teacher_id || "", teacher: f.r.teacher || "",
      day: x.d, p: x.p, len: x.len, start: a.s, end: b.e, place: places.get(x.place) || "", grp: x.grp, lock: x.lock }];
  });
}

export type ViewKind = "class" | "teacher" | "place";
export interface Sheet { title: string; subtitle: string; kind: ViewKind; lessons: Lesson[] }

export function sheets(lessons: Lesson[], kind: ViewKind, unit = "h"): Sheet[] {
  const by = new Map<string, Lesson[]>();
  for (const l of lessons) {
    const k = kind === "class" ? l.class : kind === "teacher" ? l.teacher : l.place;
    if (k) by.set(k, [...(by.get(k) || []), l]);
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([title, list]) => ({
    title, kind, lessons: list,
    // une classe en demi-groupes : heures reçues par un élève (groupe 1)
    subtitle: `${list.reduce((n, l) => n + (kind === "class" && l.grp === 2 ? 0 : l.len), 0)} ${unit}`,
  }));
}

export interface PrintText { days: string[]; group: (g: number) => string; dir: "rtl" | "ltr"; school: string; logo?: string | null; heading: string; year?: string | null }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function cellLines(l: Lesson, kind: ViewKind, group: (g: number) => string): string[] {
  const g = l.grp ? ` (${group(l.grp)})` : "";
  if (kind === "class") return [l.subject + g, l.teacher, l.place];
  if (kind === "teacher") return [l.class + g, l.subject, l.place];
  return [l.class + g, l.subject, l.teacher];
}

/** Une page A4 paysage par classe, professeur ou salle : jours en lignes, heures en colonnes (présentation habituelle au Maroc) */
export function printHtml(list: Sheet[], cfg: Config, periods: { s: string; e: string }[], t: PrintText): string {
  const half = halfDays(periods);
  const pages = list.map((sh) => {
    const rows = cfg.grid.days.map((d) => {
      const day = sh.lessons.filter((l) => l.day === d);
      let cells = "";
      for (let p = 0; p < periods.length; p++) {
        const here = day.filter((l) => l.p <= p && l.p + l.len > p);
        const brk = p > 0 && half[p] !== half[p - 1] ? ' class="b"' : "";
        if (here.length === 1 && here[0].p === p && !day.some((l) => l !== here[0] && l.p < p + here[0].len && l.p + l.len > p)) {
          const l = here[0], [a, b, c] = cellLines(l, sh.kind, t.group);
          cells += `<td colspan="${l.len}"${brk}><b>${esc(a)}</b><span>${esc(b)}</span><i>${esc(c)}</i></td>`;
          p += l.len - 1;
        } else {
          cells += `<td${brk}>${here.map((l) => { const [a, b, c] = cellLines(l, sh.kind, t.group); return `<div><b>${esc(a)}</b><span>${esc(b)}</span><i>${esc(c)}</i></div>`; }).join("")}</td>`;
        }
      }
      return `<tr><th>${esc(t.days[d - 1])}</th>${cells}</tr>`;
    }).join("");
    return `<section><header>${t.logo && /^https:\/\//.test(t.logo) ? `<img src="${esc(t.logo)}" alt="">` : ""}<div><p>${esc(t.school)}${t.year ? ` · ${esc(t.year)}` : ""}</p><h1>${esc(t.heading)} : ${esc(sh.title)}</h1></div><em>${esc(sh.subtitle)}</em></header>
<table><thead><tr><th></th>${periods.map((p, i) => `<th dir="ltr"${i > 0 && half[i] !== half[i - 1] ? ' class="b"' : ""}>${esc(p.s)} - ${esc(p.e)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></section>`;
  }).join("");
  return `<!DOCTYPE html><html dir="${t.dir}"><head><meta charset="utf-8"><title>${esc(t.heading)}</title><style>
@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;margin:0;color:#111}
section{break-after:page;page-break-after:always;height:188mm;display:flex;flex-direction:column}section:last-child{break-after:auto;page-break-after:auto}
header{display:flex;align-items:center;gap:12px;margin-bottom:8px}header img{height:46px}header div{flex:1}header p{margin:0;font-size:12px;color:#444}h1{margin:2px 0 0;font-size:19px}em{font-style:normal;font-weight:600}
table{width:100%;flex:1;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #777;text-align:center;font-size:11px;padding:2px;overflow:hidden}
thead th{background:#eee;height:26px;font-size:10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}tr th:first-child{width:74px;background:#eee}.b{border-inline-start:3px solid #333}
td b,td span,td i{display:block;line-height:1.25}td i{color:#444;font-style:normal;font-size:10px}td div+div{border-top:1px dashed #999;margin-top:2px;padding-top:2px}td div b,td div span{font-size:9.5px}td div i{font-size:8.5px}
</style></head><body>${pages}</body></html>`;
}

/** Imprime dans un cadre invisible : la page de l'application n'est pas touchée */
export function printDocument(html: string) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;width:0;height:0;border:0;inset-inline-end:0;bottom:0";
  f.setAttribute("aria-hidden", "true");
  f.onload = () => {
    const w = f.contentWindow;
    if (!w) return;
    w.onafterprint = () => setTimeout(() => f.remove(), 500);
    w.focus();
    w.print();
  };
  f.srcdoc = html;
  document.body.appendChild(f);
}

export async function toExcel(groups: { kind: ViewKind; label: string; sheets: Sheet[] }[], cfg: Config, periods: { s: string; e: string }[], t: PrintText, listHead: string[]): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  const name = (s: string) => {
    const base = s.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 27) || "-";
    let n = base, i = 2;
    while (used.has(n.toLowerCase())) n = `${base} ${i++}`;
    used.add(n.toLowerCase());
    return n;
  };
  const line = { style: "thin" as const, color: { argb: "FF999999" } }, border = { top: line, bottom: line, left: line, right: line };
  // une feuille par type : les tableaux se suivent, plus simple à parcourir que 60 onglets
  for (const g of groups) {
    if (!g.sheets.length) continue;
    const ws = wb.addWorksheet(name(g.label), { views: [{ rightToLeft: t.dir === "rtl" }], pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    ws.columns = [{ width: 13 }, ...periods.map(() => ({ width: 19 }))];
    for (const sh of g.sheets) {
      const h = ws.addRow([sh.title, sh.subtitle]);
      h.font = { bold: true, size: 13 };
      const head = ws.addRow(["", ...periods.map((p) => `${p.s} - ${p.e}`)]);
      head.eachCell({ includeEmpty: true }, (c) => { c.font = { bold: true }; c.border = border; c.alignment = { horizontal: "center" }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEEEEE" } }; });
      for (const d of cfg.grid.days) {
        const row = ws.addRow([t.days[d - 1], ...periods.map((_, p) => sh.lessons.filter((l) => l.day === d && l.p <= p && l.p + l.len > p).map((l) => cellLines(l, sh.kind, t.group).filter(Boolean).join("\n")).join("\n"))]);
        row.height = 46;
        row.eachCell({ includeEmpty: true }, (c) => { c.border = border; c.alignment = { wrapText: true, horizontal: "center", vertical: "middle" }; });
        for (const l of sh.lessons) if (l.day === d && l.len > 1 && !sh.lessons.some((x) => x !== l && x.day === d && x.p < l.p + l.len && x.p + x.len > l.p)) ws.mergeCells(row.number, l.p + 2, row.number, l.p + l.len + 1);
      }
      ws.addRow([]);
    }
  }
  const lessons = [...new Map(groups.flatMap((g) => g.sheets.flatMap((s) => s.lessons)).map((l) => [l.key, l])).values()].sort((a, b) => a.class.localeCompare(b.class) || a.day - b.day || a.p - b.p);
  const ws = wb.addWorksheet(name(t.heading), { views: [{ rightToLeft: t.dir === "rtl", state: "frozen", ySplit: 1 }] });
  ws.addRow(listHead).font = { bold: true };
  for (const l of lessons) ws.addRow([l.class, l.grp ? t.group(l.grp) : "", l.subject, l.teacher, t.days[l.day - 1], l.start, l.end, l.place]);
  ws.columns.forEach((c) => { c.width = 18; });
  ws.autoFilter = { from: "A1", to: { row: 1, column: listHead.length } };
  return new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/**
 * Fichier .fet : l'établissement s'ouvre dans FET avec ses classes, demi-groupes, professeurs, salles,
 * indisponibilités, et l'emploi du temps déjà placé (créneaux verrouillés).
 */
export function toFet(cfg: Config, classes: SchoolClass[], list: Placement[], school: string, dayNames: string[]): string {
  const { grid } = cfg, days = grid.days.map((d) => dayNames[d - 1]), hours = grid.periods.map((p) => `${p.s}-${p.e}`);
  const names = (items: { id: string; name: string }[]) => {
    const used = new Set<string>(), out = new Map<string, string>();
    for (const x of items) { let n = x.name || "?", i = 2; while (used.has(n)) n = `${x.name} (${i++})`; used.add(n); out.set(x.id, n); }
    return out;
  };
  const loaded = classes.map((c) => ({ ...c, rooms: c.rooms.filter((r) => r.teacher_id && cfg.loads[r.id]) }));
  const tn = names([...new Map(loaded.flatMap((c) => c.rooms).map((r) => [r.teacher_id!, { id: r.teacher_id!, name: r.teacher || "" }])).values()]);
  const cn = names(classes), pn = names(cfg.places);
  const subjects = [...new Set(loaded.flatMap((c) => c.rooms.map((r) => r.subject || "?")))];
  const split = new Set(loaded.filter((c) => c.rooms.some((r) => cfg.loads[r.id].half.length)).map((c) => c.id));
  const set = (cid: string, g: number) => (g ? `${cn.get(cid)} G${g}` : cn.get(cid)!);
  const slots = (keys: string[]) => keys.map((k) => k.split(":").map(Number)).filter(([d, p]) => grid.days.includes(d) && p < hours.length).map(([d, p]) => ({ d: dayNames[d - 1], h: hours[p] }));
  const na = (keys: string[]) => { const s = slots(keys); return `<Number_of_Not_Available_Times>${s.length}</Number_of_Not_Available_Times>${s.map((x) => `<Not_Available_Time><Day>${esc(x.d)}</Day><Hour>${esc(x.h)}</Hour></Not_Available_Time>`).join("")}`; };
  const end = "<Active>true</Active><Comments></Comments>";

  const where = new Map(list.map((x) => [x.a, x]));
  let id = 0, acts = "", time = "", space = "";
  for (const c of loaded) for (const r of c.rooms) {
    const l = cfg.loads[r.id];
    const add = (len: number, grp: number, n: number) => {
      const i = ++id, x = where.get(`${r.id}:${grp}:${n}`);
      acts += `<Activity><Teacher>${esc(tn.get(r.teacher_id!)!)}</Teacher><Subject>${esc(r.subject || "?")}</Subject><Students>${esc(set(c.id, grp))}</Students><Duration>${len}</Duration><Total_Duration>${len}</Total_Duration><Id>${i}</Id><Activity_Group_Id>0</Activity_Group_Id>${end}</Activity>\n`;
      if (x) time += `<ConstraintActivityPreferredStartingTime><Weight_Percentage>100</Weight_Percentage><Activity_Id>${i}</Activity_Id><Preferred_Day>${esc(dayNames[x.d - 1])}</Preferred_Day><Preferred_Hour>${esc(hours[x.p])}</Preferred_Hour><Permanently_Locked>false</Permanently_Locked>${end}</ConstraintActivityPreferredStartingTime>\n`;
      if (x?.place && pn.has(x.place)) space += `<ConstraintActivityPreferredRoom><Weight_Percentage>100</Weight_Percentage><Activity_Id>${i}</Activity_Id><Room>${esc(pn.get(x.place)!)}</Room><Permanently_Locked>false</Permanently_Locked>${end}</ConstraintActivityPreferredRoom>\n`;
    };
    l.blocks.forEach((len, n) => add(len, 0, n));
    l.half.forEach((len, n) => { add(len, 1, n); add(len, 2, n); });
  }
  if (grid.closed.length) time += `<ConstraintBreakTimes><Weight_Percentage>100</Weight_Percentage>${(() => { const s = slots(grid.closed); return `<Number_of_Break_Times>${s.length}</Number_of_Break_Times>${s.map((x) => `<Break_Time><Day>${esc(x.d)}</Day><Hour>${esc(x.h)}</Hour></Break_Time>`).join("")}`; })()}${end}</ConstraintBreakTimes>\n`;
  for (const [t, name] of tn) { const off = cfg.teachers[t]?.off || []; if (off.length) time += `<ConstraintTeacherNotAvailableTimes><Weight_Percentage>100</Weight_Percentage><Teacher>${esc(name)}</Teacher>${na(off)}${end}</ConstraintTeacherNotAvailableTimes>\n`; }
  for (const c of classes) { const off = cfg.classes[c.id]?.off || []; if (off.length) time += `<ConstraintStudentsSetNotAvailableTimes><Weight_Percentage>100</Weight_Percentage><Students>${esc(cn.get(c.id)!)}</Students>${na(off)}${end}</ConstraintStudentsSetNotAvailableTimes>\n`; }
  const levels = new Map<string, SchoolClass[]>();
  for (const c of classes) { const k = c.level || "-"; levels.set(k, [...(levels.get(k) || []), c]); }
  const taken = new Set(classes.map((c) => cn.get(c.id)!));
  return `<?xml version="1.0" encoding="UTF-8"?>
<fet version="6.8.7">
<Institution_Name>${esc(school)}</Institution_Name>
<Comments></Comments>
<Days_List><Number_of_Days>${days.length}</Number_of_Days>${days.map((d) => `<Day><Name>${esc(d)}</Name></Day>`).join("")}</Days_List>
<Hours_List><Number_of_Hours>${hours.length}</Number_of_Hours>${hours.map((h) => `<Hour><Name>${esc(h)}</Name></Hour>`).join("")}</Hours_List>
<Subjects_List>${subjects.map((s) => `<Subject><Name>${esc(s)}</Name><Comments></Comments></Subject>`).join("")}</Subjects_List>
<Activity_Tags_List></Activity_Tags_List>
<Teachers_List>${[...tn.values()].map((t) => `<Teacher><Name>${esc(t)}</Name><Target_Number_of_Hours>0</Target_Number_of_Hours><Qualified_Subjects></Qualified_Subjects><Comments></Comments></Teacher>`).join("")}</Teachers_List>
<Students_List>${[...levels.entries()].map(([lvl, cs]) => { let y = lvl; while (taken.has(y)) y += " *"; return `<Year><Name>${esc(y)}</Name><Number_of_Students>0</Number_of_Students><Comments></Comments>${cs.map((c) => `<Group><Name>${esc(cn.get(c.id)!)}</Name><Number_of_Students>0</Number_of_Students><Comments></Comments>${split.has(c.id) ? [1, 2].map((g) => `<Subgroup><Name>${esc(set(c.id, g))}</Name><Number_of_Students>0</Number_of_Students><Comments></Comments></Subgroup>`).join("") : ""}</Group>`).join("")}</Year>`; }).join("")}</Students_List>
<Activities_List>
${acts}</Activities_List>
<Buildings_List></Buildings_List>
<Rooms_List>${[...pn.values()].map((p) => `<Room><Name>${esc(p)}</Name><Building></Building><Capacity>30000</Capacity><Virtual>false</Virtual><Comments></Comments></Room>`).join("")}</Rooms_List>
<Time_Constraints_List>
<ConstraintBasicCompulsoryTime><Weight_Percentage>100</Weight_Percentage>${end}</ConstraintBasicCompulsoryTime>
${time}</Time_Constraints_List>
<Space_Constraints_List>
<ConstraintBasicCompulsorySpace><Weight_Percentage>100</Weight_Percentage>${end}</ConstraintBasicCompulsorySpace>
${space}</Space_Constraints_List>
</fet>
`;
}
