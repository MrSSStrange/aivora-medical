import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const sources = [
  'Расписание',
  'Прайс-лист',
  'Карта пациента',
  'Протоколы',
  'Диалоги',
  'Счета',
  'Планы лечения',
  'База знаний',
  'Журнал ИИ',
]
export const names = [
  'ИИ-регистратор',
  'Помощник врача',
  'Контроль качества документации',
  'Контроль записи пациентов',
  'Обратная связь',
  'Финансовая аналитика',
  'База знаний',
  'Контроль плана лечения',
]
export const instructions = [
  'Подбирать время по пожеланиям пациента. Клинические вопросы передавать сотруднику.',
  'Предлагать только сведения из реплик. Окончательный текст проверяет врач.',
  'Указывать на расхождения и незаполненные поля.',
  'Проверять доступность врача и интервал записи.',
  'Создавать задачу сотруднику при оценке ниже четырёх.',
  'Отделять рассчитанные значения от предположений.',
  'Искать только в справочниках клиники.',
  'Проверять сроки выполнения подтверждённых назначений.',
]
export type Agent = {
  enabled: boolean
  mode: 'auto' | 'review' | 'manual'
  sources: string[]
  instruction: string
  model: string
}
export type Task = {
  agent: number
  action: string
  basis: string
  approvedBy?: string
  outcome: 'ok' | 'error' | 'handoff'
  ms: number
  cost: number
  savedMinutes: number
  day: number
}
const defaults = [[0, 1, 4], [2, 3], [2, 3], [0], [4], [5, 0, 8], [7, 1], [6, 0]]
const sampleActions = [
  'Подбор времени',
  'Черновик по разговору',
  'Контроль заполнения',
  'Проверка пересечений',
  'Разбор оценки визита',
  'Сравнение выручки',
  'Поиск по прайсу',
  'Проверка срока',
]
export const models = ['Локальная · стандарт', 'Локальная · быстрая', 'Локальная · точная']
const seed = () => ({
  agents: names.map((_, i): Agent => ({
    enabled: true,
    mode: [1, 2, 7].includes(i) ? 'review' : 'auto',
    sources: defaults[i].map((n) => sources[n]),
    instruction: instructions[i],
    model: models[0],
  })),
  tasks: Array.from({ length: 400 }, (_, i): Task => {
    const agent = (i * 17 + Math.floor(i / 8)) % 8
    return {
      agent,
      action: sampleActions[agent],
      basis: 'Учебный пример № ' + (i + 1) + ' · ' + defaults[agent].map((n) => sources[n]).join(', '),
      day: -Math.floor(i / 10),
      ms: 350 + ((i * 47) % 2100),
      cost: (24 + ((i * 7) % 160)) / 100,
      savedMinutes: i % 11 === 1 || i % 19 === 2 ? 0 : 1 + (i % 4),
      approvedBy: i % 11 === 1 || i % 19 === 2 ? undefined : i % 3 === 0 ? 'Сотрудник' : 'По регламенту',
      outcome: i % 11 === 1 ? 'handoff' : i % 19 === 2 ? 'error' : 'ok',
    }
  }),
})
export const useAgents = create<{
  agents: Agent[]
  tasks: Task[]
  update: (id: number, patch: Partial<Agent>) => void
  reset: () => void
}>()(
  persist(
    (set) => ({
      ...seed(),
      update: (id, patch) =>
        set((s) => ({ agents: s.agents.map((a, i) => (i === id ? { ...a, ...patch } : a)) })),
      reset: () => set(seed()),
    }),
    { name: 'aivora:agents' },
  ),
)
export function agentMode(id: number) {
  const a = useAgents.getState().agents[id]
  return a.enabled ? a.mode : 'manual'
}
export function canAI(id: number, source?: string) {
  const a = useAgents.getState().agents[id]
  return a.enabled && a.mode !== 'manual' && (source ? a.sources.includes(source) : a.sources.length > 0)
}
export function addTask(
  agent: number,
  action: string,
  basis: string,
  approvedBy?: string,
  outcome: Task['outcome'] = 'ok',
) {
  const { agents, tasks } = useAgents.getState()
  const a = agents[agent],
    scale = [1, 0.6, 1.65][models.indexOf(a.model)] || 1
  const ms = Math.round((320 + action.length * 13) * scale)
  const task: Task = {
    agent,
    action,
    basis,
    approvedBy: approvedBy || (outcome === 'ok' && a.mode === 'auto' ? 'По регламенту' : undefined),
    outcome,
    ms,
    cost: Math.round(ms * 0.084) / 100,
    savedMinutes: outcome === 'ok' ? [3, 8, 2, 1, 1, 5, 1, 2][agent] : 0,
    day: 0,
  }
  useAgents.setState({ tasks: [task, ...tasks].slice(0, 1000) })
}
