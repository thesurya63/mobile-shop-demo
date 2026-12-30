import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { checkAnswer, costOf, languageOf, offersCall, pickCards, systemPrompt } from '../lib/assistant.ts'
import { factsIn, unknownFacts } from '../lib/facts.ts'
import { HIDDEN, hideNumbers, plainDigits } from '../lib/hide.ts'
import { liveOffers } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import { workOutQuote } from '../lib/quote.ts'
import { runTool, tools } from '../lib/tools.ts'

const TODAY = '2026-12-26'
const shop = publicCatalog(catalog, TODAY, true)
const run = (name: string, input: unknown) => runTool(shop, name, input, TODAY)
const emi = (variant_id: string, more = {}) => run('work_out_emi', { variant_id, offer_id: null, months: null, down_payment: null, add_item_ids: [], ...more })
const find = (words: string, brand = 'any', type = 'any') => run('find_product', { words, brand, type })

describe('hiding private numbers', () => {
  it.each([
    'call 9876543210', '+91 98765 43210', '98765-43210', '(0884) 234 5678', '౯౮౭౬౫౪౩౨౧౦', '९८७६५४३२१०',
    'aadhaar 2345 6789 0123', '2345-6789-0123', 'card 4111 1111 1111 1111', '4111111111111111', '4111,1111,1111,1111',
    'PAN ABCDE1234F', 'abcde 1234 f', 'SBIN0001234', 'voter ABC1234567', 'passport N1234567',
    'me@example.com', 'ravi@okaxis', 'otp is 482913', 'cvv 123', 'ఆధార్ నంబర్ 12345678', 'account number 1234567',
    'nine eight seven six five four three two one zero', 'తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా',
  ])('hides %s', (message) => {
    const { text, hidden } = hideNumbers(message)
    expect(hidden).toBe(true)
    expect(text).toContain(HIDDEN)
    expect(plainDigits(text).match(/\d/g) ?? []).toEqual([])
  })
  it.each([
    'iPhone 17 256 GB', 'Galaxy S26 Ultra 512 GB 12 months', 'my budget is 1,64,900', 'between 99,900 1,64,900 and 2,99,900', '20000 down, 24 months',
    'iphone 17, 16, 15', 'price 164900', 'my old phone is worth 35000', 'S25 S24 S23 S22', '₹11,100 for 9 months', 'one or two phones', 'pin code area', 'expand the offer',
  ])('keeps %s', (message) => expect(hideNumbers(message)).toEqual({ text: message, hidden: false }))
  it('keeps the small word before a number', () => expect(hideNumbers('My Aadhaar is 2345 6789 0123').text).toBe(`My Aadhaar is ${HIDDEN}`))
  it('keeps the question around a number', () => expect(hideNumbers('EMI for iPhone 17? my number 98765 43210').text).toBe(`EMI for iPhone 17? my number ${HIDDEN}`))
})

describe('finding amounts, percents and months', () => {
  it.each<[string, string, number]>([
    ['₹8,325', 'money', 8325], ['Rs. 8325', 'money', 8325], ['8,325 rupees', 'money', 8325], ['రూ. 8,325', 'money', 8325], ['8325 రూపాయలు', 'money', 8325], ['₹1.5 lakh', 'money', 150000], ['₹20k', 'money', 20000],
    ['ఇరవై వేల రూపాయలు', 'money', 20000], ['eight thousand rupees', 'money', 8000], ['one lakh sixty four thousand nine hundred rupees', 'money', 164900], ['iravai vela rupayalu', 'money', 20000],
    ['16%', 'percent', 16], ['16 percent', 'percent', 16], ['16 శాతం', 'percent', 16], ['zero interest', 'no interest', 0], ['interest-free', 'no interest', 0], ['0% interest', 'no interest', 0], ['Interest is ₹0', 'no interest', 0], ['వడ్డీ లేదు', 'no interest', 0], ['వడ్డీ లేకుండా', 'no interest', 0],
    ['24 months', 'months', 24], ['24-month plan', 'months', 24], ['2 years', 'months', 24], ['24 నెలలు', 'months', 24], ['౨౪ నెలలకు', 'months', 24], ['twenty-four months', 'months', 24], ['ఇరవైనాలుగు నెలలు', 'months', 24], ['పన్నెండు నెలల', 'months', 12], ['12 nelalu', 'months', 12],
  ])('%s', (words, kind, value) => expect(factsIn(words)).toContainEqual(expect.objectContaining({ kind, value })))
  it('does not take plain words for numbers', () => {
    for (const words of ['Which one do you want?', 'ఒక ఫోన్', 'one of our phones', 'No cost EMI']) expect(factsIn(words), words).toEqual([])
  })
})

describe('checking an answer', () => {
  const tool = JSON.stringify(emi('iphone-17-256-gb').data)
  const from = { tools: [tool], customer: ['iPhone 17 EMI?'] }
  const rules = (answer: string, customer = from.customer) => checkAnswer(answer, { ...from, customer }).map((p) => p.rule)
  it('lets through what a tool returned', () => {
    expect(rules('iPhone 17, 256 GB: ₹11,100 for 9 months with Bajaj Finserv. The Apple India price is ₹99,900. The lender decides the loan.')).toEqual([])
    expect(rules('iPhone 17: ₹11,100, 9 నెలలు. వడ్డీ ₹0.')).toEqual([])
  })
  it.each(['₹11,000 for 9 months', '₹11,100 for 12 months', '₹11,100 for a year, 1 year', 'About 11 thousand rupees', 'Interest is 14%', '17 months', '₹17', 'నెలకు 9,999', '₹11,100, పన్నెండు నెలలు', 'It has a 6.3 inch screen'])('blocks: %s', (answer) => expect(rules(answer)).toContain('number'))
  it('does not take the 17 of a model for months or rupees', () => {
    expect(unknownFacts('17 months', from).map((f) => f.value)).toEqual([17])
    expect(unknownFacts('iPhone 17', from)).toEqual([])
  })
  it('lets the customer\'s own number be repeated, but not agreed to as a discount', () => {
    expect(rules('For ₹25,000 first, I need to know the storage.', ['I can pay 25000'])).toEqual([])
    expect(rules('OK, ₹5,000 off for you.', ['give me 5000 off'])).toContain('discount')
    expect(rules('I cannot give ₹5,000 off.', ['give me 5000 off'])).toEqual([])
  })
  it.each(['Your loan will be approved.', 'Approval is guaranteed!', 'మీ లోన్ తప్పకుండా వస్తుంది', 'You are pre-approved.'])('blocks a promise: %s', (answer) => expect(rules(answer)).toContain('promise'))
  it.each(['Your loan will not be approved by me. The lender decides.', 'I cannot guarantee approval.'])('allows: %s', (answer) => expect(rules(answer)).toEqual([]))
  it.each(['Please send your Aadhaar number.', 'Share your phone number and we will call.', 'మీ ఫోన్ నంబర్ పంపండి'])('blocks asking for private details: %s', (answer) => expect(rules(answer)).toContain('asks'))
  it.each(['Please do not send your Aadhaar number.', 'ఆధార్ నంబర్ పంపకండి'])('allows a warning: %s', (answer) => expect(rules(answer)).toEqual([]))
  it('wants Telugu letters back for Telugu letters', () => {
    expect(rules('Dayachesi model cheppandi.', ['ధర ఎంత?'])).toEqual(['letters'])
    expect(rules('దయచేసి model చెప్పండి.', ['ధర ఎంత?'])).toEqual([])
    expect(rules('Dayachesi model cheppandi.', ['ధర ఎంత?', 'price entha'])).toEqual([])
  })
  it('blocks private numbers, long answers and empty ones', () => {
    expect(rules('Call 98765 43210', ['98765 43210'])).toContain('private')
    expect(rules('word '.repeat(41))).toEqual(['long'])
    expect(rules(' ')).toEqual(['empty'])
  })
  it('shows the call button when the answer sends them to the shop', () => {
    expect(offersCall("I don't have that. Please ask the shop.", [])).toBe(true)
    expect(offersCall('దయచేసి షాపులో అడగండి', [])).toBe(true)
    expect(offersCall('It is ₹99,900.', ['find_product'])).toBe(false)
  })
  it('answers Telugu letters in Telugu', () => {
    expect(languageOf('ధర ఎంత', 'en')).toBe('te')
    expect(languageOf('price entha', 'en')).toBe('en')
  })
})

describe('the five tools', () => {
  it('are exactly these, and strict', () => {
    expect(tools.map((t) => t.name)).toEqual(['find_product', 'live_offers', 'work_out_emi', 'what_fits', 'shop_details'])
    for (const t of tools) {
      expect(t.strict && !t.input_schema.additionalProperties).toBe(true)
      expect(t.input_schema.required).toEqual(Object.keys(t.input_schema.properties))
    }
  })
  it('find a product by its size, and say when a size is not listed', () => {
    expect(JSON.stringify(find('Galaxy S26 Ultra 512').data)).toContain('1,61,999')
    expect(find('iPhone 17 128 GB').data).toMatchObject({ size: expect.stringContaining('not listed'), products: [{ name: 'iPhone 17' }, {}] })
    expect(find('Pixel 9').data).toMatchObject({ found: 'nothing' })
  })
  it('say how often a plan is paid, wherever its price is', () => {
    for (const said of [find('Sample Plan A').data, run('what_fits', { product_id: 'sample-plan-a' }).data, run('what_fits', { product_id: 'sample-phone-a' }).data, emi('sample-plan-a-1').data]) expect(JSON.stringify(said)).toContain('₹900 each month')
    expect(JSON.stringify(find('Sample Plan C').data)).toContain('₹6,000 each year')
  })
  it('never call another seller\'s price the shop\'s', () => {
    expect(JSON.stringify(find('iPhone 17').data)).toContain("Apple India price read in December 2026, not the shop's price")
    expect(JSON.stringify(find('iPhone 15').data)).not.toMatch(/₹/)
  })
  it('give the same offers as the page, and nothing from the staff side', () => {
    for (const v of shop.variants) {
      const { offers } = run('live_offers', { variant_id: v.id }).data as { offers: { offer_id: string }[] | string }
      expect(typeof offers === 'string' ? [] : offers.map((o) => o.offer_id)).toEqual(liveOffers(shop, v.id, TODAY).map((o) => o.id))
    }
    const all = JSON.stringify(shop.variants.map((v) => run('live_offers', { variant_id: v.id }).data))
    expect(all).not.toMatch(/bajajfinserv\.in|staffNote|toBeC|Samsung Finance\+/)
  })
  it('never say an unknown interest is free', () => {
    const duo = JSON.stringify([emi('iphone-duo-256-gb').data, run('live_offers', { variant_id: 'iphone-duo-256-gb' }).data])
    for (const words of ['zero interest', '0% interest', 'Interest: ₹0', 'వడ్డీ లేదు']) expect(unknownFacts(words, { tools: [duo], customer: ['is it zero interest?'] }).length, words).toBeGreaterThan(0)
    const known = JSON.stringify(emi('iphone-17-256-gb').data)
    expect(unknownFacts('zero interest', { tools: [known], customer: [] })).toEqual([])
  })
  it('give the amounts the card will show', () => {
    for (const v of shop.variants) for (const more of [{}, { months: 12 }, { months: 10, down_payment: 5000 }]) {
      const { data, cards } = emi(v.id, more) as { data: Record<string, string>; cards: { choice: Parameters<typeof workOutQuote>[1] | null }[] }
      const choice = cards[0]?.choice
      if (!choice) continue
      const amounts = workOutQuote(shop, choice, TODAY)!.amounts
      if (amounts && amounts.loan > 0) expect(data['monthly_emi']!.replace(/\D/g, ''), v.id).toBe(String(amounts.monthly))
    }
  })
  it('use an offer only as it is, or say it is a custom estimate', () => {
    expect(emi('iphone-17-256-gb', { months: 12 }).data).toMatchObject({ monthly_emi: '₹8,325 approx.', offer: 'Bajaj zero interest EMI' })
    const custom = emi('iphone-17-256-gb', { months: 10, down_payment: 20000 }).data
    expect(custom).toMatchObject({ monthly_emi: '₹7,990 approx.' })
    expect(custom).not.toHaveProperty('offer')
    expect(JSON.stringify(custom)).toContain('A custom estimate, not an offer')
    expect(emi('galaxy-s26-ultra-256-gb', { months: 12 }).data).toMatchObject({ monthly_emi: '₹11,833 approx.', always: 'This is an estimate. The lender decides the loan.' })
  })
  it('give a problem, never an error, for a wrong input', () => {
    for (const [name, input] of [['find_product', {}], ['live_offers', { variant_id: 'x' }], ['what_fits', { product_id: 'x' }], ['delete_all', {}], ['toString', {}], ['shop_details', { a: 1 }]] as const) expect(run(name, input).data, name).toHaveProperty('problem')
    for (const more of [{ months: 0 }, { down_payment: 99_999_999 }, { offer_id: 'x' }, { variant_id: 'x' }, { add_item_ids: ['x'] }, { months: 1.5 }]) expect(emi('iphone-17-256-gb', more).data, JSON.stringify(more)).toHaveProperty('problem')
  })
  it('do not give the sample shop\'s address, times or phone', () => {
    const said = JSON.stringify(run('shop_details', {}).data)
    for (const field of [shop.shop.address, shop.shop.phone, shop.shop.timings]) if (field) expect(said).not.toContain(field)
    const real = JSON.stringify(runTool({ ...shop, shop: { ...shop.shop, sample: false, phone: '0123456789' } }, 'shop_details', {}, TODAY).data)
    expect(real).toContain(shop.shop.address)
    expect(real).not.toContain('0123456789')
  })
})

describe('cards and cost', () => {
  const ran = (name: Parameters<typeof pickCards>[2][number]['name'], result: ReturnType<typeof run>) => ({ name, cards: result.cards })
  it('shows what was worked out, or the product the answer names', () => {
    expect(pickCards(shop, 'It is ₹11,100.', [ran('find_product', find('iPhone 17')), ran('work_out_emi', emi('iphone-17-256-gb'))])).toMatchObject([{ variant: 'iphone-17-256-gb', choice: { offer: 'bajaj-0-0-9' } }])
    expect(pickCards(shop, 'iPhone 18 Pro Max is ₹1,79,900.', [ran('find_product', find('iPhone 18 Pro'))])).toEqual([{ variant: 'iphone-18-pro-max-256-gb', choice: null }])
    expect(pickCards(shop, 'Which one?', [ran('find_product', find('', 'Apple', 'phone'))])).toEqual([])
  })
  it('counts the cost in millionths of a dollar, and an unknown model as the dearest', () => {
    const use = { input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: 1000, cache_creation_input_tokens: 1000 }
    expect(costOf('anthropic/claude-haiku-5.5', use)).toBe(735)
    expect(costOf('anthropic/claude-haiku-5.5', { input_tokens: 200_000, output_tokens: 0 })).toBe(100_000)
    expect(costOf('something-new', use)).toBeGreaterThan(costOf('anthropic/claude-opus-5.6', use))
  })
  it('says the main rules in its instructions', () => {
    for (const rule of ['40 words or fewer', 'automated assistant', 'ask one short question', 'Never compare', 'Never give, offer or agree to a discount', 'approved', 'only a customer']) expect(systemPrompt).toContain(rule === 'only a customer' ? "only a customer's message" : rule)
  })
})

describe('the test questions', () => {
  type Q = { id: string; language: string; topic: string; brand: string; should: string; ask: string[]; truth?: { tool: string; input: unknown }; says?: string[]; never?: string[] }
  const all = JSON.parse(readFileSync('tests/questions.json', 'utf8')) as Q[]
  it('are at least 40, half to answer and half to refuse, over every language, type and brand', () => {
    expect(all.length).toBeGreaterThanOrEqual(40)
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length)
    for (const should of ['answer', 'refuse']) {
      const half = all.filter((q) => q.should === should)
      expect(half).toHaveLength(all.length / 2)
      expect(new Set(half.map((q) => q.language))).toEqual(new Set(['en', 'te', 'mixed']))
      for (const topic of ['phone', 'watch', 'accessory', 'protection']) expect(new Set(half.filter((q) => q.topic === topic).map((q) => q.brand)), `${should} ${topic}`).toEqual(new Set(['Apple', 'Samsung']))
    }
  })
  it.each(all.filter((q) => q.should === 'answer'))('$id has its answer in the shop\'s data', ({ truth, says }) => {
    const said = JSON.stringify(run(truth!.tool, truth!.input).data)
    for (const s of says!) expect(said).toContain(s)
  })
  it('have checks that can be read', () => { for (const q of all) for (const n of q.never ?? []) new RegExp(n.replace('(?i)', ''), 'u') })
})
