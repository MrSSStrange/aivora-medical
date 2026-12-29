import { addDays, format } from 'date-fns'
import { branches, doctors, isAbsent, money, patients, time, type Visit } from '../model'
import { planStatus, type Plan } from '../clinical/store'
import { type Task } from '../agents'
import { type Thread } from '../store'
import { sum, type Invoice } from './store'

export const date = (day: number) => format(addDays(new Date(), day), 'dd.MM')
export const percent = (part: number, all: number) =>
  all ? ((100 * part) / all).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%' : '—'
export const mean = (total: number, count: number) => (count ? money(Math.round(total / count)) : '—')
export const minutes = (n: number) => (n >= 60 ? Math.floor(n / 60) + ' ч ' : '') + (n % 60) + ' мин'
type Data = { invoices: Invoice[]; visits: Visit[]; plans: Plan[]; threads: Thread[]; tasks: Task[] }
const active = (v: Visit) => v.status !== 'Отменён' && v.status !== 'Не явился'

export function calculate(data: Data, period: number, comparisonOffset = period) {
  const within = (r: { day: number }) => r.day > -period && r.day <= 0
  const days = Array.from({ length: period }, (_, i) => i + 1 - period)
  const paid = data.invoices.filter((i) => i.status === 'Оплачен' && within(i))
  const comparable = data.visits.some((v) => v.day <= 1 - period - comparisonOffset)
  const previous = comparable
    ? data.invoices.filter(
        (i) => i.status === 'Оплачен' && i.day > -period - comparisonOffset && i.day <= -comparisonOffset,
      )
    : []
  const visits = data.visits.filter(within)
  const total = sum(paid)
  const delta = total - sum(previous)
  const completed = visits
    .filter((v) => v.status === 'Завершён')
    .sort((a, b) => a.day - b.day || a.start - b.start)
  const seen = new Set(
    data.visits.filter((v) => v.day <= -period && v.status === 'Завершён').map((v) => v.patient),
  )
  const unique = new Map(completed.map((v) => [v.patient, v]))
  const repeat = [...unique.keys()].filter((id) => seen.has(id)).length
  const latest = new Map<number, number>()
  for (const v of data.visits) {
    if (active(v)) latest.set(v.patient, Math.max(latest.get(v.patient) ?? -Infinity, v.day * 1440 + v.start))
  }
  const missed = [...unique.values()].filter((v) => latest.get(v.patient) === v.day * 1440 + v.start)
  const plans = data.plans.filter(within)
  const tasks = data.tasks.filter(within)
  const threads = data.threads.filter(within)
  const booked = new Set(data.visits.filter(active).map((v) => v.id))
  const converted = threads.filter((t) => t.booked && booked.has(t.booked)).length
  const rated = threads.flatMap((t) => (t.rating == null ? [] : [t.rating]))
  const answered = threads.filter((t) => t.messages.some((m) => m.role !== 'patient')).length
  const lost = threads.filter((t) => t.lost && !t.booked).length
  const daily = days.map((day) => ({
    name: date(day),
    amount: sum(paid.filter((i) => i.day === day)),
    comparison: sum(previous.filter((i) => i.day === day - comparisonOffset)),
  }))
  function group(title: string, ids: number[]) {
    const matches = (entry: { doctor: number }) => ids.includes(entry.doctor)
    const rows = visits.filter(matches)
    const bills = paid.filter(matches)
    const assigned = plans.filter(matches)
    const done = assigned.filter((p) => planStatus(p, data.visits) === 'Выполнено').length
    const used = rows.filter(active).reduce((n, v) => n + v.duration, 0)
    const available = ids.reduce((n, id) => n + days.filter((day) => !isAbsent(id, day)).length * 660, 0)
    const rooms = new Set(ids.map((id) => doctors[id].branch + '/' + doctors[id].room))
    const cancelled = rows.filter((v) => v.status === 'Отменён').length
    const absent = rows.filter((v) => v.status === 'Не явился').length
    const revenue = sum(bills)
    return {
      title,
      used,
      available,
      cancelled,
      absent,
      done,
      revenue,
      payments: bills.length,
      assigned: assigned.length,
      busy: percent(used, available),
      occupancy: percent(used, rooms.size * period * 660),
      progress: percent(done, assigned.length),
      hourly: available ? Math.round(revenue / (available / 60)) : 0,
    }
  }
  return {
    period,
    comparable,
    comparisonOffset,
    paid,
    previous,
    total,
    delta,
    daily,
    visits,
    tasks,
    unique,
    repeat,
    missed,
    threads,
    converted,
    answered,
    lost,
    rated,
    all: group(
      'Вся сеть',
      doctors.map((d) => d.id),
    ),
    branches: branches.map((branch) =>
      group(
        branch,
        doctors.filter((d) => d.branch === branch).map((d) => d.id),
      ),
    ),
    doctors: doctors.map((d) => group(d.name, [d.id])),
    specialties: [...new Set(doctors.map((d) => d.specialty))].map((s) =>
      group(
        s,
        doctors.filter((d) => d.specialty === s).map((d) => d.id),
      ),
    ),
  }
}

export const questions = [
  'Почему снизилась выручка на этой неделе?',
  'У каких врачей больше всего отмен?',
  'Сколько пациентов не записались повторно?',
  'Сколько времени сэкономил ИИ-регистратор?',
  'Какие филиалы работают менее эффективно?',
]
export const intent = (q: string) =>
  /отмен|неяв/.test(q)
    ? 1
    : /повтор|не записал/.test(q)
      ? 2
      : /сэконом|времен|регистратор/.test(q)
        ? 3
        : /филиал|эффектив/.test(q)
          ? 4
          : /выруч|оплат|доход|чек/.test(q)
            ? 0
            : -1
export const source = (kind: number) => ['Счета', 'Расписание', 'Расписание', 'Журнал ИИ', 'Счета'][kind]

type Report = { fact: string; formula: string; hypothesis?: string; headers: string[]; rows: string[][] }
export function report(data: ReturnType<typeof calculate>, kind: number): Report {
  const { paid, previous, total, delta, visits, period, comparisonOffset } = data
  if (kind === 1) {
    const first = Math.max(...data.doctors.map((d) => d.cancelled))
    const leaders = data.doctors.filter((d) => d.cancelled === first && first).map((d) => d.title)
    const rows = visits
      .filter((v) => v.status === 'Отменён')
      .sort(
        (a, b) =>
          data.doctors[b.doctor].cancelled - data.doctors[a.doctor].cancelled ||
          a.doctor - b.doctor ||
          b.day - a.day,
      )
    return {
      fact: first
        ? 'Максимум отмен у врачей — ' + first + '. ' + leaders.join(', ') + '.'
        : 'В этом периоде отмен нет.',
      formula: 'Записи со статусом «Отменён» сгруппированы по врачу. Неявки считаются отдельно.',
      headers: ['Врач', 'Всего отмен у врача', 'Дата', 'Пациент', 'Филиал'],
      rows: rows.map((v) => [
        doctors[v.doctor].name,
        String(data.doctors[v.doctor].cancelled),
        date(v.day) + ', ' + time(v.start),
        patients[v.patient].name,
        doctors[v.doctor].branch,
      ]),
    }
  }
  if (kind === 2)
    return {
      fact: data.missed.length + ' из ' + data.unique.size + ' пациентов без следующей записи.',
      formula:
        'Смотрим последний завершённый визит каждого пациента за период. Проверяем последующие записи по всей сети, исключая отмены и неявки.',
      headers: ['Пациент', 'Последний визит', 'Врач'],
      rows: data.missed.map((v) => [
        patients[v.patient].name,
        date(v.day) + ', ' + time(v.start),
        doctors[v.doctor].name,
      ]),
    }
  if (kind === 3) {
    const tasks = data.tasks.filter((t) => t.agent === 0)
    return {
      fact:
        minutes(tasks.reduce((n, t) => n + t.savedMinutes, 0)) +
        ' по оценке для ' +
        tasks.length +
        ' задач ИИ-регистратора.',
      formula:
        'Сумма расчётных минут из журнала задач регистратора. Демо-оценка, без хронометража в клинике.',
      headers: ['Дата', 'Задача', 'Основание', 'Экономия'],
      rows: tasks.map((t) => [date(t.day), t.action, t.basis, minutes(t.savedMinutes)]),
    }
  }
  if (kind === 4) {
    const ordered = [...data.branches].sort((a, b) => a.hourly - b.hourly)
    return {
      fact:
        'Минимальная выручка за доступный час — ' +
        money(ordered[0].hourly) +
        '. Филиал «' +
        ordered[0].title +
        '».',
      formula: 'Выручка филиала разделена на часы врачей по графику, без перерывов и отсутствий.',
      hypothesis:
        'Разницу могут объяснять структура услуг или загрузка. Для оценки прибыли понадобятся расходы.',
      headers: ['Филиал', 'Выручка', 'Часы', 'За час'],
      rows: ordered.map((b) => [b.title, money(b.revenue), String(b.available / 60), money(b.hourly)]),
    }
  }
  if (!data.comparable)
    return {
      fact: 'Выручка за период — ' + money(total) + '. Для сравнения недостаточно истории.',
      formula: 'Сумма оплаченных счетов после списания баллов, без возвратов.',
      headers: ['Период', 'Оплаты', 'Средний чек', 'Выручка'],
      rows: [[date(1 - period) + '–' + date(0), String(paid.length), mean(total, paid.length), money(total)]],
    }
  const checked = sum(previous)
  const direction =
    delta > 0 ? 'выросла на ' + money(delta) : delta < 0 ? 'снизилась на ' + money(-delta) : 'не изменилась'
  const volume = previous.length
    ? Math.round(((paid.length - previous.length) * checked) / previous.length)
    : 0
  return {
    fact:
      'Выручка ' +
      direction +
      '. ' +
      (previous.length && paid.length
        ? 'Вклад числа оплат — ' + money(volume) + ', среднего чека — ' + money(delta - volume) + '.'
        : 'Нет оплат в одном из периодов для разложения по факторам.'),
    formula:
      'Сумма оплаченных счетов после списания баллов, без возвратов. Изменение числа оплат умножаем на прошлый средний чек. Остаток разницы связан со средним чеком.',
    hypothesis:
      'На средний чек мог повлиять состав услуг. Причина изменения спроса по счетам не определяется.',
    headers: ['Период', 'Оплаты', 'Средний чек', 'Выручка'],
    rows: [
      [date(1 - period) + '–' + date(0), String(paid.length), mean(total, paid.length), money(total)],
      [
        date(1 - period - comparisonOffset) + '–' + date(-comparisonOffset),
        String(previous.length),
        mean(checked, previous.length),
        money(checked),
      ],
    ],
  }
}
