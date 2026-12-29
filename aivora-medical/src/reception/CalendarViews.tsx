import { addDays, format, getDaysInMonth, getISODay } from 'date-fns'
import { ru } from 'date-fns/locale'
import { ArrowUpRight, Plus } from 'lucide-react'
import { branches, doctors, isAbsent, patients, time, type Doctor, type Visit } from '../model'
import { useApp } from '../store'

export type Period = 'День' | 'Неделя' | 'Месяц'
export type Group = 'По врачам' | 'По кабинетам' | 'По филиалам'
export const tones: Record<string, string> = {
  Записан: 'blue',
  Подтверждён: 'teal',
  'Ожидает подтверждения': 'amber',
  Прибыл: 'indigo',
  'На приёме': 'purple',
  Завершён: 'gray',
  'Не явился': 'red',
}
export const starts = Array.from({ length: 24 }, (_, i) => 540 + i * 30)
export const working = starts.filter((t) => t < 780 || t >= 840)

export default function CalendarViews({
  period,
  group,
  shown,
  goDay,
}: {
  period: Period
  group: Group
  shown: Doctor[]
  goDay: (day: number, branch?: string) => void
}) {
  const s = useApp()
  const date = addDays(new Date(), s.day)
  const monday = s.day - getISODay(date) + 1
  const first = s.day - date.getDate() + 1
  const offset = getISODay(addDays(new Date(), first)) - 1
  const days = getDaysInMonth(date)
  const ids = new Set(shown.map((d) => d.id))
  const visits = s.visits
    .filter((v) => ids.has(v.doctor) && v.status !== 'Отменён')
    .sort((a, b) => a.start - b.start)
  const card = (v: Visit) => {
    const d = doctors[v.doctor]
    const sub = group === 'По филиалам' ? d.branch : group === 'По кабинетам' ? 'Каб. ' + d.room : d.name
    return (
      <button
        key={v.id}
        className={'sc-small sc-' + tones[v.status]}
        onClick={() => s.edit(v, v)}
        title={[v.status, patients[v.patient].name, d.name, d.branch, 'каб. ' + d.room].join(' · ')}
      >
        <strong>
          {time(v.start)} · {patients[v.patient].name}
        </strong>
        <span>{period === 'День' ? d.name + ' · каб. ' + d.room : sub}</span>
      </button>
    )
  }
  if (period === 'День') {
    return (
      <div className="sc-matrix sc-branches">
        {branches.map((branch) => {
          const available = shown.filter((d) => d.branch === branch && !isAbsent(d.id, s.day))
          const entries = visits.filter((v) => v.day === s.day && doctors[v.doctor].branch === branch)
          const capacity = available.length * 660
          const occupied = entries.reduce((sum, v) => sum + v.duration, 0)
          return (
            <section key={branch}>
              <button className="sc-dateLabel" onClick={() => goDay(s.day, branch)}>
                <strong className="row">
                  {branch}
                  <ArrowUpRight size={15} />
                </strong>
                <small>
                  {available.length} врачей · {entries.length} приёмов ·{' '}
                  {capacity ? Math.round((100 * occupied) / capacity) + '%' : 'нет смен'}
                </small>
              </button>
              {!available.length && <p className="muted">Нет специалистов на смене</p>}
              {!!available.length && !entries.length && <p className="muted">Все окна свободны</p>}
              {entries.map(card)}
            </section>
          )
        })}
      </div>
    )
  }
  if (period === 'Неделя') {
    return (
      <div className="sc-matrix sc-week">
        {Array.from({ length: 7 }, (_, i) => monday + i).map((day) => {
          const entries = visits.filter((v) => v.day === day)
          return (
            <section key={day}>
              <button
                className="sc-dateLabel"
                aria-current={day === s.day ? 'date' : undefined}
                onClick={() => goDay(day)}
              >
                <strong>{format(addDays(new Date(), day), 'EEEEEE, d MMM', { locale: ru })}</strong>
                <small>Приёмов · {entries.length}</small>
              </button>
              {entries.map(card)}
              <button className="sc-openDay" onClick={() => goDay(day)}>
                <Plus size={14} />
                Выбрать время
              </button>
            </section>
          )
        })}
      </div>
    )
  }
  return (
    <div className="sc-month">
      {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
        <strong key={d}>{d}</strong>
      ))}
      {Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => first + i - offset).map((day) => {
        const current = addDays(new Date(), day)
        const list = visits.filter((v) => v.day === day)
        const capacity = shown.filter((d) => !isAbsent(d.id, day)).length * 660
        const pct = capacity ? Math.round((100 * list.reduce((sum, v) => sum + v.duration, 0)) / capacity) : 0
        return (
          <button
            key={day}
            className={current.getMonth() === date.getMonth() ? '' : 'sc-outside'}
            aria-current={day === s.day ? 'date' : undefined}
            onClick={() => goDay(day)}
          >
            <strong>{current.getDate()}</strong>
            <span className="row">
              Приёмов · {list.length}
              <span className="push">{capacity ? pct + '%' : 'Нет смен'}</span>
            </span>
            <progress value={pct} max={100} aria-label="Загрузка" />
          </button>
        )
      })}
    </div>
  )
}
