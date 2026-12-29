import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Braces,
  Check,
  Clock,
  GitBranch,
  GripVertical,
  ListChecks,
  MessageCircle,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Zap,
} from 'lucide-react'
import { now, useApp } from './store'
import { patients } from './model'
import {
  useFlows,
  answers,
  example,
  explain,
  fromText,
  types,
  type Flow,
  type Block,
  type Run,
} from './flows'
import { addTask, canAI } from './agents'
import './automation.css'
const symbols = [
  Zap,
  GitBranch,
  Clock,
  MessageSquare,
  MessageCircle,
  RefreshCw,
  ListChecks,
  Sparkles,
  Braces,
  Square,
]
export default function Automation() {
  const { index, flows, runs } = useFlows()
  const s = useApp()
  const flow = flows[index]
  const [picked, select] = useState(0),
    [kind, setKind] = useState(1),
    [answer, choose] = useState(s.tour?.step === 11 ? answers[5] : answers[0])
  const [running, run] = useState<Run>(),
    [text, input] = useState(example),
    [prompt, generate] = useState(false)
  const [history, show] = useState(0)
  const rows = runs.filter((r) => r.flow === index)
  const current = running || rows[history],
    selected = flow.blocks[picked]
  const box = useRef<HTMLDivElement>(null)
  function save(changes: Partial<Flow>) {
    useFlows.setState({ flows: flows.map((f, i) => (i === index ? { ...f, ...changes } : f)) })
  }
  function edit(changes: Partial<Block>) {
    save({ blocks: flow.blocks.map((b, i) => (i === picked ? { ...b, ...changes } : b)) })
  }
  function change(index: number) {
    useFlows.setState({ index })
    select(0)
    show(0)
    generate(false)
  }
  function move(old: number, target: number) {
    if (old === target || target < 0 || target >= flow.blocks.length || running) return
    const list = [...flow.blocks],
      [item] = list.splice(old, 1)
    if (!item) return
    list.splice(target, 0, item)
    save({ blocks: list })
    select(target)
  }
  function create(newFlow: Flow) {
    useFlows.setState({ flows: [...flows, newFlow] })
    change(flows.length)
  }
  function test() {
    show(0)
    run({ flow: index, patient: s.patient, stamp: now(), log: [], answer, done: false })
  }
  useEffect(() => {
    if (!running) return
    const i = running.log.length
    select(i)
    const el = box.current?.children[i] as HTMLElement | undefined
    if (el)
      el.scrollIntoView({
        block: 'nearest',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    const timer = setTimeout(() => {
      const b = flow.blocks[i]
      const done = i === flow.blocks.length - 1 || b.kind === 9
      const log = explain(b, answer)
      const next = { ...running, log: [...running.log, log], done }
      if (b.kind === 7 && !log.startsWith('Пропуск') && canAI(4, 'Диалоги'))
        addTask(4, 'Тест сценария · ' + b.label, answer, 'Сотрудник')
      if (done) {
        useFlows.setState({ runs: [next, ...runs].slice(0, 120) })
        run(undefined)
        s.notify('Тест завершён. Журнал сохранён')
      } else run(next)
    }, 480)
    return () => clearTimeout(timer)
  }, [running])
  return (
    <section className="panel flowPage">
      <div className="flowTop row">
        <select
          className="cl-filter"
          value={index}
          aria-label="Сценарий"
          disabled={!!running}
          onChange={(e) => change(+e.target.value)}
        >
          {flows.map((f, i) => (
            <option value={i} key={i}>
              {f.name || 'Без названия'}
            </option>
          ))}
        </select>
        <button
          className="icon-btn"
          disabled={!!running}
          title="Новый сценарий"
          onClick={() =>
            create({
              name: 'Новый сценарий',
              blocks: [
                { kind: 0, label: 'Новая запись' },
                { kind: 9, label: 'Завершить обработку' },
              ],
            })
          }
        >
          <Plus size={18} />
        </button>
        <button
          className="btn aiLink"
          disabled={!!running || !canAI(6, 'База знаний')}
          onClick={() => generate(!prompt)}
        >
          <Sparkles size={16} />
          Создать с ИИ
        </button>
        <select
          className="cl-filter push"
          disabled={!!running}
          aria-label="Ответ пациента"
          value={answer}
          onChange={(e) => choose(e.target.value)}
        >
          {answers.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <button
          className="btn primary"
          disabled={!flow.blocks.length}
          onClick={running ? () => run(undefined) : test}
        >
          {running ? (
            <>
              <Square size={14} />
              Остановить
            </>
          ) : (
            <>
              <Play size={14} />
              Тестовый запуск
            </>
          )}
        </button>
      </div>
      {prompt && (
        <div className="flowPrompt row">
          <textarea
            className="cl-input"
            aria-label="Описание сценария"
            rows={3}
            value={text}
            onChange={(e) => input(e.target.value)}
          />
          <button
            className="btn primary"
            disabled={!text.trim() || !!running}
            onClick={() => {
              create(fromText(text))
              addTask(6, 'Создана схема автоматизации', text, 'Администратор')
            }}
          >
            Создать схему
          </button>
        </div>
      )}
      <div className="flowGrid">
        <div className="flowCanvas" ref={box}>
          {flow.blocks.map((b, i) => {
            const Icon = symbols[b.kind]
            const done = running && i < running.log.length
            return (
              <div key={i} className={'nodeBox' + (picked === i ? ' picked' : '') + (done ? ' passed' : '')}>
                {i > 0 && (
                  <div className="connector">
                    <ArrowDown size={16} />
                  </div>
                )}
                <button
                  draggable={!running}
                  className="flowNode"
                  disabled={!!running}
                  onClick={() => select(i)}
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    move(+e.dataTransfer.getData('text/plain'), i)
                  }}
                >
                  <span className={'nodeIcon n' + b.kind}>
                    <Icon size={18} />
                  </span>
                  <span>
                    <small>
                      {i + 1} · {types[b.kind]}
                      {b.when && b.when !== 'Всегда' ? ' · ' + b.when : ''}
                    </small>
                    <b>{b.label}</b>
                  </span>
                  {done ? <Check size={17} className="push" /> : <GripVertical size={17} className="push" />}
                </button>
              </div>
            )
          })}
        </div>
        <div className="flowSide">
          <fieldset disabled={!!running}>
            <div className="row">
              <h3>Свойства блока</h3>
              <button
                className="icon-btn push"
                title="Переместить выше"
                disabled={!picked}
                onClick={() => move(picked, picked - 1)}
              >
                <ArrowUp size={15} />
              </button>
              <button
                className="icon-btn"
                title="Переместить ниже"
                disabled={picked === flow.blocks.length - 1}
                onClick={() => move(picked, picked + 1)}
              >
                <ArrowDown size={15} />
              </button>
              <button
                className="icon-btn"
                title="Убрать блок"
                disabled={flow.blocks.length < 2}
                onClick={() => {
                  save({ blocks: flow.blocks.filter((_, i) => i !== picked) })
                  select(Math.max(0, picked - 1))
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <label>
              Название сценария
              <input
                className="cl-input"
                value={flow.name}
                onChange={(e) => save({ name: e.target.value })}
              />
            </label>
            <label>
              Тип блока
              <select
                className="cl-input"
                value={selected.kind}
                onChange={(e) => edit({ kind: +e.target.value })}
              >
                {types.map((t, i) => (
                  <option value={i} key={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Действие
              <textarea
                className="cl-input"
                rows={2}
                value={selected.label}
                onChange={(e) => edit({ label: e.target.value })}
              />
            </label>
            <label>
              Выполнять
              <select
                className="cl-input"
                value={selected.when || 'Всегда'}
                onChange={(e) => edit({ when: e.target.value })}
              >
                {['Всегда', ...answers].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <select
                className="cl-input"
                value={kind}
                aria-label="Новый блок"
                onChange={(e) => setKind(+e.target.value)}
              >
                {types.map((t, i) => (
                  <option key={t} value={i}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                className="btn"
                onClick={() => {
                  const blocks = [...flow.blocks],
                    pos = selected.kind === 9 ? picked : picked + 1
                  blocks.splice(pos, 0, { kind, label: types[kind] })
                  save({ blocks })
                  select(pos)
                }}
              >
                <Plus size={15} />
                Добавить
              </button>
            </div>
          </fieldset>
          <small>Автосохранение · локальный тест. API и отправка сообщений отключены.</small>
        </div>
        <div className="flow-log">
          <h3>Журнал выполнения</h3>
          {rows.length > 1 && (
            <select
              className="cl-input note"
              value={history}
              disabled={!!running}
              onChange={(e) => show(+e.target.value)}
            >
              {rows.map((r, i) => (
                <option key={i} value={i}>
                  № {rows.length - i} · {r.stamp} · {r.answer}
                </option>
              ))}
            </select>
          )}
          {current ? (
            <>
              <div className="runHeader">
                <b>{current.answer}</b>
                <small>
                  {patients[current.patient].name} · {current.stamp}
                </small>
              </div>
              {current.log.map((msg, i) => (
                <div className={'row runStep' + (msg.startsWith('Пропуск') ? ' skip' : '')} key={i}>
                  <span>{i + 1}</span>
                  <p>{msg}</p>
                </div>
              ))}
              {current.done && (
                <b className="runDone">
                  <Check size={15} />
                  Завершено
                </b>
              )}
            </>
          ) : (
            <p className="muted note">
              Выберите вариант ответа пациента и запустите тест. Для каждого шага здесь появится результат
              проверки.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
