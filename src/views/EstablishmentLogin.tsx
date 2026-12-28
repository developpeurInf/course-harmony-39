import { useEffect, useState } from "react";
import { School } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Link, useParams } from "@/lib/router";
import { setBrand } from "@/lib/establishment";
import { useT } from "./admin/adminShared";
import Login from "./Login";

/** Page de connexion d'un établissement (/e/<adresse>) : son nom, son logo et sa couleur */
export default function EstablishmentLogin() {
  const { slug } = useParams();
  const { L, rtl } = useT();
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    let on = true;
    (supabase as any).rpc("establishment_brand", { p_slug: slug || "" }).then(({ data, error }: any) => {
      if (!on) return;
      if (data) setBrand(data);
      // erreur réseau : la connexion reste possible, sans l'habillage
      setState(data || error ? "ok" : "missing");
    });
    return () => { on = false; };
  }, [slug]);

  if (state === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background" role="status">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground/70" />
      </div>
    );
  }
  if (state === "missing") {
    return (
      <div dir={rtl ? "rtl" : "ltr"} className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <School className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="text-xl font-semibold tracking-tight">{L("Établissement introuvable", "المؤسسة غير موجودة", "School not found")}</h1>
          <p className="text-sm text-muted-foreground">{L("Vérifiez l'adresse donnée par votre établissement.", "تحقق من العنوان الذي قدمته مؤسستك.", "Check the address given by your school.")}</p>
          <Link to="/login" className="text-sm font-semibold text-primary underline">{L("Aller à la page de connexion", "الذهاب إلى صفحة الدخول", "Go to the login page")}</Link>
        </div>
      </div>
    );
  }
  return <Login />;
}
