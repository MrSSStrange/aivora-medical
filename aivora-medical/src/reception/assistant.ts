import { clearWaiting } from './waitlist'
import { addTask, agentMode, canAI } from '../agents'
import {
  conflict,
  dayLabel,
  doctors,
  money,
  patients,
  primaryService,
  services,
  time,
  windows,
  type Visit,
} from '../model'
import { checks, now, useApp, type Message, type Thread } from '../store'
import { intention, matchServices, parse, type Request } from './parser'

const response = (text: string): Message => ({ role: 'ai', text, stamp: now() })
const clear = {
  summary: undefined,
  lost: false,
  suggestion: undefined,
  choice: undefined,
  cancelId: undefined,
  editId: undefined,
  pendingAction: undefined,
}
export const activeVisit = (v: Visit) =>
  v.day >= 0 && !['Отменён', 'Завершён', 'Не явился', 'На приёме'].includes(v.status)
export const visitText = (v: Visit) => doctors[v.doctor].name + ' · ' + dayLabel(v.day) + ', ' + time(v.start)
export const permitted = () => canAI(0, 'Диалоги') && agentMode(0) !== 'manual'
export const modeFor = (t: Thread) => (permitted() ? Math.max(t.mode, agentMode(0) === 'review' ? 1 : 0) : 2)

export function findOffers(visits: Visit[], patient: number, r: Request, move?: Visit) {
  const available = doctors.filter(
    (d) =>
      d.specialty === r.specialty && d.branch === r.branch && (r.doctor === undefined || r.doctor === d.id),
  )
  const now = new Date()
  const earliest = r.day === 0 ? Math.max(r.after, now.getHours() * 60 + now.getMinutes() + 1) : r.after
  if (r.day < 0) return []
  const candidates = visits.filter((v) => v.day === r.day)
  return available
    .map((d) => {
      const slots = windows(
        candidates,
        d.id,
        r.day,
        earliest,
        patient,
        move?.duration ?? 30,
        move?.id,
      ).filter(
        (start) =>
          (r.before === undefined || start < r.before) &&
          !(move && move.doctor === d.id && move.day === r.day && move.start === start),
      )
      return { d, slots }
    })
    .filter((x) => x.slots.length)
}

function proposed(t: Thread, patch: Partial<Thread>, text: string, action: string, source: string) {
  const s = useApp.getState()
  const review = modeFor(t) === 1
  s.changeThread(t.id, {
    ...clear,
    request: undefined,
    outcome: undefined,
    ...patch,
    steps: [...t.steps, ...(patch.steps ?? []), ...(review ? ['Ожидает проверки сотрудником'] : [])],
    messages: review ? t.messages : [...t.messages, response(text)],
    suggestion: review ? text : undefined,
  })
  addTask(0, review ? 'Предложение · ' + action : action, source + ' · ' + patients[t.id].name)
}

function handoff(t: Thread, reason: string, medical = false) {
  const s = useApp.getState()
  const text = medical
    ? 'Передаю вопрос медицинскому сотруднику клиники.'
    : 'Передаю обращение сотруднику регистратуры.'
  s.changeThread(t.id, {
    ...clear,
    mode: 2,
    request: undefined,
    outcome: medical ? 'Медсотрудник' : 'Сотрудник',
    steps: [...t.steps, medical ? 'Передано медицинскому сотруднику' : reason],
    messages: [...t.messages, response(text)],
  })
  addTask(0, text, 'Диалог · ' + reason, undefined, 'handoff')
}

export function processMessage(id: number, messages: Message[]) {
  const s = useApp.getState()
  const t = s.threads[id]
  if (!t || t.messages !== messages || modeFor(t) === 2) return
  const input = messages.at(-1)!.text
  const aim = intention(input)
  if (aim === 'medical') return handoff(t, 'Вопрос требует клинического решения', true)
  if (aim === 'staff') return handoff(t, 'Запрос пациента')
  if (aim === 'price') {
    if (!canAI(0, 'Прайс-лист')) return handoff(t, 'Нет доступа к прайс-листу')
    const r = parse(input, s.branch)
    const matches = matchServices(input).filter((x) => !r || x.specialty === r.specialty)
    const options =
      r?.service !== undefined
        ? [services[r.service]]
        : r && (!matches.length || /консультаци/.test(input.toLowerCase()))
          ? services.filter((x) => x.specialty === r.specialty)
          : matches
    const list = options.slice(0, 3).map((x) => x.name + ' — ' + money(x.price))
    return proposed(
      t,
      { steps: ['Проверен прайс-лист'], outcome: 'Стоимость' },
      list.length
        ? list.join('\n') + '\nХотите подобрать время?'
        : 'Уточните название услуги или специальность врача.',
      'Поиск услуг и цен',
      'Прайс-лист · ' + (list.join(', ') || 'Нет совпадений'),
    )
  }
  if (!canAI(0, 'Расписание')) return handoff(t, 'Нет доступа к расписанию')
  if (/^(да[,! ]*)?подтверждаю[.! ]*$/i.test(input) && modeFor(t) === 0 && !t.suggestion) {
    if (t.choice) return confirmBooking(t, true)
    if (t.cancelId) return cancelBooking(t)
    if (t.pendingAction === 'wait' && t.request) return addWaiting(t, t.request)
  }
  const history = s.visits
    .filter((v) => v.patient === id && activeVisit(v))
    .sort((a, b) => a.day - b.day || a.start - b.start)
  const target = history.find((v) => v.id === t.booked) ?? history[0]
  if (aim === 'move' || aim === 'cancel') {
    if (!target)
      return proposed(
        t,
        { steps: ['Нет предстоящих записей'] },
        'Не нашла предстоящих записей. Уточните дату приёма или попросите пригласить сотрудника.',
        'Запись не найдена',
        'Расписание',
      )
    if (history.length > 1 && !history.some((v) => v.id === t.booked))
      return proposed(
        t,
        { pendingAction: aim, steps: ['Найдено записей: ' + history.length] },
        'Уточните, пожалуйста, какую запись ' + (aim === 'move' ? 'перенести.' : 'отменить.'),
        'Выбор записи',
        'Расписание',
      )
    return prepareChange(t, target, aim)
  }
  const priorQuestion = t.messages
    .slice(0, -1)
    .reverse()
    .find((m) => m.role === 'patient')
  const afterPrice =
    t.outcome === 'Стоимость' && priorQuestion ? parse(priorQuestion.text, s.branch) : undefined
  const r = parse(input, s.branch, t.request ?? afterPrice)
  if (
    !r ||
    (aim === 'clarify' &&
      !parse(input, s.branch) &&
      !(afterPrice && /^да[.! ]*$/i.test(input)) &&
      !/утр|вечер|центр|север|парк/.test(input.toLowerCase()))
  ) {
    const unclear = t.steps.at(-1) === 'Запрошено уточнение'
    if (unclear) return handoff(t, 'Повторное уточнение')
    return proposed(
      t,
      { steps: ['Запрошено уточнение'] },
      'Уточните, к какому специалисту хотите записаться, в какой день и в какое время.',
      'Запрошено уточнение',
      'Диалог',
    )
  }
  if (aim === 'wait')
    return proposed(
      t,
      { request: r, pendingAction: 'wait', steps: ['Проверены пожелания пациента'] },
      'Добавить в лист ожидания? ' + r.specialty + ', ' + dayLabel(r.day) + ', филиал «' + r.branch + '».',
      'Предложен лист ожидания',
      'Диалог и расписание',
    )
  const available = findOffers(s.visits, t.id, r)
  const message =
    'Проверила расписание на ' +
    dayLabel(r.day) +
    '. Филиал «' +
    r.branch +
    '». ' +
    (available.length
      ? 'Выберите удобное время.'
      : 'Подходящего времени нет. Могу проверить другие филиалы или добавить вас в лист ожидания.')
  proposed(
    t,
    {
      request: r,
      booked: undefined,
      steps: available.length ? checks : [...checks.slice(0, -1), 'Нет подходящих окон'],
    },
    message,
    'Подбор времени',
    'Расписание · ' + r.specialty + ' · ' + dayLabel(r.day) + ' · ' + r.branch,
  )
}

export function prepareChange(t: Thread, v: Visit, action: 'move' | 'cancel') {
  if (action === 'cancel') {
    proposed(
      t,
      { booked: v.id, cancelId: v.id, steps: ['Найдена запись для отмены'] },
      'Отменить запись? ' + visitText(v),
      'Запрошено подтверждение отмены',
      'Расписание · ' + visitText(v),
    )
    return
  }
  const d = doctors[v.doctor]
  const last = t.messages.filter((m) => m.role === 'patient').at(-1)?.text ?? ''
  const old = {
    specialty: d.specialty,
    branch: d.branch,
    day: Math.max(1, v.day),
    after: 540,
    service: v.service,
  }
  const r = parse(last, d.branch, old) ?? old
  if (r.specialty !== old.specialty) return handoff(t, 'Перенос между специальностями')
  proposed(
    t,
    { booked: v.id, editId: v.id, request: r, steps: ['Проверено время для переноса'] },
    'Текущая запись: ' +
      visitText(v) +
      '. Выберите новое время. Исходная запись сохранится до подтверждения.',
    'Предложен перенос',
    'Расписание · ' + visitText(v),
  )
}

export function confirmBooking(t: Thread, typed = false) {
  const s = useApp.getState()
  const c = t.choice
  const r = t.request
  if (!c || !r || modeFor(t) === 2 || !canAI(0, 'Расписание')) return
  const old = s.visits.find((v) => v.id === t.editId && v.patient === t.id && activeVisit(v))
  if (t.editId && !old) return handoff(t, 'Исходная запись изменилась')
  const duration = old?.duration ?? 30
  const issue = conflict(s.visits, c, duration, t.id, old?.id)
  if (issue) {
    s.changeThread(t.id, {
      choice: undefined,
      steps: [...t.steps, issue],
      messages: [...t.messages, response('Время занято. Пожалуйста, выберите другое окно.')],
    })
    addTask(0, 'Запись не создана', 'Расписание · ' + issue, undefined, 'error')
    s.notify('Время занято. Выберите другое окно.')
    return
  }
  const id = old?.id ?? crypto.randomUUID()
  const label = old ? 'Запись перенесена' : 'Запись подтверждена'
  const updated = {
    ...old,
    ...c,
    id,
    service: old?.service ?? r.service ?? primaryService(c.doctor).id,
    patient: t.id,
    duration,
    status: 'Подтверждён',
  }
  s.save(updated)
  clearWaiting(updated)
  const msg: Message = {
    role: 'patient',
    text: 'Подтверждаю ' + (old ? 'перенос' : 'запись') + ' на ' + time(c.start) + '.',
    stamp: now(),
  }
  s.changeThread(t.id, {
    ...clear,
    booked: id,
    outcome: 'Записан',
    steps: [...t.steps, label, 'Напоминание запланировано'],
    messages: [
      ...t.messages,
      ...(typed ? [] : [msg]),
      response(
        label +
          '. Будем ждать вас ' +
          dayLabel(c.day) +
          ' в ' +
          time(c.start) +
          '! Врач — ' +
          doctors[c.doctor].name +
          '.',
      ),
    ],
  })
  addTask(
    0,
    label,
    'Расписание · ' + patients[t.id].name + ' · ' + dayLabel(c.day) + ', ' + time(c.start),
    modeFor(t) === 1 ? 'Администратор' : 'Пациент',
  )
}

export function cancelBooking(t: Thread) {
  const s = useApp.getState()
  const old = s.visits.find((v) => v.id === t.cancelId && v.patient === t.id && activeVisit(v))
  if (!old || !canAI(0, 'Расписание')) return handoff(t, 'Нельзя отменить запись')
  s.save({ ...old, status: 'Отменён' })
  s.changeThread(t.id, {
    ...clear,
    booked: undefined,
    outcome: 'Отменено',
    request: undefined,
    steps: [...t.steps, 'Запись отменена'],
    messages: [...t.messages, response('Запись отменена. ' + visitText(old))],
  })
  addTask(
    0,
    'Отмена записи',
    'Расписание · ' + visitText(old),
    modeFor(t) === 1 ? 'Администратор' : 'Пациент',
  )
}

export function addWaiting(t: Thread, r: Request) {
  const s = useApp.getState()
  const entry = { patient: t.id, branch: r.branch, day: r.day, specialty: r.specialty, after: r.after }
  const other = s.waitlist.filter(
    (w) => !(w.patient === t.id && w.day === r.day && w.branch === r.branch && w.specialty === r.specialty),
  )
  s.set({ waitlist: [entry, ...other] })
  s.changeThread(t.id, {
    ...clear,
    outcome: 'Лист ожидания',
    request: undefined,
    steps: [...t.steps, 'Добавлен в лист ожидания'],
    messages: [
      ...t.messages,
      response(
        'Добавила вас в лист ожидания. ' + r.specialty + ' · ' + dayLabel(r.day) + ' · ' + r.branch + '.',
      ),
    ],
  })
  addTask(
    0,
    'Добавлен в лист ожидания',
    'Диалог · ' + patients[t.id].name,
    modeFor(t) === 1 ? 'Администратор' : 'Пациент',
  )
}
