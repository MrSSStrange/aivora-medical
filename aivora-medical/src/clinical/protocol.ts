import { differenceInCalendarDays, parse, parseISO, isValid, addMonths, addDays } from 'date-fns'
import { doctors, services } from '../model'
import type { Plan, RecordNote } from './store'
import type { Fields } from './schema'

// Source indexes point into this fixed teaching case, including a physician's follow-up decision.
export const script = [
  'Расскажите, что вас беспокоит.',
  'По вечерам болит голова. Давит с двух сторон, в висках.',
  'Когда вы впервые это заметили? Как часто повторяется?',
  'Началось три недели назад. Повторяется два или три раза в неделю.',
  'Расскажите о вашей работе. Сколько обычно спите?',
  'Работаю за компьютером. Сплю около шести часов в сутки.',
  'Предлагаю повторный приём через две недели. Согласны?',
  'Да, мне подойдёт.',
]
export const suggestions = [
  { key: 'Жалобы', line: 1, text: 'Давящая головная боль в обеих височных областях по вечерам.' },
  {
    key: 'Анамнез заболевания',
    line: 3,
    text: 'Со слов пациента, симптомы появились три недели назад. Частота — 2–3 раза в неделю.',
  },
  {
    key: 'Анамнез жизни',
    line: 5,
    text: 'Работа за компьютером. Продолжительность сна около 6 часов в сутки.',
  },
  { key: 'Повторный приём', line: 6, text: 'Повторная консультация через 14 дней.' },
]
export type Draft = {
  fields: Fields
  lines: number
  generated: boolean
  decisions: Record<string, 'accepted' | 'rejected' | 'edited'>
  template?: string
  play?: boolean
  versions?: { date: string; fields: Fields }[]
}
export function demoDraft(stage: 'recording' | 'generated' | 'signed'): Draft {
  const accepted = stage === 'signed'
  return {
    lines: stage === 'recording' ? 1 : script.length,
    generated: stage !== 'recording',
    play: stage === 'recording',
    fields: accepted ? Object.fromEntries(suggestions.map((s) => [s.key, s.text])) : {},
    decisions: accepted ? Object.fromEntries(suggestions.map((s) => [s.key, 'accepted'])) : {},
  }
}
export const draftId = (patient: number, doctor: number, visitId: string) =>
  ['aivora', 'draft', patient, doctor, visitId].join(':')
export const clock = (n: number) => '00:' + String(n * 2).padStart(2, '0')
export const freshDraft: Draft = { fields: {}, lines: 0, generated: false, decisions: {} }
export function loadDraft(key: string): Draft {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return JSON.parse(saved)
  } catch {
    /* The editor remains usable without local storage. */
  }
  return freshDraft
}
export function createPlans(record: RecordNote): Plan[] {
  if (!record.signed) return []
  const doctor = doctors[record.doctor]
  const catalog = services.filter((s) => s.specialty === doctor.specialty)
  const repeat = catalog.find((s) => /повтор/i.test(s.name))
  const plans: Plan[] = []
  for (const key of ['Повторный приём', 'Назначения', 'План обследования', 'План лечения']) {
    const rows = (record.fields[key] || '')
      .split(/[\n;]/)
      .map((v) => v.trim())
      .filter(Boolean)
    for (const text of rows) {
      if (/^(нет|отказ|не (показан|треб|назнач|планир)|отсутств)/i.test(text)) continue
      const follow = key === 'Повторный приём'
      const normalized = text
        .replace(/[,.\s]*(?:через|до)\s+.+$/i, '')
        .trim()
        .toLowerCase()
      const item = services.find((s) => s.name.toLowerCase() === normalized) || (follow ? repeat : undefined)
      const service = item?.name || (follow ? 'Повторный приём · ' + doctor.specialty : text)
      if (plans.some((p) => p.service === service)) continue
      const duration = text.match(/через\s*(\d{1,4}|две|три|одну)?\s*(дн|ден|недел|месяц)/i)
      const quantity = duration
        ? Number(duration[1]) || ({ две: 2, три: 3 } as Record<string, number>)[duration[1]] || 1
        : 0
      const unit = duration?.[2].toLowerCase()
      const given = text.match(/\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2}/)?.[0]
      const now = new Date()
      const explicit = given
        ? given.includes('.')
          ? parse(given, 'dd.MM.yyyy', now)
          : parseISO(given)
        : null
      const due =
        explicit && isValid(explicit)
          ? differenceInCalendarDays(explicit, now)
          : unit === 'месяц'
            ? differenceInCalendarDays(addMonths(addDays(now, record.day), quantity), now)
            : record.day + (quantity * (unit === 'недел' ? 7 : 1) || (follow ? 14 : 7))
      const assigned =
        doctors.find(
          (d) =>
            d.specialty === item?.specialty && d.branch === doctor.branch && d.specialty !== doctor.specialty,
        ) ||
        doctors.find((d) => d.specialty === item?.specialty && d.specialty !== doctor.specialty) ||
        doctor
      plans.push({
        id: record.id + ':' + plans.length,
        patient: record.patient,
        doctor: assigned.id,
        day: due,
        defaultDue: !duration && !(explicit && isValid(explicit)),
        status: 'Назначено',
        service,
        cost: item?.price ?? 0,
        source: record.id,
        kind: key,
        description: text,
        serviceId: item?.id,
      })
    }
  }
  return plans
}
