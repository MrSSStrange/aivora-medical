import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { now, useApp } from './store'
import { patients } from './model'
import { addTask, canAI } from './agents'

export const types = [
  'Событие',
  'Условие',
  'Задержка',
  'Сообщение',
  'Ответ пациента',
  'Изменение статуса',
  'Создание задачи',
  'ИИ-обработка',
  'Вызов API',
  'Завершение сценария',
]
export type Block = { kind: number; label: string; when?: string }
export type Flow = { name: string; blocks: Block[] }
export type Run = {
  flow: number
  patient: number
  stamp: string
  answer: string
  log: string[]
  done: boolean
}
const block = (kind: number, label: string, when = 'Всегда'): Block => ({ kind, label, when })
const end = block(9, 'Завершить обработку')
export const answers = ['Нет ответа', 'Подтверждение', 'Перенос', 'Отмена', 'Низкая оценка', 'Высокая оценка']
export const example =
  'За сутки до приёма отправляй пациенту напоминание в MAX. Если он не ответил в течение трёх часов, отправь SMS. Если пациент хочет перенести запись, создай задачу администратору соответствующего филиала.'
export function fromText(text: string): Flow {
  const str = text.trim()
  const channel = str.match(/telegram|whatsapp|max|sms|смс|макс/i)?.[0] || 'MAX'
  const hours = str.match(/за (\d+) (?:час|ч)/i)?.[1] || 24
  const pause = str.match(/(?:через|течение) (\d+) (?:час|ч)/i)?.[1] || 3
  const action = /оцен|отзыв/i.test(str)
    ? 'Оцените ваш визит'
    : /напом/i.test(str)
      ? 'Напоминание о приёме'
      : str
  const blocks = [
    block(0, /после/i.test(str) ? 'После приёма' : 'За ' + hours + ' ч до визита'),
    block(3, channel + ' · ' + action),
  ]
  if (/если|ответ|через/i.test(str))
    blocks.push(block(2, 'Ждать ' + pause + ' ч'), block(4, 'Проверить ответ пациента'))
  if (/ответ|sms|смс/i.test(str))
    blocks.push(
      block(1, 'Пациент не ответил', 'Нет ответа'),
      block(3, 'SMS · повторное напоминание', 'Нет ответа'),
    )
  if (/перен|задач|администратор/i.test(str))
    blocks.push(
      block(1, 'Пациент просит о переносе', 'Перенос'),
      block(6, 'Администратору филиала · согласовать перенос', 'Перенос'),
    )
  if (/отмен/i.test(str)) blocks.push(block(5, 'Отменён', 'Отмена'))
  if (/оцен|отзыв/i.test(str))
    blocks.push(block(7, 'Определить оценку'), block(6, 'Связаться с пациентом', 'Низкая оценка'))
  return { name: 'Сценарий · ' + action.slice(0, 42), blocks: [...blocks, end] }
}
function defaults(): Flow[] {
  return [
    ['Уведомление о записи', 'Новая запись', block(3, 'MAX · визит запланирован')],
    ['Подтверждение за 24 часа', 'За сутки до визита', ...fromText(example).blocks.slice(1, -1)],
    ['Перенос записи', 'Пациент просит другое время', block(6, 'Администратору · согласовать перенос')],
    ['Отмена записи', 'Пациент отменил визит', block(5, 'Отменён'), block(3, 'MAX · запись отменена')],
    [
      'Оценка после визита',
      'Приём завершён',
      block(2, 'Подождать 1 час'),
      block(3, 'MAX · как прошёл визит?'),
      block(4, 'Сохранить ответ'),
      block(7, 'Проверить оценку'),
      block(6, 'Передать обращение в отдел качества', 'Низкая оценка'),
    ],
    ['Негативная обратная связь', 'Оценка ниже 4', block(6, 'Руководителю · связаться с пациентом')],
    ['Повторная консультация', 'Срок повторного визита', block(3, 'Telegram · подобрать время')],
    [
      'Освободилось время',
      'Отмена приёма',
      block(7, 'Сверить лист ожидания'),
      block(6, 'Предложить освободившееся окно'),
    ],
    [
      'Контроль назначений',
      'Истёк срок назначения',
      block(7, 'Проверить план лечения'),
      block(6, 'Связаться с пациентом'),
    ],
    ['Готовность анализа', 'Результат готов', block(3, 'MAX · результат доступен')],
    [
      'Согласование ДМС',
      'Оформлен запрос',
      block(8, 'Проверить статус гарантии'),
      block(6, 'Уведомить страховой отдел'),
    ],
    ['Подтверждение по телефону', 'Отсутствует ответ', block(6, 'Позвонить пациенту')],
    [
      'Контроль счёта',
      'Счёт выставлен',
      block(2, 'Подождать 2 ч'),
      block(1, 'Нет ответа', 'Нет ответа'),
      block(6, 'Проверить оплату', 'Нет ответа'),
    ],
    ['Пропущенный звонок', 'Нет ответа администратора', block(6, 'Перезвонить пациенту')],
    [
      'Визит подтверждён',
      'Пациент подтвердил',
      block(5, 'Подтверждён'),
      block(3, 'MAX · адрес клиники и кабинет'),
    ],
  ].map((row) => ({
    name: row[0] as string,
    blocks: [block(0, row[1] as string), ...(row.slice(2) as Block[]), end],
  }))
}
export const useFlows = create<{ flows: Flow[]; runs: Run[]; index: number; reset: () => void }>()(
  persist(
    (set) => ({
      flows: defaults(),
      runs: [],
      index: 1,
      reset: () => set({ flows: defaults(), runs: [], index: 1 }),
    }),
    { name: 'aivora:flows' },
  ),
)
export function explain(b: Block, answer: string) {
  const where = b.when && b.when !== 'Всегда' ? ' · Условие «' + b.when + '»' : ''
  if (where && b.when !== answer)
    return 'Пропуск · «' + answer + '» не соответствует условию «' + b.when + '»'
  const what = [
    'Наступило событие',
    'Условие выполнено',
    'Тестовое время сдвинуто',
    'Подготовлено, отправка отключена',
    'Получен тестовый ответ «' + answer + '»',
    'Тестовый статус',
    'Тестовая задача',
    'Локальная проверка',
    'Ответ макета API · 200',
    'Выполнено',
  ][b.kind]
  return what + ' · ' + b.label + where
}
export function runFeedback(patient: number) {
  const f = useFlows.getState()
  const answer = answers[5]
  const log = f.flows[4].blocks.map((b) => explain(b, answer))
  useFlows.setState({
    index: 4,
    runs: [{ patient, flow: 4, answer, done: true, log, stamp: now() }, ...f.runs],
  })
  const s = useApp.getState()
  const t = s.threads[patient]
  if (t)
    s.changeThread(patient, {
      rating: 5,
      messages: [
        ...t.messages,
        { role: 'staff', text: 'Как прошёл визит? Оцените его от 1 до 5.', stamp: now() },
        { role: 'patient', text: '5. Спасибо, всё понравилось!', stamp: now() },
      ],
    })
  if (canAI(4, 'Диалоги')) addTask(4, 'Оценка 5 из 5', patients[patient].name + ' · учебный ответ в MAX')
}
