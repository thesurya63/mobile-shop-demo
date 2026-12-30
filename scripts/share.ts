// A gate for showing the customer site through a temporary public link. "npm run dev" must be running.
// Only what a customer needs goes through. The staff pages and the development server's own pages do not.
import { createServer, request } from 'node:http'

const PORT = 5186
const server = { host: '127.0.0.1', port: 5190 }
const posts = ['/api/quotes', '/api/chat']
const mayPass = (method: string, path: string) => {
  if (method === 'POST') return posts.includes(path)
  if (method !== 'GET' && method !== 'HEAD') return false
  // No "%" and no "//", so a closed address cannot be written another way.
  return path === '/api/catalog' || (/^\/[\w\-./]*$/.test(path) && !path.includes('//') && !/^\/(api|staff|cdn-cgi|_|\.)/i.test(path))
}

createServer((req, res) => {
  const refuse = (status: number) => res.writeHead(status, { 'Content-Type': 'text/plain' }).end(status === 502 ? 'The site is not running.' : 'Not found')
  const { pathname, search } = new URL(`http://x${req.url?.startsWith('/') ? req.url : '/'}`)
  if (!mayPass(req.method ?? '', pathname)) return refuse(404)

  const headers = { ...req.headers, host: `${server.host}:${server.port}` }
  // The server refuses changes sent from another site. The link has another name here, so the check is made first and then handed on.
  if (req.headers.origin) {
    if (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host) return refuse(403)
    headers.origin = `http://${headers.host}`
  }
  const onward = request({ ...server, method: req.method, path: pathname + search, headers }, (answer) => {
    res.writeHead(answer.statusCode ?? 502, { ...answer.headers, 'x-robots-tag': 'noindex, nofollow' })
    answer.pipe(res)
  })
  onward.on('error', () => (res.headersSent ? res.destroy() : refuse(502)))
  req.pipe(onward)
}).listen(PORT, '127.0.0.1', () => console.log(`Ready to share: http://127.0.0.1:${PORT}`))
