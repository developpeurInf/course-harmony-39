/**
 * Regroupement des cours copiés dans plusieurs classes.
 * En base, chaque classe a sa propre copie du cours ; ici on ne change que
 * l'affichage : une entrée par cours, avec la liste des classes qui l'ont.
 */
import { normalizeSearch } from "@/lib/search";

interface CourseLike {
  id: string;
  title: string;
  description?: string | null;
  room_id?: string | null;
}

/** Mots sans importance pour comparer deux titres (« Cours résumé X » = « Résumé de X ») */
const FILLER = new Set(["cours", "lecon", "درس", "الدرس", "de", "du", "des", "la", "le", "les", "l", "d", "n", "no"]);

const words = (text: string | null | undefined) =>
  normalizeSearch(text).replace(/[._@-]/g, " ").split(/\s+/).filter(Boolean);

function courseKey(course: CourseLike): string {
  const kept = words(course.title)
    .filter(w => !FILLER.has(w))
    .map(w => (/^\d+$/.test(w) ? String(Number(w)) : w));
  // Titre réduit à un numéro (« Cours :02 ») : c'est la description qui distingue les cours
  if (!kept.some(w => /\p{L}/u.test(w))) return `${kept.join(" ")}|${words(course.description).join(" ") || words(course.title).join(" ")}`;
  return kept.join(" ");
}

/** Devoir, contrôle ou examen enregistré comme un cours (d'après le début du titre) */
export function isAssessmentTitle(title: string | null | undefined): boolean {
  const t = words(title).join(" ").replace(/^(correction|corrige) (du |de la |de l |de |d )?/, "");
  return /^(devoirs?|controles?|examens?|exams?|quiz|homework|(dm|ds)( n| no)? ?\d+)( |$)/.test(t)
    || /^(ال)?(فرض|فروض|واجب|واجبات|امتحان|امتحانات)( |$)/.test(t);
}

export interface CourseGroup<T> {
  key: string;
  title: string;
  description: string;
  /** Une copie par classe, triées par nom de classe */
  copies: T[];
}

export function groupCourses<T extends CourseLike>(courses: T[], roomName: (roomId?: string | null) => string): CourseGroup<T>[] {
  const groups = new Map<string, CourseGroup<T>>();
  for (const course of courses) {
    const key = courseKey(course);
    const description = (course.description || "").trim();
    const group = groups.get(key);
    if (!group) {
      groups.set(key, { key, title: course.title, description, copies: [course] });
      continue;
    }
    group.copies.push(course);
    // Une copie peut avoir une description vide : on garde la plus complète
    if (description.length > group.description.length) group.description = description;
  }
  for (const group of groups.values()) {
    group.copies.sort((a, b) => roomName(a.room_id).localeCompare(roomName(b.room_id), undefined, { numeric: true }));
  }
  return [...groups.values()];
}
