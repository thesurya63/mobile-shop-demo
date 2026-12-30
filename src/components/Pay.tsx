import { useEffect, useState } from 'react'
import { canCustomise, percentOf, readOwn, type Own } from '../../lib/emi.ts'
import { liveOffers } from '../../lib/offers.ts'
import { priceToShow } from '../../lib/price.ts'
import { onlyEstimate, showCode, toItem, workOutQuote, type Choice as QuoteChoice } from '../../lib/quote.ts'
import type { Product } from '../../lib/schema.ts'
import type { Text } from '../../text/index.ts'
import { catalog, linkedPay, type PublicOffer, type PublicVariant } from '../catalog.ts'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { codeFor, saveQuote } from '../quotes.ts'
import { useAddress } from '../router.tsx'
import { Notice, Section } from './Bits.tsx'
import type { BarAmount } from './BottomBar.tsx'
import { Calculator } from './Calculator.tsx'
import { QuoteButtons } from './QuoteButtons.tsx'
import { Statement } from './Statement.tsx'
import { Button } from './ui/button.tsx'
import { Choice, Choices, Tick, tray } from './ui/choice.tsx'

const ways = ['loan', 'card_emi', 'full_payment_cashback', 'discount'] as const
type Way = (typeof ways)[number]

function offerTitle(o: PublicOffer, text: Text): string {
  if (o.kind === 'full_payment_cashback' && o.cashback !== null) return text.cashbackTitle(rupees(o.cashback))
  if (o.kind === 'discount' && o.discount !== null) return text.discountTitle(rupees(o.discount))
  if (o.payAtEndPercent === null && o.months !== null) return text.months(o.months)
  return o.label
}

function offerSummary(o: PublicOffer, text: Text): string {
  if (o.payAtEndPercent !== null && o.months !== null) return text.payAtEnd(100 - o.payAtEndPercent, o.months, o.payAtEndPercent)
  if (o.downPaymentPercent !== null && o.yearlyRatePercent !== null) return text.loanTerms(o.downPaymentPercent, o.yearlyRatePercent)
  return o.lenders.join(', ')
}

function OfferDetails({ offer: o, text }: { offer: PublicOffer; text: Text }) {
  const lines = [
    o.lenders.join(', '),
    o.cashback !== null && text.cashback(rupees(o.cashback)),
    o.cashback !== null && o.eitherOrGroup !== null && text.oneCashback,
    o.minPercentOnCard !== null && text.minOnCard(o.minPercentOnCard),
    o.kind === 'card_emi' && o.yearlyRatePercent === null && text.askInterest,
    (o.kind === 'loan' || o.kind === 'card_emi') && o.payAtEndPercent === null && (o.fee === null ? text.askFee : text.fee(rupees(o.fee))),
    o.end === null ? text.askLastDate : text.lastDate(date(o.end, text)),
  ].filter((line): line is string => typeof line === 'string' && line !== '')
  return (
    <ul data-offer-details className="grid list-disc gap-1 pl-5 marker:text-quiet">
      {lines.map((line) => <li key={line}>{line}</li>)}
      {o.note && <li lang="en">{o.note}</li>}
    </ul>
  )
}

type Props = { product: Product; variant: PublicVariant; added: Product[]; onAmount: (amount: BarAmount) => void }

export function Pay({ product, variant, added, onAmount }: Props) {
  const { text } = useLanguage()
  const { params } = useAddress()
  // A link, such as the banner's, can open the page with an offer chosen.
  const [linked] = useState(() => liveOffers(catalog, variant.id).find((o) => o.id === params.get('offer')))
  const [asked] = useState(() => linkedPay(params))
  const [chosenWay, setWay] = useState<string>(linked?.kind ?? '')
  const [chosenOffer, setOffer] = useState(linked?.id ?? '')
  const [changed, setChanged] = useState<Own | null>(asked.down !== null && asked.months !== null ? { down: asked.down, months: asked.months, rate: asked.rate } : null)
  const [exchange, setExchange] = useState(false)
  const [joined, setJoined] = useState<string[]>([])

  const offers = liveOffers(catalog, variant.id)
  const open = ways.filter((w) => offers.some((o) => o.kind === w))
  const way: Way | undefined = open.find((w) => w === chosenWay) ?? open[0]
  const list = offers
    .filter((o) => o.kind === way)
    .sort((a, b) => (a.downPaymentPercent ?? 0) - (b.downPaymentPercent ?? 0) || (a.months ?? 0) - (b.months ?? 0))
  const bonus = offers.find((o) => o.kind === 'exchange_bonus')

  const shown = priceToShow(variant)
  const price = shown.from === 'ask' ? null : shown.amount
  const isPlan = product.type === 'protection'
  const estimating = price !== null && onlyEstimate(product, offers)

  const changeable = price === null ? [] : list.filter(canCustomise)
  // With no offer to change, the numbers are the customer's own.
  const free = price !== null && !isPlan && !offers.some(canCustomise)
  const picked = list.find((o) => o.id === chosenOffer) ?? list[0]
  const own: Own | null = changed ?? (estimating ? { down: 0, months: asked.months ?? 12, rate: 0 } : null)
  // The sliders can also land exactly on a real offer, and then it is that offer.
  const read = own && price !== null && (free || changeable.length > 0) ? readOwn(changeable, price, { ...own, down: Math.min(own.down, price) }) : null
  const custom = read?.custom ?? null
  const offer = read ? read.offer : picked
  const sliders = custom ?? { down: percentOf(price ?? 0, offer?.downPaymentPercent ?? 0), months: offer?.months ?? 12 }

  const items = added.map((p) => toItem(catalog, p, way === 'loan' && joined.includes(p.id)))
  const choice: QuoteChoice = {
    variant: variant.id,
    offer: estimating ? null : (offer?.id ?? null),
    custom,
    estimateMonths: null,
    exchange,
    items: items.map((i) => ({ id: i.id, onLoan: i.pay === 'loan' })),
  }
  const quote = workOutQuote(catalog, choice)
  const amounts = quote?.amounts ?? null

  const monthly = amounts && amounts.loan > 0 ? amounts.monthly : null
  const months = amounts?.months ?? 0
  const bar = price === null ? 'askPrice' : isPlan ? 'askEmi' : 'noEmi'
  useEffect(() => {
    onAmount(monthly === null ? { words: bar } : { monthly, months })
  }, [onAmount, monthly, months, bar])

  const label = estimating ? (custom?.rate ? text.ownNumbers : text.notAnOffer) : custom ? text.customEstimate : null
  const choose = (id: string) => { setOffer(id); setChanged(null) }

  const message = () => {
    if (!quote) return null
    const { cashback, priceFrom } = quote
    const from = priceFrom ? text.priceFrom(priceFrom.source, date(priceFrom.readOn, text)) : text.shopPrice
    const line = (name: string, value: string | number) => `${name}: ${value}`
    const ask = (value: number | null) => (value === null ? text.askShop : rupees(value))
    return [
      text.quoteHello,
      '',
      [product.name, ...variant.options.map((o) => o.value)].join(', '),
      line(text.price, `${rupees(quote.price)} (${from})`),
      ...items.map((i) => line(i.name, `${ask(i.price)} (${i.pay === 'loan' ? text.onLoan : i.pay === 'monthly' ? text.eachMonth : i.firstYear ? text.firstYearToday : text.paidToday})`)),
      label,
      ...(amounts
        ? [
            line(text.downPayment, rupees(amounts.downPayment)),
            ...(amounts.loan > 0
              ? [
                  line(text.monthlyEmi, `${rupees(amounts.monthly)} (${text.approx})`),
                  line(text.monthsLine, amounts.months),
                  amounts.payAtEnd > 0 && line(text.payLast, rupees(amounts.payAtEnd)),
                  custom?.rate && line(text.interestYear, `${custom.rate}%`),
                  line(text.interest, ask(amounts.interest)),
                  line(text.lenderFee, ask(amounts.fee)),
                ]
              : [text.noEmi]),
          ]
        : [text.payFull]),
      !estimating && offer && !custom && line(text.offer, [offer.label, ...offer.lenders].join(', ')),
      cashback && `${text.cardCashback(rupees(cashback.amount))}. ${cashback.paidWhen ?? text.askCashbackWhen}`,
      !estimating && offer && line(text.offerEnds, offer.end === null ? text.askShop : date(offer.end, text)),
      quote.exchange && text.exchange,
      '',
      text.estimate,
      line(text.quoteCode, showCode(codeFor(quote))),
    ].filter((l) => typeof l === 'string').join('\n')
  }

  return (
    <>
      {way && picked ? (
        <>
          <Section title={text.wayToPay}>
            <Choices label={text.wayToPay} value={way} onChange={(w) => { setWay(w); choose('') }}>
              {open.map((w) => <Choice key={w} value={w}>{text.ways[w]}</Choice>)}
            </Choices>
          </Section>
          <Section title={text.offer}>
            <Choices label={text.offer} value={custom ? '' : (offer?.id ?? '')} onChange={choose} className="sm:grid-cols-2">
              {list.map((o) => (
                <Choice key={o.id} value={o.id}>
                  <span className="block font-semibold">{offerTitle(o, text)}</span>
                  <span className="block text-small text-quiet">{offerSummary(o, text)}</span>
                </Choice>
              ))}
            </Choices>
            {!custom && offer && <OfferDetails offer={offer} text={text} />}
          </Section>
        </>
      ) : !estimating && (
        <Section title={text.wayToPay}><Notice title={text.noOffers} help={text.noOffersHelp} /></Section>
      )}

      {price !== null && (free || changeable.length > 0) && (
        <Section title={estimating ? text.estimateTitle : text.customise}>
          <Calculator price={price} value={{ ...sliders, rate: sliders.rate ?? offer?.yearlyRatePercent ?? 0 }} onChange={setChanged} />
          {estimating && <p className="font-semibold">{label}</p>}
          {custom && !estimating && (
            <div data-custom className="grid gap-3 rounded-track border border-ink p-5">
              <p className="font-bold">{text.customEstimate}</p>
              <p>{text.ownNumbers}</p>
              {offer && <p>{text.nearest}: <strong className="font-semibold">{offerTitle(offer, text)}, {offerSummary(offer, text)}</strong></p>}
              {(offer ?? picked) && <Button look="strong" className="justify-self-start" onClick={() => choose((offer ?? picked)!.id)}>{text.useOffer}</Button>}
            </div>
          )}
        </Section>
      )}

      {way === 'loan' && price !== null && items.some((i) => i.canJoin) && (
        <Section title={text.onTheLoan}>
          <div className={`${tray} grid gap-2`}>
            {items.filter((i) => i.canJoin).map((i) => (
              <Tick key={i.id} checked={i.pay === 'loan'} onChange={(on) => setJoined(on ? [...joined, i.id] : joined.filter((id) => id !== i.id))}>{text.putOnLoan(i.name)}</Tick>
            ))}
          </div>
        </Section>
      )}

      {bonus && (
        <div className="grid gap-3">
          <div className={tray}><Tick checked={exchange} onChange={setExchange}>{text.exchange}</Tick></div>
          {exchange && (
            <ul data-exchange className="grid list-disc gap-1 pl-5 marker:text-quiet">
              {bonus.exchangeSteps.map((s) => <li key={s.bonus}>{text.exchangeStep(rupees(s.oldPhoneWorthAtLeast), rupees(s.bonus))}</li>)}
              <li>{text.oneBonus}</li>
              <li>{bonus.end === null ? text.askLastDate : text.lastDate(date(bonus.end, text))}</li>
            </ul>
          )}
        </div>
      )}

      <div id="statement" tabIndex={-1} className="scroll-mt-4 outline-none">
        <Section title={text.statement}>
          {!quote
            ? <div data-statement><Notice title={text.askPrice} help={text.noPriceHelp} /></div>
            : <Statement price={quote.price} amounts={amounts} discount={quote.discount} total={quote.total} items={quote.items} cashback={quote.cashback} heading={label && <p className="font-semibold">{label}</p>} />}
          <QuoteButtons message={message()} onSend={() => quote && saveQuote(quote, choice)} />
        </Section>
      </div>
    </>
  )
}
