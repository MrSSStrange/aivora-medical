import { useMemo, useState } from 'react'
import { ArrowUpRight, Send, Sparkles } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addTask, canAI, useAgents } from '../agents'
import { useClinic } from '../clinical/store'
import { doctors, money } from '../model'
import { useApp } from '../store'
import { Stats, Table, Tabs } from './Common'
import { useBusiness } from './store'
import { calculate, date, intent, mean, minutes, percent, questions, report, source } from './analysis'
import './analytics.css'

type Metrics = ReturnType<typeof calculate>
const range = (n: number) => (n === 1 ? 'Сегодня, ' + date(0) : date(1 - n) + ' – ' + date(0))
function Figures({ data }: { data: Metrics }) {
  const { paid, previous, period, delta, total, unique, repeat, all } = data
  return (
    <Stats
      cells={[
        [
          'Выручка',
          <span className="biz-revenue">{money(total)}</span>,
          data.comparable
            ? (delta > 0 ? '+' : '') + money(delta) + ' к прошлому периоду'
            : 'Недостаточно истории для сравнения',
        ],
        [
          'Средний чек',
          mean(total, paid.length),
          'Оплат · ' + paid.length + (data.comparable ? ' / ранее ' + previous.length : ''),
        ],
        ['Пациенты', unique.size, 'Первичные · ' + (unique.size - repeat) + ' / повторные · ' + repeat],
        ['Загрузка врачей', all.busy, 'Кабинеты · ' + all.occupancy + ' / ' + range(period)],
      ]}
    />
  )
}

function Graph({ data }: { data: Metrics }) {
  const bars =
    data.period === 1
      ? data.branches.map((b) => ({
          name: b.title,
          amount: b.revenue,
          comparison: data.previous.reduce(
            (n, i) => n + (doctors[i.doctor].branch === b.title ? i.amount : 0),
            0,
          ),
        }))
      : data.daily
  return (
    <div className="biz-graph">
      <div className="row">
        <h2>Выручка, ₽</h2>
        <span className="push">Текущий период</span>
        {data.comparable && <span>Предыдущий</span>}
      </div>
      <div className="biz-plot">
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          <BarChart data={bars} margin={{ left: 0, right: 2, top: 10, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: 'var(--muted)' }}
              axisLine={false}
              tickLine={false}
              tickMargin={10}
            />
            <YAxis
              width={54}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'var(--muted)' }}
              tickFormatter={(value) =>
                value >= 1000000
                  ? value / 1000000 + ' млн'
                  : value >= 1000
                    ? value / 1000 + ' тыс.'
                    : String(value)
              }
            />
            <Tooltip
              formatter={(v) => money(Number(v))}
              cursor={{ fill: 'var(--soft)' }}
              contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)', borderRadius: 8 }}
              itemStyle={{ color: 'var(--text)' }}
            />
            {data.comparable && (
              <Bar
                dataKey="comparison"
                name="Предыдущий"
                isAnimationActive={false}
                fill="var(--biz-old)"
                radius={[4, 4, 0, 0]}
                maxBarSize={38}
              />
            )}
            <Bar
              dataKey="amount"
              name="Текущий"
              isAnimationActive={false}
              fill="var(--blue)"
              radius={[4, 4, 0, 0]}
              maxBarSize={38}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function Operations({ data }: { data: Metrics }) {
  const { all, tasks, threads, rated } = data
  const cells = [
    ['Отмены / неявки', all.cancelled + ' / ' + all.absent],
    ['Планы выполнены', all.done + ' из ' + all.assigned + ' · ' + all.progress],
    [
      'Конверсия в запись',
      data.converted + ' из ' + threads.length + ' · ' + percent(data.converted, threads.length),
    ],
    ['Получили ответ', percent(data.answered, threads.length)],
    ['Потерянные обращения', data.lost],
    [
      'Средняя оценка',
      rated.length
        ? (rated.reduce((a, b) => a + b, 0) / rated.length).toLocaleString('ru-RU', {
            maximumFractionDigits: 2,
          }) + ' из 5'
        : 'Нет оценок',
    ],
    ['Экономия времени ИИ', minutes(tasks.reduce((n, t) => n + t.savedMinutes, 0))],
    ['Стоимость ИИ', money(Math.round(tasks.reduce((n, t) => n + t.cost, 0) * 100) / 100)],
  ]
  return (
    <div className="biz-ops">
      <h2>Работа сети</h2>
      {cells.map(([label, amount]) => (
        <div key={label} className="row">
          <span>{label}</span>
          <b className="push">{amount}</b>
        </div>
      ))}
    </div>
  )
}

function Answer({ data, kind }: { data: Metrics; kind: number }) {
  const result = report(data, kind)
  return (
    <article className="biz-answer" aria-live="polite">
      <h3 className="row">
        <Sparkles size={16} />
        Анализ · {range(data.period)} · {source(kind)}
        {kind === 4 ? ' и расписание' : ''}
      </h3>
      <p>
        <b>Факт. </b>
        {result.fact}
      </p>
      <p className="muted">{result.formula}</p>
      {result.hypothesis && (
        <p>
          <b>Гипотеза. </b>
          {result.hypothesis}
        </p>
      )}
      <Table
        columns={result.headers}
        rows={result.rows}
        pageSize={5}
        empty="Нет подходящих записей"
        render={(row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        )}
      />
      {(kind === 0 || kind === 4) && (
        <details className="biz-history">
          <summary>Исходные счета · {data.paid.length + (kind === 0 ? data.previous.length : 0)}</summary>
          <Table
            columns={['Счёт', 'Дата', 'Филиал', 'Услуга', 'Оплачено']}
            rows={kind === 0 ? [...data.paid, ...data.previous] : data.paid}
            pageSize={5}
            empty="Нет оплат"
            render={(i) => (
              <tr key={i.id}>
                <td>{i.id}</td>
                <td>{date(i.day)}</td>
                <td>{doctors[i.doctor].branch}</td>
                <td>{i.service}</td>
                <td>{money(i.amount)}</td>
              </tr>
            )}
          />
        </details>
      )}
    </article>
  )
}

export default function Analytics() {
  const { visits, threads, tour } = useApp()
  const { tasks, agents } = useAgents()
  const { plans } = useClinic()
  const { invoices } = useBusiness()
  const [period, setPeriod] = useState(tour ? 1 : 7)
  const [week, setWeek] = useState(false)
  const [group, setGroup] = useState('Филиалы')
  const [q, setQ] = useState('')
  const [kind, show] = useState<number>()
  const [error, setError] = useState('')
  const data = useMemo(
    () => calculate({ invoices, visits, tasks, threads, plans }, period, week ? 7 : period),
    [invoices, visits, tasks, threads, plans, period, week],
  )
  const groups = { Филиалы: data.branches, Врачи: data.doctors, Специальности: data.specialties }
  const enabled = canAI(5)
  function ask(query: string) {
    setQ(query)
    const text = query.toLowerCase()
    const mode = intent(text)
    show(undefined)
    if (mode === -1) return setError('В деморежиме доступны пять тем из списка.')
    const src = source(mode)
    if (!canAI(5, src) || (mode === 4 && !canAI(5, 'Расписание'))) {
      setError(
        'Откройте доступ агенту в ИИ-центре. Нужен источник «' +
          src +
          '»' +
          (mode === 4 ? ' и расписание.' : '.'),
      )
      addTask(5, 'Запрос аналитика', 'Недоступен источник · ' + src, undefined, 'handoff')
      return
    }
    const currentWeek = /эт(ой|у) недел|текущ(ей|ую) недел/.test(text)
    const days = currentWeek
      ? new Date().getDay() || 7
      : /сегодня/.test(text)
        ? 1
        : /недел/.test(text)
          ? 7
          : /месяц/.test(text)
            ? 30
            : period
    setWeek(currentWeek || (week && !/сегодня|недел|месяц/.test(text)))
    setPeriod(days)
    setError('')
    show(mode)
    addTask(
      5,
      'Анализ · ' + questions[mode],
      src + ' · ' + range(days),
      agents[5].mode === 'review' ? 'Пользователь' : undefined,
    )
  }
  return (
    <section className="panel biz biz-analytics">
      <div className="biz-tools">
        <h2>Вся сеть</h2>
        <span className="muted">
          {week && 'С начала недели · '}
          {range(period)}
        </span>
        <div className="biz-segments push">
          {[1, 7, 30, 90].map((n) => (
            <button
              key={n}
              aria-pressed={!week && period === n}
              onClick={() => {
                setWeek(false)
                setPeriod(n)
                show(undefined)
                setError('')
              }}
            >
              {n === 1 ? 'Сегодня' : n + ' дней'}
            </button>
          ))}
        </div>
      </div>
      <Figures data={data} />
      <form
        className="biz-query row"
        onSubmit={(e) => {
          e.preventDefault()
          ask(q)
        }}
      >
        <Sparkles size={18} />
        <b>ИИ-аналитик</b>
        <input
          type="text"
          list="biz-samples"
          aria-label="Вопрос аналитику"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Спросите о выручке, отменах, повторных записях, времени ИИ или филиалах"
        />
        <datalist id="biz-samples">
          {questions.map((question) => (
            <option key={question} value={question} />
          ))}
        </datalist>
        <button
          type="button"
          className="biz-text"
          onClick={() => {
            show(kind === -1 ? undefined : -1)
            setError('')
          }}
        >
          Примеры
        </button>
        <button className="btn primary" disabled={!q.trim() || !enabled}>
          <Send size={14} />
          Спросить
        </button>
      </form>
      {!enabled && <p className="biz-note">Финансовый аналитик отключён или работает в ручном режиме.</p>}
      {error && (
        <p role="alert" className="biz-note">
          {error}
        </p>
      )}
      {kind === -1 && (
        <div className="biz-examples">
          {questions.map((question) => (
            <button key={question} className="row" onClick={() => ask(question)} disabled={!enabled}>
              {question}
              <ArrowUpRight size={14} />
            </button>
          ))}
        </div>
      )}
      {kind != null && kind >= 0 && enabled && <Answer key={kind + '-' + period} data={data} kind={kind} />}
      <div className="biz-overview">
        <Graph data={data} />
        <Operations data={data} />
      </div>
      <Tabs active={group} labels={Object.keys(groups)} change={setGroup} />
      <Table
        key={group}
        rows={groups[group as keyof typeof groups]}
        columns={['Группа', 'Выручка', 'Чеков', 'Врачи', 'Кабинеты', 'Отмены', 'Неявки', 'Планы выполнены']}
        empty="Нет сведений по этой группе"
        render={(g) => (
          <tr key={g.title}>
            <td>
              <b>{g.title}</b>
            </td>
            <td>{money(g.revenue)}</td>
            <td>{g.payments}</td>
            <td>{g.busy}</td>
            <td>{g.occupancy}</td>
            <td>{g.cancelled}</td>
            <td>{g.absent}</td>
            <td>
              {g.done} из {g.assigned} · {g.progress}
            </td>
          </tr>
        )}
      />
      <details className="biz-history">
        <summary>Как рассчитаны показатели</summary>
        <p>
          Период включает сегодняшний день.{' '}
          {week
            ? 'Сравниваем с теми же днями прошлой недели.'
            : 'Сравниваем с предыдущим отрезком той же длины.'}{' '}
          Начальные данные охватывают около трёх месяцев.
        </p>
        <p>
          Выручка учитывает только оплаченные счета за вычетом списанных баллов. Полный возврат исключает счёт
          из периода исходной оплаты. Средний чек равен выручке, делённой на число оплат.
        </p>
        <p>
          Первичные пациенты впервые пришли в выбранном периоде. У повторных есть более ранние завершённые
          визиты. Каждый пациент учитывается один раз по всей сети.
        </p>
        <p>
          Занятые минуты без отмен и неявок делятся на доступное время. У врача это 11 часов за смену без дней
          отсутствия, у кабинета — 11 часов в сутки. Планы сгруппированы по сроку и ответственному врачу.
        </p>
        <p>
          Конверсия и доля ответов — части диалогов за период с действующей записью и ответом сотрудника или
          ИИ соответственно. Потеряны обращения с отметкой о потере без записи. Оценка — среднее по{' '}
          {data.rated.length} ответам пациентов.
        </p>
        <p>Стоимость и экономия времени — суммы демонстрационных оценок из журнала всех ИИ-агентов.</p>
      </details>
    </section>
  )
}
