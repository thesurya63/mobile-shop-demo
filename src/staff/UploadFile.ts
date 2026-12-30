import type { Change } from '../../lib/records.ts'
import { toRecords } from '../../lib/records.ts'
import type { Catalog } from '../../lib/schema.ts'

const MOST_FILE = 1024 * 1024
/** The server takes a little more, and keeps the rows from before as well. */
const MOST_SAVE = 1_900_000

export type FileProblem = 'excel' | 'big' | 'unread'

export async function readFile(file: File): Promise<{ text: string } | { problem: FileProblem }> {
  try {
    const start = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    // .xlsx, which is a zip, and the older .xls
    if ((start[0] === 0x50 && start[1] === 0x4b) || (start[0] === 0xd0 && start[1] === 0xcf)) return { problem: 'excel' }
    if (file.size > MOST_FILE) return { problem: 'big' }
    const data = await file.arrayBuffer()
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data)
    } catch {
      text = new TextDecoder('windows-1252').decode(data)
    }
    return { text: text.replace(/\r\n?/g, '\n') }
  } catch {
    return { problem: 'unread' }
  }
}

export function tooHeavy(changes: Change[], catalog: Catalog): boolean {
  const old = new Map(toRecords(catalog).map((r) => [`${r.kind} ${r.id}`, r.after]))
  return new Blob([JSON.stringify(changes.map((c) => ({ ...c, before: old.get(`${c.kind} ${c.id}`) ?? null })))]).size > MOST_SAVE
}

export function download(name: string, text: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
