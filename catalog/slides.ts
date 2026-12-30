// The home page banner. The words came from the shop on 25 Dec 2026.
import type { Slide } from '../lib/schema.ts'

/** The Telugu was not written by a Telugu speaker: to be checked. */
const base = { picture: null, clip: null, testing: false, toBeChecked: ['te'], start: '2026-12-25', end: null, sample: false, active: true } satisfies Partial<Slide>

export const slides: Slide[] = [
  {
    ...base,
    id: 'iphone-17-no-interest',
    order: 1,
    words: { en: 'iPhone 17 on EMI, with no interest.', te: 'iPhone 17 EMIలో, వడ్డీ లేకుండా.' },
    button: { en: 'See the EMI', te: 'EMI చూడండి' },
    drawing: 'phone',
    // For the owner's tests. Make this false when the shop has confirmed the offer.
    testing: true,
    // The slide goes away by itself when this offer ends, is switched off or is no longer interest free.
    link: { to: 'offer', id: 'bajaj-0-0-24', productId: 'iphone-17' },
  },
  {
    ...base,
    id: 'iphone-17-ways-to-pay',
    order: 2,
    words: { en: 'iPhone 17. Choose how you want to pay.', te: 'iPhone 17. ఎలా చెల్లించాలో మీరే ఎంచుకోండి.' },
    button: { en: 'Work out your EMI', te: 'మీ EMI లెక్క చూడండి' },
    drawing: 'phones',
    link: { to: 'product', id: 'iphone-17' },
  },
  {
    ...base,
    // Hidden by itself until the shop has accessories in the list.
    id: 'what-fits',
    order: 3,
    words: { en: 'Cases, chargers and more for your phone.', te: 'మీ ఫోన్ కోసం కేసులు, ఛార్జర్లు, ఇంకా ఎన్నో.' },
    button: { en: 'See what fits', te: 'ఏవి సరిపోతాయో చూడండి' },
    drawing: 'accessories',
    link: { to: 'type', type: 'accessory' },
  },
  {
    ...base,
    id: 'galaxy-s26',
    order: 4,
    words: { en: 'Galaxy S26. Work out your EMI.', te: 'Galaxy S26. మీ EMI లెక్క చూడండి.' },
    button: { en: 'Open', te: 'తెరవండి' },
    drawing: 'phone-side',
    link: { to: 'product', id: 'galaxy-s26' },
  },
]
