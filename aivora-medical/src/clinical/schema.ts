export const fieldTypes = [
  'Текстовое поле',
  'Многострочный текст',
  'Числовое значение',
  'Выпадающий список',
  'Множественный выбор',
  'Чекбокс',
  'Дата',
  'Таблица',
  'Вычисляемое поле',
  'Справочник',
  'Условная группа полей',
  'Поле с ИИ-заполнением',
] as const
export type Field = {
  id: string
  label: string
  hint?: string
  kind: (typeof fieldTypes)[number]
  required?: boolean
  options?: string
  condition?: string
  equals?: string
  left?: string
  right?: string
  operator?: string
  child?: string
  source?: string
}
export type Template = { id: string; name: string; fields: Field[] }
export type Fields = Record<string, string>
export const prompts = [
  ['Жалобы', 'Что беспокоит пациента?'],
  ['Анамнез заболевания', 'Начало, динамика и характер симптомов'],
  ['Анамнез жизни', 'Перенесённые заболевания, аллергии, образ жизни'],
  ['Объективный осмотр', 'Общее состояние и данные осмотра'],
  ['Результаты исследований', 'Данные лабораторных и инструментальных исследований'],
  ['Диагноз', 'Заполняет врач'],
  ['Назначения', 'Подтверждённые назначения попадут в план лечения'],
  ['План обследования', 'Исследования и консультации'],
  ['План лечения', 'Этапы лечения и сроки'],
  ['Рекомендации', 'Памятка для пациента'],
  ['Повторный приём', 'Дата или срок следующей консультации'],
]
const exams: Record<string, string> = {
  Терапевт: 'Общее состояние, осмотр по системам',
  Невролог: 'Общее состояние и неврологический статус',
  Кардиолог: 'Пульс, давление, данные аускультации',
  Гастроэнтеролог: 'Данные осмотра и пальпации живота',
  Педиатр: 'Рост, масса тела, данные осмотра ребёнка',
  Офтальмолог: 'Острота зрения, результаты осмотра обоих глаз',
  Стоматолог: 'Состояние полости рта, зубная формула',
}
export const builtins = Object.keys(exams).map(templateFor)
export function templateFor(name: string): Template {
  return {
    id: name,
    name,
    fields: prompts.map(([label, hint], i) => ({
      id: String(i),
      label,
      hint: i === 3 ? exams[name] || hint : hint,
      kind: fieldTypes[[0, 1, 2, 10].includes(i) ? 11 : 1],
      source: label,
    })),
  }
}
export const optionsOf = (f: Field) =>
  (f.options || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
export const field = (kind: Field['kind'], label: string = kind): Field => ({
  id: crypto.randomUUID(),
  kind,
  label,
  options: 'Да, Нет',
  child: 'Комментарий, Уточнение',
  source: prompts[0][0],
  operator: '+',
})
export function evaluate(fields: Field[], values: Fields) {
  const result: Fields = {}
  const visible: Field[] = []
  for (const f of fields) {
    const condition = fields.find((x) => x.id === f.condition)
    if (
      f.condition &&
      (!condition || !result[condition.label]?.trim() || (f.equals && result[condition.label] !== f.equals))
    )
      continue
    visible.push(f)
    let value = values[f.label] || ''
    if (f.kind === fieldTypes[8]) {
      const operand = (id?: string) => result[fields.find((x) => x.id === id)?.label || '']
      const a = operand(f.left),
        b = operand(f.right)
      const n =
        f.operator === '−' ? +a - +b : f.operator === '×' ? +a * +b : f.operator === '÷' ? +a / +b : +a + +b
      value = a && b && Number.isFinite(n) ? String(+n.toFixed(3)) : ''
    }
    if (value.trim()) result[f.label] = value
  }
  return {
    visible,
    result,
    missing: visible.filter((f) => f.required && !result[f.label]).map((f) => f.label),
  }
}
