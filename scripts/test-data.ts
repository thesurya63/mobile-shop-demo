// Fresh databases for the browser tests, away from the shop's own. The staff tests get one for each screen size.
import { cpSync, rmSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { catalog } from '../catalog/index.ts'
import { hashPin } from '../lib/pin.ts'
import { staffSecret, withDatabase } from './local.ts'
import { real, seed } from './seed.ts'

const folder = '.wrangler/test'
rmSync(folder, { recursive: true, force: true })
execSync(`npx wrangler d1 migrations apply DB --local --persist-to ${folder}/real`, { stdio: 'pipe', env: { ...process.env, CI: '1' } })
for (const copy of ['samples', 'staff']) cpSync(`${folder}/real`, `${folder}/${copy}`, { recursive: true })
// The test sites use this in place of .dev.vars, so they can never reach the real Claude or spend money.
writeFileSync(`${folder}/vars.env`, `STAFF_KEY=${staffSecret()}\nOPENROUTER_API_KEY=not-a-real-key\nASSISTANT_URL=http://127.0.0.1:5185\n`)
const pin = await hashPin('480219', staffSecret())
await withDatabase(`${folder}/real`, (db) => seed(db, real))
// The staff tests start with sample shop details, so they can also type in the real ones.
await withDatabase(`${folder}/staff`, async (db) => {
  await seed(db, { ...real, shop: catalog.shop })
  for (const name of ['Test Staff', 'Test Lock']) await db.prepare('INSERT INTO staff VALUES (?, ?, ?)').bind(name.toLowerCase(), name, pin).run()
})
// The samples' copy gets a number kept free for films and books. It belongs to nobody.
await withDatabase(`${folder}/samples`, (db) => seed(db, { ...catalog, shop: { ...catalog.shop, whatsapp: '+44 7700 900123' } }))
for (const copy of ['staff-390px', 'staff-1280px']) cpSync(`${folder}/staff`, `${folder}/${copy}`, { recursive: true })
