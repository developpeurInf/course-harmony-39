import { useMemo, useState } from "react";
import { Building2, Plus, Search } from "lucide-react";
import { Link } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandMark } from "@/components/AppBrand";
import { Empty, Loadable, matches, selectCls, useRpc } from "@/views/direction/dirShared";
import { fmtDate, PageTitle, StatusBadge, useT } from "./adminShared";

/** Liste des établissements installés dans cette application */
export default function AdminEstablishments() {
  const { L, lang } = useT();
  const q = useRpc<any[]>("admin_establishments");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("all");
  const rows = useMemo(() => (q.data || []).filter((e) => (status === "all" || e.live_status === status) && matches(text, e.name, e.city, e.slug, ...(e.directors || []))), [q.data, text, status]);
  const add = <Button asChild className="gap-1.5"><Link to="/admin/establishments/new"><Plus className="h-4 w-4" />{L("Nouvel établissement", "مؤسسة جديدة", "New school")}</Link></Button>;
  const use = (n: number, max: number | null) => <span className="tabular-nums">{n}{max ? <span className="text-muted-foreground"> / {max}</span> : null}</span>;

  return (
    <div>
      <PageTitle title={L("Établissements", "المؤسسات", "Schools")} subtitle={L("Chaque établissement a sa direction, ses professeurs, ses élèves et son identité.", "لكل مؤسسة إدارتها وأساتذتها وتلاميذها وهويتها.", "Each school has its own management, teachers, students and identity.")} actions={add} />
      <Loadable q={q}>
        {!q.data?.length ? (
          <Empty icon={Building2} action={add}>{L("Aucun établissement pour le moment.", "لا توجد أي مؤسسة حاليا.", "No school yet.")}</Empty>
        ) : (
          <>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground ltr:left-3 rtl:right-3" />
                <Input value={text} onChange={(e) => setText(e.target.value)} aria-label={L("Rechercher", "بحث", "Search")} placeholder={L("Nom, ville, directeur…", "الاسم، المدينة، المدير…", "Name, city, head…")} className="ltr:pl-9 rtl:pr-9" />
              </div>
              <select aria-label={L("Statut", "الحالة", "Status")} value={status} onChange={(e) => setStatus(e.target.value)} className={`${selectCls} sm:w-44`}>
                <option value="all">{L("Tous les statuts", "كل الحالات", "All statuses")}</option><option value="active">{L("Actif", "نشط", "Active")}</option><option value="trial">{L("Essai", "تجريبي", "Trial")}</option>
                <option value="grace">{L("Grâce", "مهلة", "Grace")}</option><option value="expired">{L("Expiré", "منتهي", "Expired")}</option><option value="suspended">{L("Suspendu", "موقوف", "Suspended")}</option>
              </select>
            </div>
            {!rows.length ? <Empty icon={Search}>{L("Aucun résultat.", "لا توجد نتائج.", "No results.")}</Empty> : (
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {rows.map((e) => (
                  <li key={e.id}>
                    <Link to={`/admin/establishments/${e.id}`} className="block h-full rounded-lg border bg-card p-4 transition-colors hover:border-primary/50">
                      <div className="flex items-start gap-3">
                        <BrandMark logoUrl={e.logo_url || null} alt="" size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold" dir="auto">{e.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{[e.city, (e.directors || []).join(", ") || L("Sans directeur", "بدون مدير", "No head")].filter(Boolean).join(" · ")}</p>
                        </div>
                        <StatusBadge status={e.live_status} />
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-sm">
                        <div><dt className="text-xs text-muted-foreground">{L("Professeurs", "الأساتذة", "Teachers")}</dt><dd>{use(e.teachers, e.max_teachers)}</dd></div>
                        <div><dt className="text-xs text-muted-foreground">{L("Élèves", "التلاميذ", "Students")}</dt><dd>{use(e.students, e.max_students)}</dd></div>
                        <div><dt className="text-xs text-muted-foreground">{L("Classes", "الأقسام", "Classes")}</dt><dd>{use(e.classes, e.max_classes)}</dd></div>
                      </dl>
                      <p className="mt-2 text-xs text-muted-foreground">{e.ends_at ? L(`Jusqu'au ${fmtDate(e.ends_at, lang)}`, `إلى غاية ${fmtDate(e.ends_at, lang)}`, `Until ${fmtDate(e.ends_at, lang)}`) : L("Sans date de fin", "بدون تاريخ نهاية", "No end date")}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Loadable>
    </div>
  );
}
