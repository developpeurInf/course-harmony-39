/** Notifications envoyées aux parents. Le bloc « messages » est repris tel quel dans supabase/functions/transport-push/index.ts. */
// <messages>
export type PushKind = 'start' | 'near' | 'here' | 'late' | 'boarded_late' | 'left' | 'school' | 'home' | 'issue' | 'announce'
export interface PushData { eta?: string; at?: string; min?: number; count?: number; planned?: string; issue?: string; title?: string; body?: string }
export function pushMessage(kind: PushKind, d: PushData, child: string, direction: 'to' | 'from', lang: string, now = Date.now()): { title: string; body: string } {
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
