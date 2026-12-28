// Applications dédiées : crée, pour un établissement, une base Supabase et un site Netlify à lui,
// puis les suit (état, mise à jour, suspension, abonnement).
//
// Réservé au super administrateur (double authentification comprise si elle est exigée).
// Les clés d'accès Supabase et Netlify sont chiffrées avant d'être enregistrées et ne quittent
// jamais cette fonction. L'installation avance par petites étapes : la page rappelle « step »
// jusqu'à la fin, et une étape interrompue peut toujours être relancée.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.54.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/** Erreur à montrer telle quelle à l'utilisateur */
class Refused extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

const SUPABASE = 'https://api.supabase.com/v1'
const NETLIFY = 'https://api.netlify.com/api/v1'
const REGIONS = ['eu-west-3', 'eu-west-1', 'eu-west-2', 'eu-central-1', 'us-east-1']
const INSTALL = ['project', 'database', 'schema', 'migrations', 'keys', 'functions', 'site', 'settings', 'accounts', 'build', 'publish'] as const
const UPDATE = ['migrations', 'functions', 'build', 'publish'] as const
/** Réglages de l'intelligence artificielle et de la traduction, repris de cette application si on le demande */
const SHARED_SECRETS = ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'GOOGLE_TRANSLATE_API_KEY', 'AI_PROVIDER', 'TEACHER_AI_MODEL', 'GEMINI_THINKING',
  'GEMINI_FALLBACK_MODEL', 'GEMINI_QUOTA_MODEL', 'ANTHROPIC_MODEL', 'EXAM_CONCURRENCY', 'AI_TIME_BUDGET_MS']

const clean = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max)
function randomText(length: number, chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789') {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, b => chars[b % chars.length]).join('')
}

// --- Chiffrement (AES-GCM, clé dérivée de la clé de service) -----------------------
const b64 = (b: Uint8Array) => btoa(Array.from(b, c => String.fromCharCode(c)).join(''))
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
async function cryptoKey() {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), 'HKDF', false, ['deriveKey'])
  const enc = new TextEncoder()
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('math-infini'), info: enc.encode('installer') }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
async function seal(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(), new TextEncoder().encode(text))
  return `${b64(iv)}.${b64(new Uint8Array(data))}`
}
async function unseal(text: string | null): Promise<string> {
  if (!text) return ''
  try {
    const [iv, data] = text.split('.')
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await cryptoKey(), unb64(data)))
  } catch {
    throw new Refused('Les clés enregistrées ne sont plus lisibles (clé de service changée) : saisissez-les de nouveau.')
  }
}

// --- Appels aux deux services ------------------------------------------------------
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT'
class ApiError extends Refused {
  constructor(service: string, readonly code: number, detail: string) { super(`${service} : ${detail}`, 502) }
}
async function call(service: 'Supabase' | 'Netlify', token: string, method: Method, path: string, body?: unknown): Promise<any> {
  if (!token) throw new Refused(`Clé ${service} manquante`)
  const form = body instanceof FormData
  const res = await fetch(`${service === 'Supabase' ? SUPABASE : NETLIFY}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? (form ? body as FormData : JSON.stringify(body)) : undefined,
    signal: AbortSignal.timeout(110_000),
  })
  const text = await res.text()
  let data: any = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (!res.ok) {
    const nested = data?.errors && typeof data.errors === 'object' ? JSON.stringify(data.errors) : ''
    const detail = res.status === 401 ? 'clé refusée ou expirée' : clean(data?.message || nested || data?.error?.message || data?.error || text, 400) || `erreur ${res.status}`
    throw new ApiError(service, res.status, detail)
  }
  return data
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
    })
    const { data: who, error: whoError } = await asCaller.auth.getUser()
    if (whoError || !who?.user) return json({ error: 'Non connecté' }, 401)
    // « admin.roles.manage » n'appartient qu'au super administrateur ; demandé au nom de
    // l'appelant pour que la double authentification soit vérifiée aussi
    const { data: allowed } = await asCaller.rpc('has_admin_permission', { p_key: 'admin.roles.manage' })
    if (allowed !== true) return json({ error: 'Réservé au super administrateur' }, 403)
    const callerId = who.user.id
    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

    const body = await req.json()
    const action = String(body?.action || '')
    const { data: settings } = await db.from('installer_settings').select('*').eq('id', 1).maybeSingle()
    const sbToken = async () => unseal(settings?.supabase_token ?? null)
    const nlToken = async () => unseal(settings?.netlify_token ?? null)
    const supabase = async (method: Method, path: string, payload?: unknown) => call('Supabase', await sbToken(), method, path, payload)
    const netlify = async (method: Method, path: string, payload?: unknown) => call('Netlify', await nlToken(), method, path, payload)
    const audit = (what: string, id: string | null, data: Record<string, unknown>) =>
      db.from('audit_log').insert({ actor_id: callerId, action: what, table_name: 'installations', target_id: id, new_data: data })

    /** Ce que la page a le droit de voir : jamais les clés */
    const publicView = (r: any) => {
      const { secrets: _s, busy_until, config, ...rest } = r
      const { admin_id: _a, ...shown } = config || {}
      return { ...rest, config: shown, busy: !!busy_until && new Date(busy_until) > new Date() }
    }
    const load = async (id: unknown) => {
      const { data } = await db.from('installations').select('*').eq('id', String(id || '')).maybeSingle()
      if (!data) throw new Refused('Application introuvable', 404)
      return data
    }
    const save = async (id: string, patch: Record<string, unknown>) => {
      const { data, error } = await db.from('installations').update(patch).eq('id', id).select('*').single()
      if (error) throw new Refused(error.message)
      return data
    }

    /** SQL sur la base d'une copie. Avec `args`, une seule requête et des valeurs jamais mêlées au texte. */
    const sql = async (ref: string, query: string, args?: unknown[]): Promise<any[]> =>
      (await supabase('POST', `/projects/${ref}/database/query`, { query, ...(args ? { parameters: args } : {}), disable_statement_timeout: true })) || []
    /** Fonction d'administration de la copie, exécutée au nom de son administrateur */
    const asAdmin = async (r: any, call_: string, args: unknown[]) => {
      const claims = JSON.stringify({ sub: r.config.admin_id, role: 'authenticated', aal: 'aal2' })
      const n = args.length + 1
      const rows = await sql(r.supabase_ref, `with who as materialized (select set_config('request.jwt.claims', $${n}, true) as c) select ${call_} as result from who where c is not null`, [...args, claims])
      return rows[0]?.result
    }

    const refreshStats = async (r: any) => {
      const project = await supabase('GET', `/projects/${r.supabase_ref}`)
      if (project.status !== 'ACTIVE_HEALTHY') return save(r.id, { stats: { project: project.status }, stats_at: new Date().toISOString() })
      const est = await asAdmin(r, 'public.admin_establishment($1::uuid)', [r.establishment_id])
      const [more] = await sql(r.supabase_ref, `select pg_database_size(current_database())::bigint as size, (select max(last_sign_in_at) from auth.users) as last_login, (select max(name) from public.applied_migrations) as version`)
      return save(r.id, {
        version: more.version, stats_at: new Date().toISOString(),
        status: ['ready', 'suspended'].includes(r.status) ? (est.status === 'suspended' ? 'suspended' : 'ready') : r.status,
        stats: { project: project.status, size: Number(more.size), last_login: more.last_login, teachers: est.teachers, students: est.students, classes: est.classes,
          live_status: est.live_status, ends_at: est.ends_at, max_teachers: est.max_teachers, max_students: est.max_students, max_classes: est.max_classes },
      })
    }

    // ===================================================================
    if (action === 'status') {
      const { data: rows } = await db.from('installations').select('*').order('created_at', { ascending: false })
      return json({
        installations: (rows || []).map(publicView),
        settings: { supabase: !!settings?.supabase_token, netlify: !!settings?.netlify_token, supabase_org: settings?.supabase_org ?? null, region: settings?.region ?? 'eu-west-3', model_site: settings?.model_site ?? null, branch: settings?.branch ?? null },
        regions: REGIONS,
        shared_ai: SHARED_SECRETS.slice(0, 3).some(k => !!Deno.env.get(k)),
      })
    }

    /** Organisations Supabase et sites Netlify visibles avec les clés enregistrées */
    if (action === 'choices') {
      const orgs = settings?.supabase_token ? await supabase('GET', '/organizations') : []
      const projects = settings?.supabase_token ? await supabase('GET', '/projects') : []
      const sites = settings?.netlify_token ? await netlify('GET', '/sites?filter=all&per_page=100') : []
      return json({
        orgs: orgs.map((o: any) => ({ slug: o.slug || o.id, name: o.name, active: projects.filter((p: any) => (p.organization_slug || p.organization_id) === (o.slug || o.id) && p.status !== 'INACTIVE' && p.status !== 'REMOVED').length })),
        // seul un site relié à un dépôt GitHub peut servir de modèle
        sites: sites.filter((s: any) => s.build_settings?.repo_path || s.build_settings?.repo_url)
          .map((s: any) => ({ id: s.id, name: s.name, url: s.ssl_url || s.url, repo: s.build_settings.repo_path || s.build_settings.repo_url, branch: s.build_settings.repo_branch })),
      })
    }

    if (action === 'save_settings') {
      const patch: Record<string, unknown> = { id: 1, updated_by: callerId, updated_at: new Date().toISOString() }
      const sb = clean(body.supabase_token, 400), nl = clean(body.netlify_token, 400)
      // une clé n'est enregistrée qu'après avoir servi une fois
      if (sb) { await call('Supabase', sb, 'GET', '/organizations'); patch.supabase_token = await seal(sb) }
      if (nl) { await call('Netlify', nl, 'GET', '/sites?per_page=1'); patch.netlify_token = await seal(nl) }
      if (body.supabase_org !== undefined) patch.supabase_org = clean(body.supabase_org, 80) || null
      if (body.model_site !== undefined) patch.model_site = clean(body.model_site, 80) || null
      if (body.branch !== undefined) patch.branch = clean(body.branch, 120) || null
      if (body.region !== undefined && REGIONS.includes(String(body.region))) patch.region = String(body.region)
      if (body.forget === true) { patch.supabase_token = null; patch.netlify_token = null }
      const { error } = await db.from('installer_settings').upsert(patch, { onConflict: 'id' })
      if (error) throw new Refused(error.message)
      await audit('installer_settings', null, { supabase_key: !!sb, netlify_key: !!nl, forget: body.forget === true })
      return json({ success: true })
    }

    if (action === 'create') {
      if (!settings?.supabase_token || !settings?.netlify_token || !settings.supabase_org || !settings.model_site) throw new Refused('Enregistrez d\'abord les clés, l\'organisation Supabase et le site modèle')
      const name = clean(body.name, 120)
      const slug = clean(body.slug, 40).toLowerCase()
      const email = (v: unknown) => { const e = clean(v, 160).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Refused('E-mail invalide'); return e }
      if (!name) throw new Refused('Nom de l\'établissement obligatoire')
      if (!/^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) throw new Refused('Adresse invalide : 3 à 40 lettres minuscules, chiffres ou tirets')
      const config = {
        admin_email: email(body.admin_email), admin_name: clean(body.admin_name) || 'Administrateur',
        director_email: email(body.director?.email), director_name: clean(body.director?.name) || 'Directeur', director_phone: clean(body.director?.phone, 40) || null,
        establishment: typeof body.establishment === 'object' && body.establishment ? body.establishment : {}, share_ai: body.share_ai === true,
      }
      if (config.admin_email === config.director_email) throw new Refused('L\'administrateur et le directeur doivent avoir deux e-mails différents')
      const { data, error } = await db.from('installations').insert({
        name, slug, config, created_by: callerId, secrets: await seal(JSON.stringify({ db_pass: randomText(28) })),
      }).select('*').single()
      if (error) throw new Refused(error.code === '23505' ? 'Cette adresse est déjà utilisée par une autre application' : error.message)
      await audit('installation_create', data.id, { name, slug })
      return json({ installation: publicView(data) })
    }

    // --- Étapes d'installation et de mise à jour ---------------------------------
    if (action === 'step') {
      let r = await load(body.id)
      if (!['installing', 'updating'].includes(r.status)) return json({ installation: publicView(r) })
      const { data: free } = await db.rpc('installer_lock', { p_id: r.id })
      if (free !== true) return json({ installation: publicView(r), wait: 5 })
      const order: readonly string[] = r.status === 'updating' ? UPDATE : INSTALL
      const secrets = JSON.parse(await unseal(r.secrets)) as { db_pass: string; anon?: string; service?: string }
      const patch: Record<string, unknown> = {}
      let wait = 0
      let credentials: Record<string, string>[] | undefined
      const next = () => {
        const following = order[order.indexOf(r.step) + 1]
        patch.progress = 0
        if (following) patch.step = following
        else { patch.status = 'ready'; patch.step = 'done' }
      }
      /** Morceau envoyé par la page (fichiers livrés avec l'application) */
      const piece = (body.piece || {}) as { name?: string; content?: string; total?: number }
      const needPiece = () => { if (!piece.name || !piece.content || !piece.total) throw new Refused('Fichier d\'installation manquant') }

      try {
        switch (r.step) {
          case 'project': {
            // nom unique : si une réponse s'est perdue, le projet déjà créé est repris au lieu d'en créer un deuxième
            const projectName = `${r.slug}-${r.id.slice(0, 8)}`
            const existing = (await supabase('GET', '/projects')).find((p: any) => p.name === projectName)
            const project = existing || await supabase('POST', '/projects', {
              name: projectName, organization_slug: settings!.supabase_org, db_pass: secrets.db_pass, region_selection: { type: 'specific', code: settings!.region },
            })
            patch.supabase_ref = project.ref || project.id
            patch.supabase_url = `https://${patch.supabase_ref}.supabase.co`
            next(); wait = 15
            break
          }
          case 'database': {
            const project = await supabase('GET', `/projects/${r.supabase_ref}`)
            if (['INIT_FAILED', 'REMOVED', 'PAUSE_FAILED'].includes(project.status)) throw new Refused(`Supabase n'a pas pu créer la base (${project.status})`)
            if (project.status !== 'ACTIVE_HEALTHY') { wait = 10; break }
            const health = await supabase('GET', `/projects/${r.supabase_ref}/health?services=db&services=auth&services=rest&services=storage`)
            if (health.some((h: any) => !(h.healthy ?? h.status === 'ACTIVE_HEALTHY'))) { wait = 10; break }
            // storage crée ses tables quelques secondes après la base
            const [ready] = await sql(r.supabase_ref, `select to_regclass('storage.objects') is not null and to_regclass('auth.users') is not null and to_regclass('realtime.messages') is not null as ok`)
            if (!ready?.ok) { wait = 10; break }
            next()
            break
          }
          case 'schema': {
            needPiece()
            // chaque morceau s'inscrit dans la même transaction : relancé après une coupure, il n'est pas rejoué
            await sql(r.supabase_ref, 'create schema if not exists installation; create table if not exists installation.parts (name text primary key, at timestamptz default now());')
            const [done] = await sql(r.supabase_ref, 'select exists (select 1 from installation.parts where name = $1) as ok', [piece.name])
            if (!done?.ok) {
              const label = piece.name!.replace(/[^\w.-]/g, '')
              await sql(r.supabase_ref, `begin;\n${piece.content}\ninsert into installation.parts (name) values ('${label}');\ncommit;`)
            }
            patch.progress = r.progress + 1
            if (r.progress + 1 >= piece.total!) next()
            break
          }
          case 'keys': {
            const keys = await supabase('GET', `/projects/${r.supabase_ref}/api-keys?reveal=true`)
            const find = (name: string, type: string) => keys.find((k: any) => k.name === name && k.api_key)?.api_key || keys.find((k: any) => k.type === type && k.api_key)?.api_key
            secrets.anon = find('anon', 'publishable')
            secrets.service = find('service_role', 'secret')
            if (!secrets.anon || !secrets.service) { wait = 10; break }
            patch.secrets = await seal(JSON.stringify(secrets))
            next()
            break
          }
          case 'migrations': {
            // une migration à la fois ; la page n'envoie que celles qui suivent la version installée
            if (piece.name) {
              needPiece()
              const label = piece.name.replace(/\.sql$/, '').replace(/[^\w.-]/g, '')
              const [done] = await sql(r.supabase_ref, 'select exists (select 1 from public.applied_migrations where name = $1) as ok', [label])
              if (!done?.ok) await sql(r.supabase_ref, `begin;\n${piece.content}\ninsert into public.applied_migrations (name) values ('${label}') on conflict do nothing;\ncommit;`)
              patch.version = label
              patch.progress = r.progress + 1
              if (r.progress + 1 >= piece.total!) next()
            } else next()
            break
          }
          case 'functions': {
            needPiece()
            const form = new FormData()
            // chaque fonction contrôle elle-même la session : le contrôle automatique de Supabase refuse les nouvelles clés de signature
            form.append('metadata', JSON.stringify({ name: piece.name, entrypoint_path: 'index.ts', verify_jwt: false }))
            form.append('file', new File([piece.content!], 'index.ts', { type: 'application/typescript' }))
            await supabase('POST', `/projects/${r.supabase_ref}/functions/deploy?slug=${encodeURIComponent(piece.name!)}`, form)
            patch.progress = r.progress + 1
            if (r.progress + 1 >= piece.total!) next()
            break
          }
          case 'site': {
            const model = await netlify('GET', `/sites/${encodeURIComponent(settings!.model_site!)}`)
            const b = model.build_settings || {}
            const repo = { provider: b.provider, repo_path: b.repo_path, repo_branch: settings!.branch || b.repo_branch, repo_url: b.repo_url, installation_id: b.installation_id, deploy_key_id: b.deploy_key_id, cmd: b.cmd, dir: b.dir, stop_builds: false }
            const backup = `${r.slug}-${r.id.slice(0, 8)}`
            const mine = (await netlify('GET', '/sites?filter=all&per_page=100')).find((s: any) => s.name === backup || (r.site_id && s.id === r.site_id))
            let site = mine
            // l'adresse courte est essayée d'abord ; si elle est prise sur Netlify, une adresse plus longue
            for (const name of site ? [] : [r.slug, backup]) {
              try { site = await netlify('POST', `/${model.account_slug}/sites`, { name, repo }); break } catch (e) {
                if (!(e instanceof ApiError) || e.code !== 422 || name === backup) throw e
              }
            }
            patch.site_id = site.id
            patch.site_url = site.ssl_url || site.url || `https://${site.name}.netlify.app`
            r = await save(r.id, { site_id: site.id, site_url: patch.site_url })   // gardé même si la suite échoue

            const accountId = model.account_id || model.account_slug
            const own: Record<string, string> = {
              NEXT_PUBLIC_SUPABASE_URL: r.supabase_url, NEXT_PUBLIC_SUPABASE_ANON_KEY: secrets.anon!, SUPABASE_URL: r.supabase_url, SUPABASE_ANON_KEY: secrets.anon!, NEXT_PUBLIC_DEDICATED: '1',
            }
            const notes: string[] = []
            const present = new Set((await netlify('GET', `/accounts/${accountId}/env?site_id=${site.id}`) || []).map((v: any) => v.key))
            const env = Object.entries(own).map(([key, value]) => ({ key, values: [{ context: 'all', value }] }))
            // autres réglages du site modèle (réunions vidéo…), sans rien qui touche à sa base
            for (const v of await netlify('GET', `/accounts/${accountId}/env?site_id=${model.id}`) || []) {
              if (own[v.key] !== undefined || /SUPABASE/i.test(v.key)) continue
              const values = (v.values || []).filter((x: any) => x.value).map((x: any) => ({ context: x.context, value: x.value, ...(x.context_parameter ? { context_parameter: x.context_parameter } : {}) }))
              if (v.is_secret || !values.length) notes.push(v.key)
              else env.push({ key: v.key, values })
            }
            const missing = env.filter(v => !present.has(v.key))
            if (missing.length) await netlify('POST', `/accounts/${accountId}/env?site_id=${site.id}`, missing)
            patch.notes = notes
            next()
            break
          }
          case 'settings': {
            await supabase('PATCH', `/projects/${r.supabase_ref}/config/auth`, {
              site_url: r.site_url, uri_allow_list: `${r.site_url}/**`, disable_signup: true, external_email_enabled: true,
            })
            const shared = r.config.share_ai ? SHARED_SECRETS.map(name => ({ name, value: Deno.env.get(name) || '' })).filter(s => s.value) : []
            if (shared.length) await supabase('POST', `/projects/${r.supabase_ref}/secrets`, shared)
            next()
            break
          }
          case 'accounts': {
            const copy = createClient(r.supabase_url, secrets.service!, { auth: { persistSession: false } })
            const ok = <T,>(x: { data: T; error: { message: string } | null }): T => { if (x.error) throw new Refused(`Base de l'établissement : ${x.error.message}`); return x.data }
            /** Compte créé, ou retrouvé avec un nouveau mot de passe si l'étape est relancée */
            const account = async (email: string, name: string, role: string) => {
              const password = randomText(12)
              const found = ok(await copy.from('profiles').select('id').eq('email', email).maybeSingle()) as { id: string } | null
              let id = found?.id
              if (id) ok(await copy.auth.admin.updateUserById(id, { password }))
              else id = (ok(await copy.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name, role } })) as any).user.id as string
              ok(await copy.from('profiles').upsert({ id, name, email, role }, { onConflict: 'id' }))
              ok(await copy.from('teacher_accounts').upsert({ user_id: id, must_change_password: true }, { onConflict: 'user_id' }))
              return { id: id!, password }
            }
            const c = r.config
            const admin = await account(c.admin_email, c.admin_name, 'professor')
            ok(await copy.from('user_roles').upsert({ user_id: admin.id, role: 'super_admin', admin_permissions: null }, { onConflict: 'user_id' }))
            r = await save(r.id, { config: { ...c, admin_id: admin.id } })

            let est = (ok(await copy.from('establishments').select('id').order('created_at').limit(1)) as { id: string }[])[0]?.id
            est ||= await asAdmin(r, 'public.admin_create_establishment($1::jsonb)', [JSON.stringify({ ...c.establishment, name: r.name, slug: r.slug })])
            const director = await account(c.director_email, c.director_name, 'director')
            if (c.director_phone) ok(await copy.from('teacher_accounts').update({ phone: c.director_phone }).eq('user_id', director.id))
            ok(await copy.from('establishment_members').upsert({ user_id: director.id, establishment_id: est, role: 'director', created_by: admin.id }, { onConflict: 'user_id' }))

            // l'application entière porte le nom et les couleurs de l'établissement
            const current = (ok(await copy.from('app_settings').select('data').eq('id', 1).maybeSingle()) as any)?.data || {}
            const e = c.establishment || {}
            const tag = clean(e.tagline, 160)
            ok(await copy.from('app_settings').upsert({
              id: 1, data: {
                ...current,
                identity: { ...current.identity, appName: r.name, shortName: clean(e.short_name, 40) || r.name, tagline: { fr: tag, ar: tag, en: tag }, logoUrl: null, faviconUrl: null },
                ...(e.primary_color ? { theme: { ...current.theme, primary: e.primary_color } } : {}),
              },
            }, { onConflict: 'id' }))
            patch.establishment_id = est
            credentials = [
              { role: 'admin', name: c.admin_name, email: c.admin_email, password: admin.password },
              { role: 'director', name: c.director_name, email: c.director_email, password: director.password, phone: c.director_phone || '' },
            ]
            next()
            break
          }
          case 'build': {
            await netlify('POST', `/sites/${r.site_id}/builds`, { clear_cache: true })
            next(); wait = 20
            break
          }
          case 'publish': {
            const [deploy] = await netlify('GET', `/sites/${r.site_id}/deploys?per_page=1`)
            if (deploy && ['error', 'rejected'].includes(deploy.state)) {
              patch.step = 'build'   // « Réessayer » relance la publication
              throw new Refused(`Netlify n'a pas pu publier le site : ${deploy.error_message || 'voir le journal de publication'}`)
            }
            if (!deploy || deploy.state !== 'ready') { wait = 15; break }
            next()
            break
          }
          default: throw new Refused(`Étape inconnue : ${r.step}`)
        }
        patch.error = null
      } catch (e) {
        patch.error = (e as Error).message || 'Erreur inconnue'
        console.error('installer', r.step, e)
      }
      r = await save(r.id, { ...patch, busy_until: null })
      if (r.status === 'ready' && !r.error) {
        await audit('installation_ready', r.id, { name: r.name, site: r.site_url })
        try { r = await refreshStats(r) } catch (e) { console.error('stats', e) }
      }
      return json({ installation: publicView(r), wait, credentials })
    }

    // --- Suivi des applications installées ---------------------------------------
    if (['refresh', 'set_status', 'extend', 'update', 'reset_access'].includes(action)) {
      let r = await load(body.id)
      if (!['ready', 'suspended'].includes(r.status)) throw new Refused('Installation en cours')
      if (action === 'set_status' || action === 'extend') {
        const change: Record<string, unknown> = {}
        if (action === 'set_status') { change.status = body.status === 'suspended' ? 'suspended' : 'active'; change.suspended_reason = clean(body.reason, 300) }
        else change.ends_at = body.ends_at ? new Date(String(body.ends_at)).toISOString() : null
        await asAdmin(r, 'public.admin_save_establishment($1::uuid, $2::jsonb)', [r.establishment_id, JSON.stringify(change)])
        await audit(`installation_${action}`, r.id, change)
      }
      if (action === 'update') {
        r = await save(r.id, { status: 'updating', step: UPDATE[0], progress: 0, error: null })
        await audit('installation_update', r.id, { from: r.version })
        return json({ installation: publicView(r) })
      }
      if (action === 'reset_access') {
        const email = body.who === 'admin' ? r.config.admin_email : r.config.director_email
        const { service } = JSON.parse(await unseal(r.secrets))
        const copy = createClient(r.supabase_url, service, { auth: { persistSession: false } })
        const { data: p } = await copy.from('profiles').select('id, name').eq('email', email).maybeSingle()
        if (!p) throw new Refused('Ce compte n\'existe plus dans l\'application')
        const password = randomText(12)
        const { error } = await copy.auth.admin.updateUserById(p.id, { password })
        if (error) throw new Refused(error.message)
        await copy.from('teacher_accounts').upsert({ user_id: p.id, must_change_password: true }, { onConflict: 'user_id' })
        await audit('installation_reset_access', r.id, { who: body.who === 'admin' ? 'admin' : 'director' })
        return json({ credentials: [{ role: body.who === 'admin' ? 'admin' : 'director', name: p.name, email, password }] })
      }
      return json({ installation: publicView(await refreshStats(r)) })
    }

    /** Retire la fiche d'ici ; la base et le site ne sont jamais supprimés par l'application */
    if (action === 'forget') {
      const r = await load(body.id)
      if (clean(body.confirm) !== r.name) throw new Refused('Le nom saisi ne correspond pas')
      await db.from('installations').delete().eq('id', r.id)
      await audit('installation_forget', r.id, { name: r.name, supabase_ref: r.supabase_ref, site: r.site_url })
      return json({ success: true })
    }

    return json({ error: 'Action inconnue' }, 400)
  } catch (error) {
    if (error instanceof Refused) return json({ error: error.message }, error.status)
    console.error('installer error:', error)
    return json({ error: (error as Error).message }, 500)
  }
})
