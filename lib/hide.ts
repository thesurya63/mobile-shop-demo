// Takes phone, ID, card and bank numbers out of a message. The browser does it before sending,
// and the server does it again before the assistant reads it and before it is saved.

/** What stands in place of a hidden number, in every language. */
export const HIDDEN = '[•••]'

/** Telugu, Hindi and wide digits become 0 to 9. */
export const plainDigits = (text: string) =>
  text.normalize('NFKC').replace(/[\u0966-\u096f\u0c66-\u0c6f]/g, (d) => String((d.codePointAt(0)! - 6) & 15))

const digitWord =
  'zero|one|two|three|four|five|six|seven|eight|nine|oh|double|triple|sunna|okati|rendu|moodu|mudu|nalugu|aidu|aaru|edu|enimidi|tommidi|సున్నా|ఒకటి|రెండు|మూడు|నాలుగు|ఐదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది'

const patterns: RegExp[] = [
  // Email and UPI
  /[\p{L}\d._+-]+\s?@\s?[\p{L}\d.-]+/gu,
  // PAN, also inside a GST number, then a bank's IFSC
  /(?<![a-z])\d{0,2}[a-z]{5}[\s-]?\d{4}[\s-]?[a-z](?:\d?z?\d?)(?![a-z\d])/gi,
  /(?<![a-z\d])[a-z]{4}0[a-z\d]{6}(?![a-z\d])/gi,
  // Voter ID and passport
  /(?<![a-z\d])[a-z]{1,3}[\s-]?\d{7}(?!\d)/gi,
  // Nine or more digits together or in groups: phone, Aadhaar, card, account and licence numbers
  /(?<![\p{L}\d])(?:[a-z]{2}-?)?(?:\+\s?)?\(?\d(?:[\s\-./()_,]{0,3}\d){8,}/giu,
  // A shorter number, when the words before it say what it is
  /(?<=(?:aadha?ar|adhar|ఆధార్|\bcvv|\botp|\bupi pin|ఓటీపీ|a\/c|account|ఖాతా|card (?:no|number)|కార్డు నంబర్|phone (?:no|number)|mobile (?:no|number)|ఫోన్ నంబర్)[^\d\n]{0,20})\d(?:[\s-]?\d){2,}/giu,
  // A number said in words
  new RegExp(`(?<![\\p{L}\\p{M}])(?:(?:${digitWord})[\\s,-]+){7,}(?:${digitWord})(?![\\p{L}\\p{M}])`, 'giu'),
]
/** An amount such as 1,64,900, which must stay. */
const amount = /(?<![\d,])\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,]|\s?-?\d{4})/g

export function hideNumbers(message: string): { text: string; hidden: boolean } {
  const kept: string[] = []
  // Amounts step aside first, so that two of them side by side do not look like a phone number.
  let text = plainDigits(message).replace(amount, (a) => (a.replaceAll(',', '').length > 8 ? a : `\ue000${String.fromCharCode(0xe100 + kept.push(a) - 1)}\ue001`))
  const before = text
  for (const pattern of patterns) text = text.replace(pattern, HIDDEN)
  const hidden = text !== before
  return { text: text.replace(/\ue000(.)\ue001/g, (_, i: string) => kept[i.charCodeAt(0) - 0xe100]!), hidden }
}
