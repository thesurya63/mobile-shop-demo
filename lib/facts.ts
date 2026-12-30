// Finds every rupee amount, percent and month count in a text, in English, Telugu, or Telugu in English letters.
// The assistant's answer may use only the ones its tools returned or the customer typed.
import { plainDigits } from './hide.ts'

export type Kind = 'money' | 'percent' | 'months' | 'number' | 'no interest'
export type Fact = { kind: Kind; value: number; written: string; /** The 17 of "iPhone 17" */ model?: true }

const small: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  సున్నా: 0, ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, అయిదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9, పది: 10, పదకొండు: 11, పన్నెండు: 12, పదమూడు: 13, పద్నాలుగు: 14,
  పదిహేను: 15, పదహారు: 16, పదిహేడు: 17, పద్దెనిమిది: 18, పంతొమ్మిది: 19, ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
  okati: 1, oka: 1, rendu: 2, moodu: 3, mudu: 3, nalugu: 4, aidu: 5, aaru: 6, edu: 7, enimidi: 8, tommidi: 9, padi: 10, padakondu: 11, pannendu: 12, padihenu: 15, paddenimidi: 18, iravai: 20, muppai: 30, nalabhai: 40, yabhai: 50,
}
const large: Record<string, number> = {
  hundred: 100, thousand: 1000, k: 1000, lakh: 100_000, lakhs: 100_000, lac: 100_000, crore: 10_000_000, crores: 10_000_000,
  వంద: 100, వందలు: 100, వందల: 100, వెయ్యి: 1000, వేలు: 1000, వేల: 1000, లక్ష: 100_000, లక్షలు: 100_000, లక్షల: 100_000, కోటి: 10_000_000, కోట్లు: 10_000_000, కోట్ల: 10_000_000,
  veyyi: 1000, velu: 1000, vela: 1000, laksha: 100_000, lakshalu: 100_000, lakshala: 100_000,
}
const own = (table: Record<string, number>, word: string) => (Object.hasOwn(table, word) ? table[word]! : undefined)

/** "ఇరవైనాలుగు" is 24, written as one word. */
function smallWord(word: string): number | undefined {
  const known = own(small, word)
  if (known !== undefined) return known
  for (const [tens, value] of Object.entries(small)) {
    if (value < 20 || value % 10 || !word.startsWith(tens)) continue
    const rest = own(small, word.slice(tens.length))
    if (rest !== undefined && rest > 0 && rest < 10) return value + rest
  }
  return undefined
}

const token = /\d+(?:,\d+)*(?:\.\d+)?|[\p{L}\p{M}]+|[₹%]|\/-|\S/gu
const currency = /^(?:₹|rs|inr|rupees?|రూ|రూపాయ.*|rupayal.*)$/u
const after: [Exclude<Kind, 'number' | 'no interest'>, RegExp, number][] = [
  ['percent', /^(?:%|percent|per ?cent|శాతం|satam|shatam)$/u, 1],
  ['money', /^(?:\/-|rs|inr|rupees?|రూ|రూపాయ.*|rupayal.*)$/u, 1],
  ['months', /^(?:months?|mos?|mths?|నెల|నెలల.*|నెలలు.*|nelal.*|nela)$/u, 1],
  ['months', /^(?:years?|yrs?|సంవత్సర.*|ఏడాది|ఏళ్ల.*|ఏళ్లు|samvatsar.*|yell?a)$/u, 12],
]
const modelWord = /^(?:i|iphone|ifone|ఐఫోన్|galaxy|గెలాక్సీ|s|ఎస్|air|watch|pro|duo)$/u
/** An unknown interest must never be called zero, so this is its own kind. */
const noInterest = /(?<![\p{L}\p{M}])(?:zero|no|without(?: any)?|free of)[\s-]*interest(?!\p{L})|interest[\s-]*free|(?:సున్నా\s*వడ్డీ)|వడ్డీ\s*(?:లేదు|లేకుండా|లేని|ఉండదు|లేవు)|vaddi\s*(?:ledu|lekunda|leni|undadu)|(?<![\d.])0\s*%\s*(?:interest|వడ్డీ|vaddi)|₹\s*0\s*(?:interest|వడ్డీ|vaddi)|(?:interest|వడ్డీ|vaddi)(?: rate)?\s*(?:is|:|=)?\s*(?:0\s*%|₹\s*0(?![\d,]))/giu

export function factsIn(text: string): Fact[] {
  const clean = plainDigits(text).toLowerCase().replace(/[\u200b-\u200d]/g, '')
  const facts: Fact[] = [...clean.matchAll(noInterest)].map((m) => ({ kind: 'no interest', value: 0, written: m[0] }))
  const tokens = clean.match(token) ?? []

  for (let i = 0; i < tokens.length; ) {
    // Reads one number: digits, words, or both, such as "1.5 lakh" or "twenty four thousand".
    const start = i
    let total = 0
    let part: number | null = null
    let byWords = true
    let grew = false
    for (; i < tokens.length; i++) {
      const word = tokens[i]!
      if (/^\d/.test(word)) {
        if (part !== null) break
        part = Number(word.replaceAll(',', ''))
        byWords = false
        continue
      }
      const times = own(large, word)
      if (times !== undefined && (part !== null || (word !== 'k' && times >= 100))) {
        grew = true
        if (times === 100) part = (part ?? 1) * 100
        else {
          total += (part ?? 1) * times
          part = null
        }
        continue
      }
      const value = smallWord(word)
      if (value !== undefined && (part === null || (byWords && value < 100 && part % 100 === 0) || (byWords && value > 0 && value < 10 && part % 10 === 0 && part % 100 >= 20))) {
        part = (part ?? 0) + value
        continue
      }
      if ((word === '-' || word === 'and') && byWords && part !== null && smallWord(tokens[i + 1] ?? '') !== undefined) continue
      break
    }
    if (i === start) {
      i++
      continue
    }
    const value = Math.round((total + (part ?? 0)) * 1000) / 1000
    const written = tokens.slice(start, i).join(' ')
    const skip = (at: number) => (/^[-–.)]$/.test(tokens[at] ?? '') ? at + 1 : at)
    if (currency.test(tokens[start - 1] ?? '') || (tokens[start - 1] === '.' && currency.test(tokens[start - 2] ?? ''))) {
      facts.push({ kind: 'money', value, written })
      continue
    }
    const next = tokens[skip(i)] ?? ''
    const unit = after.find(([, pattern]) => pattern.test(next))
    if (unit) facts.push({ kind: unit[0], value: value * unit[2], written: `${written} ${next}` })
    // "One" and "ఒక" on their own are only words, but a large number in words is an amount.
    else if (!byWords || (grew && value >= 1000)) facts.push({ kind: 'number', value, written, ...(modelWord.test(tokens[start - 1] ?? '') ? { model: true as const } : {}) })
  }
  return facts
}

/** The amounts, percents, months and other numbers in the answer that no tool returned and the customer did not type.
    A bare number in a tool's result, such as the 17 of a model, says nothing about months or money. The customer's may. */
export function unknownFacts(answer: string, from: { tools: string[]; customer: string[] }): Fact[] {
  const tools = from.tools.flatMap(factsIn)
  const customer = from.customer.flatMap(factsIn)
  const same = (f: Fact, k: Fact) => k.value === f.value && (f.kind === 'number' || k.kind === f.kind)
  return factsIn(answer).filter((f) => !tools.some((k) => same(f, k)) && !customer.some((k) => (same(f, k) && f.kind !== 'no interest') || (k.kind === 'number' && !k.model && k.value === f.value && f.kind !== 'no interest')))
}
