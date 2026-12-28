/**
 * Ces pages lisent toutes leurs données dans le navigateur : leur HTML ne dépend pas de
 * l'identifiant dans l'adresse. Elles sont donc générées une fois puis servies depuis le
 * cache du CDN (et préchargées par les liens), au lieu de passer par le serveur à chaque clic.
 */
export const dynamic = "force-static";

export function generateStaticParams() {
  return [];
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
