import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Avatar } from '../Identity'
import { patients } from '../model'
import './business.css'

export function Tabs({
  labels,
  active,
  change,
}: {
  labels: string[]
  active: string
  change: (label: string) => void
}) {
  return (
    <div className="biz-tabs">
      {labels.map((label) => (
        <button key={label} aria-pressed={label === active} onClick={() => change(label)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function SearchBox({
  value,
  onChange,
  hint = 'Пациент, врач или услуга',
}: {
  value: string
  onChange: (q: string) => void
  hint?: string
}) {
  return (
    <label className="searchbox biz-search">
      <Search size={16} />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={hint}
        placeholder={hint}
      />
    </label>
  )
}

export function Person({ id }: { id: number }) {
  return (
    <span className="row biz-person">
      <Avatar id={id} size={30} />
      {patients[id].name}
    </span>
  )
}

export function Table<T>({
  columns,
  rows,
  render,
  empty,
  pageSize = 12,
}: {
  columns: string[]
  rows: T[]
  render: (row: T, index: number) => ReactNode
  empty: string
  pageSize?: number
}) {
  const [offset, setOffset] = useState(0)
  const first = Math.max(0, Math.min(offset, (Math.ceil(rows.length / pageSize) - 1) * pageSize))
  const last = Math.min(rows.length, first + pageSize)
  return (
    <>
      <div className="biz-table">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.slice(first, last).map((row, i) => render(row, first + i))
            ) : (
              <tr>
                <td className="biz-empty" colSpan={columns.length}>
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > pageSize && (
        <div className="row biz-pages">
          <span>
            {first + 1}–{last} из {rows.length}
          </span>
          <button
            className="icon-btn"
            aria-label="Предыдущая страница"
            disabled={!first}
            onClick={() => setOffset(first - pageSize)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="icon-btn"
            aria-label="Следующая страница"
            disabled={last === rows.length}
            onClick={() => setOffset(first + pageSize)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </>
  )
}

export function Stats({ cells }: { cells: [string, ReactNode, ReactNode?][] }) {
  return (
    <div className="biz-stats">
      {cells.map(([label, amount, hint]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{amount}</b>
          {hint && <small>{hint}</small>}
        </div>
      ))}
    </div>
  )
}

export const contains = (text: string, query: string) =>
  text.toLowerCase().replaceAll('ё', 'е').includes(query.trim().toLowerCase().replaceAll('ё', 'е'))
