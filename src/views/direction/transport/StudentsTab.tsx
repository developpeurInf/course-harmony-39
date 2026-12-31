import { useMemo, useState } from "react";
import { Copy, Download, Home, Link2, MapPin, MessageCircle, Plus, RefreshCw, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocationPicker } from "@/components/transport/LocationPicker";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { whatsappLink } from "@/views/admin/AdminTeacherExtras";
import { copyWithToast, db, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import type { LatLng, TStudent } from "@/lib/transport/types";
import type { TabProps } from "../DirTransport";
import { downloadCsv, Empty, Field, FormDialog, matches, selectCls, TextField } from "../dirShared";

export const linkUrl = (token: string) => `${window.location.origin}/bus#${token}`;

/** Cases à cocher avec recherche et classe */
export function StudentPicker({ students, value, onChange, max, hint }: { students: TStudent[]; value: string[]; onChange: (v: string[]) => void; max?: number; hint?: (s: TStudent) => string }) {
  const { L } = useT();
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const classes = useMemo(() => Array.from(new Set(students.map((s) => s.class).filter((c): c is string => !!c))).sort(), [students]);
  const rows = students.filter((s) => matches(q, s.name) && (!cls || s.class === cls));
  const all = rows.length > 0 && rows.every((s) => value.includes(s.id));
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Rechercher un élève", "البحث عن تلميذ", "Search a student")} aria-label={L("Rechercher un élève", "البحث عن تلميذ", "Search a student")} />
        <select className={`${selectCls} !w-40`} value={cls} onChange={(e) => setCls(e.target.value)} aria-label={L("Classe", "القسم", "Class")}><option value="">{L("Toutes les classes", "كل الأقسام", "All classes")}</option>{classes.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="flex items-center justify-between text-xs"><button type="button" className="font-medium text-primary hover:underline" onClick={() => onChange(all ? value.filter((id) => !rows.some((s) => s.id === id)) : Array.from(new Set([...value, ...rows.map((s) => s.id)])))}>{all ? L("Tout décocher", "إلغاء الكل", "Clear all") : L("Tout cocher", "تحديد الكل", "Select all")}</button>
        <span className={cn("tabular-nums", max !== undefined && value.length > max ? "font-semibold text-destructive" : "text-muted-foreground")}>{value.length}{max !== undefined ? ` / ${max} ${L("places libres", "مقعد شاغر", "free seats")}` : ""}</span></div>
      <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
        {rows.map((s) => <li key={s.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50"><input type="checkbox" className="h-4 w-4" checked={value.includes(s.id)} onChange={(e) => onChange(e.target.checked ? [...value, s.id] : value.filter((x) => x !== s.id))} /><span className="min-w-0 flex-1 truncate">{s.name}</span><span className="text-xs text-muted-foreground">{hint?.(s) || s.class}</span></label></li>)}
        {!rows.length && <li className="p-4 text-center text-sm text-muted-foreground">{L("Aucun élève.", "لا تلاميذ.", "No students.")}</li>}
      </ul>
    </div>
  );
}

function StudentDialog({ s, data, onClose, reload }: { s: TStudent; data: TabProps["data"]; onClose: () => void; reload: () => Promise<void> }) {
  const { L } = useT();
  const { ask, dialog } = useConfirm();
  const [pos, setPos] = useState<LatLng | null>(s.pending ? { lat: s.pending.lat, lng: s.pending.lng } : s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng } : null);
  const [f, setF] = useState({ rides: s.rides || "both", address: s.address || "", note: s.note || s.pending?.note || "", parent_name: s.parent_name || "", parent_phone: s.parent_phone || "" });
  const [busy, setBusy] = useState(false);
  const school = data.settings.school_lat !== null && data.settings.school_lng !== null ? { lat: data.settings.school_lat, lng: data.settings.school_lng } : null;
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_transport_save_student", { p_student: s.id, p: { ...f, ...(pos || {}) } });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Enregistré", "تم الحفظ", "Saved"));
    await reload();
    onClose();
  };
  const link = async (how: "copy" | "whatsapp" | "renew") => {
    // la fenêtre s'ouvre avant l'attente, sinon le navigateur la bloque
    const win = how === "whatsapp" ? window.open("", "_blank") : null;
    const { data: tokens, error } = await db.rpc("dir_transport_links", { p_students: [s.id], p_renew: how === "renew" });
    if (error || !tokens?.[s.id]) { win?.close(); toast.error(error?.message || L("Enregistrez d'abord l'élève", "احفظ التلميذ أولا", "Save the student first")); return; }
    const text = parentMessage(s.name, linkUrl(tokens[s.id]), L);
    const wa = how === "whatsapp" ? whatsappLink(f.parent_phone, text) : null;
    if (win && wa) { win.opener = null; win.location.href = wa; } else { win?.close(); await copyWithToast(linkUrl(tokens[s.id]), L); }
    await reload();
  };
  return (
    <FormDialog wide open onClose={onClose} busy={busy} onSubmit={() => void save()} submitLabel={s.pending ? L("Valider et enregistrer", "المصادقة والحفظ", "Approve and save") : L("Enregistrer", "حفظ", "Save")} title={s.name} description={[s.class, data.circuits.find((c) => c.id === s.circuit_id)?.name].filter(Boolean).join(" · ") || L("Transport scolaire", "النقل المدرسي", "School transport")}>
      {s.pending && <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{L("Le parent a proposé cette position. Vérifiez-la sur la carte, puis validez.", "اقترح ولي الأمر هذا الموقع. تحقق منه على الخريطة ثم صادق.", "The parent suggested this location. Check it on the map, then approve.")}</p>}
      <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
        <LocationPicker value={pos} onChange={setPos} school={school} height="h-72" />
        <div className="space-y-3">
          <Field id="s-r" label={L("Passages", "الرحلات", "Trips")}><select id="s-r" className={selectCls} value={f.rides} onChange={(e) => setF({ ...f, rides: e.target.value as "both" })}>
            <option value="both">{L("Aller et retour", "ذهاب وإياب", "Both ways")}</option><option value="to">{L("Aller seulement", "الذهاب فقط", "To school only")}</option><option value="from">{L("Retour seulement", "الإياب فقط", "Back home only")}</option></select></Field>
          <TextField id="s-pn" label={L("Nom du parent", "اسم ولي الأمر", "Parent's name")} value={f.parent_name} onChange={(v) => setF({ ...f, parent_name: v })} />
          <TextField id="s-pp" type="tel" dir="ltr" label={L("Téléphone du parent", "هاتف ولي الأمر", "Parent's phone")} value={f.parent_phone} onChange={(v) => setF({ ...f, parent_phone: v })} />
          <TextField id="s-a" label={L("Adresse", "العنوان", "Address")} value={f.address} onChange={(v) => setF({ ...f, address: v })} />
          <TextField id="s-no" label={L("Repère pour le chauffeur", "علامة للسائق", "Landmark for the driver")} placeholder={L("Porte verte, à côté de la pharmacie", "باب أخضر بجانب الصيدلية", "Green door, next to the pharmacy")} value={f.note} onChange={(v) => setF({ ...f, note: v })} />
        </div>
      </div>
      {s.on && <div className="rounded-md border p-3"><p className="mb-2 text-sm font-medium">{L("Lien de suivi du parent", "رابط تتبع ولي الأمر", "Parent tracking link")} <span className="text-xs font-normal text-muted-foreground">{s.link_views ? L(`ouvert ${s.link_views} fois`, `فتح ${s.link_views} مرة`, `opened ${s.link_views} times`) : L("jamais ouvert", "لم يفتح بعد", "never opened")}</span></p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => void link("copy")}><Copy className="h-3.5 w-3.5" />{L("Copier", "نسخ", "Copy")}</Button>
          {f.parent_phone && <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => void link("whatsapp")}><MessageCircle className="h-3.5 w-3.5" />WhatsApp</Button>}
          <Button type="button" size="sm" variant="ghost" className="gap-1.5" onClick={() => ask({ title: L("Créer un nouveau lien ?", "إنشاء رابط جديد؟", "Create a new link?"), description: L("L'ancien lien ne marchera plus.", "لن يعمل الرابط القديم.", "The old link will stop working."), confirmLabel: L("Créer", "إنشاء", "Create"), onConfirm: () => link("renew") })}><RefreshCw className="h-3.5 w-3.5" />{L("Nouveau lien", "رابط جديد", "New link")}</Button>
        </div></div>}
      {dialog}
    </FormDialog>
  );
}

const parentMessage = (name: string, url: string, L: (fr: string, ar: string, en: string) => string) =>
  L(`Bonjour, suivez le transport scolaire de ${name} en direct : ${url}\nCe lien est personnel, ne le partagez pas.`, `السلام عليكم، تتبعوا النقل المدرسي لـ ${name} مباشرة: ${url}\nهذا الرابط شخصي، لا تشاركوه.`, `Hello, follow ${name}'s school transport live: ${url}\nThis link is personal, do not share it.`);

export function StudentsTab({ data, manage, reload }: TabProps) {
  const { L } = useT();
  const { ask, dialog } = useConfirm();
  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [open, setOpen] = useState<TStudent | null>(null);
  const [adding, setAdding] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const on = data.students.filter((s) => s.on), off = data.students.filter((s) => !s.on);
  const rows = on.filter((s) => matches(q, s.name, s.class, s.address, s.parent_name) && (!state || (state === "pending" && s.pending) || (state === "nowhere" && s.lat === null) || (state === "nocircuit" && !s.circuit_id) || (state === "unopened" && !s.link_views) || (state === "absent" && s.absent.length > 0)))
    .sort((a, b) => Number(!!b.pending) - Number(!!a.pending));
  const run = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    const { error } = await db.rpc(fn, args);
    setBusy(false);
    if (error) toast.error(error.message); else await reload();
    return !error;
  };
  const exportLinks = async () => {
    const list = picked.length ? on.filter((s) => picked.includes(s.id)) : rows;
    const { data: tokens, error } = await db.rpc("dir_transport_links", { p_students: list.map((s) => s.id) });
    if (error) { toast.error(error.message); return; }
    downloadCsv(L("liens-transport", "روابط-النقل", "transport-links"), [L("Élève", "التلميذ", "Student"), L("Classe", "القسم", "Class"), L("Parent", "ولي الأمر", "Parent"), L("Téléphone", "الهاتف", "Phone"), L("Lien de suivi", "رابط التتبع", "Tracking link")], list.map((s) => [s.name, s.class, s.parent_name, s.parent_phone, tokens[s.id] ? linkUrl(tokens[s.id]) : ""]));
  };
  const add = manage && <Button className="gap-1.5" onClick={() => setAdding([])}><Plus className="h-4 w-4" />{L("Inscrire des élèves", "تسجيل تلاميذ", "Register students")}</Button>;
  return (
    <div>
      {on.length === 0 ? <Empty icon={Users} action={add}>{L("Choisissez les élèves qui prennent le transport.", "اختر التلاميذ المستفيدين من النقل.", "Choose the students who take the transport.")}</Empty> : <>
        <div className="mb-3 flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1"><Search className="pointer-events-none absolute top-3 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" /><Input value={q} onChange={(e) => setQ(e.target.value)} className="ps-9" aria-label={L("Rechercher", "بحث", "Search")} placeholder={L("Nom, classe, parent ou adresse", "الاسم أو القسم أو الولي أو العنوان", "Name, class, parent or address")} /></div>
          <select value={state} onChange={(e) => setState(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Filtre", "تصفية", "Filter")}>
            <option value="">{L("Tous", "الكل", "All")} ({on.length})</option><option value="pending">{L("Position à valider", "موقع للمصادقة", "Location to approve")}</option><option value="nowhere">{L("Maison non placée", "منزل غير محدد", "Home not placed")}</option><option value="nocircuit">{L("Sans circuit", "بدون مسار", "Without a route")}</option><option value="absent">{L("Absents aujourd'hui", "الغائبون اليوم", "Absent today")}</option><option value="unopened">{L("Lien jamais ouvert", "رابط لم يفتح", "Link never opened")}</option>
          </select>
          {manage && <Button variant="outline" className="gap-1.5" onClick={() => void exportLinks()}><Download className="h-4 w-4" />{L("Liens des parents", "روابط الآباء", "Parent links")}</Button>}
          {add}
        </div>
        {picked.length > 0 && manage && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-accent/50 px-3 py-2 text-sm"><span className="font-medium">{L(`${picked.length} sélectionné(s)`, `${picked.length} محدد`, `${picked.length} selected`)}</span>
          <select className={`${selectCls} !h-9 !w-auto`} disabled={busy} value="" aria-label={L("Mettre dans un circuit", "وضع في مسار", "Put on a route")} onChange={async (e) => { const v = e.target.value; if (v && await run("dir_transport_assign", { p_students: picked, p_circuit: v === "none" ? null : v })) setPicked([]); }}><option value="">{L("Mettre dans un circuit…", "وضع في مسار…", "Put on a route…")}</option>{data.circuits.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="none">{L("Sans circuit", "بدون مسار", "No route")}</option></select>
          <Button size="sm" variant="ghost" className="gap-1.5 text-destructive" onClick={() => ask({ title: L("Retirer du transport ?", "إزالة من النقل؟", "Remove from transport?"), description: L("Leur adresse et le lien de leurs parents sont effacés. Leur compte d'élève ne change pas.", "يحذف عنوانهم ورابط آبائهم. لا يتغير حساب التلميذ.", "Their address and parent link are erased. Their student account does not change."), destructive: true, confirmLabel: L("Retirer", "إزالة", "Remove"), onConfirm: async () => { const ok = await run("dir_transport_remove_students", { p_students: picked }); if (ok) setPicked([]); return ok; } })}><Trash2 className="h-3.5 w-3.5" />{L("Retirer", "إزالة", "Remove")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])}>{L("Annuler", "إلغاء", "Clear")}</Button></div>}
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((s) => { const c = data.circuits.find((x) => x.id === s.circuit_id); return (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              {manage && <input type="checkbox" className="h-4 w-4 shrink-0" aria-label={s.name} checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />}
              <button type="button" disabled={!manage} onClick={() => setOpen(s)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-0.5 text-start">
                <span className="min-w-[10rem] flex-1"><b className="font-medium">{s.name}</b><span className="block text-xs text-muted-foreground">{[s.class, s.parent_name, s.parent_phone].filter(Boolean).join(" · ") || "—"}</span></span>
                <span className="flex min-w-[9rem] items-center gap-1.5 text-xs">{c ? <><span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />{c.name}</> : <span className="text-amber-700 dark:text-amber-400">{L("Sans circuit", "بدون مسار", "No route")}</span>}</span>
                <span className="flex min-w-[9rem] items-center gap-1.5 text-xs">{s.pending ? <b className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400"><MapPin className="h-3.5 w-3.5" />{L("Position à valider", "موقع للمصادقة", "Location to approve")}</b> : s.lat !== null ? <span className="flex items-center gap-1.5 text-muted-foreground"><Home className="h-3.5 w-3.5" />{L("Maison placée", "المنزل محدد", "Home placed")}</span> : <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400"><MapPin className="h-3.5 w-3.5" />{L("À placer", "يجب تحديده", "To place")}</span>}
                  {s.link_views ? <Link2 className="h-3.5 w-3.5 text-emerald-600" aria-label={L("Lien ouvert", "الرابط مفتوح", "Link opened")} /> : null}{s.absent.length > 0 && <span className="rounded-full bg-muted px-1.5 py-0.5 font-medium">{L("Absent", "غائب", "Absent")}</span>}</span>
              </button>
            </li>); })}
          {!rows.length && <li className="p-8 text-center text-sm text-muted-foreground">{L("Aucun élève ne correspond.", "لا يوجد تلميذ مطابق.", "No matching student.")}</li>}
        </ul></>}
      <FormDialog open={!!adding} onClose={() => setAdding(null)} busy={busy} disabled={!adding?.length} onSubmit={async () => { if (await run("dir_transport_assign", { p_students: adding, p_circuit: null })) setAdding(null); }} submitLabel={L(`Inscrire ${adding?.length || 0} élève(s)`, `تسجيل ${adding?.length || 0} تلميذ`, `Register ${adding?.length || 0} student(s)`)} title={L("Inscrire au transport", "التسجيل في النقل", "Register for transport")}>
        {adding && (off.length ? <StudentPicker students={off} value={adding} onChange={setAdding} /> : <p className="text-sm text-muted-foreground">{L("Tous les élèves de l'établissement sont déjà inscrits, ou il n'y en a pas encore. Ajoutez-les d'abord dans « Élèves ».", "كل تلاميذ المؤسسة مسجلون، أو لا يوجد تلاميذ بعد. أضفهم أولا في «التلاميذ».", "All students are already registered, or there are none yet. Add them first under \"Students\".")}</p>)}
      </FormDialog>
      {open && <StudentDialog key={open.id} s={open} data={data} onClose={() => setOpen(null)} reload={reload} />}
      {dialog}
    </div>
  );
}
