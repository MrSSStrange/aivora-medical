import { addDays, format, differenceInCalendarDays, parseISO } from 'date-fns'
import { useState } from 'react'
import {
  CalendarDays,
  ArrowUpRight,
  CalendarPlus,
  Check,
  ChevronRight,
  ClipboardList,
  FileText,
  Sparkles,
} from 'lucide-react'
import { Avatar } from '../Identity'
import { dayLabel, doctors, money, patients, services, time, windows } from '../model'
import { useApp } from '../store'
import { canAI, addTask } from '../agents'
import { useClinic, planStatus, statuses, type Plan, type RecordNote } from './store'
import { Dialog } from './Form'
import { Note } from '../Doctor'

export default function PlanPage() {
  const app = useApp()
  const { plans, records } = useClinic()
  const patient = patients[app.patient]
  const leader = app.role === 'chief' || app.role === 'director'
  const [mode, setMode] = useState(leader ? 'По врачам' : 'Пациент')
  const [filter, setFilter] = useState('')
  const [group, selectGroup] = useState('')
  const [source, open] = useState<RecordNote>()
  const [selection, select] = useState<Plan>()
  const [service, setService] = useState('')
  const [scan, audit] = useState(false)
  const people = mode === 'Пациент'
  const groupOf = (p: Plan) => {
    const d = doctors[p.doctor]
    return mode === 'По врачам' ? d.name : mode === 'По филиалам' ? d.branch : d.specialty
  }
  const visible = plans.filter(
    (p) =>
      (people ? p.patient === app.patient : !group || groupOf(p) === group) &&
      (!filter || planStatus(p, app.visits) === filter),
  )
  const done = visible.filter((p) => planStatus(p, app.visits) === 'Выполнено').length
  const late = visible.filter((p) => planStatus(p, app.visits) === 'Просрочено')
  const sum = visible.reduce((a, p) => a + p.cost, 0)
  const groups = [...new Set(visible.map(groupOf))].sort()
  const update = (p: Plan, patch: Partial<Plan>) =>
    useClinic.setState({ plans: plans.map((plan) => (plan.id === p.id ? { ...plan, ...patch } : plan)) })
  function book(p: Plan) {
    if (p.serviceId === undefined) {
      select(p)
      setService('')
      return
    }
    const day = Math.max(0, p.day)
    for (let i = day; i < day + 15; i++) {
      const starts = windows(
        app.visits,
        p.doctor,
        i,
        i > 0 ? 540 : new Date().getHours() * 60 + new Date().getMinutes(),
        p.patient,
      )
      if (!starts.length) continue
      app.set({ planId: p.id, patient: p.patient })
      app.edit({ doctor: p.doctor, day: i, start: starts[0] })
      return
    }
    app.notify('Нет свободных окон в течение двух недель. Измените срок назначения.')
  }
  return (
    <section className="panel cl-panel cl-plans" data-tour="plans">
      {source && (
        <Dialog title={'Протокол · ' + dayLabel(source.day)} close={() => open(undefined)}>
          <Note note={source} />
        </Dialog>
      )}
      {selection && (
        <Dialog title="Сопоставить с прайс-листом" close={() => select(undefined)}>
          <p>Назначение врача · {selection.description}</p>
          <select
            className="cl-input note"
            aria-label="Услуга"
            value={service}
            onChange={(e) => setService(e.target.value)}
          >
            <option value="">Выберите услугу</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {money(s.price)}
              </option>
            ))}
          </select>
          <div className="row end">
            <button
              className="btn primary"
              disabled={!service}
              onClick={() => {
                const item = services[+service]
                const d =
                  doctors.find((d) => d.specialty === item.specialty && d.branch === app.branch) ||
                  doctors.find((d) => d.specialty === item.specialty)!
                const patch = { serviceId: item.id, service: item.name, cost: item.price, doctor: d.id }
                update(selection, patch)
                select(undefined)
                book({ ...selection, ...patch })
              }}
            >
              К записи
            </button>
          </div>
        </Dialog>
      )}
      <div className="cl-top row">
        {people && (
          <button className="row" onClick={() => app.set({ page: 'chart' })}>
            <Avatar id={patient.id} size={38} />
            <b>{patient.name}</b>
            <ArrowUpRight size={15} />
          </button>
        )}
        {leader && (
          <select
            className="cl-filter"
            value={mode}
            aria-label="Группировка"
            onChange={(e) => {
              setMode(e.target.value)
              selectGroup('')
              setFilter('')
            }}
          >
            {['Пациент', 'По врачам', 'По подразделениям', 'По филиалам'].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
        {group && (
          <button className="btn" onClick={() => selectGroup('')}>
            {group} ×
          </button>
        )}
        <select
          className="cl-filter push"
          aria-label="Статус назначения"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Все статусы</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {people && (
          <button className="btn" onClick={() => app.set({ page: 'patients' })}>
            Сменить пациента
          </button>
        )}
        {canAI(7, 'Планы лечения') && (
          <button
            className="btn cl-purple"
            onClick={() => {
              audit(!scan)
              if (!scan)
                addTask(
                  7,
                  'Просрочено · ' + late.length,
                  'Срок назначения и статус по ' + visible.length + ' позициям',
                )
            }}
          >
            <Sparkles size={15} />
            {scan ? 'Скрыть проверку' : 'Проверить сроки'}
          </button>
        )}
      </div>
      <div className="cl-plan-totals">
        <div>
          <small>Выполнено</small>
          <h2>
            {done} из {visible.length}
          </h2>
        </div>
        <div className="cl-track">
          <span style={{ width: (100 * done) / (visible.length || 1) + '%' }} />
        </div>
        <div>
          <small>Просрочено</small>
          <h2>{late.length}</h2>
        </div>
        <div>
          <small>Стоимость по прайсу</small>
          <h2>{money(sum)}</h2>
        </div>
      </div>
      {scan && (
        <div className="cl-info cl-purple">
          Услуг с истекшим сроком без записи · {late.length}. Проверены даты и статусы назначений.
          {!!late.length && (
            <button className="btn" onClick={() => setFilter('Просрочено')}>
              Показать
            </button>
          )}
        </div>
      )}
      <div className="cl-scroll">
        {!visible.length ? (
          <div className="cl-empty">
            <ClipboardList size={28} />
            <h3>{filter ? 'Совпадений нет' : 'Нет подтверждённых назначений'}</h3>
            <p>
              {filter
                ? 'Выберите другой статус.'
                : 'Подпишите протокол с назначениями или повторным приёмом.'}
            </p>
            <button className="btn" onClick={() => (filter ? setFilter('') : app.set({ page: 'doctor' }))}>
              {filter ? 'Все статусы' : 'К протоколу'}
            </button>
          </div>
        ) : !people && !group ? (
          <table className="cl-table">
            <thead>
              <tr>
                <th>Группа</th>
                <th>Всего услуг</th>
                <th>Выполнено</th>
                <th>Просрочено</th>
                <th>Доля выполнения</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {groups.map((name) => {
                const items = visible.filter((p) => groupOf(p) === name)
                const complete = items.filter((p) => planStatus(p, app.visits) === 'Выполнено').length
                const pct = Math.round((100 * complete) / items.length)
                return (
                  <tr key={name}>
                    <td>
                      <button onClick={() => selectGroup(name)}>
                        <b>{name}</b>
                      </button>
                    </td>
                    <td>{items.length}</td>
                    <td>{complete}</td>
                    <td>{items.filter((p) => planStatus(p, app.visits) === 'Просрочено').length}</td>
                    <td>
                      <div className="row">
                        <div className="cl-track">
                          <span style={{ width: pct + '%' }} />
                        </div>
                        {pct}%
                      </div>
                    </td>
                    <td>
                      <button
                        className="icon-btn"
                        title="Открыть назначения"
                        onClick={() => selectGroup(name)}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <table className="cl-table">
            <thead>
              <tr>
                <th>Назначение</th>
                <th>{people ? 'Врач' : 'Пациент'}</th>
                <th>Срок</th>
                <th>Стоимость</th>
                <th>Статус</th>
                <th>Запись</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const d = doctors[p.doctor],
                  linked = app.visits.find((v) => v.id === p.visitId)
                const status = planStatus(p, app.visits)
                const booked = status === 'Записан' && linked
                const r = records.find((r) => r.id === p.source)
                return (
                  <tr key={p.id}>
                    <td>
                      <b>{p.service}</b>
                      {r && (
                        <button className="cl-link" onClick={() => open(r)}>
                          <FileText size={13} />
                          Протокол · {dayLabel(r.day)}
                        </button>
                      )}
                    </td>
                    <td>
                      {people ? (
                        <div className="row">
                          <Avatar kind="doctor" name={d.name} id={d.id} size={29} />
                          <div>
                            {d.name}
                            <small>{d.branch}</small>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => app.set({ patient: p.patient, page: 'chart' })}>
                          {patients[p.patient].name}
                        </button>
                      )}
                    </td>
                    <td>
                      <label className="cl-date">
                        {dayLabel(p.day)}
                        {!booked && status !== 'Выполнено' && <CalendarDays size={13} />}
                        <input
                          className="cl-due"
                          type="date"
                          aria-label="Срок выполнения"
                          title="Срок выполнения"
                          value={format(addDays(new Date(), p.day), 'yyyy-MM-dd')}
                          disabled={!!booked || status === 'Выполнено'}
                          onChange={(e) => {
                            if (e.target.value)
                              update(p, {
                                day: differenceInCalendarDays(parseISO(e.target.value), new Date()),
                                defaultDue: false,
                                status: status === 'Просрочено' ? 'Назначено' : status,
                              })
                          }}
                        />
                      </label>
                      {p.defaultDue && <small>Ориентировочно</small>}
                    </td>
                    <td>{p.cost ? money(p.cost) : 'Уточнить'}</td>
                    <td>
                      <select
                        className={'cl-select ' + (status === 'Просрочено' ? 'cl-overdue' : '')}
                        value={status}
                        aria-label="Статус услуги"
                        disabled={!!booked || linked?.status === 'Завершён'}
                        onChange={(e) => {
                          update(p, { status: e.target.value, visitId: undefined })
                        }}
                      >
                        {statuses
                          .filter((s) => s === status || !['Записан', 'Просрочено'].includes(s))
                          .map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                      </select>
                    </td>
                    <td>
                      {booked ? (
                        <button className="cl-link" onClick={() => app.edit(booked, booked)}>
                          {dayLabel(booked.day)} · {time(booked.start)}
                        </button>
                      ) : status === 'Выполнено' ? (
                        <Check size={17} />
                      ) : (
                        status !== 'Отказ пациента' && (
                          <button className="btn" onClick={() => book(p)}>
                            <CalendarPlus size={15} />
                            Записать
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
