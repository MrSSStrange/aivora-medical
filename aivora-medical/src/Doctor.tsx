import { Avatar } from './Identity'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  FileText,
  History,
  Mic,
  Play,
  Save,
  SkipForward,
  Sparkles,
  Square,
  Stethoscope,
  Undo2,
  X,
  Printer,
  FileClock,
  PenTool,
  CheckCheck,
  Plus,
  Layers,
} from 'lucide-react'
import {
  type Patient,
  type Doctor as Clinician,
  type Visit,
  dayLabel,
  time,
  services,
  doctors,
} from './model'
import { useApp } from './store'
import { addTask, canAI } from './agents'
import { useClinic, type RecordNote } from './clinical/store'
import { Control, Dialog, printClinical } from './clinical/Form'
import { builtins, evaluate, fieldTypes, templateFor, type Field } from './clinical/schema'
import { script, clock, suggestions, draftId, type Draft, loadDraft, createPlans } from './clinical/protocol'
import './doctor.css'

type Props = {
  patient: Patient
  doctor: Clinician
  visits: Visit[]
  onPatient: () => void
  onSave: (fields: Record<string, string>) => void
}

export default function Doctor(props: Props) {
  const focus = useApp((s) => s.focusId)
  const visit =
    props.visits.find((v) => v.id === focus && !['Отменён', 'Не явился'].includes(v.status)) ||
    props.visits.find(
      (v) => v.doctor === props.doctor.id && !['Отменён', 'Не явился', 'Завершён'].includes(v.status),
    )
  const draftKey = draftId(props.patient.id, props.doctor.id, visit?.id || 'demo')
  return <Editor {...props} key={draftKey} draftKey={draftKey} visit={visit} />
}

function Editor({
  patient,
  doctor,
  visits,
  onPatient,
  onSave,
  draftKey,
  visit,
}: Props & { draftKey: string; visit?: Visit }) {
  const [draft, setDraft] = useState<Draft>(() => loadDraft(draftKey))
  const [undo, setUndo] = useState<Draft[]>([])
  const app = useApp()
  const clinic = useClinic()
  const [modal, open] = useState<'sign' | 'history' | 'print' | 'service' | 'review' | null>(null)
  const [previous, openNote] = useState<RecordNote>()
  const [serviceField, selectField] = useState('')
  const [query, search] = useState('')
  const [review, checkReview] = useState<string[]>([])
  const [version, selectVersion] = useState(0)
  const [recording, setRecording] = useState(!!draft.play)
  const visitId = visit?.id || 'draft-' + patient.id + '-' + doctor.id
  const signed = clinic.records.find((r) => r.visitId === visitId && r.patient === patient.id)
  const templates = [...builtins, ...clinic.templates]
  if (!templates.some((t) => t.id === doctor.specialty)) templates.push(templateFor(doctor.specialty))
  const template =
    templates.find((t) => t.id === (draft.template || doctor.specialty)) || templateFor(doctor.specialty)
  const assistant = canAI(1, 'Протоколы')
  const reviewAllowed = canAI(2, 'Протоколы') && canAI(2, 'Карта пациента')
  const allergyDocs = clinic.records.filter((r) => r.patient === patient.id && r.fields.Аллергии)
  const conflict = reviewAllowed && new Set(allergyDocs.map((r) => r.fields.Аллергии)).size > 1
  const [source, setSource] = useState<number>()
  const [saved, setSaved] = useState(true)
  const [manualSave, setManualSave] = useState(false)
  const note = useRef<HTMLDivElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const { fields, lines, generated, decisions } = draft
  const { visible: sections, result, missing } = evaluate(template.fields, fields)
  const available = sections.flatMap((f) => {
    const source = suggestions.find((s) => s.key === f.source && s.line < lines)
    return source &&
      f.kind === fieldTypes[11] &&
      !/диагноз|назначени|результат|осмотр|препарат|статус/i.test(f.label)
      ? [{ ...source, key: f.label }]
      : []
  })
  const pending = generated && assistant ? available.filter((s) => !decisions[s.key]) : []
  const filled = Object.keys(result).length
  const versions = draft.versions || []
  const prevFields = versions[version]?.fields || {}
  const record: RecordNote = {
    id: 'rec-' + visitId,
    patient: patient.id,
    doctor: doctor.id,
    visitId,
    day: visit?.day || 0,
    signed: true,
    template: template.name,
    fields: result,
    sources: Object.fromEntries(
      available
        .filter((s) => ['accepted', 'edited'].includes(decisions[s.key]) && result[s.key])
        .map((s) => [s.key, clock(s.line) + ' · ' + script[s.line]]),
    ),
  }
  const plans = createPlans(record)
  const close = () => open(null)
  const document = signed || record
  const history = visits.filter((v) => v.id !== visit?.id).sort((a, b) => b.day - a.day || b.start - a.start)

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify({ ...draft, play: false }))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [draftKey, draft])

  useEffect(() => {
    if (!recording) return
    const timer = window.setTimeout(
      () => {
        if (lines >= script.length) setRecording(false)
        else setDraft((prev) => ({ ...prev, lines: prev.lines + 1 }))
      },
      lines === script.length ? 500 : 1700,
    )
    return () => clearTimeout(timer)
  }, [recording, lines])

  useEffect(() => {
    if (!transcript.current) return
    const el = transcript.current
    if (source !== undefined) {
      const line = el.children[source] as HTMLElement
      if (line) el.scrollTop = line.offsetTop - 8
    } else el.scrollTop = el.scrollHeight
  }, [source, lines, generated])

  function remember() {
    setManualSave(false)
    setUndo((old) => [...old.slice(-29), draft])
  }
  function edit(f: Field, value: string) {
    setManualSave(false)
    const next = { ...decisions }
    if (next[f.label] === 'accepted') next[f.label] = 'edited'
    setDraft({ ...draft, fields: { ...fields, [f.label]: value }, decisions: next })
  }
  function decide(keys: string[], accept: boolean) {
    remember()
    const next = { ...decisions },
      values = { ...fields }
    for (const key of keys) {
      const proposed = pending.find((s) => s.key === key)
      if (!proposed) continue
      next[key] = accept ? 'accepted' : 'rejected'
      if (accept) values[key] = [fields[key]?.trim(), proposed.text].filter(Boolean).join('\n')
    }
    setDraft({ ...draft, decisions: next, fields: values })
    addTask(
      1,
      (accept ? 'Принято' : 'Отклонено') + ' · ' + keys.join(', '),
      'Реплики учебной расшифровки · № ' + (10482 + patient.id),
      doctor.name,
    )
    setSource(undefined)
  }
  function sign() {
    clinic.sign(record)
    if (visit) app.save({ ...visit, status: 'Завершён' })
    if (assistant && available.length && generated)
      addTask(1, 'Протокол подписан', 'Только подтверждённые поля · ' + record.id, doctor.name)
    app.notify(plans.length ? 'Протокол подписан, план лечения обновлён' : 'Протокол подписан')
    close()
  }
  function save() {
    onSave(result)
    setDraft({
      ...draft,
      versions: [{ date: new Date().toLocaleString('ru-RU'), fields: result }, ...versions].slice(0, 12),
    })
    setManualSave(true)
  }
  function start() {
    setSource(undefined)
    setDraft({ ...draft, lines: Math.max(1, lines), generated: false })
    setRecording(true)
  }
  function jump(i: number) {
    const target = note.current?.children[i] as HTMLElement | undefined
    if (note.current && target) note.current.scrollTop = target.offsetTop - 8
  }
  function showSource(index: number) {
    setSource(index)
    const target = transcript.current?.children[index] as HTMLElement | undefined
    if (transcript.current && target) transcript.current.scrollTop = target.offsetTop - 8
  }
  return (
    <div className="dr-grid">
      {previous && (
        <Dialog title={'Протокол · ' + dayLabel(previous.day)} close={() => openNote(undefined)}>
          <h3>
            {doctors[previous.doctor].name} · {doctors[previous.doctor].specialty}
          </h3>
          <Note note={previous} />
        </Dialog>
      )}
      {modal === 'print' && (
        <Dialog title="Печать протокола" close={close}>
          <div className="cl-print">
            <h2>Альтера · Протокол приёма</h2>
            <p>
              {patient.name} · № {10482 + patient.id} · {dayLabel(document.day)}
            </p>
            <p>
              {doctor.specialty} · {doctor.name}
            </p>
            <p>{signed ? 'Демонстрационная подпись' : 'Черновик без подписи'}</p>
            <Note note={document} />
          </div>
          <div className="row end">
            <button className="btn primary" onClick={printClinical}>
              Распечатать
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'history' && (
        <Dialog title="Сравнить версии" close={close}>
          <select
            className="cl-input"
            aria-label="Версия для сравнения"
            value={version}
            onChange={(e) => selectVersion(+e.target.value)}
          >
            {versions.length ? (
              versions.map((v, i) => (
                <option key={i} value={i}>
                  Черновик № {versions.length - i} · {v.date}
                </option>
              ))
            ) : (
              <option>Исходный шаблон</option>
            )}
          </select>
          <div className="cl-diff">
            <b>До изменений</b>
            <b>Сейчас</b>
          </div>
          {Object.keys({ ...prevFields, ...result })
            .filter((k) => prevFields[k] !== result[k])
            .map((k) => (
              <div key={k} className="cl-diff">
                <b>{k}</b>
                <s>{prevFields[k] || '—'}</s>
                <span>{result[k] || '—'}</span>
              </div>
            ))}
          {Object.keys({ ...prevFields, ...result }).every((k) => prevFields[k] === result[k]) && (
            <p className="note">Версии совпадают.</p>
          )}
        </Dialog>
      )}
      {modal === 'service' && (
        <Dialog title="Услуга из прайс-листа" close={close}>
          <input
            className="cl-input"
            autoFocus
            placeholder="Найти услугу или специальность"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="cl-options">
            {services
              .filter((s) => (s.name + ' ' + s.specialty).toLowerCase().includes(query.toLowerCase()))
              .map((s) => (
                <button
                  className="listRow"
                  key={s.id}
                  onClick={() => {
                    remember()
                    edit(
                      sections.find((f) => f.label === serviceField)!,
                      [fields[serviceField], s.name].filter(Boolean).join('\n'),
                    )
                    close()
                  }}
                >
                  {s.name}
                  <span className="push">{s.price} ₽</span>
                </button>
              ))}
          </div>
        </Dialog>
      )}
      {modal === 'review' && (
        <Dialog title="Проверка предложений" close={close}>
          <p className="muted">Сверьте с расшифровкой и отметьте проверенные поля.</p>
          {pending.map((s) => (
            <label key={s.key} className="cl-review">
              <input
                type="checkbox"
                checked={review.includes(s.key)}
                onChange={(e) =>
                  checkReview(e.target.checked ? [...review, s.key] : review.filter((k) => k !== s.key))
                }
              />
              <span>
                <b>{s.key}</b>
                <p>{s.text}</p>
                <small>
                  {clock(s.line)} · {script[s.line]}
                </small>
              </span>
            </label>
          ))}
          <div className="row end">
            <button
              className="btn primary"
              disabled={!review.length}
              onClick={() => {
                decide(review, true)
                close()
              }}
            >
              Принять все проверенные · {review.length}
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'sign' && (
        <Dialog title="Подписание протокола" close={close}>
          <h3>
            {patient.name} · {doctor.name}
          </h3>
          <p className="muted">Учебная подпись. Перед завершением проверьте документ.</p>
          <Note note={record} />
          {missing.length > 0 && (
            <p className="cl-warn">Заполните обязательные поля · {missing.join(', ')}</p>
          )}
          {!filled && <p className="cl-warn">Добавьте сведения в протокол перед подписанием.</p>}
          {!!pending.length && (
            <p className="cl-warn">Неподтверждённые предложения исключены · {pending.length}</p>
          )}
          {!!plans.length && (
            <div className="cl-info">
              <b>В план лечения</b>
              {plans.map((p) => (
                <p key={p.id}>
                  {p.service} · до {dayLabel(p.day)}
                  {p.defaultDue ? ' (ориентировочно)' : ''}
                </p>
              ))}
            </div>
          )}
          <div className="row end">
            <button className="btn" onClick={close}>
              К редактированию
            </button>
            <button className="btn primary" disabled={!filled || !!missing.length} onClick={sign}>
              Подписать и завершить
            </button>
          </div>
        </Dialog>
      )}
      <aside className="dr-person panel">
        <button className="dr-profile" onClick={onPatient} title="Открыть карту пациента">
          <Avatar id={patient.id} size={48} />
          <span>
            <strong>{patient.name}</strong>
            <small>Карта № {10482 + patient.id}</small>
          </span>
          <ArrowUpRight size={16} />
        </button>
        <dl className="dr-details">
          <div>
            <dt>Дата рождения</dt>
            <dd>{patient.birth}</dd>
          </div>
          <div>
            <dt>Телефон</dt>
            <dd>{patient.phone}</dd>
          </div>
        </dl>
        <section className="dr-visit">
          <h3>
            <Stethoscope size={16} />
            Врач
          </h3>
          <div className="row">
            <Avatar kind="doctor" id={doctor.id} name={doctor.name} size={36} />
            <div>
              <strong>{doctor.name}</strong>
              <p>
                {doctor.specialty} · Каб. {doctor.room}
              </p>
            </div>
          </div>
          <p>Филиал «{doctor.branch}»</p>
          {visit && (
            <div className="dr-date">
              <CalendarClock size={15} />
              {dayLabel(visit.day)}, {time(visit.start)}
            </div>
          )}
        </section>
        <section className="dr-history">
          <h3>
            <History size={16} />
            История визитов
          </h3>
          {history.length === 0 && <p>Других визитов в карте нет</p>}
          {history.map((v) => {
            const d = doctors.find((d) => d.id === v.doctor)
            const note = clinic.records.find((r) => r.visitId === v.id)
            return (
              <details key={v.id}>
                <summary>
                  <small>
                    {dayLabel(v.day)} · {time(v.start)}
                  </small>
                  <strong>{d?.specialty || 'Приём'}</strong>
                  <span>{d?.name}</span>
                  <ChevronDown size={14} />
                </summary>
                <p>
                  {v.status} · {v.duration} мин
                </p>
                {d && (
                  <p>
                    {d.branch} · Каб. {d.room}
                  </p>
                )}
                {note && (
                  <button className="dr-previous" onClick={() => openNote(note)}>
                    Показать протокол
                    <ArrowUpRight size={13} />
                  </button>
                )}
              </details>
            )
          })}
        </section>
      </aside>

      <article className="dr-editor panel">
        <header>
          <div className="row">
            <h2>
              <FileText size={18} />
              {signed ? 'Протокол приёма' : 'Первичный приём'}
            </h2>
            {signed ? (
              <span className="push dr-save-state">Подписан · демо</span>
            ) : (
              <select
                className="cl-template push"
                aria-label="Шаблон протокола"
                value={template.id}
                onChange={(e) => {
                  remember()
                  setDraft({ ...draft, template: e.target.value })
                }}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            {!signed && (
              <button
                className="icon-btn"
                title="Конструктор шаблонов"
                onClick={() => app.set({ page: 'builder' })}
              >
                <Layers size={16} />
              </button>
            )}
          </div>
          {!signed && (
            <>
              <div className="dr-progress">
                <span className="draftBadge">Черновик</span>
                <span>
                  Заполнено {filled} из {sections.length}
                </span>
              </div>
              <div className="dr-meter">
                {sections.map(({ label: key }) => (
                  <i key={key} className={result[key]?.trim() ? 'filled' : ''} />
                ))}
              </div>
            </>
          )}
        </header>
        <div className="dr-fields" ref={note}>
          {signed ? (
            <Note note={signed} />
          ) : (
            sections.map((f, i) => {
              const key = f.label
              const suggestion = pending.find((s) => s.key === key)
              const accepted = decisions[key] === 'accepted' || decisions[key] === 'edited'
              const ref = available.find((s) => s.key === key)
              return (
                <section key={key}>
                  <div className="dr-label">
                    <label htmlFor={'dr-section-' + i}>
                      <span className="dr-number">{String(i + 1).padStart(2, '0')}</span>
                      {key}
                      {f.required ? ' *' : ''}
                    </label>
                    {['Назначения', 'План обследования', 'План лечения'].includes(key) && (
                      <button
                        className="dr-ref"
                        onClick={() => {
                          selectField(key)
                          search('')
                          open('service')
                        }}
                      >
                        <Plus size={12} />
                        Из прайса
                      </button>
                    )}
                    {(accepted || suggestion) && ref && (
                      <button
                        className="dr-ref"
                        onClick={() => showSource(ref.line)}
                        title="Показать исходную реплику"
                      >
                        <Sparkles size={12} />
                        {decisions[key] === 'edited' ? 'Изменено · ' : accepted && 'Принято · '}
                        {clock(ref.line)}
                      </button>
                    )}
                    {generated && !suggestion && !fields[key]?.trim() && !ref && <small>Нет данных</small>}
                  </div>
                  {suggestion && (
                    <div className="dr-suggestion">
                      <p>{suggestion.text}</p>
                      <div>
                        <button onClick={() => decide([key], true)}>
                          <Check size={14} />
                          {fields[key]?.trim() ? 'Дополнить' : 'Принять'}
                        </button>
                        <button onClick={() => decide([key], false)}>
                          <X size={14} />
                          Отклонить
                        </button>
                      </div>
                    </div>
                  )}
                  <Control
                    f={f}
                    id={'dr-section-' + i}
                    value={f.kind === fieldTypes[8] ? result[key] : fields[key]}
                    focus={remember}
                    change={(v) => edit(f, v)}
                  />
                </section>
              )
            })
          )}
        </div>
        <footer>
          <button className="icon-btn" title="Печать протокола" onClick={() => open('print')}>
            <Printer size={16} />
          </button>
          {signed ? (
            <button className="btn primary" onClick={() => app.set({ page: 'plans' })}>
              К плану лечения
              <ChevronRight size={15} />
            </button>
          ) : (
            <>
              <button
                className="icon-btn"
                title="Сравнить версии"
                onClick={() => {
                  selectVersion(0)
                  open('history')
                }}
              >
                <FileClock size={16} />
              </button>
              <button
                className="icon-btn"
                disabled={!undo.length || recording}
                title="Отменить действие"
                aria-label="Отменить действие"
                onClick={() => {
                  const prev = undo[undo.length - 1]
                  setDraft({
                    ...draft,
                    template: prev.template,
                    fields: prev.fields,
                    decisions: prev.decisions,
                  })
                  setUndo(undo.slice(0, -1))
                }}
              >
                <Undo2 size={16} />
              </button>
              <button
                className="btn"
                title={
                  saved
                    ? manualSave
                      ? 'Черновик сохранён'
                      : 'Автосохранение включено'
                    : 'Не удалось сохранить'
                }
                aria-label="Сохранить черновик"
                onClick={save}
              >
                <Save size={15} />
                Черновик
              </button>
              <button className="btn primary" disabled={recording} onClick={() => open('sign')}>
                <PenTool size={15} />
                Завершить приём
              </button>
            </>
          )}
        </footer>
      </article>

      <aside className="dr-assistant panel">
        <header>
          <h2>
            <Sparkles size={18} />
            ИИ-помощник
          </h2>
          <span>Демо</span>
        </header>
        {signed || !assistant ? (
          <div className="dr-hints">
            {signed ? (
              <>
                <h3>
                  <CircleCheck size={16} />
                  Протокол подписан
                </h3>
                <p className="note">Врач · {doctor.name}</p>
                <p>Дата приёма · {dayLabel(signed.day)}</p>
                <p>В плане лечения · {clinic.plans.filter((p) => p.source === signed.id).length}</p>
                <button className="btn note" onClick={onPatient}>
                  Открыть карту
                </button>
              </>
            ) : (
              <p>Помощник или доступ к протоколам отключён в ИИ-центре. Поля можно заполнить вручную.</p>
            )}
          </div>
        ) : (
          <>
            <div className="dr-recorder">
              {!generated && (
                <div className={'dr-audio' + (recording ? ' is-recording' : '')}>
                  <div className="dr-wave" aria-hidden="true">
                    {Array.from({ length: 48 }, (_, i) => (
                      <i
                        key={i}
                        style={
                          {
                            height: 4 + Math.abs(Math.sin(i * 0.21) * Math.sin(i * 1.41)) * 30,
                            animationDelay: -(i % 7) * 0.15 + 's',
                          } as CSSProperties
                        }
                      />
                    ))}
                  </div>
                  <span>{clock(lines)}</span>
                </div>
              )}
              {!lines && (
                <>
                  <button className="dr-action" onClick={start}>
                    <Mic size={16} />
                    Начать запись
                  </button>
                  <p>Учебный диалог о головной боли. Микрофон не используется.</p>
                </>
              )}
              {recording && (
                <div className="dr-controls">
                  <button className="dr-action" onClick={() => setRecording(false)}>
                    <Square size={13} fill="currentColor" />
                    Остановить
                  </button>
                  <button
                    className="icon-btn"
                    title="Показать весь диалог"
                    aria-label="Показать весь диалог"
                    onClick={() => {
                      setRecording(false)
                      setDraft({ ...draft, lines: script.length })
                    }}
                  >
                    <SkipForward size={16} />
                  </button>
                </div>
              )}
              {!recording && !!lines && !generated && (
                <>
                  {lines < script.length && (
                    <button className="dr-resume" onClick={start}>
                      <Play size={13} />
                      Продолжить запись
                    </button>
                  )}
                  {!available.length && lines === script.length && (
                    <p>Шаблон не содержит подходящих полей с ИИ-заполнением. Выберите другой шаблон.</p>
                  )}
                  {!!available.length && (
                    <button
                      className="dr-action"
                      onClick={() => {
                        setDraft({ ...draft, generated: true })
                        setSource(available[0].line)
                        jump(0)
                        addTask(
                          1,
                          'Сформировано предложений · ' + available.length,
                          'Учебный диалог · ' + lines + ' реплик',
                        )
                        if (reviewAllowed)
                          addTask(
                            2,
                            conflict
                              ? 'Расхождение в аллергологическом анамнезе'
                              : 'Проверены заполненные поля',
                            'Карта № ' +
                              (10482 + patient.id) +
                              ' · ' +
                              allergyDocs.length +
                              ' протоколов с данными об аллергии',
                          )
                      }}
                    >
                      <Sparkles size={15} />
                      Сформировать протокол
                    </button>
                  )}
                </>
              )}
              {generated && (
                <>
                  {pending.length > 0 ? (
                    <button
                      className="dr-next"
                      onClick={() => {
                        showSource(pending[0].line)
                        jump(sections.findIndex((f) => f.label === pending[0].key))
                      }}
                    >
                      На проверку · {pending.length}
                      <ChevronRight size={16} />
                    </button>
                  ) : (
                    <h3>
                      <CircleCheck size={16} />
                      Предложения проверены
                    </h3>
                  )}
                  {!!pending.length && (
                    <button
                      className="dr-resume"
                      onClick={() => {
                        checkReview([])
                        open('review')
                      }}
                    >
                      <CheckCheck size={15} />
                      Проверить все
                    </button>
                  )}
                  <p>
                    {pending.length
                      ? 'Нажмите на время рядом с полем, чтобы проверить источник.'
                      : 'В черновике только принятые предложения и записи врача.'}
                  </p>
                  {lines < script.length && (
                    <button className="dr-resume" onClick={start}>
                      <Play size={13} />
                      Продолжить запись
                    </button>
                  )}
                </>
              )}
            </div>
            {generated && reviewAllowed && (
              <details className="dr-alert" open={conflict}>
                <summary>{conflict ? 'Расхождение · Аллергии' : 'Что уточнить на приёме'}</summary>
                {conflict &&
                  allergyDocs.map((doc) => (
                    <button key={doc.id} onClick={() => openNote(doc)}>
                      {dayLabel(doc.day)} · {doc.fields.Аллергии}
                    </button>
                  ))}
                <p>
                  {conflict ? 'Уточните характер реакции на латекс.' : 'Были ли подобные эпизоды раньше?'}
                </p>
                <p>Что помогает облегчить боль?</p>
              </details>
            )}
            {!lines ? (
              <section className="dr-hints">
                <h3>Вопросы к пациенту</h3>
                {[
                  'Когда впервые появилась боль?',
                  'Как часто она повторяется?',
                  'Что помогает облегчить боль?',
                ].map((q) => (
                  <label key={q}>
                    <input type="checkbox" />
                    <span>{q}</span>
                  </label>
                ))}
              </section>
            ) : (
              <>
                <h3 className="dr-transcript-title">Расшифровка{recording && <span>Идёт запись</span>}</h3>
                <div className="dr-transcript" ref={transcript} aria-live="polite">
                  {script.slice(0, lines).map((text, i) => (
                    <div key={i} className={source === i ? 'dr-marked' : ''}>
                      <small>
                        <b>{i % 2 ? 'Пациент' : 'Врач'}</b>
                        {clock(i)}
                      </small>
                      <p>{text}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  )
}
export function Note({ note }: { note: RecordNote }) {
  return (
    <div className="cl-note">
      {Object.entries(note.fields).map(
        ([k, v]) =>
          v.trim() && (
            <div key={k}>
              <b>{k}</b>
              <p>{v}</p>
              {note.sources?.[k] && <small>Источник · {note.sources[k]}</small>}
            </div>
          ),
      )}
    </div>
  )
}
