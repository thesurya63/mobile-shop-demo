// PINs are kept only as a salted hash, mixed with a secret key that is not in the database.
const ROUNDS = 100_000
const bytes = (text: string) => new TextEncoder().encode(text)
const hex = (data: ArrayBuffer | Uint8Array) => [...new Uint8Array(data as ArrayBuffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
const unhex = (text: string) => new Uint8Array((text.match(/../g) ?? []).map((pair) => parseInt(pair, 16)))

export const goodPin = (pin: string) => /^\d{6,12}$/.test(pin) && !/^(\d)\1+$/.test(pin) && !'01234567890123'.includes(pin) && !'98765432109876'.includes(pin)
export const staffKey = (name: string) => name.trim().normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, secret: string, rounds: number) {
  const mixer = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mixed = await crypto.subtle.sign('HMAC', mixer, bytes(pin))
  const key = await crypto.subtle.importKey('raw', mixed, 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256))
}

export async function hashPin(pin: string, secret: string): Promise<string> {
  if (secret.length < 32) throw new Error('STAFF_KEY is missing or too short')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2-sha256$${ROUNDS}$${hex(salt)}$${await derive(pin, salt, secret, ROUNDS)}`
}

export async function checkPin(pin: string, stored: string, secret: string): Promise<boolean> {
  if (secret.length < 32) throw new Error('STAFF_KEY is missing or too short')
  const [, rounds, salt, wanted] = stored.split('$')
  const got = await derive(pin, unhex(salt!), secret, Number(rounds))
  let different = got.length ^ wanted!.length
  for (let i = 0; i < got.length; i++) different |= got.charCodeAt(i) ^ wanted!.charCodeAt(i)
  return different === 0
}

export const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)))
export const hashToken = async (token: string) => hex(await crypto.subtle.digest('SHA-256', bytes(token)))
