import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarClock, Check, CheckCircle2, ExternalLink, KeyRound, Loader2, PlayCircle, Plus, RefreshCw, ServerCog, ShieldOff, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Link, useSearchParams } from "@/lib/router";
import { Button } from "@/components/ui/button";
import {
  type Bundle, type Installation, type InstallCredential, installer, type InstallerSettings, type InstallerStatus, isOutdated, latestVersion, loadBundle, runInstallation,
} from "@/lib/installer";
import { fmtDate, fromDateInput, PageTitle, StatusBadge, toDateInput, useT } from "./adminShared";
import { useConfirm } from "./ConfirmDialog";
import { CredentialsDialog, Empty, Field, FormDialog, Panel, selectCls, TextField } from "@/views/direction/dirShared";
import { cn } from "@/lib/utils";

const STEPS: Record<string, [string, string, string]> = {
  project: ["Créer la base Supabase", "إنشاء قاعدة Supabase", "Create the Supabase database"],
  database: ["Attendre le démarrage de la base", "انتظار تشغيل القاعدة", "Wait for the database to start"],
  schema: ["Installer les tables et les règles", "تثبيت الجداول والقواعد", "Install the tables and rules"],
  migrations: ["Appliquer les nouveautés de la base", "تطبيق مستجدات القاعدة", "Apply the database updates"],
  keys: ["Récupérer les clés de la base", "جلب مفاتيح القاعدة", "Read the database keys"],
  functions: ["Installer les fonctions serveur", "تثبيت وظائف الخادم", "Install the server functions"],
  site: ["Créer le site Netlify", "إنشاء موقع Netlify", "Create the Netlify site"],
  settings: ["Relier la base et le site", "ربط القاعدة بالموقع", "Link the database and the site"],
  accounts: ["Créer l'administrateur et le directeur", "إنشاء حساب المسؤول والمدير", "Create the admin and head accounts"],
  build: ["Lancer la publication du site", "بدء نشر الموقع", "Start publishing the site"],
  publish: ["Publier le site (3 à 6 minutes)", "نشر الموقع (3 إلى 6 دقائق)", "Publish the site (3 to 6 minutes)"],
};
const INSTALL = ["project", "database", "schema", "migrations", "keys", "functions", "site", "settings", "accounts", "build", "publish"];
const UPDATE = ["migrations", "functions", "build", "publish"];

const REGION: Record<string, string> = { "eu-west-3": "Paris", "eu-west-1": "Dublin", "eu-west-2": "Londres", "eu-central-1": "Francfort", "us-east-1": "Virginie (États-Unis)" };

function StepList({ i, running, total }: { i: Installation; running: boolean; total: (step: string) => number }) {
  const { L } = useT();
  const steps = i.status === "updating" ? UPDATE : INSTALL;
  const at = steps.indexOf(i.step);
  return (
    <ol className="space-y-1.5 text-sm">
      {steps.map((s, n) => (
        <li key={s} aria-current={n === at ? "step" : undefined} className={cn("flex items-center gap-2.5", n > at && "text-muted-foreground")}>
          {n < at ? <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-600" /> : n === at && i.error ? <AlertTriangle className="h-4 w-4 flex-shrink-0 text-destructive" /> : n === at && running ? <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin text-primary" /> : <span className="h-4 w-4 flex-shrink-0 rounded-full border" />}
          <span className={n === at ? "font-semibold" : ""}>{L(...STEPS[s])}</span>
          {n === at && total(s) > 1 && <span className="tabular-nums text-muted-foreground">{i.progress}/{total(s)}</span>}
        </li>
      ))}
    </ol>
  );
}

type Choices = { orgs: { slug: string; name: string; active: number }[]; sites: { id: string; name: string; url: string; repo: string; branch: string }[] };

/** Clés d'accès (enregistrées côté serveur, jamais réaffichées) et choix du modèle */
function InstallerConfig({ status, reload }: { status: InstallerStatus; reload: () => Promise<void> }) {
  const { L } = useT();
  const { ask, dialog } = useConfirm();
  const s = status.settings;
  const [keys, setKeys] = useState({ supabase_token: "", netlify_token: "" });
  const [choices, setChoices] = useState<Choices | null>(null);
  const [f, setF] = useState<Pick<InstallerSettings, "supabase_org" | "region" | "model_site" | "branch">>(s);
  const [busy, setBusy] = useState(false);
  const ready = s.supabase && s.netlify;

  const loadChoices = useCallback(async () => {
    const { data, error } = await installer<Choices>("choices");
    if (error || !data) { toast.error(error || ""); return; }
    setChoices(data);
    // proposition : le site ouvert en ce moment est le modèle
    const host = window.location.hostname;
    const mine = data.sites.find((x) => x.url.includes(host)) || (data.sites.length === 1 ? data.sites[0] : undefined);
    setF((v) => ({ ...v, supabase_org: v.supabase_org || data.orgs[0]?.slug || null, model_site: v.model_site || mine?.id || null }));
  }, []);
  useEffect(() => { if (ready) void loadChoices(); }, [ready, loadChoices]);

  const save = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    const { error } = await installer("save_settings", body);
    setBusy(false);
    if (error) { toast.error(error); return; }
    toast.success(ok);
    setKeys({ supabase_token: "", netlify_token: "" });
    await reload();
  };
  const site = choices?.sites.find((x) => x.id === f.model_site);

  return (
    <Panel title={L("Clés et réglages d'installation", "مفاتيح وإعدادات التثبيت", "Keys and installation settings")}
      hint={L("Les clés sont chiffrées sur le serveur et ne sont plus jamais affichées.", "المفاتيح مشفرة على الخادم ولا تعرض أبدا بعد ذلك.", "Keys are encrypted on the server and never shown again.")}>
      <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(keys, L("Clés vérifiées et enregistrées", "تم التحقق من المفاتيح وحفظها", "Keys checked and saved")); }}>
        <TextField id="in-sb" type="password" dir="ltr" autoComplete="off" value={keys.supabase_token} onChange={(v) => setKeys({ ...keys, supabase_token: v })} placeholder={s.supabase ? "••••••••" : "sbp_…"}
          label={`${L("Clé Supabase", "مفتاح Supabase", "Supabase key")}${s.supabase ? ` · ${L("enregistrée", "محفوظ", "saved")}` : ""}`}
          hint={<>{L("Sur Supabase : photo de profil, Account preferences, Access Tokens, puis « Create legacy token » (accès complet). Une clé limitée (Scoped) est refusée s'il lui manque une permission. ", "في Supabase: صورة الحساب ثم Account preferences ثم Access Tokens ثم «Create legacy token» (صلاحية كاملة). المفتاح المحدود (Scoped) يرفض إذا نقصته صلاحية. ", "On Supabase: profile picture, Account preferences, Access Tokens, then “Create legacy token” (full access). A scoped key is refused if a permission is missing. ")}<a className="font-semibold text-primary underline" href="https://supabase.com/dashboard/account/tokens" target="_blank" rel="noopener noreferrer">{L("Ouvrir la page", "فتح الصفحة", "Open the page")}</a></>} />
        <TextField id="in-nl" type="password" dir="ltr" autoComplete="off" value={keys.netlify_token} onChange={(v) => setKeys({ ...keys, netlify_token: v })} placeholder={s.netlify ? "••••••••" : "nfp_…"}
          label={`${L("Clé Netlify", "مفتاح Netlify", "Netlify key")}${s.netlify ? ` · ${L("enregistrée", "محفوظ", "saved")}` : ""}`}
          hint={<>{L("Sur Netlify : User settings, Applications, Personal access tokens, New access token. ", "في Netlify: User settings ثم Applications ثم Personal access tokens ثم New access token. ", "On Netlify: User settings, Applications, Personal access tokens, New access token. ")}<a className="font-semibold text-primary underline" href="https://app.netlify.com/user/applications#personal-access-tokens" target="_blank" rel="noopener noreferrer">{L("Ouvrir la page", "فتح الصفحة", "Open the page")}</a></>} />
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <Button type="submit" disabled={busy || (!keys.supabase_token && !keys.netlify_token)} className="gap-1.5">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}{L("Vérifier et enregistrer les clés", "التحقق من المفاتيح وحفظها", "Check and save the keys")}</Button>
          {(s.supabase || s.netlify) && <Button type="button" variant="ghost" className="text-destructive" onClick={() => ask({ title: L("Effacer les deux clés ?", "حذف المفتاحين؟", "Delete both keys?"), description: L("Les applications déjà installées continuent de marcher, mais ne pourront plus être suivies d'ici.", "تستمر التطبيقات المثبتة في العمل، لكن لا يمكن تتبعها من هنا.", "Installed applications keep working but can no longer be followed from here."), destructive: true, confirmLabel: L("Effacer", "حذف", "Delete"), onConfirm: () => save({ forget: true }, L("Clés effacées", "تم حذف المفاتيح", "Keys deleted")) })}>{L("Effacer les clés", "حذف المفاتيح", "Delete the keys")}</Button>}
        </div>
      </form>
      {ready && (
        <form className="mt-5 grid gap-4 border-t pt-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(f, L("Réglages enregistrés", "تم حفظ الإعدادات", "Settings saved")); }}>
          <Field id="in-org" label={L("Organisation Supabase", "منظمة Supabase", "Supabase organisation")} hint={choices && f.supabase_org ? L(`${choices.orgs.find((o) => o.slug === f.supabase_org)?.active ?? 0} base(s) active(s). L'offre gratuite en permet 2.`, `${choices.orgs.find((o) => o.slug === f.supabase_org)?.active ?? 0} قاعدة نشطة. العرض المجاني يسمح باثنتين.`, `${choices.orgs.find((o) => o.slug === f.supabase_org)?.active ?? 0} active database(s). The free plan allows 2.`) : undefined}>
            <select id="in-org" className={selectCls} value={f.supabase_org || ""} onChange={(e) => setF({ ...f, supabase_org: e.target.value })} required>{!choices && <option value={f.supabase_org || ""}>{L("Chargement…", "جار التحميل…", "Loading…")}</option>}{choices?.orgs.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}</select>
          </Field>
          <Field id="in-region" label={L("Emplacement des bases", "موقع القواعد", "Database location")}><select id="in-region" className={selectCls} value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })}>{status.regions.map((r) => <option key={r} value={r}>{REGION[r] || r}</option>)}</select></Field>
          <Field id="in-site" label={L("Site Netlify à copier", "موقع Netlify المراد نسخه", "Netlify site to copy")} hint={site ? site.repo : L("Le dépôt GitHub et ses réglages sont repris de ce site.", "يؤخذ مستودع GitHub وإعداداته من هذا الموقع.", "The GitHub repository and its settings come from this site.")}>
            <select id="in-site" className={selectCls} value={f.model_site || ""} onChange={(e) => setF({ ...f, model_site: e.target.value })} required><option value="">{choices ? L("Choisir", "اختيار", "Choose") : L("Chargement…", "جار التحميل…", "Loading…")}</option>{choices?.sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </Field>
          <TextField id="in-branch" dir="ltr" label={L("Branche GitHub à publier", "فرع GitHub للنشر", "GitHub branch to publish")} value={f.branch || ""} onChange={(v) => setF({ ...f, branch: v })} placeholder={site?.branch || "main"} hint={L("Vide : la même que le site copié. Elle doit contenir l'espace établissement.", "فارغ: نفس فرع الموقع المنسوخ. يجب أن يحتوي على فضاء المؤسسة.", "Empty: same as the copied site. It must contain the school space.")} />
          <div className="md:col-span-2"><Button type="submit" variant="outline" disabled={busy || !choices}>{L("Enregistrer les réglages", "حفظ الإعدادات", "Save settings")}</Button></div>
        </form>
      )}
      {dialog}
    </Panel>
  );
}

function InstallationCard({ item, bundle, onChange, onRemoved, autoStart }: { item: Installation; bundle: Bundle | null; onChange: (i: Installation) => void; onRemoved: () => void; autoStart: boolean }) {
  const { L, lang } = useT();
  const { ask, dialog } = useConfirm();
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState("");
  const [creds, setCreds] = useState<InstallCredential[] | null>(null);
  const [extend, setExtend] = useState<string | null>(null);
  const stop = useRef(false);
  const started = useRef(false);
  const working = item.status === "installing" || item.status === "updating";

  const run = useCallback(async (i: Installation) => {
    if (!bundle) return;
    setRunning(true);
    await runInstallation(i, bundle, { change: onChange, credentials: setCreds, stopped: () => stop.current });
    setRunning(false);
  }, [bundle, onChange]);
  useEffect(() => { stop.current = false; return () => { stop.current = true; }; }, []);
  useEffect(() => {
    if (!autoStart || !bundle || started.current || !working) return;
    started.current = true;
    void run(item);
  }, [autoStart, bundle, working, run, item]);
  // quitter la page arrête l'enchaînement (il reprend ensuite) : prévenir avant de fermer l'onglet
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const act = async (action: string, body: Record<string, unknown>, ok?: string) => {
    setBusy(action);
    const { data, error } = await installer("" + action, { id: item.id, ...body });
    setBusy("");
    if (error || !data) { toast.error(error || ""); return null; }
    if (data.installation) onChange(data.installation);
    if (ok) toast.success(ok);
    return data;
  };
  const st = item.stats;
  const outdated = !!bundle && isOutdated(bundle, item);
  const total = (s: string) => (!bundle ? 0 : s === "schema" ? bundle.schema.length : s === "functions" ? bundle.functions.length : 0);
  const count = (n?: number, max?: number | null) => `${n ?? "—"}${max ? ` / ${max}` : ""}`;

  return (
    <li className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">{item.name}{working ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] text-primary">{item.status === "updating" ? L("Mise à jour", "تحديث", "Updating") : L("Installation", "تثبيت", "Installing")}</span> : <StatusBadge status={item.status === "suspended" ? "suspended" : st?.live_status || "active"} />}</p>
          {item.site_url && <a href={item.site_url} target="_blank" rel="noopener noreferrer" dir="ltr" className="inline-flex max-w-full items-center gap-1 text-sm text-primary hover:underline"><span className="truncate">{item.site_url.replace("https://", "")}</span><ExternalLink className="h-3.5 w-3.5 flex-shrink-0" /></a>}
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {item.supabase_ref && <a className="rounded-md border px-2 py-1 hover:bg-muted" href={`https://supabase.com/dashboard/project/${item.supabase_ref}`} target="_blank" rel="noopener noreferrer">Supabase</a>}
          {item.site_url && <a className="rounded-md border px-2 py-1 hover:bg-muted" href={`https://app.netlify.com/projects/${item.site_url.replace(/^https:\/\//, "").split(".")[0]}`} target="_blank" rel="noopener noreferrer">Netlify</a>}
        </div>
      </div>

      {working ? (
        <div className="mt-4 space-y-4">
          <StepList i={item} running={running} total={total} />
          {item.error && <p role="alert" className="break-words rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{item.error}</p>}
          {running ? <p className="text-xs text-muted-foreground">{L("Gardez cette page ouverte. Si vous la fermez, l'installation reprendra où elle s'est arrêtée.", "اترك هذه الصفحة مفتوحة. إذا أغلقتها، يستأنف التثبيت من حيث توقف.", "Keep this page open. If you close it, the installation resumes where it stopped.")}</p>
            : <Button className="gap-1.5" disabled={!bundle} onClick={() => void run({ ...item, error: null })}><PlayCircle className="h-4 w-4" />{item.error ? L("Réessayer", "إعادة المحاولة", "Try again") : L("Continuer", "متابعة", "Continue")}</Button>}
        </div>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {[
              [L("Professeurs", "الأساتذة", "Teachers"), count(st?.teachers, st?.max_teachers)], [L("Élèves", "التلاميذ", "Students"), count(st?.students, st?.max_students)], [L("Classes", "الأقسام", "Classes"), count(st?.classes, st?.max_classes)],
              [L("Fin d'abonnement", "نهاية الاشتراك", "Subscription ends"), st?.ends_at ? fmtDate(st.ends_at, lang) : L("Sans fin", "بدون نهاية", "No end")], [L("Dernière connexion", "آخر دخول", "Last login"), st?.last_login ? fmtDate(st.last_login, lang) : "—"],
              [L("Taille de la base", "حجم القاعدة", "Database size"), st?.size ? `${Math.round(st.size / 1048576)} ${L("Mo", "م.ب", "MB")}` : "—"],
            ].map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
          </dl>
          {st && st.project !== "ACTIVE_HEALTHY" && <p className="mt-3 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400"><AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />{st.project === "INACTIVE" ? L("La base est en pause (offre gratuite sans activité). Réactivez-la sur Supabase.", "القاعدة متوقفة مؤقتا (عرض مجاني بدون نشاط). أعد تفعيلها في Supabase.", "The database is paused (free plan without activity). Restore it on Supabase.") : `Supabase : ${st.project}`}</p>}
          {item.notes.length > 0 && <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">{L("Valeurs secrètes à saisir vous-même sur Netlify :", "قيم سرية يجب إدخالها بنفسك في Netlify:", "Secret values to enter yourself on Netlify:")} <span dir="ltr" className="font-mono text-xs">{item.notes.join(", ")}</span></p>}
          {outdated && <p className="mt-3 flex items-center gap-2 text-sm font-medium text-primary"><UploadCloud className="h-4 w-4" />{L("Une version plus récente est disponible.", "تتوفر نسخة أحدث.", "A newer version is available.")}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => void act("refresh", {})}><RefreshCw className={cn("h-4 w-4", busy === "refresh" && "animate-spin")} />{L("Actualiser", "تحديث الحالة", "Refresh")}</Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => setExtend(toDateInput(st?.ends_at))}><CalendarClock className="h-4 w-4" />{L("Abonnement", "الاشتراك", "Subscription")}</Button>
            <Button size="sm" variant={outdated ? "default" : "outline"} className="gap-1.5" disabled={!!busy || !bundle} onClick={() => ask({
              title: L(`Mettre à jour ${item.name} ?`, `تحديث ${item.name}؟`, `Update ${item.name}?`), description: L("La base, les fonctions et le site passent à la version de cette application. Les données sont conservées.", "تنتقل القاعدة والوظائف والموقع إلى نسخة هذا التطبيق مع الاحتفاظ بالبيانات.", "The database, functions and site move to this application's version. Data is kept."), confirmLabel: L("Mettre à jour", "تحديث", "Update"),
              onConfirm: async () => { const d = await act("update", {}); if (d) void run(d.installation); return !!d; },
            })}><UploadCloud className="h-4 w-4" />{L("Mettre à jour", "تحديث", "Update")}</Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => ask({
              title: L("Nouveau mot de passe du directeur ?", "كلمة مرور جديدة للمدير؟", "New password for the head?"), description: item.config.director_email, confirmLabel: L("Créer", "إنشاء", "Create"),
              onConfirm: async () => { const d = await act("reset_access", { who: "director" }); if (d) setCreds(d.credentials); return !!d; },
            })}><KeyRound className="h-4 w-4" />{L("Accès du directeur", "دخول المدير", "Head's access")}</Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => ask({
              title: L("Votre nouveau mot de passe d'administrateur ?", "كلمة مرور جديدة لك كمسؤول؟", "Your new admin password?"), description: item.config.admin_email, confirmLabel: L("Créer", "إنشاء", "Create"),
              onConfirm: async () => { const d = await act("reset_access", { who: "admin" }); if (d) setCreds(d.credentials); return !!d; },
            })}><KeyRound className="h-4 w-4" />{L("Mon accès", "دخولي", "My access")}</Button>
            {item.status === "suspended"
              ? <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => void act("set_status", { status: "active" }, L("Application réactivée", "تمت إعادة تفعيل التطبيق", "Application reactivated"))}><PlayCircle className="h-4 w-4" />{L("Réactiver", "إعادة التفعيل", "Reactivate")}</Button>
              : <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => ask({ title: L(`Suspendre ${item.name} ?`, `توقيف ${item.name}؟`, `Suspend ${item.name}?`), description: L("La direction et les professeurs n'y ont plus accès. Rien n'est supprimé.", "لا يعود للإدارة والأساتذة حق الدخول. لا يحذف شيء.", "Management and teachers lose access. Nothing is deleted."), destructive: true, confirmLabel: L("Suspendre", "توقيف", "Suspend"), input: { label: L("Motif (facultatif)", "السبب (اختياري)", "Reason (optional)") }, onConfirm: async (reason) => !!(await act("set_status", { status: "suspended", reason }, L("Application suspendue", "تم توقيف التطبيق", "Application suspended"))) })}><ShieldOff className="h-4 w-4" />{L("Suspendre", "توقيف", "Suspend")}</Button>}
          </div>
        </>
      )}
      {!running && (
        <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive" onClick={() => ask({
          title: L("Retirer cette fiche ?", "إزالة هذه البطاقة؟", "Remove this entry?"), destructive: true, confirmLabel: L("Retirer", "إزالة", "Remove"),
          description: L("La base Supabase et le site Netlify ne sont pas supprimés : faites-le vous-même sur leurs sites si vous n'en voulez plus. Pour confirmer, écrivez le nom de l'établissement.", "لا تحذف قاعدة Supabase ولا موقع Netlify: احذفهما بنفسك من موقعيهما إن لم تعد تريدهما. للتأكيد اكتب اسم المؤسسة.", "The Supabase database and the Netlify site are not deleted: do that yourself on their sites if you no longer want them. To confirm, type the school's name."),
          input: { label: item.name, required: true },
          onConfirm: async (v) => { const d = await act("forget", { confirm: v }); if (d) onRemoved(); return !!d; },
        })}><Trash2 className="h-3.5 w-3.5" />{L("Retirer de la liste", "إزالة من اللائحة", "Remove from the list")}</button>
      )}
      <CredentialsDialog items={creds && creds.map((c) => ({ name: `${c.name} (${c.role === "admin" ? L("administrateur", "مسؤول", "administrator") : L("directeur", "المدير", "head")})`, login: c.email, password: c.password, phone: c.phone }))} url={item.site_url ? `${item.site_url}/login` : ""} onClose={() => setCreds(null)} />
      <FormDialog open={extend !== null} onClose={() => setExtend(null)} busy={busy === "extend"} title={L("Fin de l'abonnement", "نهاية الاشتراك", "Subscription end")} submitLabel={L("Enregistrer", "حفظ", "Save")}
        onSubmit={async () => { if (await act("extend", { ends_at: extend ? fromDateInput(extend, true) : null }, L("Abonnement enregistré", "تم حفظ الاشتراك", "Subscription saved"))) setExtend(null); }}>
        <TextField id="ext" type="date" label={L("Dernier jour (vide = sans fin)", "آخر يوم (فارغ = بدون نهاية)", "Last day (empty = no end)")} value={extend || ""} onChange={setExtend} />
      </FormDialog>
      {dialog}
    </li>
  );
}

export default function AdminInstallations() {
  const { L } = useT();
  const params = useSearchParams();
  const [status, setStatus] = useState<InstallerStatus | null>(null);
  const [error, setError] = useState("");
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const reload = useCallback(async () => {
    const { data, error: e } = await installer<InstallerStatus>("status");
    setError(e || "");
    if (data) setStatus(data);
  }, []);
  useEffect(() => {
    void reload();
    loadBundle().then(setBundle, (e) => toast.error(e.message));
  }, [reload]);
  const change = useCallback((i: Installation) => setStatus((s) => s && { ...s, installations: s.installations.map((x) => (x.id === i.id ? i : x)) }), []);
  const ready = !!status && status.settings.supabase && status.settings.netlify && !!status.settings.supabase_org && !!status.settings.model_site;

  return (
    <div>
      <PageTitle title={L("Applications dédiées", "التطبيقات المخصصة", "Dedicated apps")} subtitle={L("Une base Supabase et un site Netlify séparés pour un établissement.", "قاعدة Supabase وموقع Netlify منفصلان لمؤسسة واحدة.", "A separate Supabase database and Netlify site for one school.")}
        actions={ready && <Button asChild className="gap-1.5"><Link to="/admin/establishments/new?mode=dedicated"><Plus className="h-4 w-4" />{L("Nouvelle application", "تطبيق جديد", "New application")}</Link></Button>} />
      {error && !status ? <Empty icon={ServerCog} action={<Button variant="outline" onClick={() => void reload()}>{L("Réessayer", "إعادة المحاولة", "Try again")}</Button>}>{error}</Empty> : !status ? <div className="h-64 animate-pulse rounded-lg bg-muted/50" /> : (
        <div className="space-y-5">
          {status.installations.length > 0 && <ul className="space-y-4">{status.installations.map((i) => <InstallationCard key={i.id} item={i} bundle={bundle} onChange={change} onRemoved={() => void reload()} autoStart={params.get("start") === i.id} />)}</ul>}
          {ready && !status.installations.length && <p className="flex items-center gap-2 rounded-lg border bg-card p-4 text-sm"><Check className="h-4 w-4 text-emerald-600" />{L("Tout est prêt pour installer une première application.", "كل شيء جاهز لتثبيت أول تطبيق.", "Everything is ready to install a first application.")}</p>}
          <InstallerConfig status={status} reload={reload} />
          {bundle && <p className="text-xs text-muted-foreground">{L("Version de cette application :", "نسخة هذا التطبيق:", "Version of this application:")} <span dir="ltr">{latestVersion(bundle)}</span></p>}
        </div>
      )}
    </div>
  );
}
