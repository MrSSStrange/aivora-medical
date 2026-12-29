import { clearWaiting } from './reception/waitlist'
import { Avatar } from './Identity'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { addDays, addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  ChartNoAxesColumn,
  Search,
  UsersRound,
  ListFilter,
  Plus,
} from 'lucide-react'
import {
  type Visit,
  type Doctor,
  type Patient,
  type Slot,
  dayLabel,
  time,
  isAbsent,
  doctors as allDoctors,
  conflict,
} from './model'
import { useApp } from './store'
import CalendarViews, { starts, tones, type Group, type Period } from './reception/CalendarViews'
import { Availability, type Pane } from './reception/Availability'
import './schedule.css'

type Props = {
  doctors: Doctor[]
  patients: Patient[]
  visits: Visit[]
  day: number
  setDay: (day: number) => void
  open: (slot: Slot, visit?: Visit) => void
  focusId?: string
}

const startOfDay = 9 * 60
const periods: Period[] = ['День', 'Неделя', 'Месяц']
const groupings: Group[] = ['По врачам', 'По кабинетам', 'По филиалам']

export default function Schedule({ doctors, patients, visits, day, setDay, open, focusId }: Props) {
  const [period, show] = useState<Period>('День')
  const [group, groupBy] = useState<Group>('По врачам')
  const [pane, reveal] = useState<Pane>()
  const [drag, moving] = useState<Visit>()
  const s = useApp()
  const byRoom = group === 'По кабинетам'
  const detail = period === 'День' && group !== 'По филиалам'
  const staff = group === 'По филиалам' ? allDoctors : doctors
  const [filter, setFilter] = useState(s.showDoctor !== undefined ? allDoctors[s.showDoctor].specialty : '')
  useLayoutEffect(() => {
    if (s.showDoctor !== undefined) {
      show('День')
      groupBy('По врачам')
      setFilter(allDoctors[s.showDoctor].specialty)
      s.set({ showDoctor: undefined })
    }
  }, [s.showDoctor])
  const scroll = useRef<HTMLDivElement>(null)
  const firstRow = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const [fit, setFit] = useState(5)
  const today = new Date()
  const date = addDays(today, day)
  const specialties = [...new Set(staff.map((d) => d.specialty))]
  const specialty = specialties.includes(filter) ? filter : ''
  const shown = staff.filter((d) => !specialty || d.specialty === specialty)
  if (byRoom) shown.sort((a, b) => a.room.localeCompare(b.room))
  const changeDate = (direction: number) => {
    if (period === 'Месяц') setDay(differenceInCalendarDays(addMonths(date, direction), today))
    else setDay(day + direction * (period === 'Неделя' ? 7 : 1))
  }
  const goDay = (next: number, branch?: string) => {
    if (branch) s.set({ branch })
    setDay(next)
    show('День')
    if (group === 'По филиалам') groupBy('По врачам')
  }
  const patientNames = new Map(patients.map((p) => [p.id, p.name]))
  const appointments = visits.filter((v) => v.day === day && v.status !== 'Отменён')
  const focused = appointments.find((v) => v.id === focusId && doctors.some((d) => v.doctor === d.id))
  const columns = shown.map((doc) => {
    const daily = appointments.filter((v) => v.doctor === doc.id)
    const cells = starts.map((start) => ({
      start,
      pause: isAbsent(doc.id, day) || (start >= 13 * 60 && start < 14 * 60),
      visit: daily.find((v) => start < v.start + v.duration && start + 30 > v.start),
    }))
    return { doc, cells, total: daily.length }
  })

  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    const resize = () => {
      const capacity = Math.floor((el.clientWidth - 63) / 191)
      setFit(Math.max(1, capacity))
    }
    const observer = new ResizeObserver(resize)
    resize()
    observer.observe(el)
    return () => observer.disconnect()
  }, [detail])
  function moveDoctors(direction: number) {
    const el = scroll.current
    if (!el) return
    el.scrollLeft += direction * (el.clientWidth - 63)
  }
  useLayoutEffect(() => {
    if (focused && !shown.some((d) => d.id === focused.doctor)) setFilter('')
    if (focused && !detail) {
      show('День')
      groupBy('По врачам')
    }
  }, [focusId, focused?.doctor, focused?.start])
  useLayoutEffect(() => {
    const el = scroll.current
    const row = firstRow.current?.getBoundingClientRect().height
    if (!el || !row) return
    let start = 15 * 60
    if (focused) {
      const visibleMinutes = ((el.clientHeight - 70) / row) * 30
      if (focused.start < start || focused.start + focused.duration > start + visibleMinutes) {
        start = focused.start - Math.floor(visibleMinutes / 60) * 30
      }
    }
    el.scrollTop = Math.max(0, ((start - startOfDay) / 30) * row)
    const index = focused ? shown.findIndex((doc) => doc.id === focused.doctor) : -1
    const width = Math.max(0, el.clientWidth - 63)
    el.scrollLeft = index >= 0 ? Math.floor(index / fit) * width : 0
    setOffset(Math.round((el.scrollLeft * fit) / (width || 1)))
  }, [day, detail, fit, focused?.id, focused?.doctor, focused?.start, specialty, s.branch])

  const free = columns
    .flatMap(({ doc, cells }) =>
      cells.filter((c) => !c.pause && !c.visit).map((c) => ({ doctor: doc.id, day, start: c.start })),
    )
    .sort((a, b) => a.start - b.start)
  function createVisit() {
    const row = firstRow.current?.getBoundingClientRect().height || 1
    const visibleStart = startOfDay + Math.floor(((scroll.current?.scrollTop || 0) + 1) / row) * 30
    const slot = free.find((s) => s.start >= visibleStart) ?? free[0]
    if (slot) open(slot)
  }

  function drop(slot: Slot) {
    if (!drag) return
    moving(undefined)
    if (drag.doctor === slot.doctor && drag.start === slot.start) return
    const issue = conflict(visits, slot, drag.duration, drag.patient, drag.id)
    if (issue || allDoctors[drag.doctor].specialty !== allDoctors[slot.doctor].specialty) {
      open(slot, drag)
      return
    }
    const updated = { ...drag, ...slot }
    s.save(updated)
    clearWaiting(updated)
  }
  const navLabel = period === 'День' ? 'день' : period === 'Неделя' ? 'неделю' : 'месяц'
  const label =
    period === 'Месяц'
      ? format(date, 'LLLL yyyy', { locale: ru })
      : dayLabel(day) + ', ' + format(date, 'EEEE', { locale: ru })
  const togglePane = (key: Pane) => reveal(pane === key ? undefined : key)
  return (
    <section
      className="panel sc-page"
      aria-label="Расписание на день"
      onKeyDown={(e) => {
        if (e.key === 'Escape') reveal(undefined)
      }}
    >
      <div className="sc-tools">
        <button className="btn" onClick={() => setDay(0)}>
          Сегодня
        </button>
        <div className="sc-navigation">
          <button
            className="icon-btn"
            aria-label={(period === 'Неделя' ? 'Предыдущую ' : 'Предыдущий ') + navLabel}
            onClick={() => changeDate(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            className="icon-btn"
            aria-label={(period === 'Неделя' ? 'Следующую ' : 'Следующий ') + navLabel}
            onClick={() => changeDate(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <label className="sc-date">
          <CalendarDays size={16} />
          <span>{label}</span>
          <ChevronDown size={14} />
          <input
            type="date"
            aria-label="Выбрать дату"
            value={format(date, 'yyyy-MM-dd')}
            onChange={(e) => {
              if (e.target.value) setDay(differenceInCalendarDays(parseISO(e.target.value), new Date()))
            }}
          />
        </label>
        <div className="sc-period">
          {periods.map((k) => (
            <button key={k} aria-pressed={period === k} onClick={() => show(k)}>
              {k}
            </button>
          ))}
        </div>
        <label className={'btn sc-filter' + (specialty ? ' is-set' : '')}>
          <ListFilter size={16} />
          {specialty || 'Все специальности'}
          <ChevronDown size={14} />
          <select
            aria-label="Специальность врача"
            value={specialty}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Все специальности</option>
            {specialties.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="btn primary" disabled={!free.length} onClick={createVisit}>
          <Plus size={16} />
          {free.length ? 'Новая запись' : 'Нет свободных окон'}
        </button>
      </div>
      <div className="sc-optionsBar row">
        <label className="sc-group row">
          {group}
          <ChevronDown size={14} />
          <select
            className="cover-select"
            aria-label="Группировка"
            value={group}
            onChange={(e) => groupBy(e.target.value as Group)}
          >
            {groupings.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        {detail && shown.length > fit ? (
          <div className="sc-shift row">
            <button aria-label="Предыдущие столбцы" disabled={offset === 0} onClick={() => moveDoctors(-1)}>
              <ChevronLeft size={15} />
            </button>
            <span className="muted">
              {offset + 1}–{Math.min(shown.length, offset + fit)} из {shown.length}
            </span>
            <button
              aria-label="Следующие столбцы"
              disabled={offset + fit >= shown.length}
              onClick={() => moveDoctors(1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        ) : (
          <span className="muted">Врачей · {shown.length}</span>
        )}
        <button
          className="push row"
          aria-expanded={pane === 'Найти окно'}
          onClick={() => togglePane('Найти окно')}
        >
          <Search size={15} />
          Найти окно
        </button>
        <button
          className="row"
          aria-expanded={pane === 'Лист ожидания'}
          onClick={() => togglePane('Лист ожидания')}
        >
          <UsersRound size={15} />
          Лист ожидания <span className="counter">{s.waitlist.length}</span>
        </button>
        <button className="row" aria-expanded={pane === 'Загрузка'} onClick={() => togglePane('Загрузка')}>
          <ChartNoAxesColumn size={15} />
          Загрузка
        </button>
      </div>
      <div className="sc-body">
        {pane && (
          <Availability
            key={[pane, group, s.branch, specialty].join('-')}
            pane={pane}
            close={() => reveal(undefined)}
            shown={shown}
            onDate={open}
          />
        )}
        {!detail ? (
          <CalendarViews period={period} group={group} shown={shown} goDay={goDay} />
        ) : (
          <div
            className="sc-scroll"
            ref={scroll}
            onScroll={(e) => {
              const el = e.currentTarget
              setOffset(Math.round((el.scrollLeft * fit) / (el.clientWidth - 63)))
            }}
          >
            <div className="sc-grid" style={{ '--columns': shown.length, '--visible': fit } as CSSProperties}>
              <div className="sc-header sc-clock">
                <Clock3 size={16} />
              </div>
              {columns.map(({ doc, total }) => (
                <div
                  key={doc.id}
                  className="sc-header"
                  title={
                    doc.name +
                    ' · ' +
                    doc.specialty +
                    ' · ' +
                    (doc.specialty.length > 10 ? '' : 'каб. ') +
                    doc.room +
                    ' · Приёмов за день: ' +
                    total
                  }
                >
                  <Avatar kind="doctor" id={doc.id} name={doc.name} size={38} />
                  <div className="sc-doctor">
                    <strong>{byRoom ? 'Кабинет ' + doc.room : doc.name}</strong>
                    <span>
                      {isAbsent(doc.id, day)
                        ? 'Отсутствует'
                        : byRoom
                          ? doc.name
                          : doc.specialty + ' · ' + (doc.specialty.length > 10 ? '' : 'каб. ') + doc.room}
                    </span>
                  </div>
                </div>
              ))}
              <div className="sc-scale">
                {starts.map((start, i) => (
                  <div key={start} ref={i === 0 ? firstRow : undefined}>
                    {time(start)}
                  </div>
                ))}
              </div>
              {columns.map(({ doc, cells }) => (
                <div key={doc.id} className="sc-column" aria-label={doc.name}>
                  {isAbsent(doc.id, day) ? (
                    <div className="sc-break sc-absent">
                      <span>Нет смены</span>
                    </div>
                  ) : (
                    cells.map(({ start, pause, visit }, i) => {
                      const slot = { doctor: doc.id, day, start }
                      const dropEvents = {
                        onDragOver: (e: React.DragEvent) => {
                          if (drag) {
                            e.preventDefault()
                            e.currentTarget.classList.add('sc-over')
                          }
                        },
                        onDragLeave: (e: React.DragEvent) => e.currentTarget.classList.remove('sc-over'),
                        onDrop: (e: React.DragEvent) => {
                          e.preventDefault()
                          e.currentTarget.classList.remove('sc-over')
                          drop(slot)
                        },
                      }
                      if (pause)
                        return start === 13 * 60 ? (
                          <div key={start} className="sc-break" style={{ gridRow: 'span 2' }}>
                            <Coffee size={14} /> Перерыв
                          </div>
                        ) : null
                      if (!visit)
                        return (
                          <button
                            key={start}
                            {...dropEvents}
                            className={
                              'sc-free' +
                              (i % 2 ? ' sc-half' : '') +
                              (drag && !conflict(appointments, slot, drag.duration, drag.patient, drag.id)
                                ? ' sc-target'
                                : '')
                            }
                            aria-label={'Записать на ' + time(start) + ', ' + doc.name}
                            onClick={() => open({ doctor: doc.id, day, start })}
                          >
                            <span>
                              <Plus size={15} />
                              {time(start)}
                            </span>
                          </button>
                        )
                      if (visit.start !== start) return null
                      const name = patientNames.get(visit.patient)
                      const interval = time(start) + '–' + time(start + visit.duration)
                      const status = visit.status === 'Ожидает подтверждения' ? 'Ожидает' : visit.status
                      const selected = visit.id === focusId
                      const span = visit.duration / 30
                      return (
                        <div
                          key={visit.id}
                          className={'sc-cell' + ((i + span) % 2 ? '' : ' sc-half')}
                          style={{ gridRow: 'span ' + span }}
                        >
                          <button
                            {...dropEvents}
                            draggable={visit.status !== 'Завершён'}
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move'
                              e.dataTransfer.setData('text/plain', visit.id)
                              moving(visit)
                            }}
                            onDragEnd={() => moving(undefined)}
                            className={
                              'sc-visit sc-' +
                              (tones[visit.status] || 'blue') +
                              (selected ? ' sc-selected' : '')
                            }
                            title={[name, doc.name, interval, visit.status].join(' · ')}
                            aria-current={selected || undefined}
                            onClick={() => open({ doctor: doc.id, day, start }, visit)}
                          >
                            <strong>{name}</strong>
                            <span className="sc-details">
                              <span>
                                {time(start)}
                                <span className="sc-end">–{time(start + visit.duration)}</span>
                              </span>
                              <span key={visit.status} className="sc-status">
                                {status}
                              </span>
                            </span>
                          </button>
                        </div>
                      )
                    })
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
