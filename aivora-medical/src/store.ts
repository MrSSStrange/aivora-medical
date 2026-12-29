import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  branches,
  doctors,
  patients,
  initialVisits,
  conflict,
  dayLabel,
  time,
  type Patient,
  type Slot,
  type Visit,
} from './model'

import { parse, type Request } from './reception/parser'
export { parse, type Request }
export const prompts = [
  'Здравствуйте, хочу записаться к неврологу завтра после 17 часов, желательно в центре.',
  'Можно перенести мою запись на пятницу?',
  'Сколько стоит консультация кардиолога?',
  'Спасибо, буду вовремя!',
  'Подскажите, как подготовиться к анализам?',
  'Есть ли свободное время у терапевта?',
  'А в каком кабинете будет приём?',
  'Хочу записаться к офтальмологу завтра.',
  'Можно записаться на утро?',
  'Спасибо за помощь!',
]
export const channels = [
  'Telegram',
  'WhatsApp',
  'MAX',
  'Телефон',
  'Чат сайта',
  'Telegram',
  'WhatsApp',
  'MAX',
  'Телефон',
  'Чат сайта',
]
export type Message = { role: 'patient' | 'ai' | 'staff'; text: string; stamp: string }
export type Thread = {
  id: number
  mode: number
  messages: Message[]
  request?: Request
  choice?: Slot
  booked?: string
  steps: string[]
  day: number
  rating?: number
  lost?: boolean
  editId?: string
  cancelId?: string
  suggestion?: string
  outcome?: string
  pendingAction?: 'cancel' | 'move' | 'wait'
  summary?: string
}
export const now = () => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
for (let id = 10; id < 100; id++) {
  const v = initialVisits
    .slice()
    .reverse()
    .find((v) => v.patient === id && v.status === 'Завершён')
  prompts.push(
    v && id % 4 !== 0
      ? 'Хочу записаться. Специалист — ' +
          doctors[v.doctor].specialty.toLowerCase() +
          '. Подойдёт ' +
          dayLabel(v.day) +
          '.'
      : prompts[(id + 3) % 10],
  )
  channels.push(channels[id % 5])
}
export const checks = [
  'Определена цель обращения',
  'Найден пациент в базе',
  'Проверено расписание',
  'Предложены варианты',
]
export const suggested =
  'Здравствуйте, Анна! Завтра в филиале «Центральный» есть свободное время у двух неврологов. Какой вариант вам подходит?'
const threads = (): Thread[] =>
  prompts.map((text, id) => {
    const then = new Date(Date.now() - (2 + id * 7) * 60000)
    const stamp = time(then.getHours() * 60 + then.getMinutes())
    const visit =
      id >= 10 && id % 4 !== 0
        ? initialVisits
            .slice()
            .reverse()
            .find((v) => v.patient === id && v.status === 'Завершён')
        : undefined
    const answer = visit
      ? 'Визит подтверждён. ' +
        doctors[visit.doctor].name +
        ', ' +
        dayLabel(visit.day) +
        ' в ' +
        time(visit.start) +
        '.'
      : !id
        ? suggested
        : ''
    return {
      id,
      mode: [1, 4, 6].includes(id) ? 2 : 0,
      day: visit?.day ?? (id < 10 ? 0 : -id % 28),
      rating: visit ? 3 + (id % 3) : undefined,
      lost: id >= 10 && id % 8 === 0,
      messages: [
        { role: 'patient', text, stamp },
        ...(answer ? [{ role: 'ai' as const, text: answer, stamp: visit ? stamp : now() }] : []),
      ],
      booked: visit?.id,
      request: id === 0 ? parse(text, branches[0]) : undefined,
      steps: id === 0 ? [...checks] : visit ? [...checks, 'Запись подтверждена'] : [],
    }
  })
export type Page =
  | 'home'
  | 'desk'
  | 'schedule'
  | 'patients'
  | 'doctor'
  | 'visits'
  | 'chart'
  | 'plans'
  | 'builder'
  | 'labs'
  | 'docs'
  | 'finance'
  | 'insurance'
  | 'communications'
  | 'automation'
  | 'analytics'
  | 'agents'
  | 'settings'
export type Role = 'admin' | 'doctor' | 'chief' | 'director'
export type Modal =
  | 'visit'
  | 'profile'
  | 'log'
  | 'search'
  | 'notifications'
  | 'settings'
  | 'reset'
  | 'queueFilter'
  | 'user'
  | 'actions'
  | null
type Store = {
  page: Page
  patient: number
  thread: number
  branch: string
  dark: boolean
  small: boolean
  day: number
  focusId?: string
  showDoctor?: number
  visits: Visit[]
  threads: Thread[]
  drafts: Record<number, Record<string, string>>
  modal: Modal
  slot?: Slot
  editing?: string
  toast: string
  log: string[]
  role: Role
  planId?: string
  patches: Record<number, Patient>
  updatePatient: (p: Patient) => void
  waitlist: { patient: number; day: number; branch: string; specialty: string; after: number }[]
  reminders: { visitId: string; patient: number; day: number; start: number; channel: string }[]
  history: { visitId: string; stamp: string; text: string }[]
  tour?: { step: number; visitId: string; followId: string; completed: number; revenue: number }
  set: (diff: Partial<Store>) => void
  save: (v: Visit) => void
  edit: (slot: Slot, v?: Visit) => void
  notify: (msg: string) => void
  reset: () => void
  openPatient: (patient: number) => void
  changeThread: (id: number, diff: Partial<Thread>) => void
}
const pristine = patients.map((p) => ({ ...p }))
const seed = () => ({
  page: 'desk' as const,
  patient: 0,
  thread: 0,
  branch: branches[0],
  day: 1,
  visits: initialVisits,
  threads: threads(),
  drafts: {},
  log: [] as string[],
  focusId: undefined,
  showDoctor: undefined,
  modal: null,
  editing: undefined,
  slot: undefined,
  toast: '',
  role: 'admin' as const,
  patches: {},
  planId: undefined,
  history: [],
  reminders: [],
  tour: undefined,
  waitlist: [7, 15, 88, 130, 45, 68].map((patient, i) => ({
    patient,
    day: 1,
    branch: branches[0],
    specialty: doctors[i].specialty,
    after: 900 + i * 30,
  })),
})
const initialSet = new Set(initialVisits)
let timer: number
export const useApp = create<Store>()(
  persist(
    (set, get) => ({
      ...seed(),
      small: false,
      dark: false,
      set,
      reset: () => {
        Object.keys(localStorage)
          .filter((k) => k.startsWith('aivora:draft:'))
          .forEach((k) => localStorage.removeItem(k))
        pristine.forEach((p) => {
          patients[p.id] = { ...p }
        })
        set(seed())
      },
      updatePatient: (p) => {
        patients[p.id] = p
        set((s) => ({ patches: { ...s.patches, [p.id]: p } }))
      },
      notify: (toast) => {
        window.clearTimeout(timer)
        set({ toast })
        timer = window.setTimeout(() => set({ toast: '' }), 3000)
      },
      changeThread: (id, diff) =>
        set((s) => ({ threads: s.threads.map((t) => (t.id === id ? { ...t, ...diff } : t)) })),
      openPatient: (patient) => set({ patient, modal: 'profile' }),
      edit: (slot, v) => set({ slot, editing: v?.id, modal: 'visit' }),
      save: (v) => {
        const s = get()
        const old = s.visits.find((x) => x.id === v.id)
        const issue = conflict(s.visits, v, v.duration, v.patient, v.id)
        if (issue && !['Отменён', 'Не явился'].includes(v.status)) {
          s.notify(issue)
          return
        }
        const label =
          patients[v.patient].name +
          ' · ' +
          doctors[v.doctor].name +
          ' · ' +
          dayLabel(v.day) +
          ', ' +
          time(v.start) +
          ' · ' +
          v.status
        const reminders = s.reminders.filter((r) => r.visitId !== v.id)
        if (['Подтверждён', 'Записан', 'Ожидает подтверждения'].includes(v.status)) {
          reminders.unshift({
            visitId: v.id,
            patient: v.patient,
            day: v.day - 1,
            start: v.start,
            channel: channels[v.patient] || 'MAX',
          })
        }
        const before = old
          ? 'Ранее — ' +
            doctors[old.doctor].name +
            ', ' +
            dayLabel(old.day) +
            ', ' +
            time(old.start) +
            ' · ' +
            old.duration +
            ' мин · ' +
            old.status +
            '. '
          : ''
        set({
          visits: [v, ...s.visits.filter((o) => o.id !== v.id)],
          focusId: v.id,
          day: v.day,
          patient: v.patient,
          reminders,
          history: [
            { visitId: v.id, stamp: now(), text: before + label + ' · ' + v.duration + ' мин' },
            ...s.history,
          ],
          branch: doctors[v.doctor].branch,
          modal: null,
          log: [now() + ' · ' + label, ...s.log],
        })
        s.notify(old ? 'Запись обновлена' : 'Запись добавлена в расписание')
      },
    }),
    {
      name: 'aivora:workspace',
      partialize: ({ modal, slot, editing, toast, planId, visits, ...data }) => ({
        ...data,
        visits: visits.filter((v) => !initialSet.has(v)),
      }),
      merge: (saved, state) => {
        const prior = (saved || {}) as Partial<Store>
        const edits = prior.visits || [],
          ids = new Set(edits.map((v) => v.id))
        Object.values(prior.patches || {}).forEach((p) => {
          patients[p.id] = p
        })
        return { ...state, ...prior, visits: [...edits, ...initialVisits.filter((v) => !ids.has(v.id))] }
      },
    },
  ),
)
