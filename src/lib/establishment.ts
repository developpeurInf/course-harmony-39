/**
 * Espace établissement : catalogue des droits de la direction, matières, niveaux et identité.
 * La liste des droits est la même que la fonction SQL public.dir_keys().
 */
import { supabase } from "@/integrations/supabase/client";
import type { AppSettings, I18nText } from "@/lib/appSettings";

export type DirKey =
  | "dir.teachers.view" | "dir.teachers.manage" | "dir.teachers.permissions"
  | "dir.classes.view" | "dir.classes.manage"
  | "dir.students.view" | "dir.students.manage" | "dir.students.modules"
  | "dir.content.view" | "dir.results.view" | "dir.attendance.view"
  | "dir.timetable.manage" | "dir.announce.send"
  | "dir.team.manage" | "dir.settings.manage" | "dir.log.view"
  | "dir.transport.view" | "dir.transport.manage";

type Text = [fr: string, ar: string, en: string];

export const DIR_GROUPS: { id: string; label: Text; keys: { key: DirKey; label: Text }[] }[] = [
  {
    id: "teachers", label: ["Professeurs", "الأساتذة", "Teachers"], keys: [
      { key: "dir.teachers.view", label: ["Voir les professeurs et leur activité", "عرض الأساتذة ونشاطهم", "View teachers and their activity"] },
      { key: "dir.teachers.manage", label: ["Créer, modifier, suspendre et retirer un professeur", "إنشاء أستاذ وتعديله وتوقيفه وحذفه", "Create, edit, suspend and remove a teacher"] },
      { key: "dir.teachers.permissions", label: ["Choisir les fonctions ouvertes à chaque professeur", "اختيار الوظائف المفتوحة لكل أستاذ", "Choose the features open to each teacher"] },
    ],
  },
  {
    id: "classes", label: ["Classes", "الأقسام", "Classes"], keys: [
      { key: "dir.classes.view", label: ["Voir les classes et l'emploi du temps", "عرض الأقسام واستعمال الزمن", "View classes and the timetable"] },
      { key: "dir.classes.manage", label: ["Créer les classes et y affecter les professeurs", "إنشاء الأقسام وإسناد الأساتذة", "Create classes and assign teachers"] },
      { key: "dir.timetable.manage", label: ["Modifier l'emploi du temps", "تعديل استعمال الزمن", "Edit the timetable"] },
    ],
  },
  {
    id: "students", label: ["Élèves", "التلاميذ", "Students"], keys: [
      { key: "dir.students.view", label: ["Voir les élèves inscrits", "عرض التلاميذ المسجلين", "View enrolled students"] },
      { key: "dir.students.manage", label: ["Inscrire, déplacer et supprimer des élèves", "تسجيل التلاميذ ونقلهم وحذفهم", "Enrol, move and delete students"] },
      { key: "dir.students.modules", label: ["Choisir les modules ouverts aux élèves", "اختيار الوحدات المفتوحة للتلاميذ", "Choose the modules open to students"] },
    ],
  },
  {
    id: "tracking", label: ["Pédagogie et suivi", "التتبع التربوي", "Teaching and tracking"], keys: [
      { key: "dir.content.view", label: ["Consulter les cours, exercices, quiz et devoirs", "الاطلاع على الدروس والتمارين والاختبارات والفروض", "Read courses, exercises, quizzes and homework"] },
      { key: "dir.results.view", label: ["Consulter les résultats", "الاطلاع على النتائج", "View results"] },
      { key: "dir.attendance.view", label: ["Consulter les absences et retards", "الاطلاع على الغياب والتأخر", "View absences and late arrivals"] },
    ],
  },
  {
    id: "transport", label: ["Transport scolaire", "النقل المدرسي", "School transport"], keys: [
      { key: "dir.transport.view", label: ["Suivre les véhicules et consulter les circuits", "تتبع المركبات والاطلاع على المسارات", "Track vehicles and view routes"] },
      { key: "dir.transport.manage", label: ["Gérer les véhicules, les chauffeurs, les circuits et les liens des parents", "تدبير المركبات والسائقين والمسارات وروابط الآباء", "Manage vehicles, drivers, routes and parent links"] },
    ],
  },
  {
    id: "admin", label: ["Établissement", "المؤسسة", "School"], keys: [
      { key: "dir.announce.send", label: ["Envoyer des annonces", "إرسال الإعلانات", "Send announcements"] },
      { key: "dir.team.manage", label: ["Gérer les vice-directeurs et leurs droits", "تدبير نواب المدير وصلاحياتهم", "Manage deputy heads and their rights"] },
      { key: "dir.settings.manage", label: ["Modifier le nom, le logo et les réglages", "تعديل الاسم والشعار والإعدادات", "Edit the name, logo and settings"] },
      { key: "dir.log.view", label: ["Consulter le journal des actions", "الاطلاع على سجل العمليات", "View the activity log"] },
    ],
  },
];
export const DIR_KEYS: DirKey[] = DIR_GROUPS.flatMap((g) => g.keys.map((k) => k.key));

/** Niveaux proposés (les codes tc / 1bac / 2bac sont ceux des classes des professeurs) */
export const EST_LEVELS: { code: string; label: Text }[] = [
  { code: "primary", label: ["Primaire", "الابتدائي", "Primary"] },
  { code: "1ac", label: ["1re année collège", "الأولى إعدادي", "Year 7"] },
  { code: "2ac", label: ["2e année collège", "الثانية إعدادي", "Year 8"] },
  { code: "3ac", label: ["3e année collège", "الثالثة إعدادي", "Year 9"] },
  { code: "tc", label: ["Tronc commun", "الجذع المشترك", "Common core"] },
  { code: "1bac", label: ["1re année Bac", "الأولى باكالوريا", "1st year Bac"] },
  { code: "2bac", label: ["2e année Bac", "الثانية باكالوريا", "2nd year Bac"] },
];

/** Matières proposées ; une autre matière peut être saisie librement */
export const EST_SUBJECTS: { code?: "math" | "pc" | "svt"; label: Text }[] = [
  { code: "math", label: ["Mathématiques", "الرياضيات", "Mathematics"] },
  { code: "pc", label: ["Physique-Chimie", "الفيزياء والكيمياء", "Physics and Chemistry"] },
  { code: "svt", label: ["SVT", "علوم الحياة والأرض", "Life and Earth Sciences"] },
  { label: ["Français", "اللغة الفرنسية", "French"] },
  { label: ["Arabe", "اللغة العربية", "Arabic"] },
  { label: ["Anglais", "اللغة الإنجليزية", "English"] },
  { label: ["Histoire-Géographie", "التاريخ والجغرافيا", "History and Geography"] },
  { label: ["Éducation islamique", "التربية الإسلامية", "Islamic Education"] },
  { label: ["Philosophie", "الفلسفة", "Philosophy"] },
  { label: ["Informatique", "المعلوميات", "Computer Science"] },
  { label: ["EPS", "التربية البدنية", "Physical Education"] },
];
export const subjectCode = (label: string) => EST_SUBJECTS.find((s) => s.label.includes(label.trim()))?.code ?? null;

// --- Identité ---------------------------------------------------------------

export interface EstablishmentBrand {
  id: string;
  slug: string | null;
  name: string;
  short_name: string | null;
  tagline: string | null;
  logo_url: string | null;
  primary_color: string | null;
}

const BRAND_KEY = "mi-establishment-brand";
const BRAND_EVENT = "mi-establishment-brand";

/** Dernière identité affichée sur cet appareil (compte connecté, ou page /e/<adresse>) */
export function readBrand(): EstablishmentBrand | null {
  try {
    const raw = localStorage.getItem(BRAND_KEY);
    const b = raw ? (JSON.parse(raw) as EstablishmentBrand) : null;
    return b && b.name ? b : null;
  } catch {
    return null;
  }
}

/** Change l'identité affichée ; null = identité d'origine de l'application */
export function setBrand(brand: EstablishmentBrand | null) {
  try {
    if (brand) localStorage.setItem(BRAND_KEY, JSON.stringify(brand));
    else localStorage.removeItem(BRAND_KEY);
  } catch {
    /* stockage indisponible : l'identité est gardée le temps de la page */
  }
  window.dispatchEvent(new CustomEvent(BRAND_EVENT, { detail: brand }));
}

export function onBrandChange(fn: (brand: EstablishmentBrand | null) => void) {
  const handler = (e: Event) => fn((e as CustomEvent<EstablishmentBrand | null>).detail);
  window.addEventListener(BRAND_EVENT, handler);
  return () => window.removeEventListener(BRAND_EVENT, handler);
}

/** Réglages de l'application habillés aux couleurs de l'établissement */
export function withBrand(settings: AppSettings, brand: EstablishmentBrand | null): AppSettings {
  if (!brand) return settings;
  const same = (v: string): I18nText => ({ fr: v, ar: v, en: v });
  return {
    ...settings,
    identity: {
      ...settings.identity,
      appName: brand.name,
      shortName: brand.short_name || brand.name,
      tagline: brand.tagline ? same(brand.tagline) : same(""),
      logoUrl: brand.logo_url || "",
      faviconUrl: brand.logo_url || settings.identity.faviconUrl,
    },
    theme: { ...settings.theme, primary: brand.primary_color || settings.theme.primary },
  };
}

/** Appel de la fonction serveur « establishment » : renvoie { data } ou { error } */
export async function establishmentInvoke(action: string, body: Record<string, unknown>): Promise<{ data?: any; error?: string }> {
  return invokeFunction("establishment", { action, ...body });
}

export async function invokeFunction(name: string, body: Record<string, unknown>): Promise<{ data?: any; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (error) {
      let message = error.message;
      try {
        // message renvoyé par la fonction (statut 4xx)
        const j = await (error as any).context?.json?.();
        if (j?.error) message = j.error;
      } catch {
        /* réponse sans détail */
      }
      return { error: message };
    }
    if (data?.error) return { error: data.error };
    return { data };
  } catch (e) {
    return { error: (e as Error)?.message || "Erreur" };
  }
}
