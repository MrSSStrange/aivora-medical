import { useState } from 'react'
import { Download, FileCheck2, Plus, ShieldCheck } from 'lucide-react'
import { dayLabel, doctors, money, patients, services } from '../model'
import { useApp } from '../store'
import { contains, Person, SearchBox, Stats, Table, Tabs } from './Common'
import { coverage, insurers, sum, useBusiness, type Invoice } from './store'

const insured = patients.map((p) => p.id).filter((id) => !!coverage(id))
const tabs = ['Страховые компании', 'Договоры ДМС', 'Гарантийные письма', 'Акты и реестры']
function download(number: string, rows: Invoice[]) {
  const values = [
    ['Акт', 'Счёт', 'Страховщик', 'Полис', 'Пациент', 'Филиал', 'Услуга', 'Сумма, ₽'],
    ...rows.map((i) => [
      number,
      i.id,
      coverage(i.patient)!.company,
      coverage(i.patient)!.policy,
      patients[i.patient].name,
      doctors[i.doctor].branch,
      i.service,
      String(i.amount),
    ]),
  ]
  const csv = values
    .map((line) =>
      line.map((value) => '"' + value.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"').join(';'),
    )
    .join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'Альтера-реестр-' + number + '.csv'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function NewLetter({ ids, saved }: { ids: number[]; saved: () => void }) {
  const { addLetter } = useBusiness()
  const [patient, choose] = useState(ids[0])
  const [index, select] = useState(0)
  const [number, setNumber] = useState('')
  const [amount, setAmount] = useState(String(services[index].price))
  const [error, setError] = useState('')
  const policy = coverage(patient)!
  return (
    <form
      className="biz-receipt"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const issue = addLetter({
          patient,
          number: number.trim(),
          company: policy.company,
          amount: Number(amount),
          service: services[index].name,
        })
        setError(issue)
        if (!issue) {
          setNumber('')
          saved()
        }
      }}
    >
      <h3 className="row">
        <Plus size={16} />
        Новое письмо
      </h3>
      <label className="biz-field">
        Застрахованный
        <select value={patient} onChange={(e) => choose(Number(e.target.value))}>
          {ids.map((id) => (
            <option key={id} value={id}>
              {patients[id].name}
            </option>
          ))}
        </select>
      </label>
      <small>
        {policy.policy} · {policy.company}
        <br />
        Лимит · {money(policy.limit)}
      </small>
      <label className="biz-field">
        Номер письма
        <input
          placeholder="Например, ГП-8142"
          value={number}
          maxLength={32}
          required
          onChange={(e) => setNumber(e.target.value)}
        />
      </label>
      <label className="biz-field">
        Услуга
        <select
          value={index}
          onChange={(e) => {
            select(Number(e.target.value))
            setAmount(String(services[Number(e.target.value)].price))
          }}
        >
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="biz-field">
        Сумма покрытия, ₽
        <input
          type="number"
          value={amount}
          min="1"
          max={policy.limit}
          required
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="biz-error">
          {error}
        </p>
      )}
      <button className="btn primary">
        <ShieldCheck size={16} />
        Добавить письмо
      </button>
    </form>
  )
}

function Registry({ company, bills }: { company: string; bills: Invoice[] }) {
  const { acts, addAct } = useBusiness()
  const { notify } = useApp()
  const [checked, pick] = useState<string[]>([])
  const [detail, open] = useState('')
  const [error, setError] = useState('')
  const matches = acts.filter((a) => a.company === company)
  const assigned = new Set(matches.flatMap((a) => a.invoiceIds))
  const current = matches.find((a) => a.number === detail)
  const rows = current
    ? bills.filter((i) => current.invoiceIds.includes(i.id))
    : bills.filter((i) => !assigned.has(i.id))
  const total = sum(rows.filter((i) => checked.includes(i.id)))
  function draft() {
    open('')
    pick([])
    setError('')
  }
  return (
    <div className="biz-split">
      <section>
        <div className="biz-tools">
          <h3>{current ? 'Акт ' + current.number : 'Услуги для акта'}</h3>
          {current ? (
            <>
              <button className="btn" onClick={draft}>
                К услугам
              </button>
              <button className="btn primary push" onClick={() => download(current.number, rows)}>
                <Download size={15} />
                Реестр CSV
              </button>
            </>
          ) : (
            <>
              <span className="muted">
                {checked.length} · {money(total)}
              </span>
              <button
                className="btn primary push"
                onClick={() => {
                  const issue = addAct(company, checked)
                  if (issue) {
                    setError(issue)
                    return
                  }
                  setError('')
                  pick([])
                  open(useBusiness.getState().acts[0].number)
                  notify('Акт сформирован')
                }}
              >
                <FileCheck2 size={16} />
                Сформировать акт
              </button>
            </>
          )}
        </div>
        {error && (
          <p role="alert" className="biz-note biz-error">
            {error}
          </p>
        )}
        {!current && (
          <div className="biz-note row">
            <label className="row">
              <input
                type="checkbox"
                checked={!!rows.length && checked.length === rows.length}
                disabled={!rows.length}
                onChange={(e) => {
                  pick(e.target.checked ? rows.map((i) => i.id) : [])
                  setError('')
                }}
              />
              Выбрать все · {rows.length}
            </label>
            <span className="push">Уже учтено в актах · {assigned.size}</span>
          </div>
        )}
        <Table
          key={detail}
          rows={rows}
          columns={['Счёт', 'Пациент', 'Полис', 'Услуга', 'Сумма']}
          empty="Нет оплаченных по ДМС услуг вне реестра"
          render={(i) => (
            <tr key={i.id}>
              <td>
                <label className="row">
                  {!current && (
                    <input
                      type="checkbox"
                      checked={checked.includes(i.id)}
                      onChange={(e) => {
                        pick(e.target.checked ? [...checked, i.id] : checked.filter((id) => id !== i.id))
                        setError('')
                      }}
                    />
                  )}
                  {i.id}
                </label>
                <small>{dayLabel(i.day)}</small>
              </td>
              <td>{patients[i.patient].name}</td>
              <td>
                {coverage(i.patient)?.policy}
                <small>{i.letterNumber}</small>
              </td>
              <td>{i.service}</td>
              <td>
                <b>{money(i.amount)}</b>
              </td>
            </tr>
          )}
        />
      </section>
      <aside className="biz-receipt">
        <h3>Сформированные акты</h3>
        {!matches.length && (
          <p className="muted">
            Выберите оплаченные услуги слева, чтобы составить первый акт для этой компании.
          </p>
        )}
        {matches.map((a) => (
          <button
            key={a.number}
            className="listRow"
            onClick={() => {
              open(a.number)
              setError('')
            }}
          >
            <span>
              {a.number}
              <small>{a.stamp}</small>
            </span>
            <b className="push">{money(sum(bills.filter((i) => a.invoiceIds.includes(i.id))))}</b>
          </button>
        ))}
        <small>Повторное включение услуги и пустые акты исключены. Реестр сохраняется на устройстве.</small>
      </aside>
    </div>
  )
}

export default function Insurance() {
  const { invoices, letters, acts } = useBusiness()
  const { notify } = useApp()
  const [tab, change] = useState(tabs[0])
  const [company, select] = useState(insurers[0])
  const [patient, choose] = useState<number>()
  const [q, search] = useState('')
  const bills = invoices.filter((i) => i.method === 'ДМС' && i.status === 'Оплачен')
  const ids = insured.filter((id) => coverage(id)?.company === company)
  const group = bills.filter((i) => coverage(i.patient)?.company === company)
  const docs = letters.filter(
    (l) => l.company === company && contains([patients[l.patient].name, l.service, l.number].join(' '), q),
  )
  function go(label: string) {
    change(label)
    search('')
    choose(undefined)
  }
  return (
    <section className="biz panel">
      <Tabs active={tab} labels={tabs} change={go} />
      <Stats
        cells={[
          ['Страховщики сети', insurers.length],
          ['Действующие полисы', insured.length],
          ['Гарантийные письма', letters.length],
          ['Акты', acts.length],
        ]}
      />
      <div className="biz-tools">
        {tab !== tabs[0] && (
          <select
            aria-label="Страховщик"
            value={company}
            onChange={(e) => {
              select(e.target.value)
              search('')
            }}
          >
            {insurers.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        )}
        {tab !== tabs[3] && (
          <SearchBox
            value={q}
            onChange={search}
            hint={
              tab === tabs[0]
                ? 'Название компании'
                : tab === tabs[1]
                  ? 'Пациент или номер полиса'
                  : 'Пациент, услуга или письмо'
            }
          />
        )}
        <small>Все филиалы · {tab === tabs[0] ? 'Альтера' : coverage(ids[0])?.contract}</small>
      </div>
      {tab === tabs[0] && (
        <Table
          rows={insurers.filter((i) => contains(i, q))}
          columns={['Страховая компания', 'Договор', 'Полисы', 'Услуги по ДМС', 'Платежи', 'Реестры']}
          empty="Совпадений нет"
          render={(name) => {
            const policies = insured.filter((id) => coverage(id)?.company === name)
            const paid = bills.filter((i) => coverage(i.patient)?.company === name)
            return (
              <tr key={name}>
                <td>
                  <b>{name}</b>
                </td>
                <td>
                  <button
                    className="biz-text"
                    onClick={() => {
                      select(name)
                      go(tabs[1])
                    }}
                  >
                    {coverage(policies[0])?.contract}
                  </button>
                </td>
                <td>{policies.length}</td>
                <td>{paid.length}</td>
                <td>{money(sum(paid))}</td>
                <td>
                  <button
                    className="biz-text"
                    onClick={() => {
                      select(name)
                      go(tabs[3])
                    }}
                  >
                    Открыть акты
                  </button>
                </td>
              </tr>
            )
          }}
        />
      )}
      {tab === tabs[1] && (
        <Table
          key={company + q}
          rows={ids.filter((id) => contains(patients[id].name + ' ' + coverage(id)?.policy, q))}
          columns={['Пациент', 'Договор', 'Полис', 'Лимит на услугу', 'Письма', 'Покрыто']}
          empty="Полисы не найдены"
          render={(id) => (
            <tr key={id}>
              <td>
                <Person id={id} />
              </td>
              <td>{coverage(id)?.contract}</td>
              <td>{coverage(id)?.policy}</td>
              <td>{money(coverage(id)!.limit)}</td>
              <td>
                <button
                  className="biz-text"
                  onClick={() => {
                    go(tabs[2])
                    choose(id)
                    search(patients[id].name)
                  }}
                >
                  Письма · {letters.filter((l) => l.patient === id).length}
                </button>
              </td>
              <td>{money(sum(group.filter((i) => i.patient === id)))}</td>
            </tr>
          )}
        />
      )}
      {tab === tabs[2] && (
        <div className="biz-split">
          <section>
            <Table
              key={q + company + letters.length}
              rows={docs}
              columns={['Номер', 'Пациент', 'Услуга', 'Покрытие']}
              empty="Письма не найдены"
              render={(l) => (
                <tr key={l.number}>
                  <td>{l.number}</td>
                  <td>{patients[l.patient].name}</td>
                  <td>{l.service}</td>
                  <td>{money(l.amount)}</td>
                </tr>
              )}
            />
          </section>
          <NewLetter
            key={company}
            ids={
              patient != null && ids.includes(patient)
                ? [patient, ...ids.filter((id) => id !== patient)]
                : ids
            }
            saved={() => {
              search('')
              notify('Гарантийное письмо добавлено')
            }}
          />
        </div>
      )}
      {tab === tabs[3] && <Registry key={company} company={company} bills={group} />}
    </section>
  )
}
