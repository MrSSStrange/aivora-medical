import { useState } from 'react'
import { CalendarCheck2, CalendarDays, Check, ChevronRight, Clock3, Sparkles, X } from 'lucide-react'
import { addTask, canAI } from '../agents'
import { Avatar } from '../Identity'
import { branches, dayLabel, doctors, money, patients, primaryService, services, time } from '../model'
import { now, useApp } from '../store'
import {
  activeVisit,
  addWaiting,
  cancelBooking,
  confirmBooking,
  findOffers,
  modeFor,
  prepareChange,
  visitText,
} from './assistant'

export function ReceptionActions() {
  const s = useApp()
  const t = s.threads[s.thread],
    r = t.request,
    c = t.choice
  const mode = modeFor(t)
  const [more, expand] = useState(false)
  const visit = s.visits.find((v) => v.id === t.booked && v.patient === t.id && v.status !== 'Отменён')
  const goBack = () =>
    s.changeThread(t.id, {
      editId: undefined,
      cancelId: undefined,
      pendingAction: undefined,
      request: undefined,
      suggestion: undefined,
      choice: undefined,
      steps: [...t.steps, 'Действие отменено'],
    })
  if (t.suggestion && mode !== 2) {
    const accept = () => {
      s.changeThread(t.id, {
        suggestion: undefined,
        steps: [...t.steps, 'Ответ одобрен сотрудником'],
        messages: [...t.messages, { role: 'ai', text: t.suggestion!, stamp: now() }],
      })
      addTask(0, 'Ответ пациенту', 'Диалог · ' + patients[t.id].name, 'Администратор')
    }
    return (
      <div className="rc-prompt">
        <b className="row">
          <Sparkles size={15} />
          Предложенный ответ
        </b>
        <p>{t.suggestion}</p>
        <div className="row">
          <button className="btn primary" onClick={accept}>
            Одобрить ответ
          </button>
          <button className="btn" onClick={goBack}>
            Отклонить
          </button>
        </div>
      </div>
    )
  }
  if (mode !== 2 && !canAI(0, 'Расписание') && (r || t.pendingAction || t.cancelId))
    return <div className="rc-prompt">Доступ ИИ к расписанию ограничен. Передайте диалог сотруднику.</div>
  const action = t.pendingAction
  if (mode !== 2 && (action === 'move' || action === 'cancel')) {
    return (
      <div className="rc-prompt">
        <b>Выберите запись</b>
        {s.visits
          .filter((v) => v.patient === t.id && activeVisit(v))
          .sort((a, b) => a.day - b.day || a.start - b.start)
          .map((v) => (
            <button key={v.id} className="listRow" onClick={() => prepareChange(t, v, action)}>
              {visitText(v)}
              <ChevronRight className="push" size={16} />
            </button>
          ))}
        <button className="btn" onClick={goBack}>
          Закрыть
        </button>
      </div>
    )
  }
  if (mode !== 2 && t.cancelId && visit) {
    return (
      <div className="rc-prompt">
        <b>{visitText(visit)}</b>
        <div className="row">
          <button className="btn primary" onClick={() => cancelBooking(t)}>
            Подтвердить отмену
          </button>
          <button className="btn" onClick={goBack}>
            Оставить запись
          </button>
        </div>
      </div>
    )
  }
  if (mode !== 2 && action === 'wait' && r)
    return (
      <div className="rc-prompt row">
        <button className="btn primary" onClick={() => addWaiting(t, r)}>
          В лист ожидания
        </button>
        <button className="btn" onClick={goBack}>
          Отмена
        </button>
      </div>
    )
  if (visit && (!t.editId || mode === 2))
    return (
      <div className="rc-current">
        <div className="bookingDone">
          <CalendarCheck2 size={20} />
          <div>
            <b>
              {dayLabel(visit.day)}, {time(visit.start)} · {visit.status}
            </b>
            <small>
              {doctors[visit.doctor].name} · каб. {doctors[visit.doctor].room}
            </small>
          </div>
          <button
            className="btn push"
            onClick={() =>
              s.set({
                focusId: visit.id,
                branch: doctors[visit.doctor].branch,
                day: visit.day,
                page: 'schedule',
              })
            }
          >
            В расписание
            <ChevronRight size={14} />
          </button>
        </div>
        {activeVisit(visit) && mode !== 2 && canAI(0, 'Расписание') && (
          <div className="rc-commands row">
            <button onClick={() => prepareChange(t, visit, 'move')}>Перенести запись</button>
            <button onClick={() => prepareChange(t, visit, 'cancel')}>Отменить запись</button>
          </div>
        )}
      </div>
    )
  if (!r || mode === 2) return null
  const offers = findOffers(s.visits, t.id, r, visit)
  const d = doctors.find((d) => d.specialty === r.specialty)
  const service = r.service === undefined ? d && primaryService(d.id) : services[r.service]
  const alternatives = !offers.length
    ? branches.filter(
        (b) =>
          b !== r.branch && findOffers(s.visits, t.id, { ...r, branch: b, doctor: undefined }, visit).length,
      )
    : []
  return (
    <div className="offers">
      <div className="offersHead row">
        <CalendarDays size={17} />
        <b>
          {r.day === 1 ? 'Завтра, ' : r.day === 0 ? 'Сегодня, ' : ''}
          {dayLabel(r.day)}
        </b>
        <span className="push">
          {service && canAI(0, 'Прайс-лист') && money(service.price) + ' · '}
          {visit?.duration ?? 30} мин
        </span>
      </div>
      {r.service !== undefined && service && <small>{service.name}</small>}
      {offers.map(({ d, slots }) => (
        <div className="offer" key={d.id}>
          <div className="row">
            <Avatar kind="doctor" id={d.id} name={d.name} size={32} />
            <b>{d.name}</b>
            <span className="muted">· {d.specialty.toLowerCase()}</span>
          </div>
          <div className="times">
            {slots.slice(0, more ? slots.length : 3).map((start) => (
              <button
                key={start}
                aria-pressed={c?.start === start && c?.doctor === d.id}
                onClick={() => s.changeThread(t.id, { choice: { start, doctor: d.id, day: r.day } })}
              >
                {time(start)}
              </button>
            ))}
          </div>
        </div>
      ))}
      {!offers.length && (
        <div className="rc-alternatives">
          <p>Свободных окон нет. Измените условия поиска.</p>
          {alternatives.map((branch) => (
            <button
              key={branch}
              className="btn"
              onClick={() =>
                s.changeThread(t.id, { request: { ...r, branch, doctor: undefined }, choice: undefined })
              }
            >
              {branch}
            </button>
          ))}
          <button
            className="btn"
            onClick={() => s.changeThread(t.id, { request: { ...r, day: r.day + 1 }, choice: undefined })}
          >
            {dayLabel(r.day + 1)}
          </button>
        </div>
      )}
      {c ? (
        <div className="choice row">
          <button className="btn primary" onClick={() => confirmBooking(t)}>
            <Check size={15} />
            {t.editId
              ? 'Подтвердить перенос'
              : mode === 1
                ? 'Подтвердить сотрудником'
                : 'Подтвердить запись'}{' '}
            · {time(c.start)}
          </button>
          <button
            className="icon-btn"
            title="Снять выбор"
            onClick={() => s.changeThread(t.id, { choice: undefined })}
          >
            <X size={15} />
          </button>
        </div>
      ) : (
        <div className="row rc-commands">
          {offers.some((o) => o.slots.length > 3) && (
            <button onClick={() => expand(!more)}>{more ? 'Свернуть' : 'Все окна'}</button>
          )}
          {t.editId ? (
            <button className="push" onClick={goBack}>
              Отказаться от переноса
            </button>
          ) : (
            <button className="push row" onClick={() => addWaiting(t, r)}>
              <Clock3 size={13} />В лист ожидания
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function ThreadSummary() {
  const s = useApp()
  const t = s.threads[s.thread]
  const visit = s.visits.find((v) => v.id === t.booked && v.patient === t.id)
  const generate = () => {
    const query = t.messages
      .filter((m) => m.role === 'patient' && !m.text.startsWith('Подтверждаю'))
      .at(-1)?.text
    const action =
      visit && canAI(0, 'Расписание')
        ? visitText(visit) + ' · ' + visit.status
        : (t.steps.at(-1) ?? 'Ответ ещё не подготовлен')
    const summary = 'Запрос пациента — «' + (query?.slice(0, 190) ?? 'Нет данных') + '». ' + action + '.'
    s.changeThread(t.id, { summary })
    addTask(0, 'Резюме обращения', 'Диалог · ' + patients[t.id].name, 'Сотрудник')
  }
  if (!canAI(0, 'Диалоги')) return null
  return (
    <div className="rc-summary">
      <button className="row" onClick={generate}>
        <Sparkles size={14} />
        {t.summary ? 'Обновить резюме' : 'Резюме диалога'}
      </button>
      {t.summary && <p>{t.summary}</p>}
    </div>
  )
}
