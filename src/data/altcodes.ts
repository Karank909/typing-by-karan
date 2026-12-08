// Kruti Dev characters that are not on the keyboard: typed with Alt + numpad code (Windows).
// The code is the Windows-1252 value of the character the font draws as Hindi.
// Kruti Dev 010 Alt codes, as listed in the Nikhil Computer Typing Classes book (page 3).
// The glyph is the Windows-1252 character with that code; the Kruti Dev font draws it as Hindi.
const BOOK_ALT: [number, string, string][] = [
  [161, 'ँ', 'chandrabindu — चाँद'], [163, 'ख्र', 'as in the book'], [165, 'ञ / अ-shape', 'as in the book'],
  [170, '्र (ट्र)', 'rakar under ट / ड — राष्ट्र'], [171, 'त्र्', 'half tra'], [182, 'फ्', 'आधा फ'], [184, 'य्', 'आधा य'],
  [188, '(', 'bracket open'], [189, ')', 'bracket close'], [197, 'ऊ', 'बड़ा ऊ'], [204, 'द्द', 'गद्दी'], [205, 'ट्ट', 'खट्टा'],
  [206, 'ट्ठ', 'as in the book'], [216, 'क्र', 'क्रम'], [217, 'त्त', 'बत्ती'], [221, 'फ्र', 'फ्रांस'], [224, 'ह्न', 'चिह्न'],
  [225, 'ह्य', 'ब्रह्य'], [226, 'हृ', 'हृदय'], [227, 'ह्म', 'ब्रह्म'], [228, 'क्त', 'भक्त'], [233, 'न्न', 'अन्ना हजारे'],
  [243, 'स्त्र', 'स्त्री'], [183, 'ऽ', 'avagraha'], [207, 'ड्ड', 'गड्डा'], [212, 'ड्ढ', 'गड्ढ'], [214, 'झ्', 'आधा झ'],
  [231, 'प्र', 'प्रेम — same as i + z'], [222, '”', 'double comma'], [190, '=', 'as in the book'], [237, 'द्द', 'उद्देश्य'],
]
export const KD_ALT: { ch: string; hindi: string; note: string; code: number }[] =
  BOOK_ALT.map(([code, hindi, note]) => ({ ch: String.fromCharCode(code), hindi, note, code }))

export const kdCode = (ch: string) => 'Alt + 0' + String(ch.charCodeAt(0)).padStart(3, '0')

// Special Kruti Dev keys that students often can't find (no Alt needed).
export const KD_KEYS: { keys: string; typed: string; hindi: string }[] = [
  { keys: 'Shift + ;', typed: ':', hindi: 'रु' },
  { keys: 'Shift + 3', typed: '#', hindi: 'रू' },
  { keys: 'Shift + -', typed: '_', hindi: 'ऋ' },
  { keys: 'Shift + K', typed: 'K', hindi: 'ज्ञ' },
  { keys: 'Shift + J', typed: 'J', hindi: 'श्र' },
  { keys: '{ then k', typed: '{k', hindi: 'क्ष' },
  { keys: '=', typed: '=', hindi: 'त्र' },
  { keys: 'Shift + 0', typed: ')', hindi: 'द्ध' },
  { keys: 'Shift + \\', typed: '|', hindi: 'द्य' },
  { keys: 'Shift + ]', typed: '}', hindi: 'द्व' },
  { keys: 'Shift + Z', typed: 'Z', hindi: 'र्  (reph, after the letter)' },
  { keys: 'z', typed: 'z', hindi: '्र (rakar, after the letter)' },
  { keys: 'f (before the letter)', typed: 'f', hindi: 'ि (chhoti i)' },
  { keys: 'Shift + A', typed: 'A', hindi: '। (purn viram)' },
  { keys: ']', typed: ']', hindi: ', (comma)' },
  { keys: '-', typed: '-', hindi: '. (full stop)' },
  { keys: 'Shift + 7', typed: '&', hindi: '- (hyphen)' },
  { keys: '\\', typed: '\\', hindi: '? (question mark)' },
  { keys: '~', typed: '~', hindi: '् (halant)' },
  { keys: 'Shift + =', typed: '+', hindi: '़ (nukta) — ड़, ढ़' },
]

// Common Windows Alt codes for English typing / office work.
export const EN_ALT: { ch: string; code: string; name: string }[] = [
  { ch: '₹', code: 'Ctrl + Alt + 4', name: 'Rupee (Windows, English India keyboard)' },
  { ch: '©', code: 'Alt + 0169', name: 'Copyright' },
  { ch: '®', code: 'Alt + 0174', name: 'Registered' },
  { ch: '™', code: 'Alt + 0153', name: 'Trademark' },
  { ch: '°', code: 'Alt + 0176', name: 'Degree' },
  { ch: '±', code: 'Alt + 0177', name: 'Plus-minus' },
  { ch: '×', code: 'Alt + 0215', name: 'Multiply' },
  { ch: '÷', code: 'Alt + 0247', name: 'Divide' },
  { ch: '•', code: 'Alt + 0149', name: 'Bullet' },
  { ch: '–', code: 'Alt + 0150', name: 'En dash' },
  { ch: '—', code: 'Alt + 0151', name: 'Em dash' },
  { ch: '‘', code: 'Alt + 0145', name: 'Left single quote' },
  { ch: '’', code: 'Alt + 0146', name: 'Right single quote' },
  { ch: '“', code: 'Alt + 0147', name: 'Left double quote' },
  { ch: '”', code: 'Alt + 0148', name: 'Right double quote' },
  { ch: '…', code: 'Alt + 0133', name: 'Ellipsis' },
  { ch: '€', code: 'Alt + 0128', name: 'Euro' },
  { ch: '£', code: 'Alt + 0163', name: 'Pound' },
  { ch: '§', code: 'Alt + 0167', name: 'Section (law)' },
  { ch: '¶', code: 'Alt + 0182', name: 'Paragraph' },
  { ch: '½', code: 'Alt + 0189', name: 'Half' },
  { ch: '¼', code: 'Alt + 0188', name: 'Quarter' },
  { ch: '¾', code: 'Alt + 0190', name: 'Three quarters' },
  { ch: '²', code: 'Alt + 0178', name: 'Squared' },
  { ch: '³', code: 'Alt + 0179', name: 'Cubed' },
  { ch: 'µ', code: 'Alt + 0181', name: 'Micro' },
]
