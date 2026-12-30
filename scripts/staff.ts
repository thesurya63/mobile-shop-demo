// Adds a staff member, or gives one a new PIN: npm run staff
// Takes one away: npm run staff -- --remove
import { createInterface } from 'node:readline'
import { goodPin, hashPin, staffKey } from '../lib/pin.ts'
import { staffSecret, withDatabase } from './local.ts'

const ask = (question: string, hide = false) =>
  new Promise<string>((done) => {
    const line = createInterface({ input: process.stdin, output: process.stdout })
    line.question(question, (answer) => { line.close(); if (hide) console.log(); done(answer.trim()) })
    if (hide) (line as unknown as { _writeToOutput: () => void })._writeToOutput = () => {}
  })

const name = await ask('Staff name: ')
if (!staffKey(name)) throw new Error('A name is needed')
const key = staffKey(name)

if (process.argv.includes('--remove')) {
  await withDatabase('.wrangler/state', (db) => db.batch([db.prepare('DELETE FROM sessions WHERE staff_key = ?').bind(key), db.prepare('DELETE FROM staff WHERE key = ?').bind(key)]))
  console.log(`${name} can no longer log in.`)
} else {
  const pin = await ask('New PIN, 6 to 12 digits (it stays hidden while you type): ', true)
  if (!goodPin(pin)) {
    console.log('Not saved. Use 6 to 12 digits, not all the same and not in a row like 123456.')
    process.exit(1)
  }
  if ((await ask('The same PIN again: ', true)) !== pin) {
    console.log('Not saved. The two PINs are different.')
    process.exit(1)
  }
  const hash = await hashPin(pin, staffSecret())
  await withDatabase('.wrangler/state', (db) =>
    db.batch([
      db.prepare('INSERT INTO staff (key, name, pin_hash) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET name = excluded.name, pin_hash = excluded.pin_hash').bind(key, name, hash),
      db.prepare('DELETE FROM sessions WHERE staff_key = ?').bind(key),
      db.prepare('DELETE FROM attempts WHERE key = ?').bind(key),
    ]))
  console.log(`Saved. ${name} can log in at /staff.`)
}
process.exit(0) // Waiting for more typing would keep it open.
