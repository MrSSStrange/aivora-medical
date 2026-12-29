import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ChevronRight, ChevronLeft, X, CircleCheck, PlayCircle } from 'lucide-react'
import { useApp, now, prompts, type Page, type Role } from './store'
import { doctors, branches, patients, windows, time, money, dayLabel } from './model'
import { useClinic, type RecordNote } from './clinical/store'
import { demoDraft, createPlans, draftId, loadDraft, suggestions, script, clock } from './clinical/protocol'
import { useBusiness } from './business/store'
import { canAI, addTask, agentMode } from './agents'
import { confirmBooking, findOffers, processMessage } from './reception/assistant'
import { runFeedback } from './flows'

const pages: Page[] = [
  'desk',
  'desk',
  'schedule',
  'schedule',
  'chart',
  'doctor',
  'doctor',
  'doctor',
  'plans',
  'plans',
  'finance',
  'automation',
  'analytics',
]
const titles = [
  'Обращение в Telegram',
  'Подбор свободного времени',
  'Запись подтверждена',
  'Пациент в клинике',
  'Сводка по карте',
  'Учебный разговор',
  'Предложения по протоколу',
  'Протокол подписан',
  'План из назначений',
  'Повторный приём',
  'Демонстрационная оплата',
  'Обратная связь',
  'Результат для директора',
]
const tips = [
  'Пациент просит о визите завтра после 17 часов в центре. Условия уже есть в сообщении.',
  'Выберите окно в чате или подтвердите первый свободный вариант. Система ещё раз проверит занятость.',
  'В расписании появилась запись. В карте сохранён визит, в коммуникациях — напоминание.',
  'Перенесёмся в день визита. Администратор отметил прибытие, врач видит пациента в очереди.',
  'Сверьте сводку с первичными документами. Обратите внимание на разночтения в сведениях об аллергии.',
  'Расшифровка разделена по ролям. Следующий шаг завершит учебный разговор без доступа к микрофону.',
  'Сверьте текст с репликами. Перед подписанием подтвердите нужные сведения в окне проверки.',
  'Только проверенные поля вошли в документ. Врач подтвердил повторный приём через две недели.',
  'Назначение связано с протоколом. Запишем пациента на повторную консультацию без повторного ввода.',
  'Повторный приём появился в расписании. Вернёмся к счёту за первый визит.',
  'Касса сохранила платёж за консультацию. Деньги не списываются.',
  'Прошёл один учебный час. Сценарий запросил оценку, пациент поставил 5 из 5. Отправка отключена.',
  'Платёж включён в выручку. Сопоставьте сумму со счётом за консультацию.',
]
const buttons = [
  'Подобрать время',
  'Подтвердить запись',
  'Отметить прибытие',
  'Открыть карту',
  'Начать приём',
  'Сформировать протокол',
  'Проверить и подписать',
  'Составить план',
  'Записать повторно',
  'Оплатить счёт',
  'Запросить оценку',
  'К аналитике',
  'Завершить показ',
]
const targets = [
  '.bubble.patient',
  '.offers',
  '.sc-selected',
  '.sc-selected',
  '.ch-summary',
  '.dr-transcript',
  '.dr-suggestion',
  '.dr-editor header',
  '.cl-plans .cl-table tbody tr',
  '.cl-plans .cl-table tbody tr',
  '.biz-receipt',
  '.flow-log',
  '.biz-revenue',
]
const revenue = () =>
  useBusiness
    .getState()
    .invoices.reduce((n, i) => n + (i.status === 'Оплачен' && i.day === 0 ? i.amount : 0), 0)
function startTour() {
  const s = useApp.getState()
  if (
    !canAI(1, 'Карта пациента') ||
    !canAI(0, 'Диалоги') ||
    !canAI(0, 'Расписание') ||
    agentMode(0) !== 'auto' ||
    !canAI(1, 'Протоколы')
  ) {
    s.notify('В ИИ-центре включите автоматическую регистратуру и помощника врача с доступом к данным.')
    return
  }
  const msg = { role: 'patient' as const, text: prompts[0], stamp: now() }
  const prior = s.threads[0]
  s.set({
    role: 'admin',
    patient: 0,
    thread: 0,
    page: 'desk',
    day: 1,
    branch: branches[0],
    modal: null,
    focusId: undefined,
    threads: [
      {
        id: 0,
        mode: 0,
        day: 0,
        steps: [],
        messages: prior.booked || prior.messages.length > 2 ? [...prior.messages, msg] : [msg],
      },
      ...s.threads.slice(1),
    ],
    tour: { step: 0, visitId: '', followId: '', completed: 0, revenue: revenue() },
  })
}

function navigate(step: number) {
  const s = useApp.getState(),
    tour = s.tour!
  const role: Role = step < 4 ? 'admin' : step < 10 ? 'doctor' : step < 12 ? 'admin' : 'director'
  const focusId = step === 9 ? tour.followId : tour.visitId
  const visit = s.visits.find((v) => v.id === focusId)
  s.set({
    role,
    patient: 0,
    page: pages[step],
    branch: branches[0],
    thread: 0,
    focusId,
    day: visit?.day ?? 1,
    toast: '',
    modal: null,
    tour: { ...tour, step },
  })
}
function advance() {
  const s = useApp.getState(),
    tour = s.tour!
  const { step, completed } = tour
  if (step === 12) {
    s.set({ tour: undefined })
    return
  }
  if (step < completed) {
    navigate(step + 1)
    return
  }
  const t = s.threads[0],
    clinic = useClinic.getState()
  const visit = s.visits.find((v) => v.id === tour.visitId)
  let { visitId, followId } = tour
  if (step === 0) processMessage(0, t.messages)
  if (step === 1) {
    if (!t.booked && t.request) {
      const option = findOffers(s.visits, 0, t.request)[0]
      if (!option) {
        s.notify('Выберите другую дату с доступным временем.')
        return
      }
      confirmBooking({
        ...t,
        choice: t.choice || { day: t.request.day, doctor: option.d.id, start: option.slots[0] },
      })
    }
    visitId = useApp.getState().threads[0].booked || ''
    if (!visitId) {
      s.notify('Подтвердите время в диалоге.')
      return
    }
  }
  if (step >= 2 && !visit) {
    s.notify('Визит не найден. Начните показ заново.')
    return
  }
  if (visit) {
    const key = draftId(0, visit.doctor, visit.id)
    if (step === 2) s.save({ ...visit, status: 'Прибыл' })
    if (step === 3 && canAI(1, 'Карта пациента'))
      addTask(1, 'Сводка по карте', patients[0].name + ' · история визитов и документы', 'Врач')
    if (step === 4) {
      s.save({ ...visit, status: 'На приёме' })
      localStorage.setItem(key, JSON.stringify(demoDraft('recording')))
    }
    if (step === 5) {
      const before = loadDraft(key)
      localStorage.setItem(
        key,
        JSON.stringify({
          ...before,
          ...demoDraft('generated'),
          fields: before.fields,
          decisions: before.decisions,
        }),
      )
      addTask(1, 'Подготовлены предложения', 'Учебный диалог · ' + patients[0].name)
    }
    const note = clinic.records.find((n) => n.visitId === visit.id)
    if (step === 6) {
      if (!note) {
        s.notify('Сначала подтвердите сведения и подпишите протокол.')
        return
      }
      s.save({ ...visit, status: 'Завершён' })
    }
    if (step === 7 && note && !clinic.plans.some((p) => p.source === note.id)) {
      useClinic.setState({ plans: [...createPlans(note), ...clinic.plans] })
    }
    if (step === 8) {
      const plan = clinic.plans.find((p) => p.source === note?.id && p.kind === 'Повторный приём')
      if (!plan) {
        s.notify('Укажите повторный приём в протоколе.')
        return
      }
      followId = plan.visitId || crypto.randomUUID()
      if (!plan.visitId) {
        const start =
          windows(s.visits, plan.doctor, plan.day, visit.start, 0)[0] ??
          windows(s.visits, plan.doctor, plan.day, 540, 0)[0]
        if (start === undefined) {
          s.notify('Нет времени на эту дату. Выберите другое окно в плане.')
          return
        }
        s.save({
          id: followId,
          day: plan.day,
          start,
          doctor: plan.doctor,
          patient: 0,
          duration: 30,
          status: 'Записан',
          service: plan.serviceId,
        })
        useClinic.setState({
          plans: clinic.plans.map((p) =>
            p.id === plan.id ? { ...p, visitId: followId, status: 'Записан' } : p,
          ),
        })
      }
    }
    if (step === 9) useBusiness.getState().pay(visit)
    if (step === 10) runFeedback(0)
    if (step === 11 && canAI(5, 'Счета'))
      addTask(5, 'Пересчёт выручки', 'Касса · счёт по визиту ' + visit.id, 'Директор')
  }
  s.set({ tour: { ...tour, completed: step + 1, visitId, followId } })
  navigate(step + 1)
}

function Review({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const s = useApp(),
    visit = s.visits.find((v) => v.id === s.tour!.visitId)!
  const key = draftId(0, visit.doctor, visit.id)
  const draft = loadDraft(key)
  const [picked, pick] = useState(
    suggestions
      .filter((p) => draft.decisions[p.key] === 'accepted' || draft.decisions[p.key] === 'edited')
      .map((p) => p.key),
  )
  function sign() {
    const fields = { ...draft.fields }
    const sources: Record<string, string> = {}
    for (const p of suggestions) {
      if (picked.includes(p.key)) {
        fields[p.key] = fields[p.key]?.trim() || p.text
        sources[p.key] = clock(p.line) + ' · ' + script[p.line]
        draft.decisions[p.key] = 'accepted'
      } else if (draft.decisions[p.key] === 'accepted' || draft.decisions[p.key] === 'edited') {
        delete fields[p.key]
        draft.decisions[p.key] = 'rejected'
      }
    }
    const note: RecordNote = {
      id: 'rec-' + visit.id,
      visitId: visit.id,
      patient: 0,
      doctor: visit.doctor,
      day: visit.day,
      fields,
      signed: true,
      sources,
      template: doctors[visit.doctor].specialty,
    }
    localStorage.setItem(key, JSON.stringify({ ...draft, fields }))
    useClinic.setState((c) => ({ records: [note, ...c.records] }))
    addTask(1, 'Протокол подписан · демо', Object.keys(fields).join(', '), 'Врач')
    close()
    advance()
  }
  return (
    <dialog ref={ref} onCancel={close} aria-label="Проверка протокола">
      <div className="dialogBody">
        <div className="row dialogTitle">
          <h2>Проверка протокола</h2>
          <button className="icon-btn push" onClick={close}>
            <X size={17} />
          </button>
        </div>
        <p>
          Отметьте проверенные предложения. В учебном сценарии для составления плана нужен повторный приём.
        </p>
        {suggestions.map((p) => (
          <label key={p.key} className="reviewRow">
            <input
              type="checkbox"
              checked={picked.includes(p.key)}
              onChange={(e) =>
                pick(e.target.checked ? [...picked, p.key] : picked.filter((k) => k !== p.key))
              }
            />
            <span>
              <b>{p.key}</b>
              <p>{draft.fields[p.key] || p.text}</p>
              <small>
                {clock(p.line)} · «{script[p.line]}»
              </small>
            </span>
          </label>
        ))}
        <div className="row end">
          <button className="btn" onClick={close}>
            Назад
          </button>
          <button className="btn primary" disabled={!picked.includes('Повторный приём')} onClick={sign}>
            Подписать · демо
          </button>
        </div>
      </div>
    </dialog>
  )
}

export function TourButton() {
  return (
    <button className="tourStart btn" onClick={startTour}>
      <PlayCircle size={17} />
      Демонстрация продукта
    </button>
  )
}
export function Tour() {
  const s = useApp(),
    tour = s.tour!
  const reduce = useReducedMotion()
  const [review, check] = useState(false)
  const { step, completed } = tour
  const v = s.visits.find((v) => v.id === (step === 9 ? tour.followId : tour.visitId))
  useEffect(() => {
    const target =
      step === 0
        ? Array.from(document.querySelectorAll('.bubble.patient')).at(-1)
        : document.querySelector(targets[step]) || document.querySelector('.workspace > :nth-child(2)')
    target?.classList.add('spotlight')
    return () => {
      target?.classList.remove('spotlight')
    }
  }, [step, s.page])
  const prior = step < completed
  const next = () => {
    if (s.page !== pages[step] || s.patient !== 0) {
      navigate(step)
      return
    }
    if (!prior && step === 6 && !useClinic.getState().records.some((n) => n.visitId === tour.visitId)) {
      check(true)
      return
    }
    advance()
  }
  return (
    <div className="tourBar">
      <div className="tourTrack">
        <motion.i
          initial={false}
          animate={{ scaleX: (step + 1) / 13 }}
          transition={{ duration: reduce ? 0 : 0.32 }}
          style={{ width: '100%', transformOrigin: 'left' }}
        />
      </div>
      <div className="stage">
        {step + 1} <span>/ 13</span>
      </div>
      <div className="stageText">
        <strong>{titles[step]}</strong>
        <span>
          {' '}
          · {patients[0].name}
          {v ? ' · ' + dayLabel(v.day) + ', ' + time(v.start) : ''}
        </span>
        <p>
          {prior
            ? 'Просмотр пройденного этапа. Сохранены последующие изменения.'
            : step === 12
              ? 'Выручка за сегодня по сети — ' +
                money(tour.revenue) +
                ' → ' +
                money(revenue()) +
                '. Прирост ' +
                money(revenue() - tour.revenue) +
                '.'
              : tips[step]}
        </p>
      </div>
      <button
        className="icon-btn"
        disabled={!step}
        title="Предыдущий этап"
        onClick={() => navigate(step - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <button className="btn primary tourNext" onClick={next}>
        {s.page !== pages[step] || s.patient !== 0 ? 'К текущему этапу' : prior ? 'Вперёд' : buttons[step]}
        {step === 12 ? <CircleCheck size={16} /> : <ChevronRight size={16} />}
      </button>
      <button className="icon-btn" title="Выйти из демонстрации" onClick={() => s.set({ tour: undefined })}>
        <X size={18} />
      </button>
      {review && <Review close={() => check(false)} />}
    </div>
  )
}
