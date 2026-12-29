import { useState, type DragEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  Database,
  Download,
  Eye,
  Files,
  GripVertical,
  Hash,
  Layers,
  ListChecks,
  Plus,
  Save,
  Sigma,
  Sparkles,
  Table,
  Text,
  Trash2,
  Type,
} from 'lucide-react'
import { addTask, canAI } from '../agents'
import { go } from '../routes'
import { useApp } from '../store'
import { Control, Dialog } from './Form'
import {
  builtins,
  field,
  fieldTypes,
  optionsOf,
  templateFor,
  evaluate,
  type Field,
  type Template,
  type Fields,
} from './schema'
import { suggestions } from './protocol'
import { useClinic } from './store'
import './builder.css'

const icons = [
  Type,
  Text,
  Hash,
  ChevronDown,
  ListChecks,
  CheckSquare,
  Calendar,
  Table,
  Sigma,
  Database,
  Layers,
  Sparkles,
]
const example =
  'Создай шаблон первичного приёма невролога с разделами жалоб, анамнеза, неврологического статуса и планом лечения'
const rules: [RegExp, number][] = [
  [/жалоб/i, 0],
  [/анамнез/i, 1],
  [/анамнез.{0,3} жизни/i, 2],
  [/статус|осмотр/i, 3],
  [/результат/i, 4],
  [/диагноз/i, 5],
  [/назначен/i, 6],
  [/план.{0,3} обслед/i, 7],
  [/план.{0,3} лечен/i, 8],
  [/рекомендац/i, 9],
  [/повторн/i, 10],
]
function generate(text: string) {
  const name = builtins.find((t) => text.toLowerCase().includes(t.name.toLowerCase()))?.name || 'Терапевт'
  const source = templateFor(name)
  const ids = rules.filter(([re]) => re.test(text)).map(([, i]) => i)
  const fields = (ids.length ? ids.map((i) => source.fields[i]) : source.fields).map((f) => ({
    ...f,
    id: crypto.randomUUID(),
    label: f.id === '3' && /неврологическ.{1,4} статус/i.test(text) ? 'Неврологический статус' : f.label,
  }))
  return {
    id: crypto.randomUUID(),
    name: (/повторн/i.test(text) ? 'Повторный' : 'Первичный') + ' приём · ' + name.toLowerCase(),
    fields,
  }
}
function validity(fields: Field[], name: string) {
  if (!name.trim() || !fields.length) return 'Задайте название и добавьте хотя бы одно поле.'
  const present = new Set<string>()
  const labels = new Set<string>()
  for (const f of fields) {
    const label = f.label.trim().toLowerCase()
    if (!label || labels.has(label) || Object.hasOwn(Object.prototype, f.label.trim()))
      return 'Названия полей должны быть непустыми и уникальными.'
    if (f.condition && !present.has(f.condition))
      return 'Условие «' + f.label + '» должно ссылаться на одно из полей выше.'
    if (f.kind === fieldTypes[10] && (!f.condition || !f.child?.trim()))
      return 'Укажите условие и состав группы «' + f.label + '».'
    if (f.kind === fieldTypes[8] && (!present.has(f.left || '') || !present.has(f.right || '')))
      return 'Для расчёта «' + f.label + '» выберите два числовых поля выше.'
    if (
      (f.kind === fieldTypes[3] || f.kind === fieldTypes[4]) &&
      (!optionsOf(f).length || new Set(optionsOf(f)).size !== optionsOf(f).length)
    )
      return 'Задайте разные варианты выбора для «' + f.label + '».'
    if (f.kind === fieldTypes[11] && /диагноз|назначени|результат|осмотр|препарат|статус/i.test(f.label))
      return 'Раздел «' + f.label + '» заполняется врачом. Выберите текстовое поле.'
    present.add(f.id)
    labels.add(label)
  }
}
function exportJson(template: Template) {
  const link = document.createElement('a')
  link.download = 'aivora-' + template.name + '.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export default function Builder() {
  const { notify } = useApp()
  const { templates } = useClinic()
  const [template, set] = useState<Template>(() => templates[0] || generate(example))
  const [selected, select] = useState(template.fields[0]?.id)
  const [modal, open] = useState<'generate' | 'preview' | null>(null)
  const [text, write] = useState(example)
  const [hover, mark] = useState<number>()
  const [preview, input] = useState<Fields>({})
  const [saved, done] = useState(false)
  const { fields } = template
  const i = fields.findIndex((f) => f.id === selected)
  const current = fields[i]
  const before = fields.slice(0, i)
  const error = validity(fields, template.name)
  const { visible, result, missing } = evaluate(fields, preview)
  function apply(t: Template) {
    set(t)
    select(t.fields[0]?.id)
    done(false)
  }
  function update(patch: Partial<Template>) {
    set({ ...template, ...patch })
    done(false)
  }
  function change(patch: Partial<Field>) {
    update({ fields: fields.map((f) => (f.id === selected ? { ...f, ...patch } : f)) })
  }
  function insert(f: Field, index = fields.length) {
    const next = fields.slice()
    const base = f.label
    let n = 1
    while (fields.some((x) => x.label === f.label)) f.label = base + ' ' + ++n
    next.splice(index, 0, f)
    update({ fields: next })
    select(f.id)
  }
  function swap(from: number, to: number) {
    const next = fields.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    update({ fields: next })
    select(fields[from].id)
  }
  function drop(e: DragEvent, index: number) {
    e.preventDefault()
    e.stopPropagation()
    mark(undefined)
    const target = e.dataTransfer.getData('text/plain')
    if (target.startsWith('kind:')) {
      const kind = fieldTypes[+target.slice(5)]
      if (kind) insert(field(kind), index)
    } else {
      const from = fields.findIndex((f) => f.id === target)
      if (from >= 0) swap(from, Math.min(index, fields.length - 1))
    }
  }
  function save() {
    if (error) {
      notify(error)
      return
    }
    const templateData = {
      ...template,
      name: template.name.trim(),
      fields: fields.map((f) => ({ ...f, label: f.label.trim() })),
    }
    useClinic.setState({ templates: [templateData, ...templates.filter((t) => t.id !== template.id)] })
    set(templateData)
    done(true)
    notify('Шаблон доступен в смарт-протоколах')
  }
  return (
    <section className="cl-panel panel cb">
      {modal === 'generate' && (
        <Dialog title="Создать протокол с помощью ИИ" close={() => open(null)}>
          <p className="muted">
            Укажите специальность и разделы. Локальный сценарий подбирает поля из семи базовых шаблонов.
          </p>
          <textarea
            className="cl-input note"
            rows={4}
            aria-label="Описание шаблона"
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <div className="row end">
            <button className="btn" onClick={() => write(example)}>
              Пример запроса
            </button>
            <button
              className="btn primary"
              disabled={!text.trim()}
              onClick={() => {
                const next = generate(text)
                apply(next)
                open(null)
                addTask(
                  1,
                  'Сформирован шаблон · ' + next.fields.length + ' полей',
                  'Запрос пользователя и стандартные разделы протокола',
                )
              }}
            >
              <Sparkles size={16} />
              Создать структуру
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'preview' && (
        <Dialog title={'Предпросмотр · ' + template.name} close={() => open(null)}>
          <div className="cb-preview">
            {visible.map((f, i) => (
              <div key={f.id}>
                <label htmlFor={'preview-' + i}>
                  {f.label}
                  {f.required ? ' *' : ''}
                </label>
                <Control
                  id={'preview-' + i}
                  f={f}
                  value={f.kind === fieldTypes[8] ? result[f.label] : preview[f.label]}
                  change={(value) => input({ ...preview, [f.label]: value })}
                />
                {f.kind === fieldTypes[11] && (
                  <small>ИИ · предложение из раздела «{f.source}» после расшифровки</small>
                )}
              </div>
            ))}
          </div>
          <p className="cl-info">
            {missing.length ? 'Обязательные поля · ' + missing.join(', ') : 'Все обязательные поля заполнены'}
          </p>
        </Dialog>
      )}
      <div className="row cl-top">
        <select
          className="cl-filter"
          value={templates.some((t) => t.id === template.id) ? template.id : ''}
          aria-label="Выбрать шаблон"
          onChange={(e) => {
            const item = [...templates, ...builtins].find((t) => t.id === e.target.value)
            if (item)
              apply(
                builtins.includes(item)
                  ? { ...item, id: crypto.randomUUID(), name: item.name + ' · копия' }
                  : item,
              )
          }}
        >
          <option value="" disabled>
            Мои шаблоны
          </option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <optgroup label="Копировать базовый">
            {builtins.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </optgroup>
        </select>
        <button
          className="btn"
          onClick={() => apply({ id: crypto.randomUUID(), name: 'Новый шаблон', fields: [] })}
        >
          <Plus size={15} />
          Новый
        </button>
        {canAI(1, 'Протоколы') && (
          <button
            className="btn cl-purple"
            aria-label="Создать протокол с помощью ИИ"
            onClick={() => open('generate')}
          >
            <Sparkles size={15} />
            Создать с ИИ
          </button>
        )}
        <button
          className="btn push"
          disabled={!!error}
          onClick={() => {
            open('preview')
            input({})
          }}
        >
          <Eye size={16} />
          Предпросмотр
        </button>
        <button className="btn" disabled={!!error} onClick={() => exportJson(template)}>
          <Download size={15} />
          JSON
        </button>
        <button className="btn primary" onClick={save}>
          {saved ? <Check size={16} /> : <Save size={16} />}Сохранить
        </button>
      </div>
      <div className="cb-grid">
        <aside className="cb-palette cl-scroll">
          <h3>Элементы</h3>
          <small>Нажмите или перетащите на форму</small>
          {fieldTypes.map((kind, n) => {
            const Icon = icons[n]
            return (
              <button
                key={kind}
                className="row"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', 'kind:' + n)}
                onClick={() => insert(field(kind))}
              >
                <Icon size={16} />
                {kind}
              </button>
            )
          })}
        </aside>
        <div
          className="cb-stage cl-scroll"
          onDragOver={(e) => {
            e.preventDefault()
            mark(fields.length)
          }}
          onDrop={(e) => drop(e, fields.length)}
        >
          <input
            aria-label="Название шаблона"
            className="cb-title"
            value={template.name}
            onChange={(e) => update({ name: e.target.value })}
          />
          <div className="row muted">
            {fields.length} полей · обязательно {fields.filter((f) => f.required).length}
          </div>
          {error && <p className="cl-warn">{error}</p>}
          {fields.map((f, n) => {
            const Icon = icons[fieldTypes.indexOf(f.kind)]
            return (
              <div
                key={f.id}
                draggable
                className={
                  'row cb-field' + (current === f ? ' cb-selected' : '') + (hover === n ? ' cb-hover' : '')
                }
                onDragStart={(e) => e.dataTransfer.setData('text/plain', f.id)}
                onDragEnd={() => mark(undefined)}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  mark(n)
                }}
                onDrop={(e) => drop(e, n)}
              >
                <GripVertical size={16} />
                <button className="cb-main" onClick={() => select(f.id)}>
                  <b>
                    {f.label || 'Без названия'}
                    {f.required ? ' *' : ''}
                  </b>
                  <small>
                    <Icon size={13} />
                    {f.kind}
                    {f.condition ? ' · Условие' : ''}
                  </small>
                </button>
                <button title="Выше" className="icon-btn" disabled={!n} onClick={() => swap(n, n - 1)}>
                  <ArrowUp size={15} />
                </button>
                <button
                  title="Ниже"
                  className="icon-btn"
                  disabled={n === fields.length - 1}
                  onClick={() => swap(n, n + 1)}
                >
                  <ArrowDown size={15} />
                </button>
              </div>
            )
          })}
          <button
            className={'row cb-drop' + (hover === fields.length ? ' cb-hover' : '')}
            onClick={() => insert(field(fieldTypes[0]))}
          >
            <Plus size={15} />
            Добавить поле
          </button>
        </div>
        <aside className="cb-props cl-scroll">
          <h3>Свойства поля</h3>
          {!current ? (
            <div className="cl-empty">
              <Files size={24} />
              Выберите элемент слева
            </div>
          ) : (
            <>
              <label>
                Название
                <input
                  className="cl-input"
                  value={current.label}
                  onChange={(e) => change({ label: e.target.value })}
                />
              </label>
              <label>
                Тип поля
                <select
                  className="cl-input"
                  value={current.kind}
                  onChange={(e) =>
                    change({
                      kind: e.target.value as Field['kind'],
                      source: suggestions.find((s) => s.key === current.source)?.key || 'Жалобы',
                    })
                  }
                >
                  {fieldTypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="row">
                <input
                  type="checkbox"
                  checked={!!current.required}
                  onChange={(e) => change({ required: e.target.checked })}
                />
                Обязательное
              </label>
              {[0, 1, 2, 11].includes(fieldTypes.indexOf(current.kind)) && (
                <label>
                  Подсказка
                  <input
                    className="cl-input"
                    value={current.hint || ''}
                    onChange={(e) => change({ hint: e.target.value })}
                  />
                </label>
              )}
              {(current.kind === fieldTypes[3] || current.kind === fieldTypes[4]) && (
                <label>
                  Варианты через запятую
                  <input
                    className="cl-input"
                    value={current.options || ''}
                    onChange={(e) => change({ options: e.target.value })}
                  />
                </label>
              )}
              {current.kind === fieldTypes[8] && (
                <>
                  {(['left', 'right'] as const).map((key, j) => (
                    <label key={key}>
                      Число {j + 1}
                      <select
                        className="cl-input"
                        value={current[key] || ''}
                        onChange={(e) => change({ [key]: e.target.value })}
                      >
                        <option value="">Выберите числовое поле</option>
                        {before
                          .filter((f) => f.kind === fieldTypes[2])
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                  <label>
                    Операция
                    <select
                      className="cl-input"
                      value={current.operator || '+'}
                      onChange={(e) => change({ operator: e.target.value })}
                    >
                      {['+', '−', '×', '÷'].map((op) => (
                        <option key={op}>{op}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {current.kind === fieldTypes[10] && (
                <label>
                  Поля группы через запятую
                  <input
                    className="cl-input"
                    value={current.child || ''}
                    onChange={(e) => change({ child: e.target.value })}
                  />
                </label>
              )}
              {current.kind === fieldTypes[11] && (
                <label>
                  Источник из расшифровки
                  <select
                    className="cl-input"
                    value={current.source || 'Жалобы'}
                    onChange={(e) => change({ source: e.target.value })}
                  >
                    {suggestions.map((s) => (
                      <option key={s.key}>{s.key}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Показывать, если
                <select
                  className="cl-input"
                  value={current.condition || ''}
                  onChange={(e) => change({ condition: e.target.value, equals: '' })}
                >
                  <option value="">Всегда</option>
                  {before.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              {current.condition && (
                <label>
                  Равно
                  <input
                    className="cl-input"
                    placeholder="Любое непустое значение"
                    value={current.equals || ''}
                    onChange={(e) => change({ equals: e.target.value })}
                  />
                </label>
              )}
              <div className="row note">
                <button
                  className="btn"
                  onClick={() => insert({ ...current, id: crypto.randomUUID() }, i + 1)}
                >
                  <Copy size={15} />
                  Копировать
                </button>
                <button
                  className="icon-btn"
                  title="Удалить из шаблона"
                  onClick={() => {
                    update({ fields: fields.filter((f) => f.id !== current.id) })
                    select(fields[i + 1]?.id || fields[i - 1]?.id)
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </>
          )}
          {saved && (
            <button className="btn note" onClick={() => go('doctor')}>
              К смарт-протоколам
            </button>
          )}
        </aside>
      </div>
    </section>
  )
}
