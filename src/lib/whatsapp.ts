/** Lien WhatsApp (numéro marocain 06… → 2126…) */
export function whatsappLink(phone: string | null | undefined, message: string): string | null {
  let d = String(phone || "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "212" + d.slice(1);
  return `https://wa.me/${d}?text=${encodeURIComponent(message)}`;
}
