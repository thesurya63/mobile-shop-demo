import type { Catalog } from './schema.ts'

export const kinds = ['products', 'variants', 'fits', 'plans', 'offers', 'slides', 'shop'] as const
export type Kind = (typeof kinds)[number]
type RowOf = { [K in Exclude<Kind, 'shop'>]: Catalog[K][number] } & { shop: Catalog['shop'] }
export type Row = RowOf[Kind]
/** What staff ask for. Null takes the row away. */
export type Change = { [K in Kind]: { kind: K; id: string; after: RowOf[K] | null } }[Kind]
/** What history keeps. */
export type Changed = { kind: Kind; id: string; before: Row | null; after: Row | null }

export function idOf(kind: Kind, row: Row): string {
  if (kind === 'shop') return 'shop'
  if ('itemId' in row) return `${row.itemId}>${row.productId}`
  if (kind === 'plans') return (row as RowOf['plans']).productId
  return (row as { id: string }).id
}
export const change = <K extends Kind>(kind: K, after: RowOf[K]) => ({ kind, id: idOf(kind, after), after }) as Change

export const rowsOf = (catalog: Catalog, kind: Kind): Row[] => (kind === 'shop' ? [catalog.shop] : catalog[kind])
export const toRecords = (catalog: Catalog) => kinds.flatMap((kind) => rowsOf(catalog, kind).map((row) => ({ kind, id: idOf(kind, row), after: row })))

export function fromRecords(records: { kind: Kind; data: Row }[]): Catalog {
  const catalog = Object.fromEntries(kinds.map((k) => [k, [] as Row[]])) as Record<Kind, Row[]>
  for (const { kind, data } of records) catalog[kind].push(data)
  return { ...catalog, shop: catalog.shop[0] } as unknown as Catalog
}

export function applyChanges(catalog: Catalog, changes: Change[]): Catalog {
  const next = Object.fromEntries(kinds.map((k) => [k, new Map(rowsOf(catalog, k).map((row) => [idOf(k, row), row]))])) as Record<Kind, Map<string, Row>>
  for (const c of changes) {
    if (c.after) next[c.kind].set(c.id, c.after)
    else next[c.kind].delete(c.id)
  }
  return { ...Object.fromEntries(kinds.map((k) => [k, [...next[k].values()]])), shop: next.shop.get('shop') } as unknown as Catalog
}
