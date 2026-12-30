// Stands in for Claude in the browser tests, so they cost nothing and never leave this computer.
// It asks for the same tools a real answer needs, and then says what they returned.
import { createServer } from 'node:http'

type Block = { type: string; content?: string }
type Message = { role: string; content: string | Block[] }
const phones: [RegExp, string][] = [[/s26/i, 'Galaxy S26 Ultra'], [/watch/i, 'Sample Watch C'], [/.*/, 'iPhone 17']]

function next(messages: Message[]) {
  const from = messages.findLastIndex((m) => m.role === 'user' && typeof m.content === 'string' && !m.content.startsWith('[Automatic check'))
  const question = messages[from]!.content as string
  const found = messages.slice(from).flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((b) => b.type === 'tool_result').map((b) => JSON.parse(b.content!))
  const telugu = /[\u0c00-\u0c7f]/.test(question)
  if (/wrong/i.test(question)) return { say: 'It is only ₹1 a month.' }
  if (/^hello|which/i.test(question)) return { say: 'Which product do you want, and which size?' }
  if (!found[0]) return { use: 'find_product', input: { words: phones.find(([p]) => p.test(question))![1], brand: 'any', type: 'any' } }
  const product = found[0].products[0]
  if (!/emi/i.test(question)) return { say: telugu ? `${product.name} ధర ${product.options[0].price}.` : `${product.name} is ${product.options[0].price}.` }
  if (!found[1]) return { use: 'work_out_emi', input: { variant_id: product.options[0].variant_id, offer_id: null, months: /24/.test(question) ? 24 : null, down_payment: null, add_item_ids: [] } }
  const e = found[1]
  return { say: telugu ? `${product.name}: నెలకు ${e.monthly_emi}, ${e.months.replace('months', 'నెలలు')}. లోన్ గురించి లెండర్ నిర్ణయిస్తారు.` : `${product.name}: ${e.monthly_emi} each month for ${e.months}. The lender decides the loan.` }
}

createServer(async (request, response) => {
  response.setHeader('Content-Type', 'application/json')
  if (request.method !== 'POST') return response.end('{}')
  let body = ''
  for await (const part of request) body += part
  const step = next((JSON.parse(body) as { messages: Message[] }).messages)
  const content = 'say' in step ? [{ type: 'text', text: step.say }] : [{ type: 'tool_use', id: `toolu_${Math.random().toString(36).slice(2)}`, name: step.use, input: step.input }]
  response.end(JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: 'test', content, stop_reason: 'say' in step ? 'end_turn' : 'tool_use', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 20 } }))
}).listen(5185, '127.0.0.1')
