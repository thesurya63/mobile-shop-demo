import { checkPin, hashToken, newToken, staffKey } from '../lib/pin.ts'

export const HOURS = 12
export const TRIES = 5
export const LOCK_MINUTES = 15
const COOKIE = '__Host-staff'
const cookie = (value: string, seconds: number) => `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`

// Checked when the name is not known, so both answers take as long.
const NOBODY = `pbkdf2-sha256$100000$${'00'.repeat(16)}$${'00'.repeat(32)}`

export type Staff = { key: string; name: string }

export async function logIn(env: Env, name: string, pin: string, now = Date.now()): Promise<{ staff: Staff; cookie: string } | { locked: boolean; minutes: number }> {
  const key = staffKey(name)
  const found = await env.DB.prepare('SELECT key, name, pin_hash FROM staff WHERE key = ?').bind(key).first<Staff & { pin_hash: string }>()
  const counter = found ? found.key : '?'

  // The try is counted before the PIN is checked, so many guesses at once cannot slip through.
  const until = now + LOCK_MINUTES * 60_000
  const allowed = await env.DB.prepare(
    `INSERT INTO attempts (key, wrong, locked_until) VALUES (?1, 1, 0)
     ON CONFLICT (key) DO UPDATE SET
       wrong = CASE WHEN locked_until > 0 THEN 1 ELSE wrong + 1 END,
       locked_until = CASE WHEN locked_until = 0 AND wrong + 1 >= ?2 THEN ?3 ELSE 0 END
     WHERE locked_until <= ?4
     RETURNING locked_until`,
  ).bind(counter, TRIES, until, now).first<{ locked_until: number }>()
  if (!allowed) {
    const locked = await env.DB.prepare('SELECT locked_until AS t FROM attempts WHERE key = ?').bind(counter).first<number>('t')
    return { locked: true, minutes: Math.max(1, Math.ceil(((locked ?? until) - now) / 60_000)) }
  }

  const right = await checkPin(pin, found?.pin_hash ?? NOBODY, env.STAFF_KEY)
  if (!right || !found) return { locked: allowed.locked_until > 0, minutes: LOCK_MINUTES }

  const token = newToken()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE key = ?').bind(counter),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, staff_key, expires_at) VALUES (?, ?, ?)').bind(await hashToken(token), found.key, now + HOURS * 3_600_000),
  ])
  return { staff: { key: found.key, name: found.name }, cookie: cookie(token, HOURS * 3600) }
}

const tokenOf = (request: Request) => request.headers.get('Cookie')?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)

export async function whoIs(env: Env, request: Request, now = Date.now()): Promise<Staff | null> {
  const token = tokenOf(request)
  if (!token) return null
  return env.DB.prepare('SELECT staff.key, staff.name FROM sessions JOIN staff ON staff.key = sessions.staff_key WHERE token_hash = ? AND expires_at > ?').bind(await hashToken(token), now).first<Staff>()
}

export async function logOut(env: Env, request: Request): Promise<string> {
  const token = tokenOf(request)
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hashToken(token)).run()
  return cookie('', 0)
}
