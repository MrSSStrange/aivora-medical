import { useState } from 'react'
import { ArrowUpRight, CalendarCheck2, ChevronRight, Clock3, Search, SunMoon } from 'lucide-react'
import { useApp, channels } from './store'
import { useClinic } from './clinical/store'
import { useBusiness } from './business/store'
import { profiles, go, roles, switchRole } from './routes'
import { useAgents } from './agents'
import { useFlows } from './flows'
import { dayLabel, time, doctors, patients, services, money, statuses, type Visit } from './model'
import { Avatar } from './Identity'

function openVisit(v: Visit) {
  const s = useApp.getState()
  s.set({ patient: v.patient, focusId: v.id, day: v.day, branch: doctors[v.doctor].branch })
  if (['admin', 'director'].includes(s.role)) s.edit(v, v)
  else go('doctor')
}

export function Visits({ home = false }: { home?: boolean }) {
  const s = useApp()
  const [offset, setDay] = useState(home ? 0 : s.day)
  const [status, filter] = useState(''),
    [name, query] = useState(''),
    [who, setWho] = useState(-1)
  const rows = s.visits
    .filter(
      (v) =>
        v.day === offset &&
        doctors[v.doctor].branch === s.branch &&
        (!status || v.status === status) &&
        (who === -1 || who === v.doctor) &&
        (patients[v.patient].name + ' ' + doctors[v.doctor].name).toLowerCase().includes(name.toLowerCase()),
    )
    .sort((a, b) => a.start - b.start)
  return (
    <section className="panel workList">
      <div className="row tools">
        <h2>{dayLabel(offset)}</h2>
        <button className="icon-btn" title="На день раньше" onClick={() => setDay(offset - 1)}>
          −
        </button>
        <button className="btn" onClick={() => setDay(0)}>
          Сегодня
        </button>
        <button className="icon-btn" title="На день позже" onClick={() => setDay(offset + 1)}>
          +
        </button>
        <label className="searchbox push">
          <Search size={16} />
          <input
            aria-label="Пациент или врач"
            value={name}
            onChange={(e) => query(e.target.value)}
            placeholder="Пациент или врач"
          />
        </label>
        {!home && (
          <select
            className="cl-filter"
            aria-label="Фильтр врачей"
            value={who}
            onChange={(e) => setWho(+e.target.value)}
          >
            <option value="-1">Все врачи</option>
            {doctors
              .filter((d) => d.branch === s.branch)
              .map((d) => (
                <option value={d.id} key={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        )}
        <select
          className="cl-filter"
          aria-label="Статус"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Все статусы</option>
          {statuses.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="listScroll">
        {rows.map((v) => (
          <div className="listRow" key={v.id}>
            <button className="row" onClick={() => openVisit(v)}>
              <b className="at">{time(v.start)}</b>
              <Avatar id={v.patient} size={34} />
              <b>{patients[v.patient].name}</b>
            </button>
            <span className="push">
              {doctors[v.doctor].name}
              <small>
                {doctors[v.doctor].specialty} · {doctors[v.doctor].room}
              </small>
            </span>
            <span className="stateChip">{v.status}</span>
            <button
              className="btn"
              onClick={() => {
                s.set({ patient: v.patient, focusId: v.id })
                go('chart')
              }}
            >
              Карта
            </button>
            {s.role === 'admin' ? (
              <button className="btn" onClick={() => s.edit(v, v)}>
                Запись
              </button>
            ) : (
              <button
                className="btn"
                disabled={['Отменён', 'Не явился'].includes(v.status)}
                onClick={() => {
                  if (!['Завершён', 'На приёме'].includes(v.status)) s.save({ ...v, status: 'На приёме' })
                  s.set({ patient: v.patient, focusId: v.id })
                  go('doctor')
                }}
              >
                {['Завершён', 'На приёме'].includes(v.status) ? 'Протокол' : 'Начать приём'}
              </button>
            )}
          </div>
        ))}
        {!rows.length && (
          <div className="cl-empty">
            <CalendarCheck2 />
            <h3>На эту дату нет подходящих приёмов</h3>
            <button
              className="btn"
              onClick={() => {
                s.set({ day: offset })
                go('schedule')
              }}
            >
              Перейти в расписание
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export function Home() {
  const s = useApp()
  const clinic = useClinic(),
    biz = useBusiness()
  const visits = s.visits.filter((v) => v.day === 0 && doctors[v.doctor].branch === s.branch)
  const bills = biz.invoices.filter(
    (i) => i.day === 0 && doctors[i.doctor].branch === s.branch && i.status === 'Оплачен',
  )
  const done = visits.filter((v) => v.status === 'Завершён').length
  const awaiting = s.threads.filter((t) => t.mode === 2)
  const signed = clinic.records.filter((r) => r.day === 0 && doctors[r.doctor].branch === s.branch).length
  const cards = {
    admin: [
      ['Записи сегодня', visits.length, 'schedule'],
      ['Нужен сотрудник', awaiting.length, 'desk'],
      ['Лист ожидания', s.waitlist.filter((w) => w.branch === s.branch).length, 'schedule'],
      ['Напоминания', s.reminders.length, 'communications'],
    ],
    doctor: [
      ['Приёмы сегодня', visits.length, 'visits'],
      ['Прибыли', visits.filter((v) => v.status === 'Прибыл').length, 'visits'],
      ['Завершены', done, 'visits'],
      ['Подписано протоколов', signed, 'docs'],
    ],
    chief: [
      ['Нагрузка за день', visits.length, 'schedule'],
      ['Подписано протоколов', signed, 'docs'],
      ['Завершены', done, 'analytics'],
      [
        'Просрочено назначений',
        clinic.plans.filter((p) => p.status === 'Просрочено' && doctors[p.doctor].branch === s.branch).length,
        'plans',
      ],
    ],
    director: [
      ['Выручка сегодня', money(bills.reduce((a, b) => a + b.amount, 0)), 'analytics'],
      ['Платежи', bills.length, 'finance'],
      ['Приёмы', visits.length, 'visits'],
      ['Отмены', visits.filter((v) => v.status === 'Отменён').length, 'analytics'],
    ],
  } as const
  return (
    <div className="homePage">
      <div className="kpis">
        {cards[s.role].map(([label, n, key]) => (
          <button className="panel" key={label} onClick={() => go(key)}>
            <span className="row">
              {label}
              <ArrowUpRight className="push" size={16} />
            </span>
            <strong>{n}</strong>
          </button>
        ))}
      </div>
      <div className="homeLayout">
        <Visits home />
        <section className="panel homeTasks">
          <h2>
            {
              {
                admin: 'Ждут сотрудника',
                doctor: 'Пациенты на приёме',
                chief: 'Контроль документов',
                director: 'Филиалы за сегодня',
              }[s.role]
            }
          </h2>
          {s.role === 'admin'
            ? awaiting.map((t) => (
                <button
                  key={t.id}
                  className="listRow"
                  onClick={() => s.set({ thread: t.id, patient: t.id, page: 'desk' })}
                >
                  <Avatar id={t.id} size={31} />
                  <span>
                    <b>{patients[t.id].name}</b>
                    <small>{t.messages.at(-1)?.text}</small>
                  </span>
                </button>
              ))
            : s.role === 'director'
              ? [...new Set(doctors.map((d) => d.branch))].map((b) => (
                  <button
                    className="listRow"
                    key={b}
                    onClick={() => {
                      s.set({ branch: b })
                      go('analytics')
                    }}
                  >
                    {b}
                    <b className="push">
                      {money(
                        biz.invoices
                          .filter(
                            (i) => i.status === 'Оплачен' && i.day === 0 && doctors[i.doctor].branch === b,
                          )
                          .reduce((a, i) => a + i.amount, 0),
                      )}
                    </b>
                  </button>
                ))
              : visits
                  .filter((v) =>
                    s.role === 'chief'
                      ? v.status === 'Завершён' && !clinic.records.some((r) => r.visitId === v.id)
                      : ['Прибыл', 'На приёме', 'Подтверждён'].includes(v.status),
                  )
                  .map((v) => (
                    <button className="listRow" key={v.id} onClick={() => openVisit(v)}>
                      <Avatar id={v.patient} size={30} />
                      <span>
                        {patients[v.patient].name}
                        <small>
                          {time(v.start)} · {s.role === 'chief' ? 'Нет протокола' : v.status}
                        </small>
                      </span>
                    </button>
                  ))}
          <button
            className="btn"
            onClick={() => go(s.role === 'admin' ? 'desk' : s.role === 'doctor' ? 'visits' : 'analytics')}
          >
            {s.role === 'admin' ? 'Все обращения' : s.role === 'doctor' ? 'Все приёмы' : 'Открыть аналитику'}
            <ChevronRight size={14} />
          </button>
        </section>
      </div>
    </div>
  )
}

export function Communications() {
  const s = useApp()
  const [tab, select] = useState(0),
    [keyword, query] = useState('')
  const matches = (id: number) => patients[id].name.toLowerCase().includes(keyword.toLowerCase())
  const list = s.threads.filter(
    (t) => matches(t.id) && (tab === 2 ? t.lost && !t.booked : tab === 3 ? t.rating : true),
  )
  const reminders = s.reminders.filter((r) => matches(r.patient))
  return (
    <div className="workList panel">
      <div className="row tools">
        {['Диалоги', 'Напоминания', 'Потерянные обращения', 'Отзывы'].map((l, i) => (
          <button className={'btn' + (tab === i ? ' primary' : '')} key={i} onClick={() => select(i)}>
            {l}
          </button>
        ))}
        <label className="searchbox push">
          <Search size={16} />
          <input placeholder="Имя пациента" value={keyword} onChange={(e) => query(e.target.value)} />
        </label>
      </div>
      <div className="listScroll communications">
        {tab === 1
          ? reminders.map((r) => (
              <button className="listRow" key={r.visitId} onClick={() => s.openPatient(r.patient)}>
                <Clock3 size={17} />
                {patients[r.patient].name} · {dayLabel(r.day)}, {time(r.start)}
                <span className="push">{r.channel} · Запланировано · Демо</span>
              </button>
            ))
          : list.map((t) => (
              <button
                key={t.id}
                className="listRow"
                onClick={() => {
                  s.set({ thread: t.id, patient: t.id })
                  go('desk')
                }}
              >
                <Avatar id={t.id} size={36} />
                <div>
                  <b>{patients[t.id].name}</b>
                  <small>
                    {channels[t.id]} · {dayLabel(t.day)}
                  </small>
                </div>
                <span className="messageLine">{t.messages.at(-1)?.text}</span>
                <span className="push stateChip">
                  {tab === 3
                    ? t.rating + ' из 5'
                    : t.lost
                      ? 'Нет ответа'
                      : t.booked
                        ? 'Записан'
                        : t.mode === 2
                          ? 'Сотрудник'
                          : 'ИИ'}
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
        {!list.length && tab !== 1 && <div className="cl-empty">Совпадений нет</div>}
        {tab === 1 && !reminders.length && (
          <div className="cl-empty">
            <Clock3 />
            {keyword ? 'Совпадений нет' : 'Напоминания создаются при записи пациента.'}
            <button className="btn" onClick={() => go('desk')}>
              Перейти к обращениям
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function resetAll() {
  useClinic.getState().reset()
  useAgents.getState().reset()
  useBusiness.getState().reset()
  useFlows.getState().reset()
  useApp.getState().reset()
}
export function Settings() {
  const s = useApp()
  const [q, setQ] = useState('')
  const filtered = services.filter((item) =>
    (item.name + ' ' + item.specialty).toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <div className="configGrid">
      <div className="panel userSettings">
        <h2>Профиль и доступ</h2>
        {roles.map((r) => (
          <button className="listRow" key={r} onClick={() => switchRole(r)}>
            {profiles[r][1]}
            <span className="push muted">{s.role === r ? 'Активен' : profiles[r][0]}</span>
          </button>
        ))}
        <h2>Интерфейс</h2>
        <button className="listRow" onClick={() => s.set({ dark: !s.dark })}>
          <SunMoon size={18} />
          {s.dark ? 'Светлая' : 'Тёмная'} тема
        </button>
        <h2>Демонстрационные данные</h2>
        <p className="muted note">
          Все данные синтетические и хранятся в этом браузере. ИИ, звонки, сообщения и платежи имитируются
          локально.
        </p>
        <button className="btn note" onClick={() => s.set({ modal: 'reset' })}>
          Сбросить демоданные
        </button>
      </div>
      <div className="panel workList">
        <div className="row tools">
          <h2>Прайс-лист · {filtered.length}</h2>
          <label className="searchbox push">
            <Search size={16} />
            <input value={q} placeholder="Найти услугу" onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        <div className="listScroll">
          {filtered.map((item) => (
            <div key={item.id} className="listRow">
              <div>
                {item.name}
                <small>{item.specialty}</small>
              </div>
              <b className="push">{money(item.price)}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
