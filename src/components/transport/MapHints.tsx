/** Dans le HTML des pages à carte : la connexion et le style du fond de carte démarrent avant le JavaScript */
export function MapHints() {
  return (
    <>
      <link rel="preconnect" href="https://tiles.openfreemap.org" crossOrigin="anonymous" />
      <link rel="preload" as="fetch" href="https://tiles.openfreemap.org/styles/liberty" crossOrigin="anonymous" />
      <link rel="preload" as="fetch" href="https://tiles.openfreemap.org/planet" crossOrigin="anonymous" />
    </>
  );
}
