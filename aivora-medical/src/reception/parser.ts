import { differenceInCalendarDays, isValid, parse as parseDate } from 'date-fns'
import { branches, doctors, services } from '../model'

export type Request = {
  specialty: string
  day: number
  branch: string
  after: number
  before?: number
  service?: number
  doctor?: number
}

const normalize = (text: string) => text.toLowerCase().replaceAll('ё', 'е')
const weekdays = ['воскресен', 'понедельн', 'вторник', 'среду', 'четверг', 'пятниц', 'суббот']
function dateIn(text: string) {
  if (text.includes('послезавтра')) return 2
  if (text.includes('завтра')) return 1
  if (text.includes('сегодня')) return 0
  const days = text.match(/через (\d{1,2}) (?:дн|ден)/)
  if (days) return +days[1]
  const weekday = weekdays.findIndex((day) => text.includes(day))
  const now = new Date()
  if (weekday !== -1) return (weekday - now.getDay() + 7) % 7 || 7
  const explicit = text.match(/\b(\d{1,2}\.\d{1,2})(\.\d{4})?\b/)
  if (explicit) {
    const date = parseDate(explicit[0], explicit[2] ? 'd.M.yyyy' : 'd.M', now)
    if (isValid(date)) {
      if (!explicit[2] && differenceInCalendarDays(date, now) < 0) date.setFullYear(date.getFullYear() + 1)
      return differenceInCalendarDays(date, now)
    }
  }
}

const aliases: Record<string, string> = {
  лор: 'оториноларинголог',
  окулист: 'офтальмолог',
  зубн: 'стоматолог',
  невропатолог: 'невролог',
  терапевт: 'терапевт',
  узи: 'узи',
}

// Только совпадения с локальным прайсом, без генерации услуг и цен.
export function matchServices(input: string) {
  const text = normalize(input)
  const terms = text
    .split(/[^а-я0-9]+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        !/^(?:хочу|можно|есть|сколько|стои|цен|запис|завтра|сегодня|нуж|подск|пожалуйст|после|прайс)/.test(t),
    )
  if (!terms.length) return []
  return services
    .map((service) => {
      const name = normalize(service.name)
      const points = text.includes(name)
        ? 100
        : terms.reduce(
            (n, term) => n + (name.includes(term.length > 4 ? term.slice(0, -1) : term) ? 1 : 0),
            0,
          )
      return { service, points }
    })
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points)
    .map((x) => x.service)
}

export function parse(input: string, branch: string, previous?: Request): Request | undefined {
  const text = normalize(input)
  const person = doctors.find((d) => {
    const surname = normalize(d.name.split(' ')[1])
    return text.includes(surname.replace(/а$/, ''))
  })
  const specialties = [...new Set(doctors.map((d) => d.specialty))]
  const matched =
    specialties
      .slice()
      .sort((a, b) => b.length - a.length)
      .find((s) => text.includes(normalize(s))) ??
    specialties.find((s) =>
      Object.entries(aliases).some(([alias, name]) => normalize(s).includes(name) && text.includes(alias)),
    )
  const options = matchServices(text)
  const service = options.find(
    (s) =>
      (!matched || s.specialty === matched) &&
      (text.includes(normalize(s.name)) || /первичн|повторн|расширенн|экг|узи|осмотр|исследован/.test(text)),
  )
  const specialty = person?.specialty ?? matched ?? service?.specialty ?? previous?.specialty
  if (!specialty) return
  const preferred = branches.find((x) => text.includes(normalize(x).slice(0, 4)))
  const target = person?.branch ?? preferred ?? previous?.branch ?? branch
  const cleanTime = text
    .replace(/через \d+ (?:дн[а-я]*|ден[а-я]*)/, '')
    .replace(/до\s*\d{1,2}(?::\d{2})?/, '')
  const tm = cleanTime.match(/(?:^|\s)(после|с|в|к)?\s*([01]?\d|2[0-3])(?::([0-5]\d))?(?=\s|[,!?]|$)/)
  const until = text.match(/до\s*([01]?\d|2[0-3])(?::([0-5]\d))?/)
  const after = tm
    ? Number(tm[2]) * 60 + Number(tm[3] || 0) + Number(tm[1] === 'после')
    : /вечер/.test(text)
      ? 17 * 60
      : /днем|обед/.test(text)
        ? 14 * 60
        : 9 * 60
  const before = until
    ? Number(until[1]) * 60 + Number(until[2] || 0)
    : /утр/.test(text)
      ? 12 * 60
      : undefined
  return {
    specialty,
    day: dateIn(text) ?? previous?.day ?? 1,
    branch: target,
    after,
    before,
    service: service?.id ?? (specialty === previous?.specialty ? previous?.service : undefined),
    doctor: person?.id,
  }
}

export function intention(input: string) {
  const text = normalize(input)
  if (
    /болит|болею|болят|боль(?!ш)|лекарств|диагноз|лечить|таблетк|симптом|температур|кровотеч|задыха|одышк|сыпь|тошнит|кашель|кашля|головокруж|онемел|обморок|что (делать|выпить|принять|принимать)|посовет|порекоменд|препарат|назначь|дозиров|какому врачу|подготови|норма ли|результат.*анализ|анализ.*знач|можно ли.*(приним|пить)|как (снизить|повысить|леч|вылеч|облегчить)|противопоказ/.test(
      text,
    )
  )
    return 'medical'
  if (
    /давлени|расшифр|интерпрет|показател|гемоглобин|как.*лечени|курс лечени/.test(text) &&
    !/стои|цен[ау]|запис|прайс/.test(text)
  )
    return 'medical'
  if (/оператор|администратор|человек|жалоб|претензи|сотрудник/.test(text)) return 'staff'
  if (/отмен|не приду|не смогу прийти/.test(text)) return 'cancel'
  if (/перене|перенос|другое время|перезапис|сдвин|поменя|изменить (дат|врем)/.test(text)) return 'move'
  if (/лист ожид|если освободи/.test(text)) return 'wait'
  if (/стоим|стоит|цена|цену|прайс|сколько.*руб/.test(text)) return 'price'
  if (/запис|консультац|прием|окн|свободн|мест[ао]|завтра|сегодня|после|\d+:\d+/.test(text)) return 'book'
  return 'clarify'
}
