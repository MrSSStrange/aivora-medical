import { useState } from 'react'
import {
  Bot,
  CalendarCheck2,
  ChartColumn,
  ClipboardCheck,
  Headphones,
  LibraryBig,
  ListChecks,
  MessageCircleHeart,
  Save,
  Stethoscope,
} from 'lucide-react'
import { useAgents, names, models, sources, type Agent } from './agents'
import { dayLabel, money } from './model'
import { useApp } from './store'
import './agent-center.css'

const agentIcons = [
  Headphones,
  Stethoscope,
  ClipboardCheck,
  CalendarCheck2,
  MessageCircleHeart,
  ChartColumn,
  LibraryBig,
  ListChecks,
]
const modeNames = { auto: 'Автоматически', review: 'Подтверждает сотрудник', manual: 'Только вручную' }
const labels = { ok: 'Выполнено', handoff: 'Передано сотруднику', error: 'Ошибка' }
function Detail({ id }: { id: number }) {
  const { agents, tasks, update } = useAgents()
  const [tab, view] = useState(0),
    [outcome, filter] = useState('')
  const a = agents[id]
  const [draft, setDraft] = useState(a)
  const patch = (obj: Partial<Agent>) => setDraft({ ...draft, ...obj })
  const list = tasks.filter((t) => t.agent === id)
  const errors = list.filter((t) => t.outcome === 'error').length
  const hand = list.filter((t) => t.outcome === 'handoff').length
  const stats = [
    ['Задачи', list.length],
    ['Среднее время', Math.round(list.reduce((n, t) => n + t.ms, 0) / (list.length || 1)) + ' мс'],
    ['Стоимость', money(Math.round(list.reduce((n, t) => n + t.cost, 0) * 100) / 100)],
    [
      'Подтверждено',
      Math.round(
        (100 * list.filter((t) => t.approvedBy && t.approvedBy !== 'По регламенту').length) /
          (list.length || 1),
      ) + '%',
    ],
    ['Передано человеку', hand],
    ['Ошибки', errors],
  ]
  const visible = list.filter((t) => !outcome || t.outcome === outcome)
  return (
    <div className="agentDetails">
      <div className="row agentHeading">
        <h2>{names[id]}</h2>
        <span className="stateChip">Демо</span>
        <button
          role="switch"
          aria-label="Агент включён"
          aria-checked={a.enabled}
          onClick={() => update(id, { enabled: !a.enabled })}
          className="toggle push"
        >
          <i />
        </button>
        {a.enabled ? 'Включён' : 'Отключён'}
      </div>
      <div className="agentStats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <div className="row agentTabs">
        {['Журнал действий', 'Настройки агента'].map((l, i) => (
          <button className={'btn' + (tab === i ? ' primary' : '')} key={i} onClick={() => view(i)}>
            {l}
          </button>
        ))}
        {!tab && (
          <select
            className="cl-filter push"
            aria-label="Результат действия"
            value={outcome}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Все результаты</option>
            {Object.entries(labels).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        )}
      </div>
      {tab === 0 ? (
        <div className="listScroll">
          <table className="cl-table">
            <thead>
              <tr>
                <th>Дата и действие</th>
                <th>Основание</th>
                <th>Результат</th>
                <th>Затраты</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((t, i) => (
                <tr key={i}>
                  <td>
                    <b>{t.action}</b>
                    <small>{dayLabel(t.day)}</small>
                  </td>
                  <td>{t.basis}</td>
                  <td>
                    {labels[t.outcome]}
                    <small>{t.approvedBy ? 'Подтверждение · ' + t.approvedBy : 'Без подтверждения'}</small>
                  </td>
                  <td>
                    {t.ms} мс<small>{money(t.cost)}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <div className="cl-empty">Зафиксированных действий нет</div>}
        </div>
      ) : (
        <div className="listScroll agentForm">
          <div className="row">
            <label>
              Полномочия
              <select
                className="cl-input"
                value={draft.mode}
                onChange={(e) => patch({ mode: e.target.value as Agent['mode'] })}
              >
                {Object.entries(modeNames).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Модель симуляции
              <select
                className="cl-input"
                value={draft.model}
                onChange={(e) => patch({ model: e.target.value })}
              >
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
          <h3>Источники данных</h3>
          <div className="checks">
            {sources.map((source) => (
              <label key={source}>
                <input
                  type="checkbox"
                  checked={draft.sources.includes(source)}
                  onChange={(e) =>
                    patch({
                      sources: e.target.checked
                        ? [...draft.sources, source]
                        : draft.sources.filter((x) => x !== source),
                    })
                  }
                />
                {source}
              </label>
            ))}
          </div>
          <label>
            Инструкции для агента
            <textarea
              className="cl-input"
              rows={3}
              value={draft.instruction}
              onChange={(e) => patch({ instruction: e.target.value })}
            />
          </label>
          <p className="muted">
            Настройки действуют в локальной симуляции. Текст инструкций хранится как регламент. Модель меняет
            расчёт времени и стоимости. Клинические решения всегда подтверждает врач.
          </p>
          <button
            className="btn primary"
            onClick={() => {
              update(id, { ...draft, enabled: a.enabled })
              useApp.getState().notify('Настройки агента сохранены')
            }}
          >
            <Save size={16} />
            Сохранить настройки
          </button>
        </div>
      )}
    </div>
  )
}
export default function AgentCenter() {
  const { agents } = useAgents()
  const [id, select] = useState(0)
  return (
    <div className="panel agentsPage">
      <div className="agentNav">
        <h3 className="row">
          <Bot size={18} />
          Агенты · {agents.length}
        </h3>
        {agents.map((a, i) => {
          const Icon = agentIcons[i]
          return (
            <button key={i} className={'row' + (i === id ? ' chosen' : '')} onClick={() => select(i)}>
              <Icon size={17} />
              <span>
                {names[i]}
                <small>{a.enabled ? modeNames[a.mode] : 'Отключён'}</small>
              </span>
              <i className="dot push" style={{ background: a.enabled ? undefined : 'var(--muted)' }} />
            </button>
          )
        })}
        <small>Затраты и время демонстрационные. Доля подтверждений учитывает ручную проверку.</small>
      </div>
      <Detail id={id} key={id} />
    </div>
  )
}
