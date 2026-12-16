import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { spotifyToken, storeSpotify } from './spotify.js'
import { lang, say } from './locale.js'

const origin = 'http://127.0.0.1:8790'
const redirect_uri = origin + '/callback'
let pending
const server = createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://accounts.spotify.com")
  res.setHeader('Content-Type','text/html; charset=utf-8')
  if ('http://'+req.headers.host !== origin) return res.writeHead(403).end()
  const page = body => res.end('<!doctype html><html lang="'+lang+'"><title>Mobile Streamdeck · Spotify</title><h1>'+say('Spotify bağlantısı','Connect Spotify')+'</h1>'+body+'</html>')
  try {
    if (req.url === '/' && req.method === 'GET') return page('<p>'+say('Spotify uygulama ayarlarındaki Redirect URI alanına '+redirect_uri+' yaz.','Set '+redirect_uri+' as the Redirect URI in your Spotify app settings.')+'</p><form method="post"><label>Client ID <input name="id" required></label><button>'+say('Spotify ile bağlan','Connect with Spotify')+'</button></form>')
    if (req.url === '/' && req.method === 'POST' && req.headers.origin === origin && Number(req.headers['content-length']) < 1024) {
      let body = ''
      for await (const part of req) body += part
      const client_id = new URLSearchParams(body).get('id')?.trim()
      if (!client_id || !/^[a-zA-Z0-9]{16,80}$/.test(client_id)) return page(say('Client ID geçersiz.','Invalid Client ID.'))
      const state = randomBytes(32).toString('base64url')
      const code_verifier = randomBytes(48).toString('base64url')
      pending = {client_id,state,code_verifier}
      const params = new URLSearchParams({client_id,state,redirect_uri,response_type:'code',code_challenge_method:'S256',
        code_challenge:createHash('sha256').update(code_verifier).digest('base64url'),
        scope:'user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative user-library-modify'})
      return res.writeHead(303,{Location:'https://accounts.spotify.com/authorize?'+params}).end()
    }
    const url = new URL(req.url,origin)
    if (url.pathname !== '/callback' || !pending || pending.state !== url.searchParams.get('state')) return res.writeHead(404).end()
    const {client_id,code_verifier} = pending
    pending = null
    const code = url.searchParams.get('code')
    if (!code) return page(say('Yetki verilmedi.','Access was not granted.'))
    await storeSpotify(await spotifyToken({client_id},{code,code_verifier,grant_type:'authorization_code',redirect_uri}))
    page(say('Spotify bağlandı. Telefonda Spotify bölümünü yeniden aç.','Spotify is connected. Reopen the Spotify section on your phone.'))
    server.close()
  } catch { page(say('Bağlantı kurulamadı. Uygulama ayarlarını kontrol et.','Could not connect. Check your app settings.')) }
})
server.listen(8790,'127.0.0.1',()=>console.log(say('Bilgisayarda bu adresi aç  ','Open this address on the computer  ')+origin))
setTimeout(()=>server.close(),600000).unref()
