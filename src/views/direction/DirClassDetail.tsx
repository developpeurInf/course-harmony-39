import { useState } from "react";
import { Archive, ArrowLeft, ArrowRightLeft, FolderKanban, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Timetable, type Slot } from "@/components/establishment/Timetable";
import { ModulesPicker } from "@/components/establishment/Pickers";
import { subjectCode } from "@/lib/establishment";
import type { StudentModules } from "@/lib/classModules";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, PageTitle, useT } from "@/views/admin/adminShared";
import { Empty, Field, FormDialog, Loadable, Panel, selectCls, useRpc } from "./dirShared";
import { ClassForm, type DirClasses, type DirRoom, useLevelLabel } from "./DirClasses";
import { type DirTeacher, SubjectInput } from "./DirTeachers";
import { StudentsTable } from "./DirStudents";

/** Affecter un professeur (room absent) ou remplacer celui d'une affectation */
function AssignDialog({ classId, room, onClose, onDone }: { classId: string; room: DirRoom | null; onClose: () => void; onDone: () => void }) {
  const { L } = useT();
  const teachers = useRpc<DirTeacher[]>("dir_teachers");
  const [teacher, setTeacher] = useState("");
  const [subject, setSubject] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = (teachers.data || []).filter((t) => t.status !== "deleted" && t.id !== room?.teacher_id);
  const save = async () => {
    setBusy(true);
    const { error } = room
      ? await db.rpc("dir_reassign_room", { p_room: room.id, p_teacher: teacher })
      : await db.rpc("dir_assign_teacher", { p_class: classId, p_teacher: teacher, p_subject: subject, p_subject_code: subjectCode(subject) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Affectation enregistrée", "تم حفظ الإسناد", "Assignment saved"));
    onDone();
  };
  return (
    <FormDialog open onClose={onClose} busy={busy} disabled={!teacher || (!room && !subject.trim())} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")}
      title={room ? L(`Remplacer ${room.teacher || ""}`, `تعويض ${room.teacher || ""}`, `Replace ${room.teacher || ""}`) : L("Affecter un professeur", "إسناد أستاذ", "Assign a teacher")}
      description={room ? L("Les cours, exercices et quiz de cette matière passent au nouveau professeur.", "تنتقل دروس وتمارين واختبارات هذه المادة إلى الأستاذ الجديد.", "The courses, exercises and quizzes of this subject move to the new teacher.") : undefined}>
      <Loadable q={teachers} className="h-24">
        {list.length === 0 ? <p className="text-sm text-muted-foreground">{L("Créez d'abord un professeur.", "أنشئ أستاذا أولا.", "Create a teacher first.")} <Link className="font-semibold text-primary" to="/direction/teachers">{L("Professeurs", "الأساتذة", "Teachers")}</Link></p> : (
          <div className="space-y-4">
            <Field id="a-teacher" label={L("Professeur", "الأستاذ", "Teacher")}>
              <select id="a-teacher" className={selectCls} value={teacher} required onChange={(e) => { setTeacher(e.target.value); if (!touched) setSubject(list.find((t) => t.id === e.target.value)?.subject || ""); }}>
                <option value="">{L("Choisir", "اختيار", "Choose")}</option>{list.map((t) => <option key={t.id} value={t.id}>{t.name}{t.subject ? ` (${t.subject})` : ""}</option>)}
              </select>
            </Field>
            {!room && <SubjectInput id="a-subject" value={subject} onChange={(v) => { setTouched(true); setSubject(v); }} required />}
          </div>
        )}
      </Loadable>
    </FormDialog>
  );
}

function ClassModules({ classId, value, onSaved }: { classId: string; value: StudentModules; onSaved: () => void }) {
  const { L } = useT();
  const est = useRpc<any>("dir_establishment");
  const [draft, setDraft] = useState<StudentModules | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_set_modules", { p_class: classId, p_modules: draft });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Modules enregistrés", "تم حفظ الوحدات", "Modules saved"));
    setDraft(null);
    onSaved();
  };
  return (
    <Panel title={L("Modules ouverts aux élèves", "الوحدات المفتوحة للتلاميذ", "Modules open to students")} hint={L("Un module fermé ici ne peut pas être rouvert par les professeurs.", "الوحدة المغلقة هنا لا يمكن للأساتذة إعادة فتحها.", "A module closed here cannot be reopened by the teachers.")}
      actions={<Button size="sm" disabled={!draft || busy} onClick={() => void save()}>{L("Enregistrer", "حفظ", "Save")}</Button>}>
      <Loadable q={est}><ModulesPicker value={draft ?? value} onChange={setDraft} inherited={est.data?.student_modules} disabled={busy} /></Loadable>
    </Panel>
  );
}

export default function DirClassDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const { L, rtl } = useT();
  const { dirCan } = useAccess();
  const navigate = useNavigate();
  const levelLabel = useLevelLabel();
  const q = useRpc<DirClasses>("dir_classes");
  const timetable = useRpc<{ slots: Slot[] }>("dir_timetable");
  const { ask, dialog } = useConfirm();
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState<{ room: DirRoom | null } | null>(null);
  const c = q.data?.classes.find((x) => x.id === id);
  const manage = dirCan("dir.classes.manage");
  const canAssign = manage && dirCan("dir.teachers.view");

  const call = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const { data, error } = await db.rpc(fn, args);
    if (error) { toast.error(error.message); return false; }
    toast.success(data === "archived" ? L("Affectation archivée, son contenu est conservé", "تمت أرشفة الإسناد مع الاحتفاظ بمحتواه", "Assignment archived, its content is kept") : ok);
    await Promise.all([q.reload(), timetable.reload()]);
    return true;
  };

  return (
    <div>
      <Link to="/direction/classes" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className={`h-4 w-4 ${rtl ? "rotate-180" : ""}`} />{L("Classes", "الأقسام", "Classes")}</Link>
      <Loadable q={q}>
        {!c ? <Empty icon={FolderKanban}>{L("Classe introuvable.", "القسم غير موجود.", "Class not found.")}</Empty> : (
          <div className="space-y-5">
            <PageTitle title={c.name} subtitle={[levelLabel(c.level), c.branch, L(`${c.students} élève(s)${c.capacity ? ` sur ${c.capacity} places` : ""}`, `${c.students} تلميذ${c.capacity ? ` من ${c.capacity}` : ""}`, `${c.students} student(s)${c.capacity ? ` of ${c.capacity} seats` : ""}`), c.archived && L("archivée", "مؤرشف", "archived")].filter(Boolean).join(" · ")}
              actions={manage && <div className="flex flex-wrap gap-2">
                {!c.archived && <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" />{L("Modifier", "تعديل", "Edit")}</Button>}
                {c.archived
                  ? <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void call("dir_archive_class", { p_id: id, p_archive: false }, L("Classe restaurée", "تمت استعادة القسم", "Class restored"))}><RotateCcw className="h-4 w-4" />{L("Restaurer", "استعادة", "Restore")}</Button>
                  : <Button variant="outline" size="sm" className="gap-1.5" onClick={() => ask({
                    title: L(`Archiver ${c.name} ?`, `أرشفة ${c.name}؟`, `Archive ${c.name}?`), description: L("La classe disparaît des espaces des professeurs et des élèves. Vous pourrez la restaurer.", "يختفي القسم من فضاءات الأساتذة والتلاميذ. يمكنك استعادته.", "The class leaves the teachers' and students' spaces. You can restore it."), confirmLabel: L("Archiver", "أرشفة", "Archive"),
                    onConfirm: () => call("dir_archive_class", { p_id: id, p_archive: true }, L("Classe archivée", "تمت أرشفة القسم", "Class archived")),
                  })}><Archive className="h-4 w-4" />{L("Archiver", "أرشفة", "Archive")}</Button>}
                {c.students === 0 && c.rooms.length === 0 && <Button variant="outline" size="sm" className="gap-1.5 text-destructive" onClick={() => ask({
                  title: L(`Supprimer ${c.name} ?`, `حذف ${c.name}؟`, `Delete ${c.name}?`), destructive: true, confirmLabel: L("Supprimer", "حذف", "Delete"),
                  onConfirm: async () => { const ok = await call("dir_delete_class", { p_id: id }, L("Classe supprimée", "تم حذف القسم", "Class deleted")); if (ok) navigate("/direction/classes"); return ok; },
                })}><Trash2 className="h-4 w-4" />{L("Supprimer", "حذف", "Delete")}</Button>}
              </div>} />

            <Panel title={L("Professeurs et matières", "الأساتذة والمواد", "Teachers and subjects")} actions={canAssign && !c.archived && <Button size="sm" className="gap-1.5" onClick={() => setAssign({ room: null })}><Plus className="h-4 w-4" />{L("Affecter un professeur", "إسناد أستاذ", "Assign a teacher")}</Button>}>
              {c.rooms.length === 0 ? <p className="text-sm text-muted-foreground">{L("Aucun professeur n'est affecté à cette classe.", "لا يوجد أستاذ مسند لهذا القسم.", "No teacher is assigned to this class.")}</p> : (
                <ul className="divide-y">
                  {c.rooms.map((r) => (
                    <li key={r.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm ${r.archived ? "opacity-70" : ""}`}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{r.subject}{r.archived && <span className="ms-2 text-xs font-normal text-muted-foreground">{L("archivée", "مؤرشف", "archived")}</span>}</span>
                        <span className="text-xs text-muted-foreground">{r.teacher_status === "deleted" ? <span className="font-semibold text-amber-700 dark:text-amber-400">{L(`${r.teacher} a été retiré : à réaffecter`, `تم حذف ${r.teacher}: يجب إسناده`, `${r.teacher} was removed: to reassign`)}</span>
                          : dirCan("dir.teachers.view") ? <Link to={`/direction/teachers/${r.teacher_id}`} className="hover:text-primary hover:underline">{r.teacher}</Link> : r.teacher}</span>
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">{r.courses} {L("cours", "درس", "courses")} · {r.exercises} {L("exercices", "تمرين", "exercises")} · {r.quizzes} {L("quiz", "اختبار", "quizzes")}</span>
                      {manage && (
                        <span className="flex gap-1">
                          {r.archived ? !c.archived && <Button size="sm" variant="outline" onClick={() => void call("dir_restore_room", { p_room: r.id }, L("Affectation restaurée", "تمت استعادة الإسناد", "Assignment restored"))}>{L("Restaurer", "استعادة", "Restore")}</Button> : <>
                            {canAssign && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAssign({ room: r })}><ArrowRightLeft className="h-4 w-4" />{L("Remplacer", "تعويض", "Replace")}</Button>}
                            <Button size="sm" variant="ghost" className="text-destructive" aria-label={L("Retirer l'affectation", "إزالة الإسناد", "Remove assignment")} onClick={() => ask({
                              title: L(`Retirer ${r.subject} de ${c.name} ?`, `إزالة ${r.subject} من ${c.name}؟`, `Remove ${r.subject} from ${c.name}?`), destructive: true, confirmLabel: L("Retirer", "إزالة", "Remove"),
                              description: L("Si des cours existent déjà, l'affectation est archivée et son contenu conservé.", "إذا وجدت دروس، تتم أرشفة الإسناد مع الاحتفاظ بمحتواه.", "If courses already exist, the assignment is archived and its content kept."),
                              onConfirm: () => call("dir_unassign_room", { p_room: r.id }, L("Affectation retirée", "تمت إزالة الإسناد", "Assignment removed")),
                            })}><Trash2 className="h-4 w-4" /></Button>
                          </>}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {dirCan("dir.students.view") && <StudentsTable classId={c.id} className={c.name} archived={c.archived} onChange={() => void q.reload()} />}

            {!c.archived && <Panel title={L("Emploi du temps", "استعمال الزمن", "Timetable")} actions={<Link to={`/direction/timetable?class=${c.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><MoreHorizontal className="h-4 w-4" />{dirCan("dir.timetable.manage") ? L("Modifier", "تعديل", "Edit") : L("Ouvrir", "فتح", "Open")}</Link>}>
              <Loadable q={timetable}><Timetable show="teacher" slots={(timetable.data?.slots || []).filter((s) => s.class_id === c.id)} /></Loadable>
            </Panel>}

            {dirCan("dir.students.modules") && !c.archived && <ClassModules classId={c.id} value={c.student_modules || {}} onSaved={() => void q.reload()} />}
          </div>
        )}
      </Loadable>
      {edit && c && <ClassForm cls={c} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void q.reload(); }} />}
      {assign && <AssignDialog classId={id} room={assign.room} onClose={() => setAssign(null)} onDone={() => { setAssign(null); void q.reload(); }} />}
      {dialog}
    </div>
  );
}
