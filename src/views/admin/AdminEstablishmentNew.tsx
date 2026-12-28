import { useEffect, useState } from "react";
import { AlertTriangle, Building2, ChevronDown, Loader2, ServerCog } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useSearchParams } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { CheckRow } from "@/components/establishment/Pickers";
import { establishmentInvoke } from "@/lib/establishment";
import { installer, type InstallerStatus, IS_DEDICATED } from "@/lib/installer";
import { type Credential, CredentialsDialog, loginUrl, Panel, TextField } from "@/views/direction/dirShared";
import { BrandPreview, ColorField } from "@/views/direction/DirSettings";
import { db, PageTitle, useT } from "./adminShared";
import { cleanSlug, ContactFields, DirectionRights, emptyEst, estPayload, type Quotas, slugOf, SubscriptionFields, TeacherFeatures, useFeatureKeys } from "./establishmentForm";
import { cn } from "@/lib/utils";

type Mode = "shared" | "dedicated";

/** Réglage facultatif replié : les valeurs proposées conviennent à la plupart des établissements */
function More({ title, summary, children }: { title: string; summary: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-lg border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="block text-xs text-muted-foreground">{summary}</span></span>
        <ChevronDown className="h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t p-4">{children}</div>
    </details>
  );
}

export default function AdminEstablishmentNew() {
  const { L } = useT();
  const navigate = useNavigate();
  const params = useSearchParams();
  const { user } = useAuth();
  const { access } = useAccess();
  const canDedicate = access?.admin_role === "super_admin" && !IS_DEDICATED;
  const [mode, setMode] = useState<Mode>(canDedicate && params.get("mode") === "dedicated" ? "dedicated" : "shared");
  const [f, setF] = useState(emptyEst);
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const [slugTouched, setSlugTouched] = useState(false);
  const [director, setDirector] = useState({ name: "", email: "", phone: "" });
  const all = useFeatureKeys();
  const [features, setFeatures] = useState<string[] | null>(null);
  const [quotas, setQuotas] = useState<Quotas>({});
  const [admin, setAdmin] = useState({ name: user?.name || "", email: user?.email || "" });
  const [shareAi, setShareAi] = useState(true);
  const [agreed, setAgreed] = useState(false);
  const [install, setInstall] = useState<InstallerStatus | null>(null);
  const [installError, setInstallError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; slug: string; creds: Credential[] } | null>(null);

  useEffect(() => {
    if (mode !== "dedicated") return;
    void installer<InstallerStatus>("status").then(({ data, error }) => { setInstall(data || null); setInstallError(error || ""); });
  }, [mode]);
  const s = install?.settings;
  const ready = !!s && s.supabase && s.netlify && !!s.supabase_org && !!s.model_site;

  const submit = async () => {
    setBusy(true);
    const options = { ...estPayload(f), features, quotas };
    if (mode === "dedicated") {
      const { data, error } = await installer("create", { name: f.name, slug: f.slug, admin_email: admin.email, admin_name: admin.name, director, establishment: options, share_ai: shareAi && !!install?.shared_ai });
      setBusy(false);
      if (error || !data) { toast.error(error || ""); return; }
      navigate(`/admin/installations?start=${data.installation.id}`);
      return;
    }
    const { data: id, error } = await db.rpc("admin_create_establishment", { p: options });
    if (error) { setBusy(false); toast.error(error.message); return; }
    const [{ data: made, error: e2 }, { data: est }] = await Promise.all([
      establishmentInvoke("create_members", { establishment_id: id, role: "director", members: [director] }),
      db.rpc("admin_establishment", { p_id: id }),
    ]);
    setBusy(false);
    const problem = e2 || made?.errors?.[0]?.error;
    if (problem) {
      // l'établissement existe : sa fiche permet d'ajouter le directeur avec un autre e-mail
      toast.error(L(`Établissement créé, mais pas le compte du directeur : ${problem}`, `تم إنشاء المؤسسة دون حساب المدير: ${problem}`, `School created, but not the head's account: ${problem}`));
      navigate(`/admin/establishments/${id}`);
      return;
    }
    setDone({ id, slug: est?.slug || f.slug, creds: made.created.map((c: any) => ({ name: c.name, login: c.email, password: c.password, phone: director.phone })) });
  };

  const choices: { id: Mode; icon: React.ElementType; title: string; text: string }[] = [
    { id: "shared", icon: Building2, title: L("Espace dans cette application", "فضاء داخل هذا التطبيق", "Space inside this application"), text: L("Prêt en une minute, sans coût supplémentaire. Son nom, son logo, sa couleur et sa page de connexion.", "جاهز في دقيقة، بدون تكلفة إضافية. اسمه وشعاره ولونه وصفحة دخوله.", "Ready in a minute, at no extra cost. Its own name, logo, colour and login page.") },
    { id: "dedicated", icon: ServerCog, title: L("Application dédiée", "تطبيق مخصص", "Dedicated application"), text: L("Sa propre base de données et son propre site, installés d'ici. Séparation totale.", "قاعدة بيانات وموقع خاصان به، يثبتان من هنا. فصل تام.", "Its own database and its own site, installed from here. Complete separation.") },
  ];

  return (
    <div className="max-w-5xl">
      <PageTitle title={L("Nouvel établissement", "مؤسسة جديدة", "New school")} subtitle={L("La direction crée ensuite elle-même ses professeurs, ses classes et ses élèves.", "بعد ذلك تنشئ الإدارة بنفسها الأساتذة والأقسام والتلاميذ.", "The school's management then creates its own teachers, classes and students.")} />
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!busy) void submit(); }}>
        {canDedicate && (
          <div role="radiogroup" aria-label={L("Mode", "النمط", "Mode")} className="grid gap-3 md:grid-cols-2">
            {choices.map((c) => (
              <label key={c.id} className={cn("flex cursor-pointer gap-3 rounded-lg border bg-card p-4 focus-within:ring-2 focus-within:ring-ring", mode === c.id ? "border-primary bg-accent/50" : "hover:border-primary/40")}>
                <input type="radio" name="mode" className="mt-1 h-4 w-4 flex-shrink-0 accent-primary" checked={mode === c.id} onChange={() => setMode(c.id)} />
                <span className="min-w-0"><span className="flex items-center gap-2 font-semibold"><c.icon className="h-4 w-4 text-primary" />{c.title}</span><span className="mt-1 block text-sm text-muted-foreground">{c.text}</span></span>
              </label>
            ))}
          </div>
        )}

        {mode === "dedicated" && installError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{installError}</p>}
        {mode === "dedicated" && install && !ready && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <span>{L("Enregistrez d'abord vos clés Supabase et Netlify, puis le site à copier.", "سجل أولا مفاتيح Supabase وNetlify ثم الموقع المراد نسخه.", "First save your Supabase and Netlify keys, then the site to copy.")}</span>
            <Button asChild size="sm" variant="outline"><Link to="/admin/installations">{L("Régler les clés", "ضبط المفاتيح", "Set the keys")}</Link></Button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Panel title={L("Identité", "الهوية", "Identity")} hint={L("La direction pourra tout changer et ajouter son logo.", "يمكن للإدارة تغيير كل شيء وإضافة شعارها.", "The school can change everything and add its logo.")}>
            <div className="space-y-4">
              <TextField id="ne-name" dir="auto" label={`${L("Nom de l'établissement", "اسم المؤسسة", "School name")} *`} value={f.name} maxLength={120} required onChange={(v) => set({ name: v, ...(slugTouched ? {} : { slug: slugOf(v) }) })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="ne-short" dir="auto" label={L("Nom court", "الاسم المختصر", "Short name")} value={f.short_name} maxLength={40} onChange={(v) => set({ short_name: v })} />
                <TextField id="ne-slug" dir="ltr" label={mode === "dedicated" ? `${L("Adresse du site", "عنوان الموقع", "Site address")} *` : L("Adresse de connexion", "عنوان الدخول", "Login address")} value={f.slug} required={mode === "dedicated"} pattern={mode === "dedicated" ? "[a-z0-9][a-z0-9\\-]{1,38}[a-z0-9]" : "[a-z0-9][a-z0-9\\-]{1,48}[a-z0-9]"}
                  onChange={(v) => { setSlugTouched(true); set({ slug: cleanSlug(v) }); }}
                  hint={<span dir="ltr" className="break-all">{mode === "dedicated" ? `https://${f.slug || "…"}.netlify.app` : `${typeof window === "undefined" ? "" : window.location.origin}/e/${f.slug || "…"}`}</span>} />
              </div>
              <ColorField id="ne-color" value={f.primary_color} onChange={(v) => set({ primary_color: v })} />
            </div>
          </Panel>
          <BrandPreview f={f} fallback={L("Nom de l'établissement", "اسم المؤسسة", "School name")} />
        </div>

        <Panel title={L("Compte du directeur", "حساب المدير", "Head's account")} hint={L("Le mot de passe provisoire s'affiche à la fin. Le directeur ajoute ensuite ses vice-directeurs.", "تظهر كلمة المرور المؤقتة في النهاية. ثم يضيف المدير نوابه.", "The temporary password appears at the end. The head then adds deputies.")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField id="ne-dn" label={`${L("Nom complet", "الاسم الكامل", "Full name")} *`} value={director.name} required onChange={(v) => setDirector({ ...director, name: v })} />
            <TextField id="ne-de" type="email" dir="ltr" label={`${L("E-mail (identifiant)", "البريد الإلكتروني (المعرف)", "Email (login)")} *`} value={director.email} required onChange={(v) => setDirector({ ...director, email: v })} />
            <TextField id="ne-dp" type="tel" dir="ltr" label={L("Téléphone (WhatsApp)", "الهاتف (واتساب)", "Phone (WhatsApp)")} value={director.phone} onChange={(v) => setDirector({ ...director, phone: v })} />
          </div>
        </Panel>

        <Panel title={L("Abonnement et limites", "الاشتراك والحدود", "Subscription and limits")}><SubscriptionFields id="ne" f={f} set={set} /></Panel>

        <More title={L("Droits de la direction", "صلاحيات الإدارة", "Management rights")} summary={f.direction_permissions === null ? L("Tous les droits", "كل الصلاحيات", "All rights") : L(`${f.direction_permissions.length} droit(s)`, `${f.direction_permissions.length} صلاحية`, `${f.direction_permissions.length} right(s)`)}>
          <DirectionRights id="ne-dir" value={f.direction_permissions} onChange={(v) => set({ direction_permissions: v })} />
        </More>
        <More title={L("Fonctions ouvertes aux professeurs", "الوظائف المفتوحة للأساتذة", "Features open to teachers")} summary={features === null ? L("Toutes les fonctions. La direction choisit ensuite pour chaque professeur.", "كل الوظائف. ثم تختار الإدارة لكل أستاذ.", "All features. The school then chooses for each teacher.") : `${features.length} / ${all.length}`}>
          <TeacherFeatures id="ne-f" all={all} value={features ?? all} onChange={(v) => setFeatures(v.length === all.length ? null : v)} quotas={quotas} onQuotas={setQuotas} />
        </More>
        <More title={L("Coordonnées", "معلومات الاتصال", "Contact details")} summary={L("Facultatif", "اختياري", "Optional")}><ContactFields id="ne" f={f} set={set} /></More>

        {mode === "dedicated" && (
          <Panel title={L("Installation", "التثبيت", "Installation")} hint={L("Votre propre compte dans cette application, pour la gérer comme ici.", "حسابك الخاص في هذا التطبيق لتدبيره كما هنا.", "Your own account in that application, to manage it as you do here.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="ne-an" label={`${L("Nom de l'administrateur", "اسم المسؤول", "Administrator's name")} *`} value={admin.name} required onChange={(v) => setAdmin({ ...admin, name: v })} />
              <TextField id="ne-ae" type="email" dir="ltr" label={`${L("E-mail de l'administrateur", "بريد المسؤول", "Administrator's email")} *`} value={admin.email} required onChange={(v) => setAdmin({ ...admin, email: v })} />
            </div>
            {install?.shared_ai && <CheckRow id="ne-ai" className="mt-3" checked={shareAi} onChange={setShareAi}>{L("Utiliser la même clé de génération automatique que cette application", "استعمال نفس مفتاح التوليد التلقائي لهذا التطبيق", "Use the same automatic generation key as this application")}</CheckRow>}
            <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="flex items-start gap-2 font-semibold"><AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />{L("Coût chez Supabase", "التكلفة لدى Supabase", "Cost at Supabase")}</p>
              <p className="mt-1">{L("L'offre gratuite permet 2 bases actives et met une base en pause après une semaine sans activité. L'offre Pro coûte 25 $ par mois, plus environ 10 $ par base supplémentaire. Vérifiez les tarifs du jour avant d'installer.", "يسمح العرض المجاني بقاعدتين نشطتين ويوقف القاعدة مؤقتا بعد أسبوع دون نشاط. يكلف عرض Pro 25 دولارا شهريا، زائد حوالي 10 دولارات لكل قاعدة إضافية. تحقق من الأسعار الحالية قبل التثبيت.", "The free plan allows 2 active databases and pauses a database after a week without activity. The Pro plan costs $25 a month, plus about $10 per extra database. Check current prices before installing.")} <a className="font-semibold underline" href="https://supabase.com/pricing" target="_blank" rel="noopener noreferrer">{L("Voir les tarifs", "عرض الأسعار", "See prices")}</a></p>
              <CheckRow id="ne-ok" className="mt-1 hover:bg-transparent" checked={agreed} onChange={setAgreed}>{L("J'ai compris, créer la base et le site sur mes comptes", "فهمت، أنشئ القاعدة والموقع على حساباتي", "I understand, create the database and the site on my accounts")}</CheckRow>
            </div>
          </Panel>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => navigate("/admin/establishments")}>{L("Annuler", "إلغاء", "Cancel")}</Button>
          <Button type="submit" className="gap-1.5" disabled={busy || (mode === "dedicated" && (!ready || !agreed))}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{mode === "dedicated" ? L("Installer l'application", "تثبيت التطبيق", "Install the application") : L("Créer l'établissement", "إنشاء المؤسسة", "Create the school")}</Button>
        </div>
      </form>
      <CredentialsDialog items={done?.creds || null} url={done ? loginUrl(done.slug) : ""} onClose={() => done && navigate(`/admin/establishments/${done.id}`)} />
    </div>
  );
}
