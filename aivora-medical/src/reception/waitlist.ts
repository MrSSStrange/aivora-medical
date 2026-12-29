import { doctors, type Visit } from '../model'
import { useApp } from '../store'

export function clearWaiting(v: Visit) {
  const s = useApp.getState(),
    d = doctors[v.doctor]
  if (v.status === 'Отменён') {
    const linked = s.threads.find((t) => t.booked === v.id)
    if (linked)
      s.changeThread(linked.id, {
        booked: undefined,
        request: undefined,
        editId: undefined,
        cancelId: undefined,
        choice: undefined,
        suggestion: undefined,
        summary: undefined,
        outcome: 'Отменено',
      })
    return
  }
  const waitlist = s.waitlist.filter(
    (w) =>
      !(
        w.patient === v.patient &&
        w.day === v.day &&
        w.specialty === d.specialty &&
        w.branch === d.branch &&
        v.start >= w.after
      ),
  )
  if (waitlist.length < s.waitlist.length) {
    const t = s.threads[v.patient]
    if (t && t.outcome === 'Лист ожидания') s.changeThread(t.id, { outcome: 'Записан', booked: v.id })
    s.set({ waitlist })
  }
}
