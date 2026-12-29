import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { services } from '../model'
import { fieldTypes, optionsOf, type Field } from './schema'
import './clinical.css'

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="cl-modal"
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="row dialogTitle">
          <h2>{title}</h2>
          <button className="icon-btn push" aria-label="Закрыть" onClick={close}>
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Control({
  f,
  value = '',
  change,
  id,
  focus,
}: {
  f: Field
  value?: string
  change: (v: string) => void
  id: string
  focus?: () => void
}) {
  const type = fieldTypes.indexOf(f.kind)
  const options = optionsOf(f)
  const props = {
    value,
    id,
    'aria-label': f.label,
    required: f.required,
    onFocus: focus,
    placeholder: f.hint || 'Введите значение',
    className: 'cl-input',
  }
  if (type === 1 || type === 11)
    return <textarea {...props} rows={2} onChange={(e) => change(e.target.value)} />
  if (type === 3 || type === 9)
    return (
      <select {...props} onChange={(e) => change(e.target.value)}>
        <option value="">Не выбрано</option>
        {(type === 9 ? services.map((s) => s.name) : options).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    )
  if (type === 4 || type === 5)
    return (
      <div className="cl-check">
        {(type === 5 ? ['Да'] : options).map((v, i) => {
          const selected = value ? value.split(', ') : []
          return (
            <label key={v}>
              <input
                id={i ? undefined : id}
                type="checkbox"
                checked={selected.includes(v)}
                onFocus={focus}
                onChange={(e) =>
                  change((e.target.checked ? [...selected, v] : selected.filter((s) => s !== v)).join(', '))
                }
              />
              {v}
            </label>
          )
        })}
      </div>
    )
  if (type === 7) return <GridInput id={id} value={value} focus={focus} change={change} />
  if (type === 10) {
    const labels = (f.child || 'Комментарий')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const rows = labels.map(
      (label) =>
        value
          .split('\n')
          .find((v) => v.startsWith(label + ' — '))
          ?.slice(label.length + 3) || '',
    )
    return (
      <div className="cl-group">
        {labels.map((label, i) => (
          <input
            key={i}
            id={i ? undefined : id}
            className="cl-input"
            aria-label={label}
            placeholder={label}
            value={rows[i]}
            onFocus={focus}
            onChange={(e) => {
              rows[i] = e.target.value
              change(
                rows
                  .map((text, j) => (text ? labels[j] + ' — ' + text : ''))
                  .filter(Boolean)
                  .join('\n'),
              )
            }}
          />
        ))}
      </div>
    )
  }
  return (
    <input
      {...props}
      type={type === 6 ? 'date' : type === 2 ? 'number' : 'text'}
      readOnly={type === 8}
      placeholder={type === 8 ? 'Заполните исходные поля' : props.placeholder}
      onChange={(e) => change(e.target.value)}
    />
  )
}
function GridInput({
  id,
  value,
  change,
  focus,
}: {
  id: string
  value: string
  change: (v: string) => void
  focus?: () => void
}) {
  const [extra, setExtra] = useState(0)
  const grid = value ? value.split('\n').map((v) => v.split(' · ')) : [['', '']]
  for (let i = 0; i < extra; i++) grid.push(['', ''])
  return (
    <div className="cl-group">
      {grid.map((row, j) => (
        <div className="row" key={j}>
          {[0, 1].map((i) => (
            <input
              id={j || i ? undefined : id}
              className="cl-input"
              aria-label={(i ? 'Значение ' : 'Показатель ') + (j + 1)}
              key={i}
              placeholder={i ? 'Значение' : 'Показатель'}
              value={row[i] || ''}
              onFocus={focus}
              onChange={(e) => {
                row[i] = e.target.value
                setExtra(0)
                change(grid.some((r) => r.some(Boolean)) ? grid.map((r) => r.join(' · ')).join('\n') : '')
              }}
            />
          ))}
          <button
            className="icon-btn"
            title="Убрать строку"
            onClick={() => {
              grid.splice(j, 1)
              setExtra(0)
              change(grid.map((r) => r.join(' · ')).join('\n'))
            }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      <button className="btn" onClick={() => setExtra(extra + 1)}>
        <Plus size={14} />
        Строка
      </button>
    </div>
  )
}

// Render the selected document in normal print flow, outside the fixed-height app and dialog.
export function printClinical() {
  const section = document.querySelector('dialog[open] .cl-print')
  if (!section) return
  const page = section.cloneNode(true) as HTMLElement
  page.className = 'cl-output'
  document.body.appendChild(page)
  window.addEventListener('afterprint', () => page.remove(), { once: true })
  window.print()
}
