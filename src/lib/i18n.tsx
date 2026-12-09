import { useSyncExternalStore } from 'react'

/** हिंदी / English for menus, buttons and page headings. Saved on this computer (each student chooses). */
export type UiLang = 'en' | 'hi'
const KEY = 'tbk-ui-lang'
let cur: UiLang = (() => { try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en' } catch { return 'en' } })()
const subs = new Set<() => void>()
export function setUiLang(l: UiLang) { cur = l; try { localStorage.setItem(KEY, l) } catch { /* ignore */ } document.documentElement.lang = l === 'hi' ? 'hi' : 'en'; subs.forEach(f => f()) }
export const useUiLang = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => cur)
export const uiLang = () => cur

const HI: Record<string, string> = {
  // menu
  'Home': 'होम', 'How to start': 'शुरुआत कैसे करें', 'Test': 'टेस्ट', 'CTSP': 'CTSP', 'Lessons': 'पाठ', 'My mistakes': 'मेरी गलतियाँ',
  'Passages': 'पैसेज', 'Progress': 'प्रगति', 'Alt codes': 'Alt कोड', 'Settings': 'सेटिंग्स', 'Admin': 'एडमिन',
  'Start': 'शुरुआत', 'Mistakes': 'गलतियाँ', 'Alt': 'Alt',
  'Practice': 'अभ्यास', 'Track': 'रिकॉर्ड', 'Account': 'खाता',
  // side foot
  'Night': 'रात', 'Day': 'दिन', 'Log out': 'लॉग आउट', 'Log in': 'लॉग इन', 'Saved online': 'ऑनलाइन सेव', 'Saving…': 'सेव हो रहा है…',
  'Offline — saves later': 'ऑफ़लाइन — बाद में सेव होगा', 'Student': 'छात्र',
  // page headings
  'New test': 'नया टेस्ट', 'CTSP practice': 'CTSP अभ्यास', 'Alt codes & special keys': 'Alt कोड और विशेष कुंजियाँ',
  'Pick a language, mode and passage. The timer starts with your first key.': 'भाषा, मोड और पैसेज चुनें। पहली कुंजी दबाते ही टाइमर शुरू होगा।',
  'Every wrong word is saved here automatically, with drills to fix it.': 'हर गलत शब्द यहाँ अपने-आप सेव होता है, उसे सुधारने के अभ्यास के साथ।',
  'Book pages, class passages, your own passages and Unicode ⇄ Kruti Dev converters.': 'किताब के पेज, क्लास पैसेज, आपके अपने पैसेज और यूनिकोड ⇄ कृतिदेव कन्वर्टर।',
  'Your practice day by day, and your speed and accuracy over time.': 'आपका रोज़ का अभ्यास, और समय के साथ आपकी स्पीड और शुद्धता।',
  'Appearance, font, test defaults, account and backup.': 'रूप-रंग, फ़ॉन्ट, टेस्ट की सेटिंग, खाता और बैकअप।',
  'Hold Alt, type the number on the numpad (Num Lock on), then release Alt. Works in MS Word, LibreOffice on Windows and in this app.': 'Alt दबाए रखें, नमपैड पर नंबर टाइप करें (Num Lock चालू), फिर Alt छोड़ें। यह Windows पर MS Word, LibreOffice और इस ऐप में काम करता है।',
  'Chhattisgarh computer typing skill test — type the printed paper on screen in 15 minutes. Only correct key depressions count.': 'छत्तीसगढ़ कंप्यूटर टाइपिंग स्किल टेस्ट — छपे हुए पेपर को 15 मिनट में स्क्रीन पर टाइप करें। केवल सही की-डिप्रेशन गिने जाते हैं।',
  'A step-by-step course. All lessons are open.': 'कदम-दर-कदम कोर्स। सभी पाठ खुले हैं।',
  // home
  'Good morning': 'सुप्रभात', 'Good afternoon': 'नमस्कार', 'Good evening': 'शुभ संध्या',
  'Target done for today — great work!': 'आज का लक्ष्य पूरा — बहुत बढ़िया!',
  // common buttons
  'Start test': 'टेस्ट शुरू करें', 'Back': 'वापस', 'Save': 'सेव करें', 'Retry': 'फिर से', 'Next': 'अगला', 'Close': 'बंद करें',
  'Menu language': 'मेनू की भाषा', 'More': 'और',
}
/** Translate a fixed English UI text; unknown texts stay in English. */
export function t(en: string, l: UiLang = cur): string {
  if (l !== 'hi') return en
  if (HI[en]) return HI[en]
  const m = /^A step-by-step course\. Pass each lesson \((.+)\) to unlock the next one\.$/.exec(en)
  if (m) return `कदम-दर-कदम कोर्स। अगला पाठ खोलने के लिए हर पाठ पास करें (${m[1]})।`
  const w = /^(\d+) more words to reach today's target$/.exec(en); if (w) return `आज के लक्ष्य तक ${w[1]} शब्द और`
  const mm = /^(\d+) minutes of practice left today$/.exec(en); if (mm) return `आज ${mm[1]} मिनट का अभ्यास बाकी`
  return en
}

/** The हिंदी / English switch. */
export function LangSwitch({ className = '' }: { className?: string }) {
  const l = useUiLang()
  return <div className={'ui-lang ' + className} role="group" aria-label="Menu language / मेनू की भाषा">
    <button className={l === 'hi' ? 'on' : ''} onClick={() => setUiLang('hi')}>हिंदी</button>
    <button className={l === 'en' ? 'on' : ''} onClick={() => setUiLang('en')}>English</button>
  </div>
}
