import { isMatch, parse } from 'date-fns'
import { useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  Clock3,
  ContactRound,
  CreditCard,
  FileHeart,
  FilePenLine,
  Files,
  FlaskConical,
  HeartPulse,
  History,
  ListChecks,
  MessagesSquare,
  Pencil,
  Phone,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '../Identity'
import { Note } from '../Doctor'
import { canAI } from '../agents'
import { balance, coverage, points, useBusiness } from '../business/store'
import { dayLabel, doctors, money, patients, time, type Visit } from '../model'
import { go } from '../routes'
import { useApp, channels } from '../store'
import { Dialog, printClinical } from './Form'
import { planStatus, useClinic, type Profile, type RecordNote, type Lab } from './store'
import './chart.css'

const tabs: [string, LucideIcon][] = [
  ['Лента событий', History],
  ['Общая информация', UserRound],
  ['Контакты', ContactRound],
  ['История посещений', CalendarCheck],
  ['Медицинские документы', Files],
  ['Диагнозы', HeartPulse],
  ['Анализы и исследования', FlaskConical],
  ['Аллергии', TriangleAlert],
  ['Назначения', ClipboardList],
  ['План лечения', ListChecks],
  ['Договоры и согласия', FilePenLine],
  ['ДМС', ShieldCheck],
  ['Оплаты', CreditCard],
  ['Программа лояльности', Star],
  ['Коммуникации', MessagesSquare],
]
interface Detail {
  title: string
  content: ReactNode
}
interface Entry {
  id: string
  day: number
  title: string
  info: string
  icon: LucideIcon
  tag?: string
  action?: () => void
}

export default function Chart({ section }: { section?: 'labs' | 'docs' }) {
  const app = useApp()
  return (
    <Card key={app.patient + '-' + section} initial={section === 'labs' ? 6 : section === 'docs' ? 4 : 0} />
  )
}

function Card({ initial }: { initial: number }) {
  const app = useApp(),
    clinic = useClinic(),
    biz = useBusiness()
  const patient = patients[app.patient],
    id = patient.id,
    profile = clinic.profiles[id] || {}
  const [tab, choose] = useState(initial)
  const [detail, view] = useState<Detail>()
  const [issue, setIssue] = useState('')
  const [editor, setEditor] = useState(false)
  const [lab, editLab] = useState<Lab>()
  const [contact, patch] = useState({ ...patient })
  const [data, modify] = useState<Profile>(profile)
  const [filter, search] = useState('')
  const visits = app.visits.filter((v) => v.patient === id).sort((a, b) => a.day - b.day || a.start - b.start)
  const active = visits.filter((v) => !['Завершён', 'Отменён', 'Не явился'].includes(v.status))
  const selected =
    active.find((v) => v.id === app.focusId) || active.find((v) => v.status === 'На приёме') || active[0]
  const records = clinic.records.filter((r) => r.patient === id && r.signed).sort((a, b) => b.day - a.day)
  const labs = clinic.labs.filter((r) => r.patient === id).sort((a, b) => b.day - a.day)
  const plans = clinic.plans.filter((p) => p.patient === id)
  const invoices = biz.invoices.filter((i) => i.patient === id)
  const insurance = coverage(id)
  const letters = biz.letters.filter((i) => i.patient === id)
  const thread = app.threads.find((t) => t.id === id)
  const allergyDocs = records.filter((r) => r.fields.Аллергии)
  const discrepancy = new Set(allergyDocs.map((r) => r.fields.Аллергии)).size > 1
  const chartNumber = 10482 + id
  const firstDay = visits[0]?.day
  function page(i: number) {
    choose(i)
    search('')
  }
  function edit() {
    setIssue('')
    patch({ ...patient })
    modify(profile)
    setEditor(true)
  }
  function writeProfile(values: Profile) {
    useClinic.setState({ profiles: { ...clinic.profiles, [id]: values } })
  }
  function protocol(v?: Visit) {
    app.set({ focusId: v?.id, branch: v ? doctors[v.doctor].branch : app.branch })
    go('doctor')
  }
  function recordDetail(r: RecordNote) {
    view({
      title: 'Протокол приёма · ' + dayLabel(r.day),
      content: (
        <>
          <p>
            {doctors[r.doctor].name} · {doctors[r.doctor].specialty}
          </p>
          <small>Демо-подпись · {r.id}</small>
          <Note note={r} />
        </>
      ),
    })
  }
  function visitDetail(v: Visit) {
    const d = doctors[v.doctor],
      r = records.find((r) => r.visitId === v.id)
    view({
      title: 'Приём · ' + dayLabel(v.day) + ', ' + time(v.start),
      content: (
        <>
          <h3>
            {d.specialty} · {d.name}
          </h3>
          <p>
            {d.branch} · кабинет {d.room} · {v.duration} мин
          </p>
          <p>{v.status}</p>
          {r ? <Note note={r} /> : <p className="muted note">Подписанного протокола нет.</p>}
          {active.includes(v) && (
            <div className="row note">
              <button
                className="btn"
                onClick={() => {
                  view(undefined)
                  app.edit(v, v)
                }}
              >
                Карточка записи
              </button>
              <button className="btn primary" onClick={() => protocol(v)}>
                К протоколу
              </button>
            </div>
          )}
        </>
      ),
    })
  }
  function labDetail(l: Lab) {
    view({
      title: l.name,
      content: (
        <>
          <p>{dayLabel(l.day)}</p>
          <p className="cl-info">{l.result || 'Ожидает результата'}</p>
          <button
            className="btn note"
            onClick={() => {
              view(undefined)
              editLab({ ...l })
            }}
          >
            {l.result ? 'Уточнить результат' : 'Внести результат'}
          </button>
        </>
      ),
    })
  }
  const visitRows: Entry[] = visits.map((v) => ({
    id: 'v' + v.id,
    day: v.day,
    icon: CalendarCheck,
    title: doctors[v.doctor].specialty + ' · ' + doctors[v.doctor].name,
    info: time(v.start) + ' · ' + doctors[v.doctor].branch + ' · ' + v.duration + ' мин',
    tag: v.status,
    action: () => visitDetail(v),
  }))
  const docs: Entry[] = records.map((r) => ({
    id: r.id,
    day: r.day,
    icon: Files,
    title: 'Протокол · ' + doctors[r.doctor].specialty,
    info: doctors[r.doctor].name,
    tag: 'Подписан',
    action: () => recordDetail(r),
  }))
  const labRows: Entry[] = labs.map((l) => ({
    id: l.id,
    day: l.day,
    icon: FlaskConical,
    title: l.name,
    info: l.result || 'Ожидает результата',
    action: () => labDetail(l),
  }))
  const planRows: Entry[] = plans.map((p) => ({
    id: 'p' + p.id,
    day: records.find((r) => r.id === p.source)?.day ?? 0,
    icon: ListChecks,
    title: p.service,
    info: 'Срок до ' + dayLabel(p.day) + ' · ' + doctors[p.doctor].name,
    tag: planStatus(p, app.visits),
    action: () => go('plans'),
  }))
  const paymentRows: Entry[] = invoices.map((i) => ({
    id: i.id,
    day: i.day,
    icon: CreditCard,
    title: i.service,
    info: 'Счёт ' + i.id + ' · ' + i.status,
    tag: money(i.amount),
    action: () =>
      view({
        title: 'Счёт ' + i.id,
        content: (
          <>
            <p>
              {i.service} · {dayLabel(i.day)}
            </p>
            <h3>
              {money(i.amount)} · {i.status}
            </h3>
            <p>{i.method}</p>
          </>
        ),
      }),
  }))
  const messageRows: Entry[] = thread
    ? [
        {
          id: 'm' + id,
          day: thread.day,
          icon: MessagesSquare,
          title: 'Обращение · ' + channels[id],
          info: thread.messages[0]?.text,
          action: () =>
            view({
              title: 'Диалог · ' + channels[id],
              content: thread.messages.map((m, i) => (
                <div className="cl-note" key={i}>
                  <div>
                    <small>
                      {m.stamp} ·{' '}
                      {m.role === 'patient'
                        ? 'Пациент'
                        : m.role === 'ai'
                          ? 'ИИ-регистратор'
                          : 'Администратор'}
                    </small>
                    <p>{m.text}</p>
                  </div>
                </div>
              )),
            }),
        },
      ]
    : []
  const reminders: Entry[] = app.reminders
    .filter((r) => r.patient === id)
    .map((r) => ({
      id: 'rem-' + r.visitId,
      day: r.day,
      icon: Clock3,
      title: 'Напоминание · ' + r.channel,
      info: 'Запланировано на ' + time(r.start) + ' · имитация',
    }))
  const selectFields = (names: string[]) =>
    records.flatMap((r) =>
      names
        .filter((key) => r.fields[key])
        .map((key) => ({
          id: r.id + key,
          day: r.day,
          icon: FileHeart,
          title: key,
          info: r.fields[key],
          action: () => recordDetail(r),
        })),
    )
  const timeline = [
    ...visitRows,
    ...docs,
    ...labRows,
    ...planRows,
    ...paymentRows,
    ...messageRows,
    ...reminders,
  ].sort((a, b) => b.day - a.day)
  const categories: Record<number, Entry[]> = {
    0: timeline,
    3: visitRows.reverse(),
    4: docs,
    5: selectFields(['Диагноз']),
    6: labRows,
    7: selectFields(['Аллергии']),
    8: selectFields(['Назначения', 'План обследования', 'Повторный приём']),
    9: planRows,
    12: paymentRows,
    14: [...messageRows, ...reminders],
  }
  const list = categories[tab]?.filter((row) =>
    (row.title + ' ' + row.info + ' ' + (row.tag || '')).toLowerCase().includes(filter.toLowerCase()),
  )
  const details: Record<number, [string, string][]> = {
    1: [
      ['Номер карты', String(chartNumber)],
      ['Пациент', patient.name],
      ['Дата рождения', patient.birth],
      ['Комментарий', profile.comment || 'Нет данных'],
    ],
    2: [
      ['Телефон', patient.phone],
      ['Электронная почта', profile.email || 'Нет данных'],
      ['Адрес', profile.address || 'Нет данных'],
    ],
    10: [
      [
        'Договор на услуги',
        firstDay !== undefined ? 'АЛТ-' + chartNumber + ' · ' + dayLabel(firstDay) : 'Нет данных',
      ],
      [
        'Согласие на обработку данных',
        profile.consent === false
          ? 'Отозвано'
          : profile.consent || firstDay !== undefined
            ? 'Получено · демо'
            : 'Не оформлено',
      ],
    ],
    11: insurance
      ? [
          ['Страховая компания', insurance.company],
          ['Договор', insurance.contract],
          ['Полис', insurance.policy],
          ['Лимит', money(insurance.limit)],
          ...letters.map(
            (l) =>
              ['Гарантийное письмо ' + l.number, l.service + ' · ' + money(l.amount)] as [string, string],
          ),
        ]
      : [['Полис', 'Нет данных']],
    13: [
      ['Кешбэк', (biz.programs[id] ?? 3) + ' %'],
      ['Баллы', String(points(id, biz.invoices))],
      ['Депозит', money(balance(id, biz.movements))],
    ],
  }
  const last = records[0]
  const result = labs.find((l) => l.result)
  const summary = canAI(1, 'Карта пациента') && canAI(1, 'Протоколы')
  return (
    <div className="ch-grid">
      {detail && (
        <Dialog title={detail.title} close={() => view(undefined)}>
          <div className="cl-print">
            <h3>
              {patient.name} · № {chartNumber}
            </h3>
            <div className="note">{detail.content}</div>
          </div>
          <div className="row end">
            <button className="btn" onClick={printClinical}>
              <Printer size={15} />
              Печать
            </button>
          </div>
        </Dialog>
      )}
      {editor && (
        <Dialog title="Редактировать карту" close={() => setEditor(false)}>
          <form
            className="ch-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (
                !isMatch(contact.birth, 'dd.MM.yyyy') ||
                parse(contact.birth, 'dd.MM.yyyy', new Date()) > new Date()
              ) {
                setIssue('Проверьте дату рождения. Укажите существующую дату не позже сегодняшнего дня.')
                return
              }
              if (contact.phone.replace(/[^0-9]/g, '').length < 7) {
                setIssue('Проверьте номер телефона. Укажите не менее семи цифр.')
                return
              }
              app.updatePatient({ ...contact, name: contact.name.trim(), phone: contact.phone.trim() })
              writeProfile(data)
              setEditor(false)
              app.notify('Карта обновлена')
            }}
          >
            <label>
              Имя и фамилия
              <input
                required
                pattern=".*\S.*"
                className="cl-input"
                value={contact.name}
                onChange={(e) => patch({ ...contact, name: e.target.value })}
              />
            </label>
            <label>
              Дата рождения
              <input
                required
                pattern="[0-9]{2}[.][0-9]{2}[.][0-9]{4}"
                className="cl-input"
                value={contact.birth}
                onChange={(e) => patch({ ...contact, birth: e.target.value })}
              />
            </label>
            <label>
              Телефон
              <input
                required
                className="cl-input"
                value={contact.phone}
                onChange={(e) => patch({ ...contact, phone: e.target.value })}
              />
            </label>
            <label>
              Электронная почта
              <input
                type="email"
                className="cl-input"
                value={data.email || ''}
                onChange={(e) => modify({ ...data, email: e.target.value })}
              />
            </label>
            <label>
              Адрес
              <input
                className="cl-input"
                value={data.address || ''}
                onChange={(e) => modify({ ...data, address: e.target.value })}
              />
            </label>
            <label>
              Аллергии
              <input
                className="cl-input"
                value={data.allergy || ''}
                onChange={(e) => modify({ ...data, allergy: e.target.value })}
              />
            </label>
            <label className="ch-wide">
              Комментарий
              <textarea
                className="cl-input"
                value={data.comment || ''}
                onChange={(e) => modify({ ...data, comment: e.target.value })}
              />
            </label>
            {issue && (
              <p role="alert" className="cl-warn ch-wide">
                {issue}
              </p>
            )}
            <div className="row end ch-wide">
              <button className="btn primary" type="submit">
                Сохранить изменения
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {lab && (
        <Dialog title="Исследование" close={() => editLab(undefined)}>
          <form
            className="ch-form"
            onSubmit={(e) => {
              e.preventDefault()
              useClinic.setState({ labs: [lab, ...clinic.labs.filter((l) => l.id !== lab.id)] })
              editLab(undefined)
              app.notify('Исследование сохранено')
            }}
          >
            <label className="ch-wide">
              Название
              <input
                required
                className="cl-input"
                value={lab.name}
                onChange={(e) => editLab({ ...lab, name: e.target.value })}
              />
            </label>
            <label className="ch-wide">
              Результат
              <textarea
                placeholder="Оставьте пустым, если результат ещё не получен"
                className="cl-input"
                value={lab.result}
                onChange={(e) => editLab({ ...lab, result: e.target.value })}
              />
            </label>
            <button className="btn primary">Сохранить исследование</button>
          </form>
        </Dialog>
      )}
      <aside className="panel cl-panel">
        <div className="ch-person">
          <div className="row">
            <Avatar id={id} size={44} />
            <div>
              <h3>{patient.name}</h3>
              <small>
                № {chartNumber} · {patient.birth}
              </small>
            </div>
          </div>
          <div className="row muted">
            <Phone size={14} />
            {patient.phone}
          </div>
          <button className="btn" onClick={edit}>
            <Pencil size={14} />
            Редактировать карту
          </button>
        </div>
        <div className="ch-nav cl-scroll">
          {tabs.map(([name, Icon], i) => (
            <button key={i} className={tab === i ? 'current' : ''} onClick={() => page(i)}>
              <Icon size={16} />
              {name}
              {categories[i]?.length > 0 && <small className="push">{categories[i].length}</small>}
            </button>
          ))}
        </div>
      </aside>
      <div className="cl-panel ch-body">
        <section className="panel ch-summary" data-tour="summary">
          <header className="row">
            <h3 className="row">
              <Sparkles size={17} />
              ИИ-сводка пациента
            </h3>
            <span>Демо</span>
            <button className="btn push" onClick={() => go('patients')}>
              Сменить пациента
            </button>
            <button className="btn primary" onClick={() => protocol(selected)}>
              <Stethoscope size={15} />К протоколу
            </button>
          </header>
          {summary ? (
            <div className="ch-facts">
              <div>
                <small>Последний протокол</small>
                {last ? (
                  <>
                    <p>{last.fields.Жалобы || last.fields.Диагноз || 'Жалобы и диагноз не указаны'}</p>
                    <button onClick={() => recordDetail(last)}>
                      {doctors[last.doctor].specialty} · {dayLabel(last.day)}
                      <ArrowUpRight size={13} />
                    </button>
                  </>
                ) : (
                  'Нет данных'
                )}
              </div>
              <div>
                <small>Исследования</small>
                {result ? (
                  <>
                    <p>{result.result}</p>
                    <button onClick={() => labDetail(result)}>
                      {result.name} · {dayLabel(result.day)}
                      <ArrowUpRight size={13} />
                    </button>
                  </>
                ) : (
                  'Нет результатов'
                )}
              </div>
              <div>
                <small>Аллергии</small>
                {allergyDocs.length ? (
                  <>
                    <p>
                      {discrepancy
                        ? 'В документах разные сведения. Требуется уточнение.'
                        : allergyDocs[0].fields.Аллергии}
                    </p>
                    {allergyDocs.slice(0, 2).map((r) => (
                      <button key={r.id} onClick={() => recordDetail(r)}>
                        Протокол · {dayLabel(r.day)}
                        <ArrowUpRight size={13} />
                      </button>
                    ))}
                  </>
                ) : profile.allergy ? (
                  <button onClick={() => page(7)}>
                    Сведения в карте
                    <ArrowUpRight size={13} />
                  </button>
                ) : (
                  'Нет данных'
                )}
              </div>
            </div>
          ) : (
            <p className="muted">Помощник или доступ к карте выключен в ИИ-центре.</p>
          )}
        </section>
        <section className="panel cl-panel">
          <div className="cl-top row">
            <h2>{tabs[tab][0]}</h2>
            {list && (
              <input
                className="cl-filter push"
                aria-label="Поиск по разделу"
                placeholder="Поиск по разделу"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            )}
            {tab === 6 && (
              <button
                className="btn"
                onClick={() =>
                  editLab({ id: crypto.randomUUID(), day: 0, patient: id, name: '', result: '' })
                }
              >
                <Plus size={15} />
                Исследование
              </button>
            )}
            {tab === 9 && (
              <button className="btn" onClick={() => go('plans')}>
                Управлять планом
              </button>
            )}
            {tab === 10 && (
              <button
                className="btn push"
                onClick={() =>
                  writeProfile({ ...profile, consent: !(profile.consent ?? firstDay !== undefined) })
                }
              >
                {(profile.consent ?? firstDay !== undefined) ? 'Отозвать согласие' : 'Оформить согласие'}
              </button>
            )}
          </div>
          <div key={tab} className="cl-scroll ch-list">
            {tab === 7 && (
              <div className="cl-info">Уточнение в карте · {profile.allergy || 'Нет данных'}</div>
            )}
            {details[tab]?.map(([k, v]) => (
              <div key={k} className="ch-pair">
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
            {list?.map((row) => {
              const Icon = row.icon
              const content = (
                <>
                  <span className="ch-time">{dayLabel(row.day)}</span>
                  <span className="ch-icon">
                    <Icon size={17} />
                  </span>
                  <span className="ch-detail">
                    <b>{row.title}</b>
                    <small>{row.info}</small>
                  </span>
                  {row.tag && <span className="ch-tag">{row.tag}</span>}
                  {row.action && <ChevronRight size={15} />}
                </>
              )
              return row.action ? (
                <button key={row.id} className="ch-entry" onClick={row.action}>
                  {content}
                </button>
              ) : (
                <div key={row.id} className="ch-entry">
                  {content}
                </div>
              )
            })}
            {list && !list.length && (
              <div className="cl-empty">{filter ? 'Совпадений нет' : 'Нет данных в этом разделе'}</div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
