import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Arabic, IBM_Plex_Mono } from "next/font/google";
import { preconnect } from "react-dom";
import Providers from "./providers";
import { BOOT_SCRIPT } from "./boot-script";
import "@/index.css";

// preload: false — les 8 fichiers de police (≈ 220 Ko) passaient avant le JavaScript, y compris
// ceux de l'autre langue. Le navigateur ne télécharge plus que les polices réellement affichées
// (voir BootShell, qui lance celles de la langue active dès l'arrivée du HTML).
const sans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-latin",
  display: "swap",
  preload: false,
});

const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
  preload: false,
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Math infini",
  description: "Plateforme d'enseignement : cours, exercices, quiz et suivi des élèves.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Math infini", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: { icon: "/favicon.ico", apple: "/assets/header_logo.png" },
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0d10" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL || "https://qsroveljtrscsgkykmfh.supabase.co", { crossOrigin: "" });
  return (
    <html
      lang="fr"
      translate="no"
      className={`notranslate ${sans.variable} ${arabic.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      {/* Pas de <head> écrit ici : Netlify y ajoute un commentaire, et React refaisait alors toute la page au démarrage (erreur 418) */}
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
