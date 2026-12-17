import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { networkInterfaces } from 'node:os'
import { BlockList } from 'node:net'
import { randomBytes, randomInt, createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import QRCode from 'qrcode'
import { createObs, obsActions } from './obs.js'
import { createKick } from './kick.js'
import { createSpotify } from './spotify.js'
import { createStudio, uploadEffect } from './studio.js'
import { say } from './locale.js'
import { createKeyboard, createMedia, launchObs, launchPlayer } from './windows.js'

export function findLan(interfaces = networkInterfaces()) {
  return Object.entries(interfaces)
    .flatMap(([name, items]) => items.map(item => ({ ...item, name })))
    .filter(i => !i.internal && i.family === 'IPv4' && i.cidr &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address) &&
      !/vEthernet|VirtualBox|VMware|Loopback/i.test(i.name))
    .sort((a, b) => Number(/wi-?fi|wlan/i.test(b.name)) - Number(/wi-?fi|wlan/i.test(a.name)))[0]
}

function assets() {
  const files = new Map()
  for (const [path, type] of Object.entries({
    '/': 'text/html', '/style.css': 'text/css', '/app.js': 'text/javascript', '/panel.js': 'text/javascript',
    '/icon.png': 'image/png', '/app.webmanifest': 'application/manifest+json', '/extras.js':'text/javascript', '/lang.js':'text/javascript',
    '/host': 'text/html', '/host.js': 'text/javascript', '/host.css': 'text/css'
  })) {
    const name = path === '/' ? '/index.html' : path === '/host' ? '/host.html' : path
    files.set(path, [type, readFileSync(new URL('./public' + name, import.meta.url))])
  }
  const icons = 'radio circle-dot mic mic-off volume-2 volume-x volume-1 monitor monitor-play panels-top-left skip-back skip-forward play settings-2 x check wifi wifi-off arrow-right chevron-right unplug layers-3 sliders-horizontal messages-square eye eye-off lock lock-open arrow-up arrow-down pause camera refresh-cw save send external-link audio-lines video clapperboard headphones ellipsis bookmark'.split(' ')
  icons.push('layout-grid','plus','pencil','timer','music','sparkles','trash-2','move','zap','heart','gamepad-2')
  const sprite = icons.map(name => {
    const svg = readFileSync(new URL('./node_modules/lucide-static/icons/' + name + '.svg', import.meta.url), 'utf8')
    return svg.replace(/<svg[^>]*>/, '<symbol id="' + name + '" viewBox="0 0 24 24">').replace('</svg>', '</symbol>')
  }).join('')
  const html = files.get('/')[1].toString().replace('<!-- icons -->', sprite)
  files.set('/', ['text/html', html])
  return new Map([...files].map(([path, [type, content]]) => [path, {
    type, content, zipped: type.startsWith('image/') ? null : gzipSync(content), tag: '"' + digest(content).slice(0, 20) + '"'
  }]))
}

const digest = value => createHash('sha256').update(value).digest('hex')
export function makeServer({ network, displayPin, rememberFile, obs = createObs(), keyboard = createKeyboard(), launch = launchObs, kick = createKick(), media = createMedia(), spotify = createSpotify() }) {
  const files = assets()
  const studio = createStudio()
  const allowed = new BlockList()
  allowed.addSubnet(network.address, Number(network.cidr.split('/')[1]))
  let pin, pinAt, session, expiresAt, rotateTimer, lastSeen = 0, qr
  if (rememberFile) {
    try {
      const saved = JSON.parse(readFileSync(rememberFile,'utf8'))
      if (Number.isFinite(saved.until) && saved.until > Date.now() && /^[a-f0-9]{64}$/.test(saved.hash)) {
        session = saved.hash
        expiresAt = saved.until
      }
    } catch { /* This computer may not have a remembered device. */ }
  }
  let attempts = [], commands = []
  const lastLaunch = new Map()
  function rotate() {
    const previous = pin
    do { pin = randomInt(100000, 1000000).toString() } while (pin === previous)
    pinAt = Date.now()
    displayPin(pin)
    clearTimeout(rotateTimer)
    rotateTimer = setTimeout(rotate, 600000).unref()
  }

  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https://i.scdn.co https://image-cdn-ak.spotifycdn.com; frame-src https://kick.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    function reply(code, data = {}) {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    const host = network.address + ':' + req.socket.localPort
    if (!allowed.check(req.socket.remoteAddress) || req.headers.host !== host) return reply(403)
    // The pairing page shows the code, so only the computer running the server may open it.
    const local = req.socket.remoteAddress === req.socket.localAddress
    if (req.url.startsWith('/host') && !local) return reply(404)
    if (req.method === 'GET' && req.url === '/host/state') {
      const url = 'http://' + host
      if (qr?.url !== url) qr = { url, image: 'data:image/svg+xml;base64,' + Buffer.from(await QRCode.toString(url, { type: 'svg', margin: 1 })).toString('base64') }
      const paired = Boolean(session && Date.now() < expiresAt)
      return reply(200, { url, qr: qr.image, pin, expires: pinAt + 600000, phone: !paired ? 'none' : Date.now() - lastSeen < 15000 ? 'online' : 'paired' })
    }
    if (req.method === 'GET' && files.has(req.url)) {
      // The phone keeps these files and only asks whether they changed.
      const { type, content, zipped, tag } = files.get(req.url)
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Vary', 'Accept-Encoding')
      res.setHeader('ETag', tag)
      if (req.headers['if-none-match'] === tag) return res.writeHead(304).end()
      const gzip = zipped && /\bgzip\b/.test(req.headers['accept-encoding'])
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', ...gzip && { 'Content-Encoding': 'gzip' } })
      return res.end(gzip ? zipped : content)
    }
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + host) return reply(403)
    const signedIn = () => session && Date.now() < expiresAt && req.headers.cookie?.split(/;\s*/).some(pair => pair.startsWith('streamdeck=') && digest(pair.slice(11)) === session)
    if (req.url === '/effect-upload') {
      if (!signedIn()) return reply(401)
      if (req.headers['content-type'] !== 'application/octet-stream' || !(Number(req.headers['content-length']) <= 8388608)) return reply(413)
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      if (!signedIn()) return reply(401)
      try {
        await uploadEffect(decodeURIComponent(req.headers['x-name'] || ''), Buffer.concat(chunks))
        return reply(201)
      } catch (error) { return reply(error.code === 'EEXIST' ? 409 : 422) }
    }
    if (req.headers['content-type'] !== 'application/json') return reply(403)
    if (!(Number(req.headers['content-length']) <= (req.url === '/studio' && signedIn() ? 98304 : 4096))) return reply(413)
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) raw += chunk
    let body
    try { body = JSON.parse(raw) } catch { return reply(400) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400)
    const now = Date.now()
    if (req.url === '/pair') {
      attempts = attempts.filter(t => now - t < 60000)
      if (attempts.length >= 6) return reply(429)
      if (body.pin !== pin) {
        attempts.push(now)
        return reply(401)
      }
      attempts = []
      const token = randomBytes(32).toString('hex')
      const remember = rememberFile && body.remember === true
      const age = remember ? 2592000 : 86400
      const until = now + age*1000
      if (remember) {
        mkdirSync(dirname(rememberFile),{recursive:true})
        writeFileSync(rememberFile,JSON.stringify({hash:digest(token),until}))
      } else if (rememberFile) rmSync(rememberFile,{force:true})
      session = digest(token)
      expiresAt = until
      res.setHeader('Set-Cookie', 'streamdeck=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + age)
      rotate()
      return reply(200)
    }
    if (req.url === '/host/forget') {
      if (rememberFile) rmSync(rememberFile,{force:true})
      session = undefined
      lastSeen = 0
      rotate()
      return reply(200)
    }
    if (!signedIn()) return reply(401)
    lastSeen = now
    if (req.url === '/logout') {
      if (rememberFile) rmSync(rememberFile,{force:true})
      session = undefined
      res.setHeader('Set-Cookie', 'streamdeck=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
      return reply(200)
    }
    if (req.url === '/state') return reply(200, await obs.status(body))
    if (req.url === '/levels') return reply(200, obs.levels?.() || [])
    if (req.url === '/kick/status') return reply(200, await kick.status())
    if (!['/action', '/details', '/kick/action', '/kick/info', '/media', '/media/action', '/studio','/spotify'].includes(req.url)) return reply(404)
    commands = commands.filter(t => now - t < 1000)
    if (commands.length >= 10) return reply(429)
    commands.push(now)
    try {
      if (req.url === '/spotify') return reply(200,await spotify(body))
      if (req.url === '/studio') return reply(200, await studio.request(body))
      if (req.url === '/kick/info') return reply(200, await kick.info(body))
      if (req.url === '/media') return reply(200, await media.list())
      if (req.url === '/media/action') { await media.act(body); return reply(200) }
      if (req.url === '/details') return reply(200, await obs.details(body))
      if (req.url === '/kick/action') await kick.act(body)
      else if (obsActions.has(body.action)) await obs.act(body)
      else if (['openObs','openSpotify','openDiscord'].includes(body.action)) {
        if (now - (lastLaunch.get(body.action) || 0) < 10000) return reply(429)
        lastLaunch.set(body.action, now)
        if (body.action === 'openObs') await launch()
        else await launchPlayer(body.action)
      } else await keyboard.press(body.action)
      return reply(200)
    } catch { return reply(422) }
  }
  const server = createServer({ requestTimeout: 10000 }, (req, res) => {
    handle(req, res).catch(() => { res.writeHead(500); res.end() })
  })
  server.on('listening', rotate)
  server.on('close', () => {
    clearTimeout(rotateTimer)
    keyboard.close()
    studio.close()
    media.close()
    obs.close()
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const network = findLan()
  if (!network) {
    console.error(say('Yerel ağ bulunamadı. Wi-Fi bağlantını kontrol et.', 'No local network found. Check your Wi-Fi connection.'))
    process.exit(1)
  }
  const port = 8787
  const url = 'http://' + network.address + ':' + port
  // Started from the tray icon: no console window, the pairing page shows the code instead.
  const tray = process.env.STREAMDECK_TRAY === '1'
  const data = join(process.env.LOCALAPPDATA,'MobileStreamdeck')
  const qr = tray ? '' : await QRCode.toString(url, { type: 'terminal', small: true })
  const parent = Number(process.env.STREAMDECK_PARENT)
  if (tray && parent) setInterval(() => { try { process.kill(parent, 0) } catch { process.exit() } }, 3000).unref()
  const server = makeServer({ network, rememberFile: join(data,'paired.json'), displayPin(pin) {
    if (tray) return
    console.clear()
    console.log('MOBILE STREAMDECK   /   ' + network.name + '\n\n' + qr)
    console.log(say('iPhone ile QR kodunu tara veya Safari’de aç  ', 'Scan the QR code with your iPhone or open in Safari  ') + url)
    console.log(say('\nTek kullanımlık eşleştirme kodu   ', '\nOne-time pairing code   ') + pin + say('   (10 dakika)', '   (10 minutes)'))
    console.log(say('Bu bilgisayarda eşleştirme sayfası  ', 'Pairing page on this computer  ') + url + '/host')
    console.log(say('\nYeni eşleştirme önceki bağlantıyı kapatır.', '\nPairing again disconnects the previous device.'))
    console.log(say('Sadece güvendiğin ağda kullan. Bu pencereyi yayında gösterme.', 'Use only on a network you trust. Do not show this window on stream.'))
    console.log(say('Mobile Streamdeck’i kapatmak için Ctrl+C tuşlarına bas.', 'Press Ctrl+C to stop Mobile Streamdeck.'))
  } })
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? say('8787 numaralı port kullanımda. Mobile Streamdeck zaten açık olabilir.', 'Port 8787 is in use. Mobile Streamdeck may already be running.') : error.message)
    process.exitCode = 1
  })
  server.listen(port, network.address, () => {
    if (!tray) return
    mkdirSync(data, { recursive: true })
    writeFileSync(join(data, 'url.txt'), url + '/host')
    console.log(new Date().toISOString() + ' ' + say('Hazır', 'Ready') + ' ' + url)
  })
}
