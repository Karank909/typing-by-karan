import { useEffect, useState, type ReactNode } from 'react'

import { t, useUiLang } from '../lib/i18n'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import {
  faHouse, faKeyboard, faGraduationCap, faTriangleExclamation, faBookOpen, faChartLine, faHashtag, faGear, faShieldHalved,
  faBolt, faFire, faPlay, faCopy, faCheck, faBullseye, faClock, faEye, faEyeSlash, faVolumeHigh, faVolumeXmark, faRotateRight,
  faArrowRight, faArrowLeft, faLock, faLockOpen, faStar, faTrophy, faPenToSquare, faTrash, faMagnifyingGlass, faFileImport,
  faDownload, faUpload, faUsers, faUser, faUserPlus, faBullhorn, faSliders, faFileLines, faRightFromBracket, faRightToBracket, faMoon, faSun,
  faFont, faLanguage, faListCheck, faCircleCheck, faCircleXmark, faCrosshairs, faStopwatch, faFlagCheckered, faXmark, faPaperPlane,
  faHighlighter, faBook, faClipboardCheck, faRepeat, faWandMagicSparkles, faChalkboardUser, faKey, faUserSlash, faEraser, faCirclePlus,
  faArrowsRotate, faRoute, faWifi, faCamera, faGauge, faPercent, faListOl, faCalendarDay, faMedal, faSpellCheck, faFileExport, faBars, faCircleInfo, faPrint, faClipboardList,
  faPhone, faLocationDot, faEnvelope, faLaptop, faIdCard, faUserGraduate, faMapLocationDot, faAward, faHouseLaptop, faQuoteLeft, faBuilding, faWallet, faCalendarDays, faHeartPulse, faImage, faBug,
} from '@fortawesome/free-solid-svg-icons'
import { faWhatsapp, faInstagram, faYoutube } from '@fortawesome/free-brands-svg-icons'

/** Font Awesome icons used across the app, by short name. */
const ICONS: Record<string, IconDefinition> = {
  home: faHouse, guide: faRoute, online: faWifi, camera: faCamera, test: faKeyboard, practice: faKeyboard, lessons: faGraduationCap, mistakes: faTriangleExclamation, library: faBookOpen,
  progress: faChartLine, altcodes: faHashtag, settings: faGear, admin: faShieldHalved, keyboard: faKeyboard, bolt: faBolt, flame: faFire,
  play: faPlay, copy: faCopy, check: faCheck, target: faBullseye, clock: faClock, eye: faEye, eyeoff: faEyeSlash, sound: faVolumeHigh,
  mute: faVolumeXmark, retry: faRotateRight, next: faArrowRight, back: faArrowLeft, lock: faLock, unlock: faLockOpen, star: faStar,
  trophy: faTrophy, edit: faPenToSquare, trash: faTrash, search: faMagnifyingGlass, import: faFileImport, download: faDownload,
  upload: faUpload, users: faUsers, user: faUser, adduser: faUserPlus, notice: faBullhorn, rules: faSliders, passage: faFileLines, logout: faRightFromBracket,
  login: faRightToBracket, moon: faMoon, sun: faSun, font: faFont, lang: faLanguage, tasks: faListCheck, ok: faCircleCheck, bad: faCircleXmark,
  focus: faCrosshairs, timer: faStopwatch, finish: faFlagCheckered, close: faXmark, send: faPaperPlane, highlight: faHighlighter, book: faBook,
  submit: faClipboardCheck, repeat: faRepeat, magic: faWandMagicSparkles, teacher: faChalkboardUser, key: faKey, disable: faUserSlash,
  eraser: faEraser, add: faCirclePlus, sync: faArrowsRotate, gauge: faGauge, percent: faPercent, list: faListOl, today: faCalendarDay,
  whatsapp: faWhatsapp, instagram: faInstagram, youtube: faYoutube, medal: faMedal, spell: faSpellCheck, export: faFileExport, menu: faBars, info: faCircleInfo, print: faPrint, ctsp: faClipboardList,
  phone: faPhone, pin: faLocationDot, mail: faEnvelope, laptop: faLaptop, form: faFileLines, idcard: faIdCard, grad: faUserGraduate, teach: faChalkboardUser, map: faMapLocationDot, award: faAward, homepc: faHouseLaptop, tick: faCircleCheck, bug: faBug, quote: faQuoteLeft, building: faBuilding, wallet: faWallet, calendar: faCalendarDays, heart: faHeartPulse, image: faImage, arrow: faArrowRight,
}


export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const ic = ICONS[name]
  if (!ic) return null
  return <FontAwesomeIcon icon={ic} style={{ fontSize: size, width: size * 1.15 }} className={className} aria-hidden="true" fixedWidth />
}

export function PageHead({ title, sub, icon, tone = 'blue', children }: { title: string; sub?: string; icon?: string; tone?: string; children?: ReactNode }) {
  const lang = useUiLang()
  return (
    <div className="page-head">
      <div className="ph-left">{icon && <span className={`ph-ic tone-${tone}`}><Icon name={icon} size={22} /></span>}<div><h1>{t(title, lang)}</h1>{sub && <p>{t(sub, lang)}</p>}</div></div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  )
}

export function Section({ title, sub, icon, children, right }: { title?: string; sub?: string; icon?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="section">
      {(title || right) && <div className="section-head"><div>{title && <h2>{icon && <Icon name={icon} size={16} className="sec-ic" />}{title}</h2>}{sub && <p className="muted small">{sub}</p>}</div>{right}</div>}
      {children}
    </section>
  )
}

/** Small coloured icon badge. */
export function Badge({ icon, tone = 'blue', size = 18 }: { icon: string; tone?: string; size?: number }) {
  return <span className={`badge-ic tone-${tone}`}><Icon name={icon} size={size} /></span>
}

/** Page numbers under a long list: « Prev · Page 2 of 7 (141) · Next ». Hidden when everything fits on one page. */
export function Pager({ page, pages, total, onPage, label = 'items' }: { page: number; pages: number; total?: number; onPage: (p: number) => void; label?: string }) {
  if (pages <= 1) return null
  const go = (p: number) => onPage(Math.min(pages, Math.max(1, p)))
  return (
    <div className="pager" role="navigation" aria-label="Pages">
      <button className="btn sm" disabled={page <= 1} onClick={() => go(1)} title="First page">«</button>
      <button className="btn sm" disabled={page <= 1} onClick={() => go(page - 1)}><Icon name="back" size={11} />Prev</button>
      <span className="pager-info">Page <b>{page}</b> of {pages}{total != null && <span className="muted"> · {total.toLocaleString('en-IN')} {label}</span>}</span>
      <button className="btn sm" disabled={page >= pages} onClick={() => go(page + 1)}>Next<Icon name="next" size={11} /></button>
      <button className="btn sm" disabled={page >= pages} onClick={() => go(pages)} title="Last page">»</button>
    </div>
  )
}

/** Split a list that is already in memory into pages. Goes back to page 1 when `reset` changes (a new filter or search). */
export function usePaged<T>(list: T[], size = 25, reset?: unknown) {
  const [page, setPage] = useState(1)
  useEffect(() => { setPage(1) }, [reset])
  const pages = Math.max(1, Math.ceil(list.length / size))
  const cur = Math.min(page, pages)
  return { items: list.slice((cur - 1) * size, cur * size), page: cur, pages, total: list.length, setPage }
}
