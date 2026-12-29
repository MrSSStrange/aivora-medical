import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  ListFilter,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  SendHorizontal,
  Sparkles,
  Stethoscope,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { dayLabel, patients, time } from './model'
import { addTask, agentMode } from './agents'
import { modeFor, permitted, processMessage } from './reception/assistant'
import { ReceptionActions, ThreadSummary } from './reception/ReceptionActions'
import { channels, now, useApp, type Message } from './store'
import { Avatar } from './Identity'
import './inbox.css'

const modes = ['ИИ ведёт диалог', 'С подтверждением', 'Сотрудник']
const filters = ['Все', 'У ИИ', 'У сотрудника']
const channelSet = [...new Set(channels)]
function Channel({ id }: { id: number }) {
  const c = channels[id]
  return (
    <i className={'channel ch' + channelSet.indexOf(c)} title={c}>
      {c === 'Telegram' ? (
        <Send size={10} fill="white" />
      ) : c === 'Телефон' ? (
        <Phone size={10} fill="white" />
      ) : c === 'WhatsApp' ? (
        <Phone size={10} />
      ) : (
        <MessageCircle size={11} fill={c === 'MAX' ? 'none' : 'white'} />
      )}
    </i>
  )
}

export default function Inbox() {
  const s = useApp()
  const [filter, setFilter] = useState(0),
    [search, setSearch] = useState(''),
    [channel, setChannel] = useState(''),
    [expanded, expand] = useState(false)
  const [text, setText] = useState(''),
    [asStaff, setStaff] = useState(false)
  const [pending, pendingFor] = useState<number[]>([])
  const chat = useRef<HTMLDivElement>(null)
  const t = s.threads[s.thread],
    p = patients[t.id],
    r = t.request,
    c = t.choice
  const waiting = pending.includes(t.id),
    mode = modeFor(t)
  const setMode = (value: number) => {
    s.changeThread(t.id, {
      mode: value,
      outcome: value === 2 ? 'Сотрудник' : undefined,
      steps: [...t.steps, value === 2 ? 'Диалог передан сотруднику' : modes[value]],
    })
    addTask(0, modes[value], 'Режим диалога · ' + p.name, 'Администратор', value === 2 ? 'handoff' : 'ok')
  }
  const active = s.threads.filter((x) => !filter || (filter === 2 ? modeFor(x) === 2 : modeFor(x) !== 2))
  const list = active.filter(
    (x) =>
      (!channel || channels[x.id] === channel) &&
      (patients[x.id].name + ' ' + patients[x.id].phone + ' ' + x.messages.at(-1)?.text)
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  useEffect(() => {
    setText('')
    setStaff(mode === 2)
  }, [t.id, mode])
  useEffect(() => {
    const box = chat.current
    if (box) box.scrollTop = box.scrollHeight
  }, [t.id, t.messages.length, c, waiting, t.suggestion, t.editId, t.cancelId, r, mode])
  function process(messages: Message[]) {
    pendingFor((ids) => [...ids, t.id])
    window.setTimeout(() => {
      processMessage(t.id, messages)
      pendingFor((ids) => ids.filter((id) => id !== t.id))
    }, 550)
  }
  function send() {
    if (!text.trim() || waiting) return
    const input = text.trim()
    const messages: Message[] = [
      ...t.messages,
      { role: asStaff ? 'staff' : 'patient', text: input, stamp: now() },
    ]
    s.changeThread(t.id, { messages, summary: undefined, day: 0, lost: false })
    setText('')
    if (!asStaff && mode !== 2) process(messages)
  }
  return (
    <section className="panel inbox">
      <div className="queue">
        <div className="queueTop">
          <div className="row">
            <h2>Обращения</h2>
            <span className="counter">{list.length}</span>
            <button
              aria-label="Фильтр по каналам"
              className={'icon-btn push' + (channel ? ' active' : '')}
              onClick={() => expand(!expanded)}
            >
              <ListFilter size={17} />
            </button>
          </div>
          <label className="searchbox">
            <Search size={15} />
            <input
              aria-label="Поиск обращений"
              placeholder="Поиск по обращениям"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {expanded && (
            <select
              className="channelFilter"
              aria-label="Канал"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option value="">Все каналы</option>
              {channelSet.map((ch) => (
                <option key={ch}>{ch}</option>
              ))}
            </select>
          )}
          <div className="segments">
            {filters.map((label, i) => (
              <button key={label} aria-pressed={i === filter} onClick={() => setFilter(i)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="threads">
          {list.map((x) => {
            const last = x.messages.at(-1)!
            return (
              <button
                key={x.id}
                className={'thread' + (x.id === t.id ? ' selected' : '')}
                onClick={() => s.set({ thread: x.id, patient: x.id })}
              >
                <span className="pic">
                  <Avatar id={x.id} />
                  <Channel id={x.id} />
                </span>
                <span className="threadBody">
                  <span className="row">
                    <b>{patients[x.id].name}</b>
                    <time className="push">{last.stamp}</time>
                  </span>
                  <span className="preview">{last.text}</span>
                  {modeFor(x) === 2 ? (
                    <span className="human">
                      <UsersRound size={12} />
                      {x.outcome === 'Медсотрудник' ? x.outcome : 'Сотрудник'}
                    </span>
                  ) : (
                    <span className="byAI">
                      <Sparkles size={12} />
                      {x.suggestion
                        ? 'Нужна проверка'
                        : x.outcome || (x.booked ? 'Записан' : 'ИИ-регистратор')}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
          {!list.length && <p className="muted note">Обращений не найдено</p>}
        </div>
      </div>
      <div className="conversation">
        <div className="chatHeader row">
          <div>
            <h3>{p.name}</h3>
            <div className="row channelName">
              <Channel id={p.id} />
              {channels[p.id]}
              {channels[p.id] === 'Телефон' ? ' · Расшифровка' : ''}
            </div>
          </div>
          <label className={'mode row push' + (mode === 2 ? ' humanMode' : '')}>
            <span className="dot" />
            {modes[mode]}
            <ChevronDown size={14} />
            <select
              aria-label="Режим диалога"
              className="cover-select"
              disabled={waiting || !permitted()}
              value={mode}
              onChange={(e) => setMode(+e.target.value)}
            >
              {modes.map((m, i) => (
                <option disabled={i === 0 && agentMode(0) === 'review'} value={i} key={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="chat" ref={chat} key={p.id} aria-live="polite">
          <div className="today">
            {t.day === 0 ? 'Сегодня, ' : ''}
            {dayLabel(t.day)}
          </div>
          {t.messages.map((m, i) => (
            <div className={'bubble ' + m.role} key={i}>
              {m.role !== 'patient' && (
                <div className="sender row">
                  {m.role === 'ai' ? (
                    <>
                      <Sparkles size={14} />
                      ИИ-регистратор
                    </>
                  ) : (
                    'Сотрудник'
                  )}
                </div>
              )}
              {m.text}
              <span className="stamp">
                {m.stamp}
                {m.role !== 'patient' && <CheckCheck size={14} />}
              </span>
            </div>
          ))}
          {!s.tour &&
            !waiting &&
            mode !== 2 &&
            !t.suggestion &&
            !r &&
            !t.cancelId &&
            !t.pendingAction &&
            t.messages.at(-1)?.role === 'patient' && (
              <button className="btn rc-start" onClick={() => process(t.messages)}>
                <Sparkles size={14} />
                Обработать обращение
              </button>
            )}
          {waiting ? <div className="typing">Идёт обработка…</div> : <ReceptionActions key={t.id} />}
        </div>
        <div className="composer">
          <div className="composeBox">
            <label className="row author">
              <UserRound size={14} />
              {asStaff ? 'От лица сотрудника' : 'От лица пациента'}
              <ChevronDown size={13} />
              <select
                className="cover-select"
                aria-label="Автор сообщения"
                value={Number(asStaff)}
                onChange={(e) => setStaff(!!+e.target.value)}
              >
                <option value="0">Пациент</option>
                <option value="1">Сотрудник</option>
              </select>
            </label>
            <div className="row">
              <input
                aria-label="Сообщение"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Напишите сообщение…"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') send()
                }}
              />
              <button
                className="send"
                disabled={waiting || !text.trim()}
                onClick={send}
                aria-label="Отправить"
              >
                <SendHorizontal size={17} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <aside className="context">
        <div className="patientBlock">
          <button className="row profileLink" onClick={() => s.openPatient(p.id)}>
            <h3>Карточка пациента</h3>
            <ArrowUpRight className="push" size={17} />
          </button>
          <div className="row person">
            <Avatar id={p.id} size={48} />
            <div>
              <b>{p.name}</b>
              <small>Карта № {10482 + p.id}</small>
            </div>
          </div>
          <div className="fact row">
            <Phone size={15} />
            {p.phone}
          </div>
          <div className="fact row">
            <CalendarDays size={15} />
            {p.birth}
          </div>
          <button className="btn openCard" onClick={() => s.openPatient(p.id)}>
            Открыть карту
            <ChevronRight size={14} />
          </button>
        </div>
        {r && (
          <section className="request">
            <h3 className="row">
              <Sparkles size={16} />
              Разбор обращения
            </h3>
            <div className="requestData">
              <div>
                <Stethoscope size={15} />
                <span>Врач</span>
                <b>{r.specialty}</b>
              </div>
              <div>
                <CalendarDays size={15} />
                <span>Дата</span>
                <b>{dayLabel(r.day)}</b>
              </div>
              <div>
                <Clock3 size={15} />
                <span>Время</span>
                <b>
                  {r.after % 30 === 1 ? 'После ' + time(r.after - 1) : 'С ' + time(r.after)}
                  {r.before ? ' до ' + time(r.before) : ''}
                </b>
              </div>
              <div>
                <MapPin size={15} />
                <span>Филиал</span>
                <b>{r.branch}</b>
              </div>
            </div>
          </section>
        )}
        <section className="steps">
          <h3>Действия ИИ</h3>
          {t.steps.slice(-5).map((step, i) => (
            <div key={i}>
              <i>
                <Check size={11} />
              </i>
              {step}
            </div>
          ))}
          {t.steps.length > 5 && (
            <details className="rc-history">
              <summary>Предыдущие действия · {t.steps.length - 5}</summary>
              {t.steps.slice(0, -5).map((step, i) => (
                <p key={i}>{step}</p>
              ))}
            </details>
          )}
          {!t.steps.length && (
            <p className="muted">{mode === 2 ? 'Диалог передан сотруднику.' : 'Пока нет действий.'}</p>
          )}
        </section>
        <ThreadSummary />
        {!permitted() && <p className="muted note">Ручной режим по настройкам ИИ-центра.</p>}
        {mode !== 2 && (
          <button className="btn takeOver" disabled={waiting} onClick={() => setMode(2)}>
            <UsersRound size={15} />
            Взять диалог
          </button>
        )}
      </aside>
    </section>
  )
}
