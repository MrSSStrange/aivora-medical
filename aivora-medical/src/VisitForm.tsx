import { useId, useState } from 'react'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ArrowUpRight, ChevronDown, CircleAlert, Search } from 'lucide-react'
import {
  conflict,
  dayLabel,
  doctors,
  money,
  patients,
  primaryService,
  services,
  statuses,
  time,
  windows,
  type Slot,
  type Visit,
} from './model'
import { useApp } from './store'
import { clearWaiting } from './reception/waitlist'
import './visit-form.css'

type Props = {
  slot: Slot
  visit?: Visit
  visits: Visit[]
  patient: number
  onSave: (visit: Visit) => void
  onPatient: (patient: number) => void
}

const starts = Array.from({ length: 24 }, (_, i) => 540 + i * 30)
const normalize = (value: string) => value.trim().toLowerCase().replaceAll('ё', 'е')
const dateValue = (day: number) => format(addDays(new Date(), day), 'yyyy-MM-dd')

export default function VisitForm({ slot, visit, visits, patient, onSave, onPatient }: Props) {
  const listId = useId()
  const plan = useApp((s) => !!s.planId)
  const lockedService = plan && slot.service !== undefined ? services[slot.service] : undefined
  const history = useApp((s) => s.history).filter((x) => x.visitId === visit?.id)
  const [service, setService] = useState(visit?.service ?? slot.service ?? primaryService(slot.doctor).id)
  const [name, setName] = useState(
    () => patients.find((p) => p.id === (visit?.patient ?? patient))?.name ?? '',
  )
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [doctor, setDoctor] = useState(() =>
    lockedService && doctors[slot.doctor].specialty !== lockedService.specialty
      ? (doctors.find((d) => d.specialty === lockedService.specialty)?.id ?? slot.doctor)
      : slot.doctor,
  )
  const options = services.filter((x) => x.specialty === doctors[doctor].specialty)
  const selectedService = lockedService ?? options.find((x) => x.id === service) ?? primaryService(doctor)
  const [date, setDate] = useState(() => dateValue(slot.day))
  const [start, setStart] = useState(slot.start)
  const [duration, setDuration] = useState(visit?.duration ?? slot.duration ?? 30)
  const [status, setStatus] = useState(visit?.status ?? statuses[0])

  const query = normalize(name)
  const selected = patients.find((p) => normalize(p.name) === query)
  const matches = selected
    ? [selected, ...patients.filter((p) => p.id !== selected.id)]
    : patients.filter((p) => normalize(p.name).includes(query))
  const day = differenceInCalendarDays(parseISO(date), new Date())
  const proposed = { doctor, day, start }
  const cancelled = status === 'Отменён'
  const error = !cancelled && date && conflict(visits, proposed, duration, selected?.id, visit?.id)
  const alternatives: Slot[] = []
  if (error && selected) {
    for (let d = day; d <= day + 7 && alternatives.length < 3; d++) {
      const free = windows(visits, doctor, d, 540, selected.id, duration, visit?.id)
      if (d === day) free.sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || b - a)
      for (const t of free.slice(0, 3 - alternatives.length)) alternatives.push({ doctor, day: d, start: t })
    }
  }

  function choose(index: number) {
    setName(matches[index].name)
    setOpen(false)
  }

  return (
    <form
      className="vf"
      onSubmit={(event) => {
        event.preventDefault()
        if (!selected || !Number.isFinite(day)) return
        if (!cancelled && conflict(visits, proposed, duration, selected.id, visit?.id)) return
        const updated = {
          ...proposed,
          id: visit?.id ?? crypto.randomUUID(),
          patient: selected.id,
          duration,
          status,
          service: selectedService.id,
        }
        onSave(updated)
        if (useApp.getState().modal !== 'visit') clearWaiting(updated)
      }}
    >
      <div className="vf-field vf-wide">
        <label htmlFor={listId + '-input'}>Пациент</label>
        <div className="vf-search">
          <Search size={16} aria-hidden />
          <input
            disabled={plan}
            id={listId + '-input'}
            autoComplete="off"
            placeholder="Имя или фамилия"
            value={name}
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={open && matches[active] ? listId + '-' + active : undefined}
            onFocus={(e) => {
              e.target.select()
              setOpen(true)
              setActive(0)
            }}
            onClick={() => {
              setOpen(true)
              setActive(0)
            }}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              setName(e.target.value)
              setOpen(true)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && open) {
                e.stopPropagation()
                setOpen(false)
              }
              if (e.key === 'Enter' && open) {
                e.preventDefault()
                if (matches[active]) choose(active)
              }
              if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault()
                const next = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
                setActive(next)
                setOpen(true)
                document.getElementById(listId + '-' + next)?.scrollIntoView({ block: 'nearest' })
              }
            }}
          />
          {!plan && selected && (
            <button
              className="icon-btn"
              type="button"
              aria-label="Открыть карту пациента"
              title="Открыть карту пациента"
              onClick={() => onPatient(selected.id)}
            >
              <ArrowUpRight size={17} />
            </button>
          )}
          {open && (
            <div
              id={listId}
              className="vf-list"
              role="listbox"
              aria-label="Найденные пациенты"
              onMouseDown={(e) => e.preventDefault()}
            >
              {matches.map((p, index) => (
                <div
                  key={p.id}
                  id={listId + '-' + index}
                  role="option"
                  aria-selected={index === active}
                  onClick={() => choose(index)}
                >
                  {p.name}
                  <span className="muted">{p.birth}</span>
                </div>
              ))}
              {!matches.length && <div className="muted">Пациент не найден</div>}
            </div>
          )}
        </div>
        {!open && !selected && <small className="muted">Выберите пациента из списка</small>}
      </div>
      <label className="vf-field vf-wide">
        Врач
        <span className="vf-select">
          <select aria-label="Врач" value={doctor} onChange={(e) => setDoctor(Number(e.target.value))}>
            {doctors
              .filter((d) => !lockedService || d.specialty === lockedService.specialty)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.specialty} · {d.branch}
                </option>
              ))}
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      <label className="vf-field vf-wide">
        Услуга
        <span className="vf-select">
          <select
            disabled={plan}
            aria-label="Услуга"
            value={selectedService.id}
            onChange={(e) => setService(Number(e.target.value))}
          >
            {options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      <label className="vf-field vf-date">
        Дата
        <input
          aria-label="Дата"
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label className="vf-field">
        Время
        <span className="vf-select">
          <select aria-label="Время" value={start} onChange={(e) => setStart(Number(e.target.value))}>
            {starts.map((t) => (
              <option key={t} value={t}>
                {time(t)}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      <label className="vf-field">
        Длительность
        <span className="vf-select">
          <select
            aria-label="Длительность"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
          >
            {[30, 60, 90].map((t) => (
              <option key={t} value={t}>
                {t} мин
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      <label className="vf-field vf-status">
        Статус
        <span className="vf-select">
          <select aria-label="Статус" value={status} onChange={(e) => setStatus(e.target.value)}>
            {statuses
              .filter((s) => visit || s !== 'Отменён')
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      <label className="vf-field vf-price">
        Цена
        <output>{money(selectedService.price)}</output>
      </label>
      {error && (
        <div className="vf-alert vf-wide" role="alert">
          <strong>
            <CircleAlert size={16} />
            {error}
          </strong>
          {alternatives.length > 0 && (
            <div className="vf-options">
              <span>Свободно</span>
              {alternatives.map((s) => (
                <button
                  key={s.day + '-' + s.start}
                  type="button"
                  onClick={() => {
                    setDate(dateValue(s.day))
                    setStart(s.start)
                  }}
                >
                  {s.day !== day && dayLabel(s.day) + ', '}
                  {time(s.start)}
                </button>
              ))}
            </div>
          )}
          {selected && !alternatives.length && (
            <div>На ближайшие семь дней нет окон. Выберите другого врача.</div>
          )}
        </div>
      )}
      {visit && (
        <details className="vf-wide vf-history">
          <summary>История изменений · {history.length}</summary>
          {!history.length && <small>Исходная демозапись без правок.</small>}
          {history.map((event, i) => (
            <p key={i}>
              <b>{event.stamp}</b> {event.text}
            </p>
          ))}
        </details>
      )}
      <div className="vf-footer vf-wide">
        <span className="muted">
          {cancelled
            ? 'Время освободится после сохранения'
            : 'Кабинет ' + doctors[doctor].room + ' · ' + time(start) + '–' + time(start + duration)}
        </span>
        <button className="btn primary" type="submit" disabled={!selected || !date || !!error}>
          {visit ? 'Сохранить' : 'Создать запись'}
        </button>
      </div>
    </form>
  )
}
