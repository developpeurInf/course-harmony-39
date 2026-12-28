"use client";

import dynamic from "next/dynamic";
import { getSavedLanguage } from "@/i18n/loader";
import { excelLocaleOf, loadExcelLocale } from "@/components/office/excel/excelLocales";
import { holdPrefetchFor } from "@/lib/prefetchGate";
import { RequireFeature } from "@/components/access/RequireFeature";
import { OfficeLoading } from "@/components/office/shared/OfficeLoading";

// L'éditeur (lourd) n'est téléchargé qu'à l'ouverture de cette page
const load = () => import("@/components/office/excel/ExcelEditor");
// le téléchargement démarre avec la page, sans attendre la session ni les droits
if (typeof window !== "undefined") holdPrefetchFor(Promise.all([load(), loadExcelLocale(excelLocaleOf(getSavedLanguage()))]));
const Editor = dynamic(load, { ssr: false, loading: () => <OfficeLoading app="excel" /> });

export default function Page() {
  return <RequireFeature feature="office"><Editor /></RequireFeature>;
}
