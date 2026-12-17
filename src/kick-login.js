import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { channel, exchange, saveAccount } from './kick.js'
import { lang, say } from './locale.js'

const origin = 'http://localhost:8789'
const redirect_uri = origin + '/callback'
const state = randomBytes(32).toString('base64url')
const code_verifier = randomBytes(48).toString('base64url')
let credentials
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'; form-action 'self' https://id.kick.com https://kick.com")
  const page = text => res.end('<!doctype html><html lang="' + lang + '"><title>Mobile Streamdeck · Kick</title><body style="color:white;background:#101113;max-width:520px;margin:10vh auto;font:18px/1.6 system-ui"><h1>Mobile Streamdeck · Kick</h1>' + text + '</body></html>')
  if (req.headers.host !== 'localhost:8789' || !req.url.startsWith('/')) return res.writeHead(403).end()
  try {
    const url = new URL(req.url, origin)
    if (url.pathname === '/' && req.method === 'GET') {
      return page(`<p>${say(`Kick geliştirici uygulamasında yönlendirme adresi olarak <b>${redirect_uri}</b> kullan. Aşağıdaki bilgiler sadece bu bilgisayarda işlenir.`,
        `Set <b>${redirect_uri}</b> as the redirect URL of your Kick developer app. The details below are processed only on this computer.`)}</p>
        <form method="post" autocomplete="off"><label>Client ID <input name="client_id" required></label><p><label>Client Secret <input type="password" name="client_secret" required></label></p>
        <button style="padding:12px;background:#c1f875">${say('Kick ile yetkilendir', 'Authorize with Kick')}</button></form>`)
    }
    if (req.method === 'POST' && url.pathname === '/' && req.headers.origin === origin && Number(req.headers['content-length']) <= 4096) {
      let body = ''
      for await (const chunk of req) body += chunk
      const fields = new URLSearchParams(body)
      const client_id = fields.get('client_id')?.trim()
      const client_secret = fields.get('client_secret')?.trim()
      if (!client_id || !client_secret) return res.writeHead(400).end()
      credentials = { client_id, client_secret }
      const query = new URLSearchParams({
        client_id, redirect_uri, state, response_type: 'code', code_challenge_method: 'S256',
        code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
        scope: 'channel:read channel:write chat:write moderation:ban moderation:chat_message:manage'
      })
      return res.writeHead(303, { Location: 'https://id.kick.com/oauth/authorize?' + query }).end()
    }
    if (url.pathname !== '/callback' || !credentials || url.searchParams.get('state') !== state) return res.writeHead(404).end()
    const current = credentials
    credentials = null
    const code = url.searchParams.get('code')
    if (!code) throw new Error('Authorization was cancelled.')
    const account = await exchange(current, { grant_type: 'authorization_code', code, code_verifier, redirect_uri })
    const profile = await channel(account.token)
    await saveAccount({ ...account, ...profile })
    page(say('Kick bağlandı. Pencereyi kapatıp Mobile Streamdeck’i yeniden başlatabilirsin.', 'Kick is connected. Close this window and restart Mobile Streamdeck.'))
    server.close()
  } catch { page(say('Bağlantı kurulamadı. Yönlendirme adresini ve uygulama bilgilerini kontrol edip yeniden dene.', 'Could not connect. Check the redirect URL and app details, then try again.')) }
})
server.listen(8789, '127.0.0.1', () => console.log(say('Bilgisayarda bu adresi aç  ', 'Open this address on the computer  ') + origin + say('\nBağlantı için 10 dakikan var.', '\nYou have 10 minutes to connect.')))
setTimeout(() => server.close(), 600000).unref()
