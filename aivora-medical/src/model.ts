import { addDays, format } from 'date-fns'
import { ru } from 'date-fns/locale'

import { disciplines, fees, services } from './catalog'
export { services }
export type Patient = { id: number; name: string; birth: string; phone: string }
export type Doctor = { id: number; name: string; specialty: string; room: string; branch: string }
export type Slot = { doctor: number; day: number; start: number; service?: number; duration?: number }
export type Visit = Slot & { id: string; patient: number; duration: number; status: string; service?: number }
export const today = () => format(new Date(), 'yyyy-MM-dd')
export const dayLabel = (day: number) => format(addDays(new Date(), day), 'd MMMM', { locale: ru })
export const time = (start: number) =>
  [Math.floor(start / 60), start % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w.charAt(0))
    .slice(0, 2)
    .join('')
export const branches = ['Центральный', 'Северный', 'Парковый']
const names = [
  'Анна Смирнова',
  'Михаил Орлов',
  'Мария Соколова',
  'Игорь Белов',
  'Ольга Кузнецова',
  'Денис Ковалёв',
  'Дарья Цветкова',
  'Алексей Ларин',
  'Кира Власова',
  'Софья Миронова',
  'Лев Чернов',
  'Елена Носова',
  'Кирилл Баранов',
  'Пётр Корнев',
  'Дмитрий Поляков',
  'Алёна Савина',
  'Алина Степанова',
  'Вера Зайцева',
  'Никита Панов',
  'Олег Быков',
  'Светлана Леонова',
  'Егор Алексеев',
  'Юлия Андреева',
  'Полина Козлова',
  'Роман Седов',
  'Инна Титова',
  'Алиса Гришина',
  'Евгения Петрова',
  'Максим Воронин',
  'Семён Антонов',
  'Дарья Круглова',
  'Владимир Громов',
  'Лариса Иванова',
  'Алла Мирная',
  'Глеб Попов',
  'Оксана Фомина',
  'Илья Мельников',
  'Виктор Борисов',
  'Павел Васильев',
  'Сергей Климов',
  'Елена Лебедева',
  'Антон Крюков',
  'Василиса Гусева',
  'Александр Романов',
  'Наталья Рыбакова',
  'Пётр Куликов',
  'Кристина Фёдорова',
  'Алиса Рогова',
  'Яков Лазарев',
  'Алина Крылова',
]
const female = [
  'Виктория',
  'Ирина',
  'Варвара',
  'Маргарита',
  'Елизавета',
  'Майя',
  'Нина',
  'Яна',
  'Людмила',
  'Олеся',
  'Валерия',
  'Диана',
  'Тамара',
  'Милана',
  'Арина',
]
const male = [
  'Артур',
  'Леонид',
  'Евгений',
  'Ярослав',
  'Арсений',
  'Станислав',
  'Владислав',
  'Борис',
  'Тимур',
  'Мирон',
  'Вадим',
  'Степан',
  'Иван',
  'Юрий',
  'Матвей',
]
for (const family of [
  'Киселёв',
  'Пахомов',
  'Беляев',
  'Соловьёв',
  'Волков',
  'Чернышёв',
  'Лукин',
  'Калинин',
  'Литвинов',
  'Лебедев',
  'Прохоров',
  'Ершов',
  'Михайлов',
  'Краснов',
  'Рыжов',
]) {
  female.forEach((f, i) => names.push(f + ' ' + family + 'а', male[i] + ' ' + family))
}
export const patients: Patient[] = names.map((name, id) => ({
  id,
  name,
  birth:
    id === 0
      ? '14.05.1992'
      : format(
          new Date(
            id >= 455 ? new Date().getFullYear() - 7 - (id % 10) : 1969 + (id % 35),
            id % 12,
            (id % 27) + 1,
          ),
          'dd.MM.yyyy',
        ),
  phone:
    '+7 (000) 555-' +
    String(Math.floor((124 + id) / 100)).padStart(2, '0') +
    '-' +
    String((24 + id) % 100).padStart(2, '0'),
}))
const staff = [
  'Елена Морозова',
  'Андрей Волков',
  'Ольга Демидова',
  'Павел Зорин',
  'Юлия Зотова',
  'Ирина Белова',
  'Леонид Котов',
  'Софья Каримова',
  'Алексей Миронов',
  'Анна Петрова',
  'Марина Семёнова',
  'Олег Кротов',
  'Любовь Комарова',
  'Данил Борисов',
  'Мария Жукова',
  'Богдан Орехов',
  'Светлана Данилова',
  'Ксения Лапина',
  'Антон Ростов',
  'Аделина Барсова',
  'Марта Филатова',
  'Андрей Чижов',
  'Дарья Андреева',
  'Александр Леонов',
  'Олег Никитин',
  'Ксения Мамонова',
  'Кирилл Томов',
  'Яна Громова',
  'Сергей Бахтин',
  'Татьяна Сафина',
]
export const specialties = disciplines
const profile = [
  0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10,
]
export const doctors: Doctor[] = staff.map((name, id) => ({
  id,
  name,
  specialty: specialties[profile[id]],
  room: String(201 + (id % 10)),
  branch: branches[Math.floor(id / 10)],
}))
export const price = (doctor: number) => fees[profile[doctor]]
export const primaryService = (doctor: number) => services[profile[doctor] * 20]
export const isAbsent = (doctor: number, day: number) =>
  doctor >= 2 && day >= -90 && (doctor + day * 3 + 1000) % 23 === 0
export const money = (x: number) => x.toLocaleString('ru-RU') + ' ₽'
export const statuses = [
  'Записан',
  'Подтверждён',
  'Ожидает подтверждения',
  'Прибыл',
  'На приёме',
  'Завершён',
  'Отменён',
  'Не явился',
]

export function sampleVisits() {
  const result: Visit[] = []
  let seed = 2179
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let day = -90; day <= 30; day++) {
    const used = new Set<number>()
    for (const d of doctors) {
      if (isAbsent(d.id, day)) continue
      const dense = day >= -1 && day <= 2
      const count = dense ? 24 : 1 + Number(random() < 0.29)
      for (let j = 0; j < count; j++) {
        const i = dense ? j : Math.floor(random() * 24)
        if (i === 8 || i === 9 || (dense && random() < 0.3) || (day === 1 && d.id < 2 && i >= 16)) continue
        const start = 540 + i * 30
        const duration =
          i !== 7 && i < 23 && !(day === 1 && d.id < 2 && i === 15) && random() < 0.19 ? 60 : 30
        if (
          !dense &&
          result
            .slice(-2)
            .some(
              (v) =>
                v.doctor === d.id &&
                v.day === day &&
                v.start < start + duration &&
                v.start + v.duration > start,
            )
        )
          continue
        const child = d.specialty === 'Педиатр'
        const gynecology = d.specialty === 'Гинеколог'
        const first = child ? 455 : 1,
          span = child ? 45 : day < 0 ? 414 : 454
        let patient = first + Math.floor(random() * span)
        let attempts = 0
        while (used.has(patient) || (gynecology && !(patient >= 50 && patient % 2 === 0))) {
          patient = first + ((patient - first + 1) % span)
          if (++attempts >= span) break
        }
        if (attempts >= span) continue
        used.add(patient)
        const chance = random()
        const status =
          day < 0
            ? chance < 0.08
              ? 6
              : chance < 0.13
                ? 7
                : 5
            : day === 0 && i < 14
              ? chance < 0.85
                ? 5
                : 3
              : chance < 0.45
                ? 0
                : chance < 0.8
                  ? 1
                  : 2
        result.push({
          doctor: d.id,
          day,
          start,
          duration,
          id: [day, d.id, i].join('-'),
          patient,
          status: statuses[status],
          service: profile[d.id] * 20 + Number(random() < 0.35),
        })
        if (dense && duration === 60) j++
      }
    }
  }
  result.push(
    {
      id: 'prev',
      doctor: 2,
      patient: 0,
      day: -38,
      start: windows(result, 2, -38, 600, 0)[0],
      duration: 30,
      status: 'Завершён',
    },
    { id: 'prev2', doctor: 4, patient: 0, day: -97, start: 930, duration: 30, status: 'Завершён' },
  )
  return result
}
export const initialVisits = sampleVisits()
export function conflict(visits: Visit[], slot: Slot, duration = 30, patient?: number, id?: string) {
  if (isAbsent(slot.doctor, slot.day)) return 'Врач отсутствует в этот день'
  const end = slot.start + duration
  if (slot.start < 540 || end > 1260 || (slot.start < 840 && end > 780))
    return 'Время вне смены или пересекает перерыв'
  const other = visits.find(
    (v) =>
      v.day === slot.day &&
      v.id !== id &&
      v.status !== 'Отменён' &&
      v.start < end &&
      v.start + v.duration > slot.start &&
      (v.doctor === slot.doctor || v.patient === patient),
  )
  if (other) return other.doctor === slot.doctor ? 'Врач уже занят' : 'Пациент уже записан на это время'
}
export function windows(
  visits: Visit[],
  doctor: number,
  day: number,
  after: number,
  patient: number,
  duration = 30,
  id?: string,
) {
  return Array.from({ length: 24 }, (_, i) => 540 + i * 30).filter(
    (start) => start >= after && !conflict(visits, { doctor, day, start }, duration, patient, id),
  )
}
