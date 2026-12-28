/**
 * Traductions du tableur, dans un petit module à part : la page Excel lance leur
 * téléchargement en même temps que le moteur, au lieu d'attendre qu'il soit prêt.
 */
export type ExcelLocaleKey = "fr-FR" | "ar-SA" | "en-US";

export const excelLocaleOf = (language: string): ExcelLocaleKey =>
  language === "ar" ? "ar-SA" : language === "en" ? "en-US" : "fr-FR";

// Traductions de chaque module, chargées seulement pour la langue utilisée
const LOCALE_FILES: Record<ExcelLocaleKey, () => Promise<unknown[]>> = {
  "fr-FR": () => Promise.all([
    import("@univerjs/preset-sheets-core/locales/fr-FR"), import("@univerjs/preset-sheets-conditional-formatting/locales/fr-FR"),
    import("@univerjs/preset-sheets-data-validation/locales/fr-FR"), import("@univerjs/preset-sheets-filter/locales/fr-FR"),
    import("@univerjs/preset-sheets-sort/locales/fr-FR"), import("@univerjs/preset-sheets-find-replace/locales/fr-FR"),
    import("@univerjs/preset-sheets-hyper-link/locales/fr-FR"), import("@univerjs/preset-sheets-drawing/locales/fr-FR"),
    import("@univerjs/preset-sheets-note/locales/fr-FR"), import("@univerjs/preset-sheets-table/locales/fr-FR"),
  ]),
  "ar-SA": () => Promise.all([
    import("@univerjs/preset-sheets-core/locales/ar-SA"), import("@univerjs/preset-sheets-conditional-formatting/locales/ar-SA"),
    import("@univerjs/preset-sheets-data-validation/locales/ar-SA"), import("@univerjs/preset-sheets-filter/locales/ar-SA"),
    import("@univerjs/preset-sheets-sort/locales/ar-SA"), import("@univerjs/preset-sheets-find-replace/locales/ar-SA"),
    import("@univerjs/preset-sheets-hyper-link/locales/ar-SA"), import("@univerjs/preset-sheets-drawing/locales/ar-SA"),
    import("@univerjs/preset-sheets-note/locales/ar-SA"), import("@univerjs/preset-sheets-table/locales/ar-SA"),
  ]),
  "en-US": () => Promise.all([
    import("@univerjs/preset-sheets-core/locales/en-US"), import("@univerjs/preset-sheets-conditional-formatting/locales/en-US"),
    import("@univerjs/preset-sheets-data-validation/locales/en-US"), import("@univerjs/preset-sheets-filter/locales/en-US"),
    import("@univerjs/preset-sheets-sort/locales/en-US"), import("@univerjs/preset-sheets-find-replace/locales/en-US"),
    import("@univerjs/preset-sheets-hyper-link/locales/en-US"), import("@univerjs/preset-sheets-drawing/locales/en-US"),
    import("@univerjs/preset-sheets-note/locales/en-US"), import("@univerjs/preset-sheets-table/locales/en-US"),
  ]),
};
const cache: Partial<Record<ExcelLocaleKey, Promise<unknown[]>>> = {};

export function loadExcelLocale(key: ExcelLocaleKey): Promise<unknown[]> {
  return (cache[key] ??= LOCALE_FILES[key]().catch((e) => {
    delete cache[key];
    throw e;
  }));
}
