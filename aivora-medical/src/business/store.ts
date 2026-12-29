import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { initialVisits, primaryService, services, type Visit } from '../model'

export type Invoice = {
  id: string
  visitId: string
  patient: number
  doctor: number
  day: number
  amount: number
  status: string
  service: string
  method: string
  earned: number
  redeemed: number
  refundReason?: string
  refundDay?: number
  changed?: boolean
  letterNumber?: string
}
export type Letter = { patient: number; number: string; amount: number; company: string; service: string }
type Movement = { patient: number; amount: number; reason: string; stamp: string }
type RateChange = { doctor: number; before: number; after: number; stamp: string; basis: number }
type Act = { number: string; company: string; invoiceIds: string[]; stamp: string }

export const insurers = [
  'Альта Полис',
  'Меридиан Плюс',
  'Горизонт Забота',
  'Орион Мед',
  'Маяк Здоровье',
  'Акварель Страхование',
  'Сфера Клиник',
  'Вектор Плюс',
  'Парус Мед',
  'Клевер Полис',
]

export function coverage(patient: number) {
  if (patient % 3 !== 0) return
  const i = (patient / 3 + 3 * Math.floor(patient / 30)) % insurers.length
  return {
    company: insurers[i],
    policy: 'АЛ-' + (70000 + patient),
    contract: 'ДМС-' + (210 + i),
    limit: 45000 + i * 5000,
  }
}
export const balance = (patient: number, movements: Movement[]) =>
  movements.reduce((n, m) => n + (m.patient === patient ? m.amount : 0), 0)
export const points = (patient: number, invoices: Invoice[]) =>
  Math.max(
    0,
    invoices.reduce(
      (n, i) => n + (i.patient === patient && i.status === 'Оплачен' ? i.earned - i.redeemed : 0),
      0,
    ),
  )
export const rate = (doctor: number, history: RateChange[]) =>
  history.find((h) => h.doctor === doctor)?.after ?? 30
export const stamp = () => new Date().toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
export const sum = (invoices: Invoice[]) => invoices.reduce((n, i) => n + i.amount, 0)
export function guarantee(bill: Invoice, letters: Letter[], invoices: Invoice[]) {
  const policy = coverage(bill.patient)
  if (!policy) return
  return letters.find(
    (l) =>
      l.patient === bill.patient &&
      l.company === policy.company &&
      l.service === bill.service &&
      l.amount >= bill.amount &&
      !invoices.some(
        (i) =>
          i.status === 'Оплачен' && i.letterNumber === l.number && coverage(i.patient)?.company === l.company,
      ),
  )
}
export function issue(visit: Visit, index: number): Invoice {
  const item = visit.service == null ? primaryService(visit.doctor) : services[visit.service]
  return {
    id: 'С-' + (10001 + index),
    visitId: visit.id,
    patient: visit.patient,
    doctor: visit.doctor,
    day: visit.day,
    amount: item.price,
    status: 'К оплате',
    service: item.name,
    method: '',
    earned: 0,
    redeemed: 0,
  }
}

function seed() {
  const invoices = initialVisits
    .filter((v) => v.status === 'Завершён')
    .map((visit, index) => {
      const invoice = issue(visit, index)
      if (index % 25 === 1) return invoice
      const method =
        coverage(visit.patient) && index % 2 === 0 ? 'ДМС' : index % 5 === 0 ? 'Наличные' : 'Карта'
      const refunded = index % 123 === 7
      return {
        ...invoice,
        status: refunded ? 'Возвращён' : 'Оплачен',
        method,
        earned: method === 'ДМС' ? 0 : Math.floor(invoice.amount * 0.03),
        letterNumber: method === 'ДМС' && !refunded ? 'ГП-' + invoice.id.slice(2) : undefined,
        ...(refunded ? { refundReason: 'Корректировка счёта', refundDay: invoice.day } : {}),
      }
    })
    .sort((a, b) => b.day - a.day)
  const letters: Letter[] = invoices
    .filter((i) => i.method === 'ДМС' && i.status === 'Оплачен')
    .map((i) => ({
      patient: i.patient,
      company: coverage(i.patient)!.company,
      number: 'ГП-' + i.id.slice(2),
      service: i.service,
      amount: i.amount,
    }))
  return {
    invoices,
    letters,
    acts: [] as Act[],
    history: [] as RateChange[],
    programs: {} as Record<number, number>,
    movements: [{ patient: 0, amount: 5000, stamp: 'Начальный остаток', reason: 'Внесение' }],
  }
}
type Business = ReturnType<typeof seed> & {
  reset: () => void
  pay: (visit: Visit) => void
  create: (visit: Visit) => void
  charge: (id: string, method: string, redeem: boolean) => boolean
  refund: (id: string, reason: string) => boolean
  replenish: (patient: number, amount: number) => void
  program: (patient: number, percent: number) => void
  changeRate: (doctor: number, after: number) => void
  addLetter: (letter: Letter) => string
  addAct: (company: string, invoiceIds: string[]) => string
}

const baseline = seed()
const normalize = (number: string) => number.toUpperCase().replace(/[\s-]/g, '')
export const useBusiness = create<Business>()(
  persist(
    (set, get) => ({
      ...baseline,
      reset: () => set(baseline),
      create: (visit) => {
        const { invoices } = get()
        if (invoices.some((i) => i.visitId === visit.id)) return
        set({ invoices: [{ ...issue(visit, invoices.length), day: 0, changed: true }, ...invoices] })
      },
      pay: (visit) => {
        get().create(visit)
        const current = get().invoices.find((i) => i.visitId === visit.id)!
        get().charge(current.id, 'Карта', false)
      },
      charge: (id, method, redeem) => {
        const { invoices, movements, programs, letters } = get()
        const bill = invoices.find((i) => i.id === id)
        if (!bill || bill.status !== 'К оплате') return false
        const patient = bill.patient
        const letter = method === 'ДМС' ? guarantee(bill, letters, invoices) : undefined
        if (method === 'ДМС' && !letter) return false
        const redeemed =
          redeem && !letter ? Math.min(points(patient, invoices), Math.floor(bill.amount * 0.2)) : 0
        const amount = bill.amount - redeemed
        if (method === 'Депозит' && balance(patient, movements) < amount) return false
        const earned = letter ? 0 : Math.floor((amount * (programs[patient] ?? 3)) / 100)
        const updated = {
          ...bill,
          day: 0,
          amount,
          status: 'Оплачен',
          method,
          earned,
          redeemed,
          changed: true,
          letterNumber: letter?.number,
        }
        set({
          invoices: [updated, ...invoices.filter((i) => i.id !== id)],
          movements:
            method !== 'Депозит'
              ? movements
              : [{ patient, amount: -amount, reason: id, stamp: stamp() }, ...movements],
        })
        return true
      },
      refund: (id, reason) => {
        const { invoices, movements, acts } = get()
        const bill = invoices.find((i) => i.id === id)
        if (
          !bill ||
          bill.status !== 'Оплачен' ||
          !reason.trim() ||
          acts.some((a) => a.invoiceIds.includes(id))
        )
          return false
        const updated = {
          ...bill,
          status: 'Возвращён',
          refundDay: 0,
          refundReason: reason.trim(),
          changed: true,
        }
        set({
          invoices: [updated, ...invoices.filter((i) => i.id !== id)],
          movements:
            bill.method !== 'Депозит'
              ? movements
              : [
                  { patient: bill.patient, amount: bill.amount, reason: 'Возврат ' + id, stamp: stamp() },
                  ...movements,
                ],
        })
        return true
      },
      replenish: (patient, amount) => {
        if (Number.isInteger(amount) && amount > 0)
          set({ movements: [{ patient, amount, reason: 'Внесение', stamp: stamp() }, ...get().movements] })
      },
      program: (patient, percent) => set({ programs: { ...get().programs, [patient]: percent } }),
      changeRate: (doctor, after) => {
        const { invoices, history } = get()
        const before = rate(doctor, history)
        if (!Number.isFinite(after) || after < 0 || after > 100 || before === after) return
        const basis = sum(invoices.filter((i) => i.doctor === doctor && i.status === 'Оплачен'))
        set({ history: [{ doctor, before, after, stamp: stamp(), basis }, ...history] })
      },
      addLetter: (letter) => {
        const { letters } = get()
        const policy = coverage(letter.patient)
        if (
          !normalize(letter.number) ||
          !letter.service.trim() ||
          !Number.isFinite(letter.amount) ||
          letter.amount <= 0
        )
          return 'Укажите номер, услугу и положительную сумму.'
        if (!policy || letter.company !== policy.company || letter.amount > policy.limit)
          return 'Проверьте страховщика и лимит договора.'
        if (
          letters.some(
            (l) => l.company === letter.company && normalize(l.number) === normalize(letter.number),
          )
        )
          return 'Дубликат номера у этого страховщика.'
        set({ letters: [letter, ...letters] })
        return ''
      },
      addAct: (company, invoiceIds) => {
        const { invoices, acts, letters } = get()
        if (!company || !invoiceIds.length) return 'Выберите страховщика и хотя бы одну услугу.'
        const ids = new Set(invoiceIds)
        if (ids.size !== invoiceIds.length || acts.some((a) => a.invoiceIds.some((id) => ids.has(id))))
          return 'Обнаружен дубликат. Услуга уже включена в акт.'
        const rows = invoices.filter(
          (i) =>
            ids.has(i.id) &&
            i.status === 'Оплачен' &&
            i.method === 'ДМС' &&
            i.service &&
            i.amount > 0 &&
            coverage(i.patient)?.company === company &&
            letters.some(
              (l) =>
                l.number === i.letterNumber &&
                l.patient === i.patient &&
                l.service === i.service &&
                l.amount >= i.amount,
            ),
        )
        if (rows.length !== ids.size) return 'Проверьте услугу, полис и сумму каждой строки.'
        set({ acts: [{ number: 'А-' + (1001 + acts.length), company, invoiceIds, stamp: stamp() }, ...acts] })
        return ''
      },
    }),
    {
      name: 'aivora:business',
      // Seed invoices and letters are deterministic and rebuilt on reload.
      partialize: ({ invoices, letters, acts, programs, history, movements }) => ({
        invoices: invoices.filter((i) => i.changed),
        letters: letters.slice(0, letters.length - baseline.letters.length),
        acts,
        programs,
        history,
        movements,
      }),
      merge: (saved, state) => {
        const diff = saved as Partial<Business> | undefined
        if (!diff?.invoices || !diff.letters) return state
        const ids = new Set(diff.invoices.map((i) => i.id))
        return {
          ...state,
          ...diff,
          invoices: [...diff.invoices, ...state.invoices.filter((i) => !ids.has(i.id))],
          letters: [...diff.letters, ...state.letters],
        }
      },
    },
  ),
)
