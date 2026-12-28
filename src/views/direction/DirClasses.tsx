import { useState } from "react";
import { AlertTriangle, FolderKanban, Link2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EST_LEVELS, subjectCode } from "@/lib/establishment";
import type { StudentModules } from "@/lib/classModules";
import { db, PageTitle, useT } from "@/views/admin/adminShared";
import { Empty, Field, FormDialog, Loadable, matches, Panel, selectCls, TextField, useRpc } from "./dirShared";
import { SubjectInput } from "./DirTeachers";

export interface DirRoom { id: string; subject: string | null; archived: boolean; teacher_id: string | null; teacher: string | null; teacher_status: string; courses: number; exercises: number; quizzes: number }
export interface DirClass { id: string; name: string; level: string | null; branch: string | null; capacity: number | null; archived: boolean; student_modules: StudentModules; students: number; rooms: DirRoom[] }
export interface FreeRoom { id: string; name: string; teacher_id: string; teacher: string; students: number }
export interface DirClasses { classes: DirClass[]; free_rooms: FreeRoom[] }

export function useLevelLabel() {
  const { L } = useT();
  return (code: string | null) => {
    const l = EST_LEVELS.find((x) => x.code === code);
    return l ? L(...l.label) : code || "";
  };
}

export function ClassForm({ cls, onClose, onSaved }: { cls: DirClass | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { L } = useT();
  const [f, setF] = useState({ name: cls?.name || "", level: cls?.level || "", branch: cls?.branch || "", capacity: cls?.capacity ? String(cls.capacity) : "" });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { data, error } = await db.rpc("dir_save_class", { p_id: cls?.id || null, p_name: f.name, p_level: f.level || null, p_branch: f.branch || null, p_capacity: Number(f.capacity) || null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Classe enregistrée", "تم حفظ القسم", "Class saved"));
    onSaved(data);
  };
  return (
    <FormDialog open onClose={onClose} busy={busy} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")}
      title={cls ? L("Modifier la classe", "تعديل القسم", "Edit class") : L("Nouvelle classe", "قسم جديد", "New class")}
      description={cls ? undefined : L("Vous y affecterez ensuite les professeurs et les élèves.", "ثم تسند إليه الأساتذة والتلاميذ.", "You will then assign teachers and students to it.")}>
      <TextField id="c-name" label={L("Nom de la classe", "اسم القسم", "Class name")} value={f.name} onChange={(v) => setF({ ...f, name: v })} placeholder="1BAC SE-1" maxLength={80} required />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="c-level" label={L("Niveau", "المستوى", "Level")}>
          <select id="c-level" className={selectCls} value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>
            <option value="">—</option>{EST_LEVELS.map((l) => <option key={l.code} value={l.code}>{L(...l.label)}</option>)}
          </select>
        </Field>
        <TextField id="c-branch" label={L("Filière", "الشعبة", "Stream")} value={f.branch} onChange={(v) => setF({ ...f, branch: v })} maxLength={80} />
        <TextField id="c-cap" type="number" min={1} max={500} label={L("Places", "عدد المقاعد", "Seats")} value={f.capacity} onChange={(v) => setF({ ...f, capacity: v })} />
      </div>
    </FormDialog>
  );
}

function LinkRoom({ room, classes, onClose, onDone }: { room: FreeRoom; classes: DirClass[]; onClose: () => void; onDone: () => void }) {
  const { L } = useT();
  const [cls, setCls] = useState("");
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_link_room", { p_room: room.id, p_class: cls, p_subject: subject, p_subject_code: subjectCode(subject) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Classe rattachée", "تم ربط القسم", "Class linked"));
    onDone();
  };
  return (
    <FormDialog open onClose={onClose} busy={busy} disabled={!cls || !subject.trim()} onSubmit={() => void save()} submitLabel={L("Rattacher", "ربط", "Link")}
      title={L(`Rattacher « ${room.name} »`, `ربط « ${room.name} »`, `Link “${room.name}”`)}
      description={L(`Ses ${room.students} élève(s) et ses cours rejoignent la classe choisie.`, `ينضم تلاميذه (${room.students}) ودروسه إلى القسم المختار.`, `Its ${room.students} student(s) and courses join the chosen class.`)}>
      <Field id="l-class" label={L("Classe de l'établissement", "قسم المؤسسة", "School class")}>
        <select id="l-class" className={selectCls} value={cls} onChange={(e) => setCls(e.target.value)} required>
          <option value="">{L("Choisir", "اختيار", "Choose")}</option>{classes.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <SubjectInput id="l-subject" value={subject} onChange={setSubject} required />
    </FormDialog>
  );
}

export default function DirClassesPage() {
  const { L } = useT();
  const { dirCan } = useAccess();
  const navigate = useNavigate();
  const levelLabel = useLevelLabel();
  const q = useRpc<DirClasses>("dir_classes");
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [create, setCreate] = useState(false);
  const [link, setLink] = useState<FreeRoom | null>(null);
  const canManage = dirCan("dir.classes.manage");
  const classes = q.data?.classes || [];
  const rows = classes.filter((c) => c.archived === archived && matches(search, c.name, c.branch, levelLabel(c.level), ...c.rooms.map((r) => r.teacher)));
  const order = [...EST_LEVELS.map((l) => l.code), ""];
  const groups = order.map((code) => ({ code, list: rows.filter((c) => (EST_LEVELS.some((l) => l.code === c.level) ? c.level : "") === code) })).filter((g) => g.list.length);
  const free = q.data?.free_rooms || [];

  return (
    <div>
      <PageTitle title={L("Classes", "الأقسام", "Classes")} subtitle={L("Une classe est partagée par tous ses professeurs, chacun pour sa matière.", "يتقاسم القسم جميع أساتذته، كل حسب مادته.", "A class is shared by all its teachers, one per subject.")}
        actions={canManage && <Button className="gap-1.5" onClick={() => setCreate(true)}><Plus className="h-4 w-4" />{L("Nouvelle classe", "قسم جديد", "New class")}</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-3 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="ps-9" aria-label={L("Rechercher", "بحث", "Search")} placeholder={L("Classe, filière ou professeur", "القسم أو الشعبة أو الأستاذ", "Class, stream or teacher")} />
        </div>
        <Button variant={archived ? "default" : "outline"} aria-pressed={archived} onClick={() => setArchived(!archived)}>{L("Archivées", "المؤرشفة", "Archived")} ({classes.filter((c) => c.archived).length})</Button>
      </div>
      <Loadable q={q}>
        {free.length > 0 && !archived && (
          <Panel className="mb-5" title={L("Classes créées par des professeurs", "أقسام أنشأها الأساتذة", "Classes created by teachers")} hint={L("Rattachez-les à une classe de l'établissement pour les partager entre professeurs.", "اربطها بقسم في المؤسسة لتقاسمها بين الأساتذة.", "Link them to a school class to share them between teachers.")}>
            <ul className="divide-y">
              {free.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span><b>{r.name}</b> <span className="text-muted-foreground">· {r.teacher} · {L(`${r.students} élève(s)`, `${r.students} تلميذ`, `${r.students} student(s)`)}</span></span>
                  {canManage && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setLink(r)}><Link2 className="h-4 w-4" />{L("Rattacher", "ربط", "Link")}</Button>}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {groups.length === 0 ? (
          <Empty icon={FolderKanban} action={canManage && !classes.length && <Button onClick={() => setCreate(true)}>{L("Créer la première classe", "إنشاء أول قسم", "Create the first class")}</Button>}>
            {archived ? L("Aucune classe archivée.", "لا أقسام مؤرشفة.", "No archived class.") : classes.length ? L("Aucune classe ne correspond.", "لا يوجد قسم مطابق.", "No matching class.") : L("Aucune classe pour le moment.", "لا توجد أقسام بعد.", "No classes yet.")}
          </Empty>
        ) : groups.map((g) => (
          <section key={g.code} className="mb-6">
            <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{g.code ? levelLabel(g.code) : L("Sans niveau", "بدون مستوى", "No level")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {g.list.map((c) => {
                const rooms = c.rooms.filter((r) => !r.archived);
                return (
                  <li key={c.id}>
                    <Link to={`/direction/classes/${c.id}`} className="card-hover block h-full rounded-lg border bg-card p-4">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0"><span className="block truncate font-semibold"><bdi>{c.name}</bdi></span>{c.branch && <span className="block truncate text-xs text-muted-foreground">{c.branch}</span>}</span>
                        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"><b className="text-foreground">{c.students}</b>{c.capacity ? `/${c.capacity}` : ""} {L("élèves", "تلميذ", "students")}</span>
                      </span>
                      <span className="mt-3 block space-y-1 text-xs text-muted-foreground">
                        {rooms.length === 0 && <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400"><AlertTriangle className="h-3.5 w-3.5" />{L("Aucun professeur affecté", "لا أستاذ مسند", "No teacher assigned")}</span>}
                        {rooms.slice(0, 4).map((r) => <span key={r.id} className="flex justify-between gap-2"><span className="truncate">{r.subject}</span><span className={`truncate ${r.teacher_status === "deleted" ? "font-semibold text-amber-700 dark:text-amber-400" : "text-foreground"}`}>{r.teacher_status === "deleted" ? L("À réaffecter", "يجب إسناده", "To reassign") : r.teacher}</span></span>)}
                        {rooms.length > 4 && <span className="block">+ {rooms.length - 4}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </Loadable>
      {create && <ClassForm cls={null} onClose={() => setCreate(false)} onSaved={(id) => navigate(`/direction/classes/${id}`)} />}
      {link && <LinkRoom room={link} classes={classes} onClose={() => setLink(null)} onDone={() => { setLink(null); void q.reload(); }} />}
    </div>
  );
}
