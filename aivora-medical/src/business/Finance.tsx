import { useState } from 'react'
import { CircleCheck, CreditCard, ReceiptText, Undo2 } from 'lucide-react'
import { dayLabel, doctors, money, patients, time } from '../model'
import { useApp } from '../store'
import { contains, Person, SearchBox, Stats, Table, Tabs } from './Common'
import { balance, coverage, guarantee, issue, points, rate, sum, useBusiness, type Invoice } from './store'

function Receipt({ bill, focus }: { bill: Invoice; focus: (id: string) => void }) {
  const b = useBusiness()
  const { notify, openPatient } = useApp()
  const [method, setMethod] = useState('Карта')
  const [redeem, setRedeem] = useState(false)
  const [returning, setReturning] = useState(false)
  const [reason, setReason] = useState('')
  const paid = bill.status === 'Оплачен'
  const pending = bill.status === 'К оплате'
  const deposit = balance(bill.patient, b.movements)
  const available = Math.min(points(bill.patient, b.invoices), Math.floor(bill.amount * 0.2))
  const letter = pending ? guarantee(bill, b.letters, b.invoices) : undefined
  const due = bill.amount - (pending && redeem && method !== 'ДМС' ? available : 0)
  const blocked = b.acts.some((a) => a.invoiceIds.includes(bill.id))
  return (
    <aside className="biz-receipt">
      <h2 className="row">
        <ReceiptText size={18} /> Счёт {bill.id}
      </h2>
      <button className="biz-block" onClick={() => openPatient(bill.patient)} title="Открыть карту">
        <Person id={bill.patient} />
      </button>
      <div>
        {bill.service}
        <small>
          {doctors[bill.doctor].name} · {dayLabel(bill.day)}
        </small>
      </div>
      {pending && (
        <>
          <label className="biz-field">
            Способ оплаты
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option>Карта</option>
              <option>Наличные</option>
              <option value="Депозит">Депозит · {money(deposit)}</option>
              {letter && <option value="ДМС">ДМС · {letter.number}</option>}
            </select>
          </label>
          {coverage(bill.patient) && !letter && (
            <small>Для ДМС требуется письмо на эту услугу с полным покрытием.</small>
          )}
          {method === 'ДМС' && letter && (
            <small>
              {letter.company} · {letter.number}
            </small>
          )}
          {available > 0 && method !== 'ДМС' && (
            <label className="row">
              <input type="checkbox" checked={redeem} onChange={(e) => setRedeem(e.target.checked)} />
              Списать баллы · −{money(available)}
            </label>
          )}
        </>
      )}
      <div className="row biz-total">
        <span>{pending ? 'К оплате' : bill.method}</span>
        <b className="push">{money(due)}</b>
      </div>
      {pending ? (
        <>
          {method === 'Депозит' && deposit < due && <p className="muted">На депозите недостаточно средств</p>}
          <button
            className="btn primary"
            disabled={method === 'Депозит' && deposit < due}
            onClick={() => {
              focus(bill.visitId)
              notify(
                b.charge(bill.id, method, redeem) ? 'Оплата проведена · Демо' : 'Проверьте счёт и баланс',
              )
            }}
          >
            <CreditCard size={16} />
            Провести оплату
          </button>
        </>
      ) : (
        <>
          <strong className={'row ' + (paid ? 'biz-good' : 'muted')}>
            <CircleCheck size={17} />
            {bill.status}
          </strong>
          {bill.letterNumber && <small>Гарантийное письмо · {bill.letterNumber}</small>}
          {bill.redeemed > 0 && <small>При оплате списано баллов · {bill.redeemed}</small>}
          {paid && blocked && <p className="muted">Включён в акт ДМС. Возврат заблокирован.</p>}
          {paid &&
            !blocked &&
            (returning ? (
              <>
                <label className="biz-field">
                  Причина возврата
                  <input value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <div className="row">
                  <button className="btn" onClick={() => setReturning(false)}>
                    Отмена
                  </button>
                  <button
                    className="btn primary"
                    disabled={!reason.trim()}
                    onClick={() =>
                      notify(b.refund(bill.id, reason) ? 'Возврат проведён' : 'Возврат невозможен')
                    }
                  >
                    Вернуть {money(due)}
                  </button>
                </div>
              </>
            ) : (
              <button className="btn" onClick={() => setReturning(true)}>
                <Undo2 size={15} />
                Оформить возврат
              </button>
            ))}
          {!paid && <p>{bill.refundReason}</p>}
        </>
      )}
      <small>Учебная касса. Деньги не списываются.</small>
    </aside>
  )
}

function Accounts({ deposits }: { deposits: boolean }) {
  const b = useBusiness()
  const { patient, notify } = useApp()
  const [q, search] = useState('')
  const [id, choose] = useState(patient)
  const [amount, setAmount] = useState('1000')
  const matches = patients.filter((p) => contains(p.name + ' ' + p.phone, q))
  return (
    <div className="biz-split">
      <section>
        <div className="biz-tools">
          <SearchBox value={q} onChange={search} hint="Имя или телефон" />
          <small>Все филиалы · {matches.length}</small>
        </div>
        <Table
          key={q}
          rows={matches}
          columns={[
            'Пациент',
            'Телефон',
            deposits ? 'На депозите' : 'Начисление',
            deposits ? 'Операции' : 'Баллы',
            '',
          ]}
          empty="Пациенты не найдены"
          render={(p) => (
            <tr key={p.id} className={p.id === id ? 'chosen' : ''}>
              <td>
                <Person id={p.id} />
              </td>
              <td>{p.phone}</td>
              <td>{deposits ? money(balance(p.id, b.movements)) : (b.programs[p.id] ?? 3) + '%'}</td>
              <td>
                {deposits ? b.movements.filter((m) => m.patient === p.id).length : points(p.id, b.invoices)}
              </td>
              <td>
                <button className="biz-text" onClick={() => choose(p.id)}>
                  Выбрать
                </button>
              </td>
            </tr>
          )}
        />
      </section>
      <aside className="biz-receipt">
        <Person id={id} />
        {deposits ? (
          <>
            <h2>Баланс · {money(balance(id, b.movements))}</h2>
            <form
              className="biz-stack"
              onSubmit={(e) => {
                e.preventDefault()
                b.replenish(id, Number(amount))
                notify('Депозит пополнен · Демо')
              }}
            >
              <label className="biz-field">
                Сумма, ₽
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <button className="btn primary">Пополнить депозит</button>
            </form>
            <h3>Операции</h3>
            {!b.movements.some((m) => m.patient === id) && <small>Операций пока нет</small>}
            {b.movements
              .filter((m) => m.patient === id)
              .map((m, i) => (
                <div key={i} className="row">
                  <span>
                    {m.reason}
                    <small>{m.stamp}</small>
                  </span>
                  <b className="push">{money(m.amount)}</b>
                </div>
              ))}
          </>
        ) : (
          <>
            <h2>Баланс · {points(id, b.invoices)} баллов</h2>
            <label className="biz-field">
              Программа лояльности
              <select
                value={b.programs[id] ?? 3}
                onChange={(e) => {
                  b.program(id, Number(e.target.value))
                  notify('Программа изменена')
                }}
              >
                <option value="3">Базовая · 3%</option>
                <option value="5">Семейная · 5%</option>
                <option value="7">Премиум · 7%</option>
              </select>
            </label>
            <p className="muted">
              1 балл равен 1 ₽. Баллами можно оплатить до 20% счёта. Ставка действует для новых оплат. ДМС
              исключено.
            </p>
            <h3>Начисления и списания</h3>
            {b.invoices
              .filter((i) => i.patient === id && i.status === 'Оплачен' && i.method !== 'ДМС')
              .map((i) => (
                <div className="row" key={i.id}>
                  {i.id}
                  <span className="muted">{dayLabel(i.day)}</span>
                  <b className="push">
                    +{i.earned} / −{i.redeemed}
                  </b>
                </div>
              ))}
          </>
        )}
      </aside>
    </div>
  )
}

function Payroll({ bills }: { bills: Invoice[] }) {
  const b = useBusiness()
  const { branch, notify } = useApp()
  const group = doctors.filter((d) => d.branch === branch)
  const [doctor, select] = useState(group[0].id)
  const current = rate(doctor, b.history)
  const [value, setValue] = useState(String(current))
  const rows = bills.filter((i) => i.doctor === doctor && i.status === 'Оплачен')
  const changes = b.history.filter((h) => h.doctor === doctor)
  const total = sum(rows)
  return (
    <>
      <form
        className="biz-tools"
        onSubmit={(e) => {
          e.preventDefault()
          b.changeRate(doctor, Number(value))
          notify('Начисления пересчитаны')
        }}
      >
        <select
          aria-label="Сотрудник"
          value={doctor}
          onChange={(e) => {
            select(Number(e.target.value))
            setValue(String(rate(Number(e.target.value), b.history)))
          }}
        >
          {group.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} · {d.specialty}
            </option>
          ))}
        </select>
        <label className="row">
          Ставка, %{' '}
          <input
            type="number"
            required
            min="0"
            max="100"
            step="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button className="btn primary" disabled={!value || current === Number(value)}>
          Пересчитать
        </button>
      </form>
      <Stats
        cells={[
          ['Оплачено услуг', rows.length],
          ['База начислений', money(total)],
          ['Ставка', current + '%'],
          ['Вознаграждение', money((total * current) / 100)],
        ]}
      />
      <details className="biz-history" open={changes.length > 0}>
        <summary>История перерасчётов · {changes.length}</summary>
        {!changes.length && <p>Ставку ещё не меняли. Перерасчёт затронет все оплаченные услуги врача.</p>}
        {changes.map((h, i) => (
          <p key={i}>
            {h.stamp} · {doctors[h.doctor].name} · {h.before}% → {h.after}% ·{' '}
            {money((h.basis * h.before) / 100)} → {money((h.basis * h.after) / 100)}
          </p>
        ))}
      </details>
      <Table
        key={doctor}
        rows={rows}
        columns={['Оплата', 'Сотрудник', 'Пациент', 'Оказанная услуга', 'Оплачено', 'Ставка', 'Начислено']}
        empty="Оплаченных услуг нет"
        render={(i) => (
          <tr key={i.id}>
            <td>
              {dayLabel(i.day)}
              <small>{i.id}</small>
            </td>
            <td>{doctors[i.doctor].name}</td>
            <td>{patients[i.patient].name}</td>
            <td>{i.service}</td>
            <td>{money(i.amount)}</td>
            <td>{current}%</td>
            <td>
              <strong>{money((i.amount * current) / 100)}</strong>
            </td>
          </tr>
        )}
      />
    </>
  )
}

export default function Finance() {
  const s = useApp()
  const b = useBusiness()
  const [tab, change] = useState('Касса')
  const [q, search] = useState('')
  const [selected, select] = useState(s.focusId)
  const [filter, setFilter] = useState('')
  const labels = ['Касса', 'Счета', 'Оказанные услуги', 'Оплаты', 'Возвраты', 'Депозиты', 'Лояльность']
  if (s.role === 'director') labels.push('Зарплата')
  const branch = (id: number) => doctors[id].branch === s.branch
  const bills = b.invoices.filter((i) => branch(i.doctor))
  const today = bills.filter((i) => i.status === 'Оплачен' && i.day === 0)
  const pending = bills.filter((i) => i.status === 'К оплате')
  const cash = tab === 'Касса'
  const order = cash ? [...pending, ...bills.filter((i) => i.status !== 'К оплате')] : bills
  const matches = order.filter(
    (i) =>
      (tab === 'Оплаты'
        ? i.status === 'Оплачен'
        : tab === 'Возвраты'
          ? i.status === 'Возвращён'
          : !filter || i.status === filter) &&
      contains([i.id, patients[i.patient].name, doctors[i.doctor].name, i.service, i.method].join(' '), q),
  )
  const bill = matches.find((i) => i.visitId === selected) ?? matches[0]
  const rows = cash && bill ? [bill, ...matches.filter((i) => i.id !== bill.id)] : matches
  const linked = new Map(bills.map((i) => [i.visitId, i]))
  const services = s.visits
    .filter((v) => v.status === 'Завершён' && branch(v.doctor))
    .map((v) => ({
      visit: v,
      bill: linked.get(v.id),
      service: issue(v, 0).service,
    }))
    .filter(({ visit, service }) =>
      contains([patients[visit.patient].name, doctors[visit.doctor].name, service].join(' '), q),
    )
    .sort(
      (a, b) =>
        Number(!!a.bill) - Number(!!b.bill) || b.visit.day - a.visit.day || b.visit.start - a.visit.start,
    )
  function go(label: string) {
    change(label)
    search('')
    setFilter('')
  }
  return (
    <section className="panel biz">
      <Tabs active={tab} labels={labels} change={go} />
      {tab === 'Зарплата' && s.role === 'director' ? (
        <Payroll key={s.branch} bills={bills} />
      ) : tab === 'Депозиты' || tab === 'Лояльность' ? (
        <Accounts key={tab} deposits={tab === 'Депозиты'} />
      ) : (
        <>
          <Stats
            cells={[
              ['Выручка сегодня', money(sum(today))],
              ['Оплат сегодня', today.length],
              ['Открытые счета', pending.length],
              ['К получению', money(sum(pending))],
            ]}
          />
          <div className={cash ? 'biz-split' : ''}>
            <section>
              <div className="biz-tools">
                <SearchBox value={q} onChange={search} />
                {(cash || tab === 'Счета') && (
                  <select
                    aria-label="Статус счёта"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="">Все статусы</option>
                    <option>К оплате</option>
                    <option>Оплачен</option>
                    <option>Возвращён</option>
                  </select>
                )}
                <small>
                  {tab === 'Оказанные услуги' ? services.length : rows.length} · {s.branch}
                </small>
              </div>
              {tab === 'Оказанные услуги' ? (
                <Table
                  key={q}
                  rows={services}
                  columns={['Визит', 'Пациент', 'Услуга', 'Врач', 'Счёт']}
                  empty="По запросу нет завершённых визитов"
                  render={({ visit, bill, service }) => (
                    <tr key={visit.id}>
                      <td>
                        {dayLabel(visit.day)}, {time(visit.start)}
                      </td>
                      <td>
                        <Person id={visit.patient} />
                      </td>
                      <td>{service}</td>
                      <td>{doctors[visit.doctor].name}</td>
                      <td>
                        <button
                          className="biz-text"
                          onClick={() => {
                            b.create(visit)
                            select(visit.id)
                            go('Касса')
                          }}
                        >
                          {bill?.id ?? 'Создать счёт'}
                        </button>
                      </td>
                    </tr>
                  )}
                />
              ) : (
                <Table
                  key={tab + q + filter}
                  rows={rows}
                  columns={['Счёт', 'Пациент', 'Услуга', 'Сумма', 'Статус']}
                  empty="Нет подходящих счетов"
                  render={(i) => (
                    <tr key={i.id} className={cash && bill?.id === i.id ? 'chosen' : ''}>
                      <td>
                        <button
                          className="biz-text"
                          onClick={() => {
                            select(i.visitId)
                            if (!cash) go('Касса')
                          }}
                        >
                          {i.id}
                        </button>
                        <small>{dayLabel(i.refundDay ?? i.day)}</small>
                      </td>
                      <td>
                        <Person id={i.patient} />
                      </td>
                      <td>
                        {i.service}
                        <small>{doctors[i.doctor].name}</small>
                        {tab === 'Возвраты' && <small>{i.refundReason}</small>}
                      </td>
                      <td>
                        <b>{money(i.amount)}</b>
                        <small>{i.method}</small>
                      </td>
                      <td>
                        <button
                          className={'biz-tag ' + (i.status === 'Оплачен' ? 'paid' : '')}
                          onClick={() => {
                            select(i.visitId)
                            if (!cash) go('Касса')
                          }}
                        >
                          {i.status}
                        </button>
                      </td>
                    </tr>
                  )}
                />
              )}
            </section>
            {cash && bill && (
              <Receipt
                key={bill.id}
                bill={bill}
                focus={(id) => {
                  select(id)
                  setFilter('')
                }}
              />
            )}
          </div>
        </>
      )}
    </section>
  )
}
