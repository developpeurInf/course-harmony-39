/**
 * Ressources « proposées » (cours, exercices, examens) rangées comme le programme officiel
 * marocain : niveau → matière → partie → chapitre.
 *
 * Les documents sont des PDF originaux rédigés pour la plateforme et servis depuis
 * public/proposes/<niveau>/<matière>/. Un chapitre sans document s'affiche « bientôt ».
 * Pour ajouter un document : déposer le PDF dans public/proposes/... puis l'ajouter
 * dans `docs` du chapitre concerné.
 */
export type ProposedKind = "course" | "exercise" | "exam";
export type LevelKey = "tc" | "1bac" | "2bac";
export type SubjectKey = "pc" | "math" | "svt";

export interface ProposedDoc {
  kind: ProposedKind;
  title: string;
  /** chemin public du PDF */
  file: string;
  pages?: number;
  /** contient le corrigé */
  withSolution?: boolean;
  /** version complète, résumé, ou fiche d'astuces (points à surveiller pour un cours, méthodes rapides pour les exercices) */
  variant?: "full" | "summary" | "astuces";
}

export interface Chapter {
  id: string;
  title: string;
  part: string;
  docs?: ProposedDoc[];
}

export const LEVELS: { key: LevelKey; label: [string, string, string] }[] = [
  { key: "tc", label: ["Tronc commun sciences", "الجذع المشترك العلمي", "Common core"] },
  { key: "1bac", label: ["1re année Bac Sciences expérimentales", "الأولى باكالوريا علوم تجريبية", "1st year Bac (experimental sciences)"] },
  { key: "2bac", label: ["2e année Bac PC / SM", "الثانية باكالوريا", "2nd year Bac"] },
];

export const SUBJECTS: { key: SubjectKey; label: [string, string, string] }[] = [
  { key: "pc", label: ["Physique-chimie", "الفيزياء والكيمياء", "Physics & chemistry"] },
  { key: "math", label: ["Mathématiques", "الرياضيات", "Mathematics"] },
  { key: "svt", label: ["SVT", "علوم الحياة والأرض", "Life & earth sciences"] },
];

const P = "/proposes/2bac/pc";

/** chapitres dont le cours complet est rédigé (fichier <base>-cours-complet.pdf) */
const FULL_COURSES = new Set<string>(["ondes-mecaniques", "periodiques", "lumiere", "radio", "energie", "rc", "rl", "rlc", "modulation", "newton", "chute", "plans", "satellites", "rotation", "oscillants", "energie-meca", "lentes", "vitesse", "deux-sens", "equilibre", "acide-base", "dosage", "evolution", "piles", "electrolyse", "esterification", "controle"]);

const slug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ch = (prefix: string, part: string, titles: string[]): Chapter[] =>
  titles.map((title) => ({ id: `${prefix}-${slug(title)}`, title, part }));
/** fiches d'astuces d'un chapitre : une pour le cours, une pour les exercices */
const tipsCourse = (dir: string, base: string, title: string): ProposedDoc =>
  ({ kind: "course", variant: "astuces", title: `Points à surveiller : ${title}`, file: `${dir}/${base}-astuces.pdf` });
const tipsExercise = (dir: string, base: string, title: string): ProposedDoc =>
  ({ kind: "exercise", variant: "astuces", title: `Astuces pour les exercices : ${title}`, file: `${dir}/${base}-astuces-exercices.pdf`, withSolution: true });
/** chapitre avec cours + série d'exercices corrigés */
const full = (id: string, part: string, title: string, base: string, exTitle = title): Chapter => ({
  id, part, title,
  docs: [
    ...(FULL_COURSES.has(base) ? [{ kind: "course" as const, variant: "full" as const, title: `Cours complet : ${title}`, file: `${P}/${base}-cours-complet.pdf` }] : []),
    { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${P}/${base}-cours.pdf` },
    tipsCourse(P, base, title),
    { kind: "exercise", title: `Série d'exercices corrigés : ${exTitle}`, file: `${P}/${base}-exercices.pdf`, withSolution: true },
    tipsExercise(P, base, title),
  ],
});

const withExam = (c: Chapter, ...extra: ProposedDoc[]): Chapter => ({ ...c, docs: [...(c.docs || []), ...extra] });

const PC_2BAC: Chapter[] = [
  withExam(full("2bac-pc-ondes-1", "Physique · Ondes", "Ondes mécaniques progressives", "ondes-mecaniques"),
    { kind: "exam", title: "Devoir surveillé n°1 type : ondes mécaniques (avec corrigé)", file: `${P}/ondes-devoir-1.pdf`, withSolution: true }),
  full("2bac-pc-ondes-2", "Physique · Ondes", "Ondes mécaniques progressives périodiques", "periodiques", "Ondes périodiques"),
  full("2bac-pc-ondes-3", "Physique · Ondes", "Propagation d'une onde lumineuse", "lumiere", "Ondes lumineuses"),
  full("2bac-pc-nuc-1", "Physique · Transformations nucléaires", "Décroissance radioactive", "radio"),
  full("2bac-pc-nuc-2", "Physique · Transformations nucléaires", "Noyaux, masse et énergie", "energie"),
  full("2bac-pc-ele-1", "Physique · Électricité", "Dipôle RC", "rc"),
  full("2bac-pc-ele-2", "Physique · Électricité", "Dipôle RL", "rl"),
  full("2bac-pc-ele-3", "Physique · Électricité", "Oscillations libres d'un circuit RLC série", "rlc", "Circuit RLC série"),
  full("2bac-pc-ele-4", "Physique · Électricité", "Ondes électromagnétiques et modulation d'amplitude", "modulation", "Modulation d'amplitude"),
  full("2bac-pc-meca-1", "Physique · Mécanique", "Lois de Newton", "newton"),
  full("2bac-pc-meca-2", "Physique · Mécanique", "Chute verticale d'un solide", "chute"),
  full("2bac-pc-meca-3", "Physique · Mécanique", "Mouvements plans", "plans"),
  full("2bac-pc-meca-4", "Physique · Mécanique", "Satellites et planètes", "satellites"),
  full("2bac-pc-meca-5", "Physique · Mécanique", "Mouvement de rotation d'un solide autour d'un axe fixe", "rotation", "Rotation autour d'un axe fixe"),
  full("2bac-pc-meca-6", "Physique · Mécanique", "Systèmes mécaniques oscillants", "oscillants"),
  full("2bac-pc-meca-7", "Physique · Mécanique", "Aspects énergétiques des oscillations mécaniques", "energie-meca", "Énergie des oscillateurs"),
  full("2bac-pc-chi-1", "Chimie · Transformations lentes et rapides", "Transformations lentes et transformations rapides", "lentes"),
  full("2bac-pc-chi-2", "Chimie · Transformations lentes et rapides", "Suivi temporel d'une transformation : vitesse de réaction", "vitesse"),
  full("2bac-pc-chi-3", "Chimie · Transformations non totales", "Transformations chimiques s'effectuant dans les deux sens", "deux-sens"),
  full("2bac-pc-chi-4", "Chimie · Transformations non totales", "État d'équilibre d'un système chimique", "equilibre"),
  full("2bac-pc-chi-5", "Chimie · Transformations non totales", "Transformations liées aux réactions acide-base", "acide-base"),
  full("2bac-pc-chi-6", "Chimie · Transformations non totales", "Dosage acido-basique", "dosage"),
  full("2bac-pc-chi-7", "Chimie · Sens d'évolution d'un système", "Évolution spontanée d'un système chimique", "evolution"),
  full("2bac-pc-chi-8", "Chimie · Sens d'évolution d'un système", "Transformations spontanées dans les piles", "piles"),
  full("2bac-pc-chi-9", "Chimie · Sens d'évolution d'un système", "Transformations forcées : l'électrolyse", "electrolyse"),
  full("2bac-pc-chi-10", "Chimie · Contrôle de l'évolution", "Réactions d'estérification et d'hydrolyse", "esterification"),
  full("2bac-pc-chi-11", "Chimie · Contrôle de l'évolution", "Contrôle de l'évolution des systèmes chimiques", "controle"),
];

// Physique-chimie, 1re année Bac Sciences expérimentales : 24 chapitres complets
const PP1 = "/proposes/1bac/pc";
const fullP1 = (part: string, title: string, base: string): Chapter => ({ id: `1bac-pc-${slug(title)}`, part, title, docs: [
  { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PP1}/${base}-cours-complet.pdf` },
  { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PP1}/${base}-cours.pdf` },
  tipsCourse(PP1, base, title),
  { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PP1}/${base}-exercices.pdf`, withSolution: true },
  tipsExercise(PP1, base, title) ] });
const PC_1BAC: Chapter[] = [
  fullP1("Physique · Mécanique", "Mouvement de rotation d'un solide autour d'un axe fixe", "rotation-solide"),
  fullP1("Physique · Mécanique", "Travail et puissance d'une force", "travail-puissance"),
  fullP1("Physique · Mécanique", "Travail et énergie cinétique", "energie-cinetique"),
  fullP1("Physique · Mécanique", "Travail, énergie potentielle de pesanteur et énergie mécanique", "energie-mecanique"),
  fullP1("Physique · Électricité", "Transfert d'énergie dans un circuit électrique", "transfert-energie-electrique"),
  fullP1("Physique · Électricité", "Comportement global d'un circuit électrique", "comportement-circuit"),
  fullP1("Physique · Électricité", "Le champ magnétique", "champ-magnetique"),
  fullP1("Physique · Électricité", "Champ magnétique créé par un courant électrique", "champ-magnetique-courant"),
  fullP1("Physique · Électricité", "Forces électromagnétiques : la loi de Laplace", "forces-laplace"),
  fullP1("Physique · Optique", "Conditions de visibilité d'un objet", "visibilite-objet"),
  fullP1("Physique · Optique", "Images formées par un miroir plan", "miroir-plan"),
  fullP1("Physique · Optique", "Images formées par une lentille mince convergente", "lentille-convergente"),
  fullP1("Chimie · Mesure en chimie", "Importance de la mesure en chimie", "importance-mesure"),
  fullP1("Chimie · Mesure en chimie", "Grandeurs physiques liées aux quantités de matière", "grandeurs-quantite-matiere"),
  fullP1("Chimie · Mesure en chimie", "Les solutions électrolytiques et les concentrations", "solutions-electrolytiques"),
  fullP1("Chimie · Mesure en chimie", "Suivi d'une transformation chimique", "suivi-transformation"),
  fullP1("Chimie · Mesure en chimie", "Mesure des quantités de matière par conductimétrie", "conductance"),
  fullP1("Chimie · Mesure en chimie", "Les réactions acido-basiques", "acide-base"),
  fullP1("Chimie · Mesure en chimie", "Les réactions d'oxydoréduction", "oxydoreduction"),
  fullP1("Chimie · Mesure en chimie", "Les dosages (titrages) directs", "dosages-directs"),
  fullP1("Chimie · Chimie organique", "L'expansion de la chimie organique", "expansion-chimie-organique"),
  fullP1("Chimie · Chimie organique", "Les molécules organiques et les squelettes carbonés", "molecules-organiques"),
  fullP1("Chimie · Chimie organique", "Modification du squelette carboné", "modification-squelette"),
  fullP1("Chimie · Chimie organique", "Les groupes caractéristiques et la réactivité", "groupes-caracteristiques"),
];

const PPT = "/proposes/tc/pc";
const fullPT = (part: string, title: string, base: string): Chapter => ({ id: `tc-pc-${slug(title)}`, part, title, docs: [
  { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PPT}/${base}-cours-complet.pdf` },
  { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PPT}/${base}-cours.pdf` },
  tipsCourse(PPT, base, title),
  { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PPT}/${base}-exercices.pdf`, withSolution: true },
  tipsExercise(PPT, base, title) ] });
const PC_TC: Chapter[] = [
  fullPT("Physique · Mécanique", "Gravitation universelle", "gravitation-universelle"),
  fullPT("Physique · Mécanique", "Exemples d'actions mécaniques", "actions-mecaniques"),
  fullPT("Physique · Mécanique", "Mouvement", "mouvement"),
  fullPT("Physique · Mécanique", "Principe d'inertie", "principe-inertie"),
  fullPT("Physique · Mécanique", "Équilibre d'un corps solide soumis à deux forces", "equilibre-deux-forces"),
  fullPT("Physique · Mécanique", "Équilibre d'un corps solide soumis à trois forces", "equilibre-trois-forces"),
  fullPT("Physique · Mécanique", "Équilibre d'un corps solide susceptible de tourner autour d'un axe fixe", "equilibre-axe-fixe"),
  fullPT("Physique · Électricité", "Courant électrique continu", "courant-electrique"),
  fullPT("Physique · Électricité", "Tension électrique", "tension-electrique"),
  fullPT("Physique · Électricité", "Association des conducteurs ohmiques", "conducteurs-ohmiques"),
  fullPT("Physique · Électricité", "Caractéristiques de quelques dipôles passifs", "dipoles-passifs"),
  fullPT("Physique · Électricité", "Caractéristique d'un dipôle actif", "dipole-actif"),
  fullPT("Physique · Électricité", "Le transistor", "transistor"),
  fullPT("Physique · Électricité", "L'amplificateur opérationnel", "amplificateur-operationnel"),
  fullPT("Chimie · Les espèces chimiques", "Les espèces chimiques", "especes-chimiques"),
  fullPT("Chimie · Les espèces chimiques", "Extraction, séparation et identification d'espèces chimiques", "extraction-separation"),
  fullPT("Chimie · Les espèces chimiques", "Synthèse des espèces chimiques", "synthese-especes"),
  fullPT("Chimie · Constitution de la matière", "Le modèle de l'atome", "modele-atome"),
  fullPT("Chimie · Constitution de la matière", "Géométrie de quelques molécules", "geometrie-molecules"),
  fullPT("Chimie · Constitution de la matière", "Classification périodique des éléments chimiques", "classification-periodique"),
  fullPT("Chimie · Transformations de la matière", "La mole, unité de quantité de matière", "mole"),
  fullPT("Chimie · Transformations de la matière", "Concentration molaire des espèces en solution", "concentration-molaire"),
  fullPT("Chimie · Transformations de la matière", "La transformation chimique d'un système", "transformation-chimique"),
  fullPT("Chimie · Transformations de la matière", "Bilan de matière", "bilan-matiere"),
];
const SPT = "/proposes/tc/svt";
const fullST = (part: string, title: string, base: string): Chapter => ({ id: `tc-svt-${slug(title)}`, part, title, docs: [
  { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${SPT}/${base}-cours-complet.pdf` },
  { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${SPT}/${base}-cours.pdf` },
  tipsCourse(SPT, base, title),
  { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${SPT}/${base}-exercices.pdf`, withSolution: true },
  tipsExercise(SPT, base, title) ] });
const SVT_TC: Chapter[] = [
  fullST("Écologie", "La sortie écologique et les techniques d'étude sur le terrain", "sortie-ecologique"),
  fullST("Écologie", "Les facteurs édaphiques et leurs relations avec les êtres vivants", "facteurs-edaphiques"),
  fullST("Écologie", "Les facteurs climatiques et leurs relations avec les êtres vivants", "facteurs-climatiques"),
  fullST("Écologie", "Le flux de matière et d'énergie dans l'écosystème", "flux-matiere-energie"),
  fullST("Écologie", "Les équilibres naturels", "equilibres-naturels"),
  fullST("Reproduction chez les plantes", "La reproduction sexuée chez les plantes à fleurs", "reproduction-plantes-fleurs"),
  fullST("Reproduction chez les plantes", "La reproduction sexuée chez les plantes sans fleurs", "reproduction-plantes-sans-fleurs"),
  fullST("Reproduction chez les plantes", "Les cycles de développement des plantes", "cycles-developpement"),
  fullST("Reproduction chez les plantes", "La reproduction asexuée chez les plantes", "reproduction-asexuee"),
  fullST("Reproduction chez les plantes", "La modification génétique des plantes", "modification-genetique"),
  fullST("Reproduction chez les plantes", "La classification des plantes", "classification-plantes"),
];


/* ---------- Mathématiques 2BAC sciences expérimentales ---------- */
const PM = "/proposes/2bac/math";
/** chapitres de maths rédigés : cours complet + résumé + série corrigée */
const MATH_DONE = new Set<string>(["limites", "derivation", "suites", "primitives", "logarithme", "complexes-1", "exponentielle", "equa-diff", "complexes-2", "integrale", "produit-scalaire", "produit-vectoriel", "denombrement", "probabilites"]);
const fullM = (n: number, part: string, title: string, base: string): Chapter => ({
  id: `2bac-math-${n}`, part, title,
  docs: MATH_DONE.has(base) ? [
    { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PM}/${base}-cours-complet.pdf` },
    { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PM}/${base}-cours.pdf` },
    tipsCourse(PM, base, title),
    { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PM}/${base}-exercices.pdf`, withSolution: true },
    tipsExercise(PM, base, title),
  ] : undefined,
});
const AN = "Analyse", AG = "Algèbre et géométrie", PR = "Dénombrement et probabilités";
const MATH_2BAC: Chapter[] = [
  fullM(1, AN, "Limites et continuité", "limites"),
  fullM(2, AN, "Dérivation et étude des fonctions", "derivation"),
  fullM(3, AN, "Suites numériques", "suites"),
  fullM(4, AN, "Fonctions primitives", "primitives"),
  fullM(5, AN, "Fonctions logarithmiques", "logarithme"),
  fullM(6, AG, "Nombres complexes (partie 1)", "complexes-1"),
  fullM(7, AN, "Fonctions exponentielles", "exponentielle"),
  fullM(8, AN, "Équations différentielles", "equa-diff"),
  fullM(9, AG, "Nombres complexes (partie 2)", "complexes-2"),
  fullM(10, AN, "Calcul intégral", "integrale"),
  fullM(11, AG, "Produit scalaire dans l'espace et applications", "produit-scalaire"),
  fullM(12, AG, "Produit vectoriel", "produit-vectoriel"),
  fullM(13, PR, "Dénombrement", "denombrement"),
  fullM(14, PR, "Probabilités", "probabilites"),
];

/* ---------- SVT 2BAC sciences expérimentales (option SVT ; les élèves PC suivent une partie) ---------- */
const PS = "/proposes/2bac/svt";
/** chapitres de SVT rédigés : cours complet + résumé + série corrigée */
const SVT_DONE = new Set<string>(["energie", "muscle", "info-genetique", "expression", "genie-genetique", "meiose", "lois-mendel", "genetique-humaine", "genetique-populations", "environnement", "chaines-montagnes", "metamorphisme", "granitisation"]);
const fullS = (n: number, part: string, title: string, base: string): Chapter => ({
  id: `2bac-svt-${n}`, part, title,
  docs: SVT_DONE.has(base) ? [
    { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PS}/${base}-cours-complet.pdf` },
    { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PS}/${base}-cours.pdf` },
    tipsCourse(PS, base, title),
    { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PS}/${base}-exercices.pdf`, withSolution: true },
    tipsExercise(PS, base, title),
  ] : undefined,
});
const EN = "Consommation de la matière organique et flux d'énergie", GE = "Information génétique et génétique",
  EV = "Utilisation des matières organiques et inorganiques", GO = "Géologie : formation des chaînes de montagnes";
const SVT_2BAC: Chapter[] = [
  fullS(1, EN, "Libération de l'énergie emmagasinée dans la matière organique", "energie"),
  fullS(2, EN, "Rôle du muscle strié squelettique dans la conversion de l'énergie", "muscle"),
  fullS(3, GE, "Notion de l'information génétique", "info-genetique"),
  fullS(4, GE, "Expression de l'information génétique", "expression"),
  fullS(5, GE, "Le génie génétique", "genie-genetique"),
  fullS(6, GE, "Transfert de l'information génétique par la reproduction sexuée", "meiose"),
  fullS(7, GE, "Lois statistiques de transmission des caractères héréditaires", "lois-mendel"),
  fullS(8, GE, "La génétique humaine", "genetique-humaine"),
  fullS(9, GE, "La génétique des populations", "genetique-populations"),
  fullS(10, EV, "Ordures ménagères, pollution et contrôle de la qualité des milieux", "environnement"),
  fullS(11, GO, "Les chaînes de montagnes récentes et la tectonique des plaques", "chaines-montagnes"),
  fullS(12, GO, "Le métamorphisme", "metamorphisme"),
  fullS(13, GO, "La granitisation", "granitisation"),
];

// SVT, 1re année Bac Sciences expérimentales : 10 chapitres complets
const PS1 = "/proposes/1bac/svt";
const fullS1 = (part: string, title: string, base: string): Chapter => ({ id: `1bac-svt-${slug(title)}`, part, title, docs: [
  { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PS1}/${base}-cours-complet.pdf` },
  { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PS1}/${base}-cours.pdf` },
  tipsCourse(PS1, base, title),
  { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PS1}/${base}-exercices.pdf`, withSolution: true },
  tipsExercise(PS1, base, title) ] });
const SVT_1BAC: Chapter[] = [
  fullS1("Géologie externe", "Réalisation de la carte paléogéographique d'une région", "carte-paleogeographique"),
  fullS1("Géologie externe", "Les principes stratigraphiques et l'échelle stratigraphique", "principes-stratigraphiques"),
  fullS1("Géologie externe", "La carte géologique et l'histoire géologique d'une région", "carte-geologique"),
  fullS1("Production de matière organique", "Mécanismes d'absorption de l'eau et des sels minéraux chez la plante", "absorption-eau-sels"),
  fullS1("Production de matière organique", "Échanges gazeux chlorophylliens et production de matière organique", "echanges-gazeux-chlorophylliens"),
  fullS1("Production de matière organique", "Rôle des pigments chlorophylliens et réactions fondamentales de la photosynthèse", "pigments-photosynthese"),
  fullS1("Communication hormonale et nerveuse", "La communication hormonale : la régulation de la glycémie", "communication-hormonale"),
  fullS1("Communication hormonale et nerveuse", "La communication nerveuse", "communication-nerveuse"),
  fullS1("Intégration neuro-hormonale", "Intégration neuro-hormonale : la régulation de la fonction de reproduction humaine", "reproduction-humaine"),
  fullS1("Intégration neuro-hormonale", "Intégration neuro-hormonale : régulation de la pression artérielle et équilibre hydrominéral", "pression-arterielle"),
];

const PM1 = "/proposes/1bac/math";
const MATH1_DONE = new Set<string>(["logique", "generalites-fonctions", "suites", "barycentre", "produit-scalaire", "trigonometrie", "rotation", "limites", "derivation", "representation-graphique", "vecteurs-espace", "geometrie-espace"]);
const fullM1 = (n: number, part: string, title: string, base: string): Chapter => ({ id: `1bac-math-${n}`, part, title,
  docs: MATH1_DONE.has(base) ? [ { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PM1}/${base}-cours-complet.pdf` },
    { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PM1}/${base}-cours.pdf` },
    tipsCourse(PM1, base, title),
    { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PM1}/${base}-exercices.pdf`, withSolution: true },
    tipsExercise(PM1, base, title) ] : undefined });
const A1 = "Analyse", G1 = "Géométrie", L1 = "Logique et calcul";
const MATH_1BAC: Chapter[] = [ fullM1(1, L1, "Notions de logique", "logique"), fullM1(2, A1, "Généralités sur les fonctions", "generalites-fonctions"),
  fullM1(3, A1, "Les suites numériques", "suites"), fullM1(4, G1, "Le barycentre dans le plan", "barycentre"),
  fullM1(5, G1, "Produit scalaire dans le plan", "produit-scalaire"), fullM1(6, L1, "Calcul trigonométrique", "trigonometrie"),
  fullM1(7, G1, "La rotation", "rotation"), fullM1(8, A1, "Limite d'une fonction numérique", "limites"),
  fullM1(9, A1, "La dérivation", "derivation"), fullM1(10, A1, "Représentation graphique d'une fonction numérique", "representation-graphique"),
  fullM1(11, G1, "Vecteurs de l'espace", "vecteurs-espace"), fullM1(12, G1, "Géométrie analytique dans l'espace", "geometrie-espace") ];

// Mathématiques, tronc commun scientifique : 15 chapitres complets
const PMT = "/proposes/tc/math";
const fullMT = (n: number, part: string, title: string, base: string): Chapter => ({ id: `tc-math-${n}`, part, title, docs: [
  { kind: "course", variant: "full", title: `Cours complet : ${title}`, file: `${PMT}/${base}-cours-complet.pdf` },
  { kind: "course", variant: "summary", title: `Résumé : ${title}`, file: `${PMT}/${base}-cours.pdf` },
  tipsCourse(PMT, base, title),
  { kind: "exercise", title: `Série d'exercices corrigés : ${title}`, file: `${PMT}/${base}-exercices.pdf`, withSolution: true },
  tipsExercise(PMT, base, title) ] });
const MATH_TC: Chapter[] = [
  fullMT(1, "Algèbre", "L'ensemble ℕ et notions d'arithmétique", "arithmetique"),
  fullMT(2, "Géométrie", "Le calcul vectoriel dans le plan", "calcul-vectoriel"),
  fullMT(3, "Géométrie", "La projection dans le plan", "projection"),
  fullMT(4, "Algèbre", "Les ensembles de nombres ℕ, ℤ, 𝔻, ℚ et ℝ", "ensembles-nombres"),
  fullMT(5, "Algèbre", "L'ordre dans ℝ", "ordre"),
  fullMT(6, "Algèbre", "Les polynômes", "polynomes"),
  fullMT(7, "Algèbre", "Équations, inéquations et systèmes", "equations"),
  fullMT(8, "Géométrie", "La droite dans le plan", "droite"),
  fullMT(9, "Trigonométrie", "Le calcul trigonométrique (partie 1)", "trigonometrie-1"),
  fullMT(10, "Trigonométrie", "Le calcul trigonométrique (partie 2)", "trigonometrie-2"),
  fullMT(11, "Analyse", "Généralités sur les fonctions", "fonctions"),
  fullMT(12, "Géométrie", "Le produit scalaire", "produit-scalaire"),
  fullMT(13, "Géométrie", "Les transformations du plan", "transformations"),
  fullMT(14, "Géométrie", "Géométrie dans l'espace", "geometrie-espace"),
  fullMT(15, "Statistiques", "Les statistiques", "statistiques"),
];

export const CATALOG: Partial<Record<LevelKey, Partial<Record<SubjectKey, Chapter[]>>>> = {
  tc: { math: MATH_TC, pc: PC_TC, svt: SVT_TC },
  "1bac": { pc: PC_1BAC, math: MATH_1BAC, svt: SVT_1BAC },
  "2bac": { pc: PC_2BAC, math: MATH_2BAC, svt: SVT_2BAC },
};

export const chaptersFor = (level?: LevelKey | null, subject?: SubjectKey | null): Chapter[] =>
  (level && subject && CATALOG[level]?.[subject]) || [];

/** Devine le niveau et la matière d'après le nom de la classe (« 2BAC PC 3 », « TCS 1 », « 1BAC SE »…) */
export function guessFromRoom(name = "", description = ""): { level?: LevelKey; subject?: SubjectKey } {
  const s = `${name} ${description}`.toLowerCase();
  let level: LevelKey | undefined;
  if (/2\s*-?\s*bac|bac\s*2|2\s*ème\s*bac|2e\s*bac|الثانية\s*باك/.test(s)) level = "2bac";
  else if (/1\s*-?\s*bac|bac\s*1|1\s*ère\s*bac|1re\s*bac|الأولى\s*باك/.test(s)) level = "1bac";
  else if (/\btc\w*|tronc|common\s*core|الجذع/.test(s)) level = "tc";
  let subject: SubjectKey | undefined;
  if (/\bsvt\b|biolog|علوم الحياة/.test(s)) subject = "svt";
  else if (/\bmath|رياضيات/.test(s)) subject = "math";
  else if (/\bpc\b|physique|chimie|فيزياء/.test(s)) subject = "pc";
  return { level, subject };
}

export const KIND_LABEL: Record<ProposedKind, [string, string, string]> = {
  course: ["Cours proposés", "الدروس المقترحة", "Suggested courses"],
  exercise: ["Exercices proposés", "التمارين المقترحة", "Suggested exercises"],
  exam: ["Exams proposés", "الامتحانات المقترحة", "Suggested exams"],
};

export const KIND_PATH: Record<ProposedKind, string> = {
  course: "proposed-courses",
  exercise: "proposed-exercises",
  exam: "proposed-exams",
};
