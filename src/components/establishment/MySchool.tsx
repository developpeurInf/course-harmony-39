import { CheckCircle2, XCircle } from "lucide-react";
import { useAccess } from "@/contexts/AccessContext";
import { BrandMark } from "@/components/AppBrand";
import { MODULE_LABELS, moduleKeys } from "@/lib/permissions";
import { fmtDate, moduleLabel, PageTitle, permLabel, StatusBadge, useT } from "@/views/admin/adminShared";

/** « Mon établissement » : ce que la direction a ouvert au professeur (remplace « Mon abonnement ») */
export default function MySchool() {
  const { access, can } = useAccess();
  const { L, lang, rtl } = useT();
  const school = access?.establishment;
  if (!school) return null;
  const modules = Object.keys(MODULE_LABELS).filter((m) => m !== "admin" && m !== "quota" && moduleKeys(m).length);

  return (
    <div dir={rtl ? "rtl" : "ltr"} className="mx-auto max-w-4xl">
      <PageTitle title={L("Mon établissement", "مؤسستي", "My school")}
        subtitle={L("Votre compte est géré par la direction de votre établissement. Pour ouvrir une fonction, adressez-vous à elle.", "حسابك تدبره إدارة مؤسستك. لفتح وظيفة، اتصل بها.", "Your account is managed by your school. To enable a feature, contact its management.")} />
      <div className="mb-5 flex items-center gap-4 rounded-lg border bg-card p-4">
        <BrandMark logoUrl={school.logo_url} alt="" size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{school.name}</p>
          <p className="text-sm text-muted-foreground">
            {school.ends_at ? L(`Accès jusqu'au ${fmtDate(school.ends_at, lang)}`, `الولوج إلى غاية ${fmtDate(school.ends_at, lang)}`, `Access until ${fmtDate(school.ends_at, lang)}`) : L("Accès sans date de fin", "ولوج بدون تاريخ نهاية", "Access with no end date")}
          </p>
        </div>
        <StatusBadge status={school.status} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {modules.map((m) => (
          <div key={m} className="rounded-lg border bg-card p-4">
            <p className="mb-2 text-sm font-semibold">{moduleLabel(m, lang)}</p>
            <ul className="space-y-1.5">
              {moduleKeys(m).map((k) => (
                <li key={k} className="flex items-start gap-2 text-sm">
                  {can(k) ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" />}
                  <span className={can(k) ? "" : "text-muted-foreground line-through"}>{permLabel(k, lang)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
