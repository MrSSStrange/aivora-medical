import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  FilePenLine,
  History,
  Menu,
  MessagesSquare,
  Moon,
  PanelLeftClose,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sun,
  Users,
  X,
} from 'lucide-react'
import { branches, dayLabel, doctors, patients, time, type Visit } from './model'
import { useApp } from './store'
import Inbox from './Inbox'
import Doctor from './Doctor'
import Schedule from './Schedule'
import VisitForm from './VisitForm'

import { useClinic } from './clinical/store'
import { profiles, pages, icons, roles, allowed, go, switchRole } from './routes'
import { Home, Settings, Visits, Communications, resetAll } from './Workspace'
import { Tour, TourButton } from './Tour'
import Chart from './clinical/Chart'
import PlanPage from './clinical/PlanPage'
import Finance from './business/Finance'
import { services, money } from './model'
import { addTask, canAI } from './agents'
import Analytics from './business/Analytics'
import Insurance from './business/Insurance'
import Builder from './clinical/Builder'
import AgentCenter from './AgentCenter'
import Automation from './Automation'
const features = {
  analytics: Analytics,
  insurance: Insurance,
  builder: Builder,
  agents: AgentCenter,
  automation: Automation,
}
const modalNames = {
  user: 'Сменить роль',
  actions: 'Быстрые действия',
  profile: 'Карта пациента',
  visit: 'Новая запись',
  search: 'Поиск',
  log: 'Журнал действий',
  notifications: 'Уведомления',
  settings: 'Настройки',
  reset: 'Вернуть исходные данные?',
  queueFilter: 'Каналы',
}
import { Avatar, Trace } from './Identity'
import './brand.css'
import './workspace.css'
function Overlay({ children }: { children: ReactNode }) {
  const { modal, editing, set } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  if (!modal) return null
  return (
    <dialog
      aria-labelledby="modal-heading"
      ref={ref}
      onCancel={() => set({ modal: null, planId: undefined })}
      onClick={(e) => {
        if (e.target === ref.current) set({ modal: null, planId: undefined })
      }}
    >
      <div className="dialogBody">
        <div className="row dialogTitle">
          <h2 id="modal-heading">{modal === 'visit' && editing ? 'Карточка записи' : modalNames[modal]}</h2>
          <button
            className="icon-btn push"
            aria-label="Закрыть"
            onClick={() => set({ modal: null, planId: undefined })}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function Directory({ global = false }: { global?: boolean }) {
  const s = useApp()
  const [query, search] = useState('')
  const q = query.toLowerCase().trim()
  const list = patients.filter((p) =>
    (p.name + ' ' + p.phone + ' ' + (10482 + p.id)).toLowerCase().includes(q),
  )
  const nav = global ? allowed[s.role].filter((k) => pages[k].toLowerCase().includes(q)) : []
  const specialists =
    global && q ? doctors.filter((d) => (d.name + ' ' + d.specialty).toLowerCase().includes(q)) : []
  const found = global && q ? services.filter((v) => v.name.toLowerCase().includes(q)).slice(0, 12) : []
  return (
    <div className={global ? 'directory' : 'panel directory full'}>
      <label className="searchbox">
        <Search size={16} />
        <input
          autoFocus={global}
          placeholder={global ? 'Пациент или раздел' : 'Имя, номер карты или телефон'}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="directoryList">
        {nav.map((key) => (
          <button className="listRow" key={key} onClick={() => go(key)}>
            {pages[key]}
            <ArrowUpRight className="push" size={16} />
          </button>
        ))}
        {specialists.map((d) => (
          <button
            key={d.id + 'doc'}
            className="listRow"
            onClick={() => {
              s.set({ branch: d.branch, showDoctor: d.id, focusId: undefined })
              go('schedule')
            }}
          >
            <Avatar id={d.id} name={d.name} kind="doctor" size={30} />
            {d.name} · {d.specialty}
            <small className="push">{d.branch}</small>
          </button>
        ))}
        {found.map((item) => (
          <button
            key={item.id + 'service'}
            className="listRow"
            onClick={() => {
              const d =
                doctors.find((x) => x.specialty === item.specialty && x.branch === s.branch) ||
                doctors.find((x) => x.specialty === item.specialty)!
              if (canAI(6, 'Прайс-лист'))
                addTask(6, 'Поиск услуги', item.name + ' · ' + money(item.price), profiles[s.role][1])
              s.edit({ doctor: d.id, day: 1, start: 1050, service: item.id })
            }}
          >
            {item.name}
            <b className="push">{money(item.price)}</b>
          </button>
        ))}
        {!list.length && !nav.length && !specialists.length && !found.length && (
          <p className="muted">Совпадений нет</p>
        )}
        {list.map((p) => (
          <button className="listRow" key={p.id} onClick={() => s.openPatient(p.id)}>
            <Avatar id={p.id} size={32} />
            <b>{p.name}</b>
            <span className="muted push">№ {10482 + p.id}</span>
            {!global && (
              <>
                <span>{p.birth}</span>
                <span>{p.phone}</span>
              </>
            )}
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </div>
  )
}
function ModalContent() {
  const s = useApp(),
    p = patients[s.patient]
  const visits = s.visits.filter((v) => v.patient === p.id).sort((a, b) => b.day - a.day || b.start - a.start)
  const pending = s.visits.filter((v) => s.reminders.some((r) => r.visitId === v.id))
  const showVisit = (v: Visit) => (
    <button className="listRow" key={v.id} onClick={() => s.edit(v, v)}>
      <CalendarDays size={18} />
      <span>
        <b>
          {dayLabel(v.day)}, {time(v.start)} ·{' '}
          {s.modal === 'profile' ? doctors[v.doctor].specialty : patients[v.patient].name}
        </b>
        <small>
          {s.modal === 'profile' ? doctors[v.doctor].name + ' · ' + v.status : 'Напомнить за сутки · Демо'}
        </small>
      </span>
      <ChevronRight size={16} className="push" />
    </button>
  )
  const link = useClinic.getState().plans.find((x) => x.id === s.planId)
  switch (s.modal) {
    case 'user':
      return (
        <>
          {roles.map((role) => (
            <button key={role} className="listRow" onClick={() => switchRole(role)}>
              <div>
                <b>{profiles[role][1]}</b>
                <small>{profiles[role][0]}</small>
              </div>
              {role === s.role && <Check size={18} className="push" />}
            </button>
          ))}
        </>
      )
    case 'actions':
      return (
        <>
          <button
            className="listRow"
            onClick={() => s.edit({ doctor: branches.indexOf(s.branch) * 10, day: 1, start: 1050 })}
          >
            <Plus size={18} />
            Новая запись
          </button>
          {allowed[s.role]
            .filter((key) =>
              ['doctor', 'chart', 'schedule', 'analytics', 'automation', 'desk', 'finance', 'plans'].includes(
                key,
              ),
            )
            .map((key) => (
              <button key={key} className="listRow" onClick={() => go(key)}>
                {pages[key]}
                <ChevronRight size={16} className="push" />
              </button>
            ))}
        </>
      )
    case 'profile':
      return (
        <div className="profileContent">
          <div className="row">
            <Avatar id={p.id} size={48} />
            <div>
              <h3>{p.name}</h3>
              <span className="muted">
                {p.birth} · № {10482 + p.id}
              </span>
            </div>
            <b className="push">{p.phone}</b>
          </div>
          <button className="btn note" onClick={() => go('chart')}>
            Открыть полную карту
            <ArrowUpRight size={14} />
          </button>
          <h3>История посещений</h3>
          {visits.length ? visits.map(showVisit) : <p>Нет записей</p>}
          {s.drafts[p.id] && <h3>Черновик протокола сохранён</h3>}
          <div className="row end">
            <button className="btn" onClick={() => go('doctor')}>
              <FilePenLine size={16} />К протоколу
            </button>
            <button
              className="btn primary"
              onClick={() => s.edit({ doctor: branches.indexOf(s.branch) * 10, day: 1, start: 1050 })}
            >
              <Plus size={16} />
              Записать
            </button>
          </div>
        </div>
      )
    case 'visit':
      return (
        s.slot && (
          <VisitForm
            slot={{ ...s.slot, service: link?.serviceId ?? s.slot.service }}
            visits={s.visits}
            patient={p.id}
            visit={s.visits.find((v) => v.id === s.editing)}
            onPatient={s.openPatient}
            onSave={(v) => {
              if (link && link.patient !== v.patient) {
                s.notify('Выберите пациента из плана лечения')
                return
              }
              if (link && link.serviceId !== undefined) v.service = link.serviceId
              s.save(v)
              if (useApp.getState().modal === 'visit') return
              if (link)
                useClinic.setState((c) => ({
                  plans: c.plans.map((t) =>
                    t.id === link.id ? { ...t, status: 'Записан', visitId: v.id } : t,
                  ),
                }))
              s.set({ page: link ? 'plans' : 'schedule', planId: undefined })
            }}
          />
        )
      )
    case 'search':
      return <Directory global />
    case 'settings':
      return (
        <>
          <button className="listRow" onClick={() => s.set({ dark: !s.dark })}>
            {s.dark ? <Sun size={18} /> : <Moon size={18} />}
            {s.dark ? 'Светлая' : 'Тёмная'} тема
          </button>
          <button className="listRow" onClick={() => s.set({ modal: 'reset' })}>
            <RotateCcw size={18} />
            Сбросить демоданные
          </button>
          <p className="muted note">
            Демонстрационная версия. Все пациенты вымышлены. ИИ работает по локальным сценариям. Данные
            хранятся в этом браузере.
          </p>
        </>
      )
    case 'reset':
      return (
        <>
          <p>Записи, переписка и черновики этой демонстрации будут заменены исходными примерами.</p>
          <div className="row end">
            <button className="btn" onClick={() => s.set({ modal: null, planId: undefined })}>
              Отмена
            </button>
            <button className="btn primary" onClick={resetAll}>
              Сбросить
            </button>
          </div>
        </>
      )
    case 'log':
      return (
        <>
          {s.log.map((t, i) => (
            <div key={i} className="listRow">
              {t}
            </div>
          ))}
          {s.threads.flatMap((t) =>
            t.steps.map((x, i) => (
              <div className="listRow" key={t.id + '-' + i}>
                <Check size={16} />
                {patients[t.id].name} · {x}
              </div>
            )),
          )}
        </>
      )
    case 'notifications':
      return (
        <>
          {pending.map(showVisit)}
          {s.threads
            .filter((t) => t.mode === 2)
            .map((t) => (
              <button
                className="listRow"
                key={t.id}
                onClick={() => s.set({ page: 'desk', thread: t.id, patient: t.id, modal: null })}
              >
                <MessagesSquare size={18} />
                {patients[t.id].name} · Нужен сотрудник
                <ChevronRight className="push" size={16} />
              </button>
            ))}
          {!pending.length && s.threads.every((t) => t.mode !== 2) && <p>Новых уведомлений нет</p>}
        </>
      )
  }
}
export default function App() {
  const s = useApp()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!s.modal && document.querySelector('dialog[open]')) return
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
        e.preventDefault()
        s.set({ modal: s.modal === 'search' ? null : 'search', planId: undefined })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [s.modal])
  const visit = s.visits.find((v) => v.id === s.focusId && v.patient === s.patient)
  const keys = allowed[s.role].filter((k) => !['settings', 'builder'].includes(k))
  const Current = features[s.page as keyof typeof features]
  const group = doctors.filter((d) => d.branch === s.branch)
  const profile = profiles[s.role]
  return (
    <div
      className={'app' + (s.small ? ' collapsed' : '') + (s.tour ? ' presenting' : '')}
      data-theme={s.dark ? 'dark' : 'light'}
    >
      <aside className={s.role === 'director' ? 'nav navFull' : 'nav'}>
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'aivora.svg'} alt="" width="40" />
          <div>
            AIVORA<small>MEDICAL</small>
          </div>
        </div>
        <nav className="mainNav">
          <div className="navlabel">Рабочее место</div>
          {keys.map((key) => {
            const Icon = icons[key]
            return (
              <button
                key={key}
                title={pages[key]}
                className={s.page === key ? 'current' : ''}
                onClick={() => go(key)}
              >
                <Icon size={18} />
                <span>{key === 'chart' ? 'Медкарта' : pages[key]}</span>
              </button>
            )
          })}
        </nav>
        <div className="brandSpace">
          <Trace />
        </div>
        <div className="navbottom">
          <button
            title="Настройки"
            className={s.page === 'settings' ? 'current' : ''}
            onClick={() => go('settings')}
          >
            <Settings2 size={18} />
            <span>Настройки</span>
          </button>
          <button title="Сбросить демоданные" onClick={() => s.set({ modal: 'reset' })}>
            <RotateCcw size={17} />
            <span>Сбросить демо</span>
          </button>
          <div className="demoLabel">
            <span className="dot" />
            Демо · симуляция ИИ
          </div>
        </div>
      </aside>
      <div className="shell">
        <header className="bar row">
          <button
            className="icon-btn"
            title={s.small ? 'Развернуть меню' : 'Свернуть меню'}
            onClick={() => s.set({ small: !s.small })}
          >
            {s.small ? <Menu size={19} /> : <PanelLeftClose size={18} />}
          </button>
          <span className="split" />
          <label className="branch row">
            <Building2 size={17} />
            Альтера <span className="muted">/</span> {s.branch}
            <ChevronDown size={14} />
            <select
              aria-label="Филиал"
              value={s.branch}
              onChange={(e) => s.set({ branch: e.target.value, showDoctor: undefined })}
            >
              {branches.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="push" />
          {!s.tour && <TourButton />}
          <button onClick={() => s.set({ modal: 'search' })} className="barSearch row">
            <Search size={16} />
            Поиск по системе<kbd>⌘ K</kbd>
          </button>
          <button
            className="icon-btn quickAdd"
            title="Быстрые действия"
            onClick={() => s.set({ modal: 'actions' })}
          >
            <Plus size={19} />
          </button>
          <button className="icon-btn" title="Сменить тему" onClick={() => s.set({ dark: !s.dark })}>
            {s.dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            className="icon-btn alert"
            title="Уведомления"
            onClick={() => s.set({ modal: 'notifications' })}
          >
            <Bell size={18} />
            {s.threads.some((t) => t.mode === 2) && <i />}
          </button>
          <span className="split" />
          <button className="row user" title="Сменить роль" onClick={() => s.set({ modal: 'user' })}>
            <Avatar
              id={s.role === 'chief' ? 3 : s.role === 'director' ? 51 : 0}
              kind={s.role === 'admin' ? 'staff' : 'doctor'}
              size={36}
              name={profile[0]}
            />
            <div>
              {profile[0]}
              <small>{profile[1]}</small>
            </div>
            <ChevronDown size={14} />
          </button>
        </header>
        <main className="workspace">
          <div className="row titleRow">
            <h1>{pages[s.page]}</h1>
            {s.page === 'desk' && (
              <div className="liveCount">
                <span className="dot" />
                Активных диалогов · {s.threads.filter((t) => !t.booked).length}
              </div>
            )}
            {s.page === 'schedule' && (
              <div className="liveCount">
                <span className="dot" />
                Записей на день ·{' '}
                {
                  s.visits.filter(
                    (v) => v.day === s.day && v.status !== 'Отменён' && doctors[v.doctor].branch === s.branch,
                  ).length
                }
              </div>
            )}
            {s.page === 'doctor' && (
              <div className="liveCount">
                <span className="dot" />
                {patients[s.patient].name}
              </div>
            )}
            {s.page === 'desk' && (
              <>
                <button className="btn push" onClick={() => s.set({ modal: 'log' })}>
                  <History size={16} />
                  Журнал действий
                </button>
                <button
                  className="btn primary"
                  onClick={() => s.edit({ doctor: group[0].id, day: 1, start: 1050 })}
                >
                  <Plus size={17} />
                  Новая запись
                </button>
              </>
            )}
            {s.page === 'doctor' && (
              <button className="btn push" onClick={() => go('patients')}>
                <Users size={16} />
                Выбрать пациента
              </button>
            )}
          </div>
          {Current ? (
            <Current />
          ) : s.page === 'home' ? (
            <Home />
          ) : s.page === 'plans' ? (
            <PlanPage />
          ) : s.page === 'visits' ? (
            <Visits />
          ) : s.page === 'finance' ? (
            <Finance />
          ) : s.page === 'settings' ? (
            <Settings />
          ) : s.page === 'communications' ? (
            <Communications />
          ) : s.page === 'chart' || s.page === 'labs' || s.page === 'docs' ? (
            <Chart key={s.page + '-' + s.patient} section={s.page === 'chart' ? undefined : s.page} />
          ) : s.page === 'desk' ? (
            <Inbox />
          ) : s.page === 'schedule' ? (
            <Schedule
              day={s.day}
              setDay={(day) => s.set({ day })}
              doctors={group}
              patients={patients}
              visits={s.visits}
              open={s.edit}
              focusId={s.focusId}
            />
          ) : s.page === 'patients' ? (
            <Directory />
          ) : (
            <Doctor
              key={s.patient + '-' + (s.tour?.step ?? '')}
              patient={patients[s.patient]}
              doctor={visit ? doctors[visit.doctor] : group[0]}
              visits={s.visits.filter((v) => v.patient === s.patient)}
              onPatient={() => s.openPatient(s.patient)}
              onSave={(fields) => {
                s.set({ drafts: { ...s.drafts, [s.patient]: fields } })
                s.notify('Черновик сохранён')
              }}
            />
          )}
        </main>
        {s.tour && <Tour />}
      </div>
      {s.modal && (
        <Overlay key={s.modal}>
          <ModalContent />
        </Overlay>
      )}
      {s.toast && (
        <div className="toast row" role="status">
          <CircleCheck size={18} />
          {s.toast}
        </div>
      )}
    </div>
  )
}
