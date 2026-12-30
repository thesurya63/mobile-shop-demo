// The shop's Google reviews. Only real ones, typed in by hand from the shop's Google page. Never invent one.
export type Review = {
  /** First name only. */
  name: string
  stars: 1 | 2 | 3 | 4 | 5
  /** Exactly as the customer wrote it. */
  words: string
  /** Such as 2026-12. */
  month: string
}

export const google: { /** Null in this demo: a made-up shop has no Google page. */
  link: string | null; rating: { stars: string; count: number; readOn: string } | null; reviews: Review[] } = {
  link: null,
  // Empty until there is a real shop: its rating, the number of reviews, and 4 to 6 reviews.
  rating: null,
  reviews: [],
}
