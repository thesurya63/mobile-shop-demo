/** One field, with what it was and what it is. */
export function HistoryDifference({ field, before, after, words }: { field: string; before: string | null; after: string; words: { before: string; after: string } }) {
  return (
    <div className="grid gap-x-4 rounded-card bg-pale px-4 py-2.5 wrap-anywhere md:grid-cols-[220px_1fr_1fr]">
      <dt className="font-medium">{field}</dt>
      {before !== null && <dd><span className="text-small text-quiet">{words.before}</span> {before}</dd>}
      <dd>{before !== null && <span className="text-small text-quiet">{words.after} </span>}<span className="font-semibold">{after}</span></dd>
    </div>
  )
}
