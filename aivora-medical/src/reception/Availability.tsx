import { useState } from 'react'
import { Clock3, Sparkles, X, UserPlus } from 'lucide-react'
import { addTask, canAI } from '../agents'
import {
  conflict,
  dayLabel,
  doctors,
  isAbsent,
  patients,
  time,
  windows,
  type Doctor,
  type Slot,
} from '../model'
import { useApp } from '../store'
import { working } from './CalendarViews'

export type Pane = 'Лист ожидания' | 'Найти окно' | 'Загрузка'
type Entry = ReturnType<typeof useApp.getState>['waitlist'][number]
export function Availability({
  pane,
  close,
  shown,
  onDate,
}: {
  pane: Pane
  close: () => void
  shown: Doctor[]
  onDate: (slot: Slot) => void
}) {
  const s = useApp()
  const [patient, choose] = useState(s.patient)
  const [specialty, filter] = useState(
    shown.find((d) => d.branch === s.branch)?.specialty ??
      doctors.find((d) => d.branch === s.branch)!.specialty,
  )
  const [after, limit] = useState(540)
  const [duration, length] = useState(30)
  const [expanded, expand] = useState(false)
  const ai = canAI(3, 'Расписание')
  const entries = s.visits.filter((v) => v.day === s.day)
  const cancelled = entries.filter(
    (v) =>
      shown.some((d) => d.id === v.doctor) &&
      v.status === 'Отменён' &&
      !conflict(entries, v, v.duration, patient),
  )
  const candidates = shown
    .map((doc) => {
      const occupancy = entries.filter((v) => v.doctor === doc.id && v.status !== 'Отменён')
      return {
        doc,
        count: occupancy.length,
        occupied: occupancy.reduce((sum, v) => sum + v.duration, 0),
        absent: isAbsent(doc.id, s.day),
      }
    })
    .sort((a, b) => a.occupied - b.occupied)
  const nearest: Slot[] = []
  if (pane === 'Найти окно') {
    for (let i = 0; i < 7 && nearest.length < 6; i++) {
      const day = Math.max(s.day, 0) + i
      const now = new Date()
      const earliest = day ? after : Math.max(after, now.getHours() * 60 + now.getMinutes() + 1)
      const list = s.visits.filter((v) => v.day === day)
      for (const { doc } of candidates) {
        const first = windows(list, doc.id, day, earliest, patient, duration)[0]
        if (first !== undefined) nearest.push({ doctor: doc.id, day, start: first })
      }
    }
    nearest.sort((a, b) => a.day - b.day || a.start - b.start)
  }
  function book(slot: Slot, p = patient, minutes = 30) {
    if (ai)
      addTask(
        3,
        'Выбрано подходящее окно',
        'Расписание · ' + doctors[slot.doctor].name + ' · ' + dayLabel(slot.day) + ', ' + time(slot.start),
        'Администратор',
      )
    s.set({ patient: p })
    onDate({ doctor: slot.doctor, day: slot.day, start: slot.start, duration: minutes })
    close()
  }
  function match(w: Entry) {
    const docs = doctors.filter((d) => d.specialty === w.specialty && d.branch === w.branch)
    const list = s.visits.filter((v) => v.day === w.day)
    return docs
      .flatMap((d) =>
        windows(list, d.id, w.day, w.after, w.patient).map((start) => ({ start, day: w.day, doctor: d.id })),
      )
      .sort((a, b) => a.start - b.start)[0]
  }
  function add() {
    const next = { patient, day: s.day, branch: s.branch, specialty, after }
    const existing = s.waitlist.filter(
      (w) =>
        !(w.patient === patient && w.day === s.day && w.specialty === specialty && w.branch === s.branch),
    )
    s.set({ waitlist: [next, ...existing] })
    expand(false)
  }
  const specialties = [...new Set(doctors.filter((d) => d.branch === s.branch).map((d) => d.specialty))]
  const filters = (
    <div className="sc-options">
      <label>
        Пациент
        <select value={patient} onChange={(e) => choose(+e.target.value)}>
          {patients.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Время от
        <select value={after} onChange={(e) => limit(+e.target.value)}>
          {working.map((t) => (
            <option value={t} key={t}>
              {time(t)}
            </option>
          ))}
        </select>
      </label>
      {pane === 'Найти окно' ? (
        <label>
          Длительность
          <select value={duration} onChange={(e) => length(+e.target.value)}>
            {[30, 60, 90].map((t) => (
              <option key={t} value={t}>
                {t} мин
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          Специальность
          <select value={specialty} onChange={(e) => filter(e.target.value)}>
            {specialties.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
  const capacity = candidates.filter((x) => !x.absent).length * 660
  const occupied = candidates.reduce((sum, x) => sum + x.occupied, 0)
  return (
    <aside
      className="sc-side"
      aria-label={pane}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <div className="sc-sideTitle row">
        <h3>{pane}</h3>
        <button className="icon-btn push" onClick={close} aria-label="Закрыть панель">
          <X size={17} />
        </button>
      </div>
      {pane === 'Загрузка' ? (
        <>
          <p className="muted">
            {dayLabel(s.day)} ·{' '}
            {capacity ? Math.round((100 * occupied) / capacity) + '% времени занято' : 'Нет смен'}
          </p>
          <small>Длительность приёмов без отмен ÷ рабочее время без перерывов и отсутствий.</small>
          {candidates.map(({ doc, count, occupied, absent }) => (
            <div key={doc.id} className="sc-stat">
              <b>{doc.name}</b>
              <span>{absent ? 'Отсутствует' : Math.round((100 * occupied) / 660) + '%'}</span>
              {!absent && <progress max={660} value={occupied} aria-label={'Загрузка ' + doc.name} />}
              <small>
                {doc.specialty} · {count} приёмов · {occupied} мин
              </small>
            </div>
          ))}
        </>
      ) : pane === 'Найти окно' ? (
        <>
          {filters}
          <h3 className="row">{ai && <Sparkles size={15} />}Ближайшее время</h3>
          <small>
            На 7 дней с {dayLabel(Math.max(s.day, 0))}. При равном времени выше врач с меньшей загрузкой в
            выбранный день.
          </small>
          {!nearest.length && (
            <p className="muted">Указанный интервал недоступен. Измените длительность или время начала.</p>
          )}
          {nearest.slice(0, 6).map((slot, i) => (
            <button key={i} className="listRow" onClick={() => book(slot, patient, duration)}>
              <Clock3 size={15} />
              <span>
                <b>
                  {dayLabel(slot.day)}, {time(slot.start)}
                </b>
                <small>
                  {doctors[slot.doctor].name} · {doctors[slot.doctor].specialty}
                </small>
              </span>
            </button>
          ))}
          <h3>Освободились после отмены</h3>
          {!cancelled.length && <small>На выбранный день нет освободившихся окон.</small>}
          {cancelled.map((v) => (
            <button key={v.id} className="listRow" onClick={() => book(v, patient, v.duration)}>
              {time(v.start)} · {doctors[v.doctor].name}
            </button>
          ))}
        </>
      ) : (
        <>
          <button className="btn" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            <UserPlus size={15} />
            {expanded ? 'Свернуть форму' : 'Добавить пациента'}
          </button>
          {expanded && (
            <div>
              {filters}
              <button className="btn primary" onClick={add}>
                Добавить на {dayLabel(s.day)}
              </button>
            </div>
          )}
          <p className="muted">Все филиалы · {s.waitlist.length} заявок</p>
          {s.waitlist.map((w, i) => {
            const next = match(w)
            return (
              <div key={i} className="sc-wait">
                <div className="row">
                  <b>{patients[w.patient].name}</b>
                  <button
                    className="icon-btn push"
                    title="Снять с листа ожидания"
                    onClick={() => s.set({ waitlist: s.waitlist.filter((x) => x !== w) })}
                  >
                    <X size={15} />
                  </button>
                </div>
                <small>
                  {w.specialty} · {w.branch} · {dayLabel(w.day)} с {time(Math.ceil(w.after / 30) * 30)}
                </small>
                {next ? (
                  <button className="row" onClick={() => book(next, w.patient)}>
                    {ai && <Sparkles size={14} />}
                    {time(next.start)} · {doctors[next.doctor].name}
                  </button>
                ) : (
                  <small>Подходящих окон нет</small>
                )}
              </div>
            )
          })}
        </>
      )}
    </aside>
  )
}
