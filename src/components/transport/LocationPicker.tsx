import { useState } from "react";
import { Loader2, LocateFixed, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/views/admin/adminShared";
import { parseLatLng } from "@/lib/transport/geo";
import { transportApi } from "@/lib/transport/plan";
import type { LatLng } from "@/lib/transport/types";
import BusMap from "./BusMap";

/** Choix d'un lieu : clic sur la carte, repère à déplacer, position reçue par WhatsApp, adresse ou position actuelle */
export function LocationPicker({ value, onChange, school, search = true, height = "h-72" }: { value: LatLng | null; onChange: (p: LatLng) => void; school?: LatLng | null; search?: boolean; height?: string }) {
  const { L } = useT();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<"" | "search" | "gps">("");
  const [found, setFound] = useState<(LatLng & { label: string })[] | null>(null);
  const [fit, setFit] = useState(0);
  const choose = (p: LatLng) => { onChange({ lat: p.lat, lng: p.lng }); setFit((n) => n + 1); };

  const find = async () => {
    const direct = parseLatLng(q);
    if (direct) { setFound(null); choose(direct); return; }
    if (q.trim().length < 3) return;
    setBusy("search");
    try {
      const { results } = await transportApi<{ results: (LatLng & { label: string })[] }>("geocode", { q, near: school || value || undefined });
      if (results.length === 1) { choose(results[0]); setFound(null); } else setFound(results);
    } catch {
      toast.error(L("Recherche indisponible : placez le repère sur la carte.", "البحث غير متاح: ضع العلامة على الخريطة.", "Search unavailable: place the pin on the map."));
    }
    setBusy("");
  };
  const here = () => {
    if (!navigator.geolocation) { toast.error(L("Position indisponible sur cet appareil", "الموقع غير متاح على هذا الجهاز", "Location unavailable on this device")); return; }
    setBusy("gps");
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(""); choose({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }); },
      () => { setBusy(""); toast.error(L("Autorisez la position dans votre navigateur, ou placez le repère à la main.", "اسمح بتحديد الموقع في المتصفح أو ضع العلامة يدويا.", "Allow location in your browser, or place the pin by hand.")); },
      { enableHighAccuracy: true, timeout: 15000 });
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {search && <>
          <Input value={q} onChange={(e) => setQ(e.target.value)} dir="auto" aria-label={L("Adresse ou lien Google Maps", "عنوان أو رابط خرائط Google", "Address or Google Maps link")}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void find(); } }} placeholder={L("Adresse, coordonnées ou lien Google Maps", "عنوان أو إحداثيات أو رابط خرائط Google", "Address, coordinates or Google Maps link")} />
          <Button type="button" variant="outline" className="shrink-0 gap-1.5" disabled={busy !== "" || q.trim().length < 3} onClick={() => void find()}>{busy === "search" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}<span className="hidden sm:inline">{L("Chercher", "بحث", "Search")}</span></Button>
        </>}
        <Button type="button" variant="outline" className={search ? "shrink-0" : "w-full gap-1.5"} disabled={busy !== ""} onClick={here} title={L("Ma position actuelle", "موقعي الحالي", "My current position")} aria-label={L("Ma position actuelle", "موقعي الحالي", "My current position")}>
          {busy === "gps" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}{!search && L("Utiliser ma position actuelle", "استعمال موقعي الحالي", "Use my current position")}
        </Button>
      </div>
      {found && (
        <ul className="divide-y rounded-md border text-sm">
          {found.length === 0 && <li className="p-2 text-muted-foreground">{L("Aucun résultat : cliquez directement sur la carte.", "لا نتائج: انقر مباشرة على الخريطة.", "No result: click directly on the map.")}</li>}
          {found.map((r, i) => <li key={i}><button type="button" className="w-full p-2 text-start hover:bg-muted" onClick={() => { choose(r); setFound(null); }}>{r.label}</button></li>)}
        </ul>
      )}
      <BusMap className={height} school={school} pick={value} onPick={onChange} fit={`${fit}`} />
      <p className="text-xs text-muted-foreground">{value ? L("Déplacez le repère rouge pour ajuster.", "حرك العلامة الحمراء للضبط.", "Drag the red pin to adjust.") : L("Touchez la carte pour placer le repère.", "المس الخريطة لوضع العلامة.", "Tap the map to place the pin.")}</p>
    </div>
  );
}
