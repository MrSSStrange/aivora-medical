import {
  Bot,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  FileHeart,
  FilePenLine,
  Files,
  FlaskConical,
  GitFork,
  House,
  ListChecks,
  MessagesSquare,
  PanelsTopLeft,
  PhoneCall,
  Settings2,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useApp, type Page, type Role } from './store'
export const pages: Record<Page, string> = {
  home: 'Главная',
  desk: 'ИИ-регистратура',
  schedule: 'Расписание',
  patients: 'Пациенты',
  visits: 'Приёмы',
  chart: 'Электронная медицинская карта',
  doctor: 'Смарт-протоколы',
  builder: 'Конструктор протоколов',
  plans: 'План лечения',
  labs: 'Лаборатория',
  finance: 'Касса и финансы',
  insurance: 'ДМС',
  docs: 'Документы',
  communications: 'Коммуникации',
  automation: 'Автоматизация',
  analytics: 'Аналитика',
  agents: 'ИИ-центр',
  settings: 'Настройки',
}
export const icons: Record<Page, LucideIcon> = {
  home: House,
  desk: MessagesSquare,
  schedule: CalendarDays,
  patients: Users,
  visits: ClipboardList,
  chart: FileHeart,
  doctor: FilePenLine,
  builder: PanelsTopLeft,
  plans: ListChecks,
  labs: FlaskConical,
  finance: CreditCard,
  insurance: ShieldCheck,
  docs: Files,
  communications: PhoneCall,
  automation: GitFork,
  analytics: ChartNoAxesCombined,
  agents: Bot,
  settings: Settings2,
}
export const profiles: Record<Role, [string, string]> = {
  admin: ['Екатерина Мирова', 'Администратор'],
  doctor: ['Елена Морозова', 'Врач'],
  chief: ['Павел Зорин', 'Главный врач'],
  director: ['Михаил Сергеев', 'Директор клиники'],
}
export const roles = Object.keys(profiles) as Role[]
export const allowed: Record<Role, Page[]> = {
  admin: [
    'home',
    'desk',
    'schedule',
    'patients',
    'visits',
    'chart',
    'doctor',
    'plans',
    'finance',
    'insurance',
    'docs',
    'communications',
    'automation',
    'settings',
  ],
  doctor: [
    'home',
    'visits',
    'schedule',
    'patients',
    'chart',
    'doctor',
    'builder',
    'plans',
    'labs',
    'docs',
    'settings',
  ],
  chief: [
    'home',
    'visits',
    'schedule',
    'patients',
    'chart',
    'doctor',
    'builder',
    'plans',
    'labs',
    'docs',
    'communications',
    'analytics',
    'automation',
    'agents',
    'settings',
  ],
  director: Object.keys(pages) as Page[],
}
export function go(page: Page) {
  const s = useApp.getState()
  const role =
    page === 'doctor' && s.role === 'admin'
      ? 'doctor'
      : allowed[s.role].includes(page)
        ? s.role
        : page === 'desk'
          ? 'admin'
          : 'director'
  s.set({ role, page, modal: null, planId: undefined, ...(page === 'desk' ? { patient: s.thread } : {}) })
}
export function switchRole(role: Role) {
  useApp.setState({ role, modal: null, page: 'home' })
}
