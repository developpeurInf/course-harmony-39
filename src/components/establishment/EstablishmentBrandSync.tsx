import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { readBrand, setBrand, type EstablishmentBrand } from "@/lib/establishment";

const show = (brand: EstablishmentBrand | null) => {
  if (JSON.stringify(brand) !== JSON.stringify(readBrand())) setBrand(brand);
};
const brandOf = (e: EstablishmentBrand): EstablishmentBrand => ({
  id: e.id, slug: e.slug, name: e.name, short_name: e.short_name, tagline: e.tagline, logo_url: e.logo_url, primary_color: e.primary_color,
});

/**
 * Habille l'application aux couleurs de l'établissement de la personne connectée.
 * Après la déconnexion, l'identité reste sur l'appareil : la page de connexion est
 * toujours celle de l'établissement (un lien permet d'en sortir).
 */
export function EstablishmentBrandSync() {
  const { user } = useAuth();
  const { access, enforced, loading } = useAccess();
  const userId = user?.id;
  const isStudent = user?.role === "student";
  const establishment = access?.establishment;

  // Professeurs et direction : lu avec leurs habilitations
  useEffect(() => {
    if (!userId || isStudent || loading || !enforced || !access) return;
    show(establishment ? brandOf(establishment) : null);
  }, [userId, isStudent, loading, enforced, access, establishment]);

  // Élèves : une seule petite lecture à la connexion
  useEffect(() => {
    if (!userId || !isStudent) return;
    let on = true;
    (supabase as any).rpc("my_establishment_brand").then(({ data, error }: any) => {
      if (on && !error) show(data ? brandOf(data) : null);
    });
    return () => { on = false; };
  }, [userId, isStudent]);

  return null;
}
