/**
 * Écran affiché dès l'arrivée du HTML, avant même le téléchargement du JavaScript :
 * la structure de la page (menu, barre du haut, blocs gris) pour un compte connecté,
 * un simple indicateur ailleurs (connexion, parents, visio…). Le choix se fait en CSS à
 * partir des attributs posés sur <html> par src/app/boot-script.ts.
 */
const Bar = ({ className }: { className: string }) => <div className={`rounded-md bg-muted ${className}`} />;

export function BootShell({ warmFonts = false }: { warmFonts?: boolean }) {
  return (
    <div role="status" aria-label="…" className="app-viewport bg-background">
      <div className="boot-shell h-full w-full overflow-hidden">
        <div className="hidden h-full w-64 shrink-0 flex-col gap-3 border-e bg-card p-4 lg:flex">
          <Bar className="mb-4 h-7 w-36" />
          {[28, 36, 32, 40, 30, 36, 28].map((w, i) => (
            <div key={i} className="flex items-center gap-3">
              <Bar className="h-5 w-5" />
              <div className="h-4 rounded-md bg-muted" style={{ width: `${w * 4}px` }} />
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-4 sm:px-6">
            <Bar className="h-5 w-40" />
            <Bar className="h-8 w-8 rounded-full" />
          </div>
          <div className="mx-auto w-full max-w-7xl animate-pulse space-y-5 px-4 py-5 sm:px-6 md:py-8">
            <Bar className="h-7 w-56" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-lg border bg-card" />)}
            </div>
            <div className="h-64 rounded-lg border bg-card" />
          </div>
        </div>
      </div>
      <div className="boot-spin h-full w-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground/70" />
      </div>
      {/* Texte invisible : seules les polices de la langue affichée commencent à se télécharger ici */}
      {warmFonts && (
        <div aria-hidden="true" data-no-translate className="invisible fixed left-0 top-0 h-0 overflow-hidden font-sans">
          <span className="font-normal">a</span><span className="font-medium">a</span><span className="font-semibold">a</span>
          <span className="boot-ar"><span className="font-normal">ع</span><span className="font-medium">ع</span><span className="font-semibold">ع</span></span>
        </div>
      )}
    </div>
  );
}
