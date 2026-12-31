// Notifications du transport scolaire aux téléphones des parents (Web Push, RFC 8291 et 8292).
// Tout le monde peut l'appeler, sans risque : elle ne fait qu'envoyer les messages déjà écrits par la base
// (une seule fois chacun) et ne renvoie que la clé publique ou un nombre.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.54.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// Textes : copie de src/lib/transport/messages.ts
// <messages>
type PushKind = 'start' | 'near' | 'here' | 'late' | 'boarded_late' | 'left' | 'school' | 'home' | 'issue' | 'announce'
interface PushData { eta?: string; at?: string; min?: number; count?: number; planned?: string; issue?: string; title?: string; body?: string }
function pushMessage(kind: PushKind, d: PushData, child: string, direction: 'to' | 'from', lang: string, now = Date.now()): { title: string; body: string } {
  const L = (fr: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr)
  const hm = (x?: string) => (x ? new Date(x).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' }) : '')
  const min = d.eta ? Math.max(1, Math.round((new Date(d.eta).getTime() - now) / 60000)) : 0
  const to = direction === 'to'
  switch (kind) {
    case 'start': return to
      ? { title: L('Le transport est parti', 'انطلقت المركبة', 'The transport has left'), body: L(`Il sera chez vous vers ${hm(d.eta)}. Préparez ${child}.`, `ستصل إليكم حوالي ${hm(d.eta)}. حضّروا ${child}.`, `It will be at your home around ${hm(d.eta)}. Get ${child} ready.`) }
      : { title: L(`${child} est en route vers la maison`, `${child} في الطريق إلى المنزل`, `${child} is on the way home`), body: L(`Arrivée vers ${hm(d.eta)}.`, `الوصول حوالي ${hm(d.eta)}.`, `Arriving around ${hm(d.eta)}.`) }
    case 'near': return to
      ? { title: L(`Le transport arrive dans ${min} min`, `تصل المركبة بعد ${min} د`, `The transport arrives in ${min} min`), body: L(`${child} peut sortir et attendre devant la maison.`, `يمكن لـ ${child} الخروج والانتظار أمام المنزل.`, `${child} can go out and wait in front of the home.`) }
      : { title: L(`${child} arrive dans ${min} min`, `وصول ${child} بعد ${min} د`, `${child} arrives in ${min} min`), body: L('Quelqu\'un doit être là pour l\'accueillir.', 'يجب أن يكون أحد في الاستقبال.', 'Someone must be there to meet them.') }
    case 'here': return to
      ? { title: L('Le transport est devant chez vous', 'المركبة أمام منزلكم', 'The transport is in front of your home'), body: L(`${child} doit monter maintenant.`, `على ${child} الصعود الآن.`, `${child} must board now.`) }
      : { title: L(`${child} est devant la maison`, `${child} أمام المنزل`, `${child} is in front of the home`), body: L('Merci de l\'accueillir maintenant.', 'المرجو الاستقبال الآن.', 'Please come and meet them now.') }
    case 'late': return to
      ? { title: L(`${child} est en retard`, `تأخر ${child}`, `${child} is late`), body: L('Le chauffeur attend devant chez vous et devra bientôt repartir.', 'السائق ينتظر أمام منزلكم وسيضطر إلى المغادرة قريبا.', 'The driver is waiting in front of your home and must leave soon.') }
      : { title: L(`Personne pour accueillir ${child}`, `لا أحد لاستقبال ${child}`, `Nobody to meet ${child}`), body: L('Le véhicule attend devant la maison. Venez vite ou appelez l\'école.', 'المركبة تنتظر أمام المنزل. تعالوا بسرعة أو اتصلوا بالمدرسة.', 'The vehicle is waiting in front of the home. Come quickly or call the school.') }
    case 'boarded_late': return {
      title: L(`${child} : ${d.min} min de retard au transport`, `${child}: تأخر ${d.min} د عن النقل`, `${child} boarded ${d.min} min late`),
      body: L(`${(d.count || 1) > 1 ? `${d.count} retards en 30 jours. ` : ''}La prochaine fois, soyez prêts à ${hm(d.planned)} : les autres élèves attendent aussi.`,
        `${(d.count || 1) > 1 ? `عدد مرات التأخر خلال 30 يوما: ${d.count}. ` : ''}في المرة القادمة كونوا جاهزين على ${hm(d.planned)}: باقي التلاميذ ينتظرون أيضا.`,
        `${(d.count || 1) > 1 ? `Late ${d.count} times in 30 days. ` : ''}Next time, be ready at ${hm(d.planned)}: other students are waiting too.`) }
    case 'left': return { title: L(`Le transport est reparti sans ${child}`, `غادرت المركبة بدون ${child}`, `The transport left without ${child}`), body: L(`Noté absent à ${hm(d.at)}. En cas d'erreur, appelez l'école.`, `سُجل الغياب على ${hm(d.at)}. في حالة خطأ اتصلوا بالمدرسة.`, `Marked absent at ${hm(d.at)}. If this is a mistake, call the school.`) }
    case 'school': return { title: L(`${child} est à l'école`, `${child} في المدرسة`, `${child} is at school`), body: hm(d.at) }
    case 'home': return { title: L(`${child} est de retour à la maison`, `عودة ${child} إلى المنزل`, `${child} was dropped off`), body: hm(d.at) }
    case 'announce': return { title: d.title || '', body: d.body || '' }
    case 'issue': return d.issue === 'breakdown'
      ? { title: L('Panne du véhicule', 'عطب في المركبة', 'Vehicle breakdown'), body: L('L\'école est prévenue. Ouvrez le suivi pour les nouvelles.', 'المدرسة على علم. افتحوا التتبع لمعرفة المستجدات.', 'The school knows. Open the tracking page for news.') }
      : { title: L('Embouteillage', 'ازدحام مروري', 'Traffic jam'), body: L('Le transport peut avoir du retard. Ouvrez le suivi pour l\'heure à jour.', 'قد تتأخر المركبة. افتحوا التتبع لمعرفة الوقت المحدث.', 'The transport may be late. Open the tracking page for the latest time.') }
  }
}
// </messages>

const enc = new TextEncoder()
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')), (c) => c.charCodeAt(0))
const concat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length } return out }
const EC = { name: 'ECDH', namedCurve: 'P-256' }

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/** Message chiffré pour ce seul téléphone */
async function encrypt(text: string, p256dh: string, auth: string) {
  const theirs = unb64(p256dh), salt = crypto.getRandomValues(new Uint8Array(16))
  const pair = await crypto.subtle.generateKey(EC, true, ['deriveBits']) as CryptoKeyPair
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const peer = await crypto.subtle.importKey('raw', theirs, EC, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, pair.privateKey, 256))
  const ikm = await hkdf(unb64(auth), shared, concat(enc.encode('WebPush: info\0'), theirs, mine), 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))))
  // en-tête : sel, taille de bloc 4096, clé publique de ce message
  return concat(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body)
}

/** Signature qui identifie cette application auprès du service de notification */
async function vapid(endpoint: string, keys: { public_key: string; private_key: JsonWebKey }, subject: string) {
  const key = await crypto.subtle.importKey('jwk', keys.private_key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = `${b64(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))}.${b64(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })))}`
  const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head))
  return `vapid t=${head}.${b64(sign)}, k=${keys.public_key}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const body = await req.json().catch(() => ({}))

    const read = async () => (await admin.from('transport_push_keys').select('public_key, private_key').maybeSingle()).data
    let keys = await read()
    if (!keys) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
      const { d, x, y, kty, crv } = await crypto.subtle.exportKey('jwk', pair.privateKey)
      // deux premiers appels en même temps : la première clé enregistrée est gardée
      await admin.from('transport_push_keys').upsert({ id: true, public_key: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), private_key: { d, x, y, kty, crv } }, { onConflict: 'id', ignoreDuplicates: true })
      keys = await read()
    }
    if (!keys) return json({ error: 'Notifications indisponibles' }, 503)
    if (body?.action === 'key') return json({ key: keys.public_key })

    const { data: list, error } = await admin.rpc('tp_push_claim')
    if (error) throw error
    const gone = new Set<string>()
    let sent = 0
    await Promise.all((list as any[]).map(async (m) => {
      const { title, body: text } = pushMessage(m.kind, m.data, m.child, m.direction, m.lang)
      const payload = await encrypt(JSON.stringify({ title, body: text, school: m.school, tag: `transport-${m.trip}`, lang: m.lang, url: `/bus#${m.token}`, strong: ['near', 'here', 'late', 'left', 'announce'].includes(m.kind) }), m.p256dh, m.auth)
      try {
        const res = await fetch(m.endpoint, {
          method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000), body: payload,
          headers: { Authorization: await vapid(m.endpoint, keys!, new URL(url).origin), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '600', Urgency: 'high' },
        })
        if (res.ok) sent++
        else if (res.status === 404 || res.status === 410) gone.add(m.endpoint)   // notifications retirées sur ce téléphone
        else console.error('push', new URL(m.endpoint).host, res.status, (await res.text()).slice(0, 200))
      } catch (e) { console.error('push', new URL(m.endpoint).host, (e as Error).message) }
    }))
    if (gone.size) await admin.from('transport_push_subs').delete().in('endpoint', [...gone])
    return json({ sent })
  } catch (e) {
    console.error('transport-push', e)
    return json({ error: 'Envoi impossible' }, 500)
  }
})
