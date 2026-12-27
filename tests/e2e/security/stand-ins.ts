import { createServer as createHttpServer, type Server } from 'node:http'
import { createServer as createTcpServer, type AddressInfo, type Server as TcpServer } from 'node:net'

export type Mail = { to: string; subject: string; body: string }

/** A mail server that keeps what it's given. Refuses any address that starts with "refused". */
export async function startMailServer() {
  const inbox: Mail[] = []
  const server: TcpServer = createTcpServer((socket) => {
    let buffer = ''
    let to = ''
    let inData = false
    const say = (line: string) => socket.write(`${line}\r\n`)
    say('220 stand-in')
    socket.on('error', () => {})
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      for (;;) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n')
          if (end < 0) return
          const raw = buffer.slice(0, end)
          buffer = buffer.slice(end + 5)
          inData = false
          const body = raw
            .replace(/=\r\n/g, '')
            .replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
          inbox.push({ to, subject: /^Subject: (.*(?:\r\n\s.*)*)/m.exec(raw)?.[1]?.replace(/\r\n/g, '') ?? '', body })
          say('250 kept')
          continue
        }
        const end = buffer.indexOf('\r\n')
        if (end < 0) return
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        const verb = line.slice(0, 4).toUpperCase()
        if (verb === 'EHLO') socket.write('250-stand-in\r\n250 AUTH PLAIN\r\n')
        else if (verb === 'AUTH') say('235 ok')
        else if (verb === 'RCPT') {
          to = /<(.*)>/.exec(line)?.[1] ?? ''
          say(to.startsWith('refused') ? '550 no such person' : '250 ok')
        } else if (verb === 'DATA') {
          inData = true
          say('354 go on')
        } else if (verb === 'QUIT') {
          say('221 bye')
          socket.end()
        } else say('250 ok')
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { inbox, port: (server.address() as AddressInfo).port, close: () => server.close() }
}

/** An AI service that rewrites everything to "Rewritten" and keeps the requests it got. */
export async function startAiServer(port: number) {
  const state = { requests: [] as string[], failWith: null as string | null }
  const server: Server = createHttpServer((req, res) => {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      state.requests.push(raw)
      if (state.failWith) {
        res.writeHead(400, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ error: { message: state.failWith, type: 'invalid_request_error', code: null, param: null } }))
      }
      const message = { type: 'message', id: 'msg_1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'Rewritten', annotations: [] }] }
      const response = {
        id: 'resp_1',
        object: 'response',
        created_at: 1,
        status: 'completed',
        model: 'stand-in',
        output: [message],
        usage: { input_tokens: 1, output_tokens: 1, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 2 },
      }
      if (!raw.includes('"stream":true')) {
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end(JSON.stringify(response))
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const events = [
        { type: 'response.created', response: { ...response, status: 'in_progress', output: [] } },
        { type: 'response.output_item.added', output_index: 0, item: { ...message, content: [] } },
        { type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: 'Rewritten' },
        { type: 'response.output_item.done', output_index: 0, item: message },
        { type: 'response.completed', response },
      ]
      for (const event of events) res.write(`data: ${JSON.stringify(event)}\n\n`)
      res.end('data: [DONE]\n\n')
    })
  })
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  return { state, close: () => server.close() }
}
