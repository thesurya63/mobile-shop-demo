// Saves a quote when the WhatsApp button is pressed. WhatsApp opens by itself, whatever happens here.
import { newCode, type Choice, type Quote } from '../lib/quote.ts'

const KEY = 'quotes'
const MOST = 10
const HOUR = 3_600_000
type Sent = { quote: string; code: string; at: number }

// A browser that keeps nothing still has this page's own list.
let kept: Sent[] = []
const codes = new Map<string, string>()
const nameOf = (quote: Quote) => JSON.stringify(quote)

/** The quotes this browser sent in the last hour. */
function sent(): Sent[] {
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Sent[]
  } catch { /* The page's own list is used. */ }
  return (kept = kept.filter((s) => s.at > Date.now() - HOUR))
}
function keep(list: Sent[]) {
  kept = list
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch { /* As above. */ }
}

/** The same quote keeps its code, so pressing twice gives one quote. */
export function codeFor(quote: Quote): string {
  const name = nameOf(quote)
  const code = codes.get(name) ?? sent().find((s) => s.quote === name)?.code ?? newCode()
  codes.set(name, code)
  return code
}

export function saveQuote(quote: Quote, choice: Choice) {
  const name = nameOf(quote)
  const code = codeFor(quote)
  const list = sent()
  if (list.some((s) => s.code === code) || list.length >= MOST) return
  keep([...list, { quote: name, code, at: Date.now() }])
  const forget = () => keep(sent().filter((s) => s.code !== code))
  const seen = { price: quote.price, total: quote.total, monthly: quote.amounts?.monthly ?? null }
  // "keepalive" lets it finish while the phone changes to WhatsApp.
  fetch('/api/quotes', { method: 'POST', keepalive: true, body: JSON.stringify({ code, choice, seen }) }).then((answer) => { if (!answer.ok) forget() }, forget)
}
