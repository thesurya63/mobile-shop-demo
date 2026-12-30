// Shared by the scripts that touch the database on this computer. Nothing here reaches Cloudflare.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { getPlatformProxy } from 'wrangler'

/** The secret mixed into the PINs. Made once, kept only in .dev.vars, and never shown. */
export function staffSecret(): string {
  const file = '.dev.vars'
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const found = text.match(/^STAFF_KEY=(\S+)$/m)?.[1]
  if (found) return found
  const made = randomBytes(32).toString('hex')
  writeFileSync(file, `${text.trimEnd()}${text.trim() ? '\n' : ''}STAFF_KEY=${made}\n`)
  return made
}

export async function withDatabase<T>(state: string, use: (db: D1Database) => Promise<T>): Promise<T> {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: { path: `${state}/v3` } })
  try {
    return await use(proxy.env.DB)
  } finally {
    await proxy.dispose()
  }
}
