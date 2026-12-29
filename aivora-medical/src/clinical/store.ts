import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { doctors, initialVisits, type Visit } from '../model'
import type { Fields, Template } from './schema'
import { createPlans } from './protocol'

export type Plan = {
  id: string
  patient: number
  doctor: number
  day: number
  status: string
  service: string
  cost: number
  visitId?: string
  source: string
  kind?: string
  serviceId?: number
  description?: string
  defaultDue?: boolean
}
export type RecordNote = {
  id: string
  visitId: string
  patient: number
  doctor: number
  day: number
  fields: Fields
  signed: boolean
  template?: string
  sources?: Record<string, string>
}
export type Lab = { id: string; patient: number; day: number; name: string; result: string; visitId?: string }
export type Profile = {
  allergy?: string
  email?: string
  address?: string
  comment?: string
  consent?: boolean
}
type State = {
  records: RecordNote[]
  plans: Plan[]
  labs: Lab[]
  templates: Template[]
  profiles: Record<number, Profile>
  sign: (record: RecordNote) => void
  reset: () => void
}
export const statuses = ['Назначено', 'Записан', 'Выполнено', 'Отложено', 'Отказ пациента', 'Просрочено']
export function planStatus(plan: Plan, visits: Visit[]) {
  const v = plan.visitId && visits.find((v) => v.id === plan.visitId)
  if (v && v.status === 'Завершён') return 'Выполнено'
  if (v && !['Отменён', 'Не явился'].includes(v.status)) return 'Записан'
  const status = plan.status === 'Записан' ? 'Назначено' : plan.status
  return status === 'Назначено' && plan.day < 0 ? 'Просрочено' : status
}
function seed() {
  const completed = initialVisits.filter((v) => v.status === 'Завершён').sort((a, b) => b.day - a.day)
  // Choose an older or a recent signed visit per patient, so plans cover the full reporting period.
  const oldest = new Map(completed.map((v) => [v.patient, v.id]))
  const seen = new Set<number>()
  const records: RecordNote[] = [],
    labs: Lab[] = [],
    plans: Plan[] = []
  for (const v of completed) {
    if (v.patient !== 0 && (seen.has(v.patient) || (v.patient % 3 !== 0 && oldest.get(v.patient) !== v.id)))
      continue
    seen.add(v.patient)
    const n = records.length
    const fields: Fields = {
      Жалобы: [
        'Утомляемость к концу дня',
        'Дискомфорт после длительной работы за экраном',
        'Обращение для планового осмотра',
      ][n % 3],
      'Анамнез заболевания': [
        'Около месяца, без заметной динамики.',
        'Симптомы отмечает периодически.',
        'Плановое посещение.',
      ][n % 3],
      Рекомендации: 'Результаты консультации переданы пациенту.',
    }
    if (v.patient === 0) {
      fields.Аллергии = records.some((r) => r.patient === 0)
        ? 'Реакция на латекс со слов пациента'
        : 'Пациент отрицает аллергии'
    } else {
      if (n % 4 === 0) fields.Диагноз = 'Профилактическое обследование'
      if (n % 3 === 0) fields.Аллергии = 'Не отмечает'
      fields['Повторный приём'] = 'Контрольная консультация через 14 дней.'
      if (n % 7 === 0) fields['План обследования'] = 'Общий анализ крови'
    }
    const note: RecordNote = {
      id: 'rec-' + v.id,
      visitId: v.id,
      patient: v.patient,
      doctor: v.doctor,
      day: v.day,
      fields,
      signed: true,
      template: doctors[v.doctor].specialty,
    }
    records.push(note)
    if (v.patient !== 0) {
      for (const item of createPlans(note)) {
        const linked = initialVisits.find(
          (next) =>
            next.patient === item.patient &&
            next.doctor === item.doctor &&
            next.service === item.serviceId &&
            next.day > v.day &&
            !['Отменён', 'Не явился'].includes(next.status),
        )
        if (linked) {
          item.visitId = linked.id
          item.status = linked.status === 'Завершён' ? 'Выполнено' : 'Записан'
        } else if (item.day < 0) {
          item.status = [
            'Выполнено',
            'Отложено',
            'Отказ пациента',
            'Просрочено',
            'Выполнено',
            'Выполнено',
            'Выполнено',
          ][n % 7]
        }
        plans.push(item)
      }
    }
    if (v.patient === 0 || n % 3 === 0)
      labs.push({
        id: 'lab-' + v.id,
        patient: v.patient,
        visitId: v.id,
        day: Math.min(0, v.day + 1),
        name: 'Общий анализ крови',
        result:
          'Гемоглобин ' +
          (122 + (n % 22)) +
          ' г/л · эритроциты ' +
          (4.1 + (n % 9) / 10).toFixed(1).replace('.', ',') +
          ' × 10¹²/л',
      })
  }
  return { records, plans, labs, templates: [] as Template[], profiles: {} as Record<number, Profile> }
}
export const useClinic = create<State>()(
  persist(
    (set) => ({
      ...seed(),
      reset: () => set(seed()),
      sign: (record) =>
        set((s) =>
          s.records.some((v) => v.id === record.id || v.visitId === record.visitId)
            ? s
            : {
                records: [record, ...s.records],
                plans: [...createPlans(record), ...s.plans],
              },
        ),
    }),
    { name: 'aivora:clinical' },
  ),
)
