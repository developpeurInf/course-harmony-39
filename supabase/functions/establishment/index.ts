// Espace établissement : création et gestion des comptes (direction, professeurs, élèves, chauffeurs).
// Seule cette fonction utilise la clé de service. Avant chaque action elle vérifie, avec les
// mêmes règles que la base (dir_can / has_admin_permission), que l'appelant a le droit demandé
// ET que la personne visée appartient bien à son établissement.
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

// Mot de passe lisible (sans 0/O/1/l)
function generatePassword(length = 10): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => chars[b % chars.length]).join('')
}
const alreadyExists = (msg = '') => /already|registered|exists/i.test(msg)
const clean = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max)

type Role = 'director' | 'vice_director' | 'teacher' | 'driver' | 'escort'
/** Chauffeurs et accompagnateurs : identifiant simple, sans adresse e-mail */
const isStaff = (role: Role) => role === 'driver' || role === 'escort'
/** Nombre maximal de comptes par appel : l'écran envoie les longues listes en plusieurs fois */
const MAX_BATCH = 50

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
    })
    const { data: who, error: whoError } = await asCaller.auth.getUser()
    if (whoError || !who?.user) return json({ error: 'Non connecté' }, 401)
    const callerId = who.user.id
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

    const body = await req.json()
    const action = String(body?.action || '')

    // demandé au nom de l'appelant : la double authentification, si elle est exigée, est vérifiée aussi
    const { data: isAdmin } = await asCaller.rpc('has_admin_permission', { p_key: 'admin.establishments.manage' })
    const { data: me } = await admin.from('establishment_members').select('establishment_id, role').eq('user_id', callerId).maybeSingle()
    // Établissement concerné : choisi par l'administration, sinon toujours celui de l'appelant
    const est: string = isAdmin === true && body.establishment_id ? String(body.establishment_id) : me?.establishment_id || ''
    if (!est) throw new Refused('Permission refusée', 403)

    const need = async (key: string) => {
      if (isAdmin === true) return
      const { data } = await admin.rpc('dir_can', { p_key: key, uid: callerId })
      if (data !== true) throw new Refused('Action non autorisée pour votre compte', 403)
    }
    const log = (what: string, target: string | null, details: Record<string, unknown> | null = null) =>
      admin.rpc('est_log_add', { p_est: est, p_action: what, p_target: target, p_details: details, p_actor: callerId })
    const keyFor = (role: Role) => (role === 'teacher' ? 'dir.teachers.manage' : isStaff(role) ? 'dir.transport.manage' : 'dir.team.manage')
    const kind = (role: Role) => (role === 'teacher' || isStaff(role) ? role : 'team')

    /** Membre de cet établissement sur lequel l'appelant a le droit d'agir */
    const member = async (userId: unknown) => {
      const { data } = await admin.from('establishment_members').select('user_id, role').eq('user_id', String(userId || ''))
        .eq('establishment_id', est).maybeSingle()
      if (!data) throw new Refused('Compte introuvable dans votre établissement', 404)
      if (data.user_id === callerId) throw new Refused('Vous ne pouvez pas faire cette action sur votre propre compte')
      if (data.role === 'director' && isAdmin !== true) throw new Refused('Seule l\'administration peut gérer le compte du directeur', 403)
      await need(keyFor(data.role as Role))
      const { data: p } = await admin.from('profiles').select('name, email').eq('id', data.user_id).maybeSingle()
      return { id: data.user_id as string, role: data.role as Role, name: (p?.name as string) || '' }
    }
    /** Élèves de cet établissement parmi ces identifiants */
    const students = async (ids: unknown) => {
      const list = Array.isArray(ids) ? ids.map(String).slice(0, MAX_BATCH) : []
      const { data } = await admin.from('establishment_students').select('student_id').eq('establishment_id', est).in('student_id', list)
      const found = (data || []).map((s: { student_id: string }) => s.student_id)
      if (!list.length || found.length !== new Set(list).size) throw new Refused('Élève introuvable dans votre établissement', 404)
      const { data: profiles } = await admin.from('profiles').select('id, name, username').in('id', found).eq('role', 'student')
      return (profiles || []) as { id: string; name: string; username: string | null }[]
    }

    // --- Direction et professeurs -------------------------------------------------
    if (action === 'create_members') {
      const role: Role = body.role === 'director' || body.role === 'vice_director' ? body.role : 'teacher'
      if (role === 'director' && isAdmin !== true) throw new Refused('Seule l\'administration peut créer un directeur', 403)
      await need(keyFor(role))
      const rows = (Array.isArray(body.members) ? body.members : []).slice(0, MAX_BATCH)
      if (!rows.length) throw new Refused('Aucun compte à créer')

      // Un vice-directeur ne reçoit jamais plus de droits que la personne qui le crée
      let permissions: string[] | null = null
      if (role === 'vice_director' && Array.isArray(body.permissions)) {
        permissions = []
        for (const key of body.permissions.map(String)) {
          if (isAdmin === true) { permissions.push(key); continue }
          const { data } = await admin.rpc('dir_can', { p_key: key, uid: callerId })
          if (data === true) permissions.push(key)
        }
      } else if (role === 'vice_director' && isAdmin !== true) {
        permissions = []
      }

      const created: Record<string, unknown>[] = []
      const errors: { name: string; error: string }[] = []
      for (const row of rows) {
        const name = clean(row.name)
        const email = clean(row.email, 160).toLowerCase()
        const password = clean(row.password, 72) || generatePassword()
        const fail = (error: string) => errors.push({ name: name || email, error })
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fail('Nom et e-mail valides obligatoires'); continue }
        if (password.length < 6) { fail('Mot de passe : 6 caractères minimum'); continue }
        const accountRole = role === 'teacher' ? 'professor' : 'director'
        const { data: user, error } = await admin.auth.admin.createUser({
          email, password, email_confirm: true, user_metadata: { name, role: accountRole },
        })
        if (error || !user?.user) { fail(alreadyExists(error?.message) ? 'Un compte existe déjà avec cet e-mail' : error?.message || 'Création impossible'); continue }
        const uid = user.user.id
        const steps = [
          () => admin.from('profiles').upsert({ id: uid, name, email, role: accountRole }, { onConflict: 'id' }),
          () => admin.from('teacher_accounts').upsert({
            user_id: uid, must_change_password: true, created_by: callerId, phone: clean(row.phone, 40) || null, subject: clean(row.subject, 60) || null,
          }, { onConflict: 'user_id' }),
          () => admin.from('establishment_members').insert({ user_id: uid, establishment_id: est, role, permissions, created_by: callerId }),
        ]
        let stepError = ''
        for (const step of steps) {
          const { error: e } = await step()
          if (e) { stepError = e.message; break }
        }
        if (stepError) {
          // limite atteinte ou autre refus de la base : aucun compte à moitié créé
          await admin.auth.admin.deleteUser(uid)
          fail(stepError)
          continue
        }
        created.push({ user_id: uid, name, email, password })
        await log(role === 'teacher' ? 'teacher.create' : 'team.create', name, { email, role })
      }
      return json({ success: created.length > 0, created, errors })
    }

    if (action === 'update_member') {
      const m = await member(body.user_id)
      const name = clean(body.name)
      // l'identifiant d'un chauffeur ne change pas : son adresse technique n'est jamais une vraie adresse
      const email = isStaff(m.role) ? '' : clean(body.email, 160).toLowerCase()
      if (email) {
        const { error } = await admin.auth.admin.updateUserById(m.id, { email, email_confirm: true })
        if (error) throw new Refused(alreadyExists(error.message) ? 'Cet e-mail est déjà utilisé' : error.message)
      }
      const patch: Record<string, string> = {}
      if (name) patch.name = name
      if (email) patch.email = email
      if (Object.keys(patch).length) await admin.from('profiles').update(patch).eq('id', m.id)
      const { error } = await admin.from('teacher_accounts').upsert({
        user_id: m.id, phone: clean(body.phone, 40) || null, subject: clean(body.subject, 60) || null,
      }, { onConflict: 'user_id' })
      if (error) throw new Refused(error.message)
      await log(`${kind(m.role)}.update`, name || m.name)
      return json({ success: true })
    }

    if (action === 'reset_password') {
      const m = await member(body.user_id)
      const password = clean(body.password, 72) || generatePassword()
      const { error } = await admin.auth.admin.updateUserById(m.id, { password })
      if (error) throw new Refused(error.message)
      await admin.from('teacher_accounts').upsert({ user_id: m.id, must_change_password: true }, { onConflict: 'user_id' })
      await log(`${kind(m.role)}.password`, m.name)
      return json({ success: true, password })
    }

    if (action === 'set_status') {
      const m = await member(body.user_id)
      const status = body.status === 'suspended' ? 'suspended' : 'active'
      const { error } = await admin.from('teacher_accounts').upsert({
        user_id: m.id, status, suspended_reason: status === 'suspended' ? clean(body.reason, 300) || null : null,
      }, { onConflict: 'user_id' })
      if (error) throw new Refused(error.message)
      await admin.auth.admin.updateUserById(m.id, { ban_duration: status === 'suspended' ? '876000h' : 'none' })
      await log(status === 'suspended' ? 'member.suspend' : 'member.reactivate', m.name, body.reason ? { reason: clean(body.reason, 300) } : null)
      return json({ success: true })
    }

    if (action === 'remove_member') {
      const m = await member(body.user_id)
      const { data: targetIsAdmin } = await admin.rpc('is_admin', { uid: m.id })
      if (targetIsAdmin === true) throw new Refused('Ce compte fait partie de l\'équipe d\'administration')
      // Suppression « douce » : les classes, cours et résultats restent, à réaffecter à un autre professeur
      const { error } = await admin.from('teacher_accounts').upsert({
        user_id: m.id, status: 'deleted', deleted_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
      if (error) throw new Refused(error.message)
      const { error: delError } = await admin.auth.admin.deleteUser(m.id, true)
      if (delError) await admin.auth.admin.updateUserById(m.id, { ban_duration: '876000h' })
      await log(`${kind(m.role)}.remove`, m.name)
      return json({ success: true })
    }

    // --- Chauffeurs et accompagnateurs : identifiant simple, sans adresse e-mail -------------------------
    if (action === 'create_driver') {
      await need('dir.transport.manage')
      const role = body.role === 'escort' ? 'escort' : 'driver'
      const name = clean(body.name)
      const username = clean(body.username, 40).toLowerCase()
      const password = clean(body.password, 72) || generatePassword(8)
      if (!name) throw new Refused('Nom obligatoire')
      if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) throw new Refused('Identifiant : 3 caractères minimum, lettres sans accent, chiffres, point ou tiret')
      if (password.length < 6) throw new Refused('Mot de passe : 6 caractères minimum')
      const { data: user, error } = await admin.auth.admin.createUser({
        email: `${username}@driver.internal`, password, email_confirm: true, user_metadata: { name, role },
      })
      if (error || !user?.user) throw new Refused(alreadyExists(error?.message) ? 'Cet identifiant est déjà utilisé : ajoutez un chiffre ou le nom de l\'école' : error?.message || 'Création impossible')
      const uid = user.user.id
      const steps = [
        () => admin.from('profiles').upsert({ id: uid, name, email: `${username}@driver.internal`, role }, { onConflict: 'id' }),
        () => admin.from('teacher_accounts').upsert({ user_id: uid, must_change_password: true, created_by: callerId, phone: clean(body.phone, 40) || null }, { onConflict: 'user_id' }),
        () => admin.from('establishment_members').insert({ user_id: uid, establishment_id: est, role, permissions: [], created_by: callerId }),
      ]
      for (const step of steps) {
        const { error: e } = await step()
        if (e) {
          await admin.auth.admin.deleteUser(uid)  // aucun compte à moitié créé
          throw new Refused(e.message)
        }
      }
      await log(`${role}.create`, name)
      return json({ success: true, created: { user_id: uid, name, username, password } })
    }

    // --- Élèves -------------------------------------------------------------------
    if (action === 'create_students') {
      await need('dir.students.manage')
      const rows = (Array.isArray(body.students) ? body.students : []).slice(0, MAX_BATCH)
      if (!rows.length) throw new Refused('Aucun élève à créer')
      const classId = body.class_id ? String(body.class_id) : null
      if (classId) {
        const { data: c } = await admin.from('establishment_classes').select('id').eq('id', classId).eq('establishment_id', est).is('archived_at', null).maybeSingle()
        if (!c) throw new Refused('Classe introuvable dans votre établissement', 404)
      }
      const emailOf = (username: string) => `${username}@student.internal`
      const wanted = rows.map((r: { username?: string }) => clean(r.username, 60)).filter(Boolean)
      const known = new Map<string, string>()
      const { data: existing } = await admin.from('profiles').select('id, email')
        .in('email', Array.from(new Set(wanted.flatMap((u: string) => [emailOf(u), emailOf(u).toLowerCase()]))))
      for (const p of existing || []) known.set(String(p.email).toLowerCase(), p.id)
      const { data: ours } = known.size
        ? await admin.from('establishment_students').select('student_id').eq('establishment_id', est).in('student_id', Array.from(known.values()))
        : { data: [] }
      const mine = new Set((ours || []).map((s: { student_id: string }) => s.student_id))

      const created: Record<string, unknown>[] = []
      const errors: { name: string; username: string; error: string }[] = []
      let moved = 0
      for (const row of rows) {
        const name = clean(row.name)
        const username = clean(row.username, 60)
        const fail = (error: string) => errors.push({ name, username, error })
        if (!name || !/^[A-Za-z0-9._-]{3,60}$/.test(username)) { fail('Nom et identifiant (lettres et chiffres) obligatoires'); continue }
        const email = emailOf(username)
        const existingId = known.get(email.toLowerCase())
        if (existingId) {
          // Compte d'un autre professeur ou établissement : jamais repris ni modifié
          if (!mine.has(existingId)) { fail('Cet identifiant est déjà utilisé dans un autre espace'); continue }
          if (!classId) { fail('Cet élève existe déjà dans votre établissement'); continue }
          const { error } = await admin.rpc('est_place_student', { p_est: est, p_student: existingId, p_class: classId, p_actor: callerId })
          if (error) fail(error.message)
          else moved++
          continue
        }
        const password = clean(row.password, 72) || generatePassword(8)
        if (password.length < 6) { fail('Mot de passe : 6 caractères minimum'); continue }
        const { data: user, error } = await admin.auth.admin.createUser({
          email, password, email_confirm: true, user_metadata: { name, username, role: 'student' },
        })
        if (error || !user?.user) { fail(alreadyExists(error?.message) ? 'Cet identifiant est déjà utilisé' : error?.message || 'Création impossible'); continue }
        const uid = user.user.id
        known.set(email.toLowerCase(), uid)
        const { error: profileError } = await admin.from('profiles').upsert({
          id: uid, name, email, username, temporary_password: password, role: 'student',
        }, { onConflict: 'id' })
        const placeError = profileError
          || (await admin.rpc('est_place_student', { p_est: est, p_student: uid, p_class: classId, p_actor: callerId })).error
        if (placeError) {
          await admin.auth.admin.deleteUser(uid)
          known.delete(email.toLowerCase())
          fail(placeError.message)
          continue
        }
        mine.add(uid)
        created.push({ id: uid, name, username, password })
      }
      if (created.length || moved) await log('student.create', created.length === 1 && !moved ? String(created[0].name) : null, { created: created.length, moved })
      return json({ success: created.length + moved > 0, created, moved, errors })
    }

    if (action === 'reset_student_passwords') {
      await need('dir.students.manage')
      const list = await students(body.student_ids)
      const reset: Record<string, unknown>[] = []
      const errors: { name: string; error: string }[] = []
      for (const s of list) {
        const password = generatePassword(8)
        const { error } = await admin.auth.admin.updateUserById(s.id, { password })
        if (error) { errors.push({ name: s.name, error: error.message }); continue }
        await admin.from('profiles').update({ temporary_password: password }).eq('id', s.id)
        reset.push({ id: s.id, name: s.name, username: s.username, password })
      }
      await log('student.password', list.length === 1 ? list[0].name : null, { count: reset.length })
      return json({ success: reset.length > 0, reset, errors })
    }

    if (action === 'delete_students') {
      await need('dir.students.manage')
      const list = await students(body.student_ids)
      const errors: { name: string; error: string }[] = []
      for (const s of list) {
        const { error } = await admin.auth.admin.deleteUser(s.id)
        if (error) errors.push({ name: s.name, error: error.message })
      }
      await log('student.delete', list.length === 1 ? list[0].name : null, { count: list.length - errors.length })
      return json({ success: errors.length < list.length, deleted: list.length - errors.length, errors })
    }

    return json({ error: 'Action inconnue' }, 400)
  } catch (error) {
    if (error instanceof Refused) return json({ error: error.message }, error.status)
    console.error('establishment error:', error)
    return json({ error: (error as Error).message }, 500)
  }
})
