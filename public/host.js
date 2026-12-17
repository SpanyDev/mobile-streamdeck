// Pairing page for the computer that runs Mobile Streamdeck. The server only serves it to this machine.
const $ = id => document.getElementById(id)
const states = {
  online: ['online', tr('Telefon bağlı')],
  paired: ['', tr('Telefon eşleşti, şu an bağlı değil')],
  none: ['wait', tr('Eşleşme bekleniyor')]
}
let expires = 0

function tick() {
  const left = Math.max(0, expires - Date.now())
  $('time').style.transform = 'scaleX(' + left / 600000 + ')'
  const minutes = Math.ceil(left / 60000)
  $('left').textContent = tr('Kod yenilenmesine') + ' ' + minutes + ' ' + tr('dk')
}

async function load() {
  try {
    const res = await fetch('/host/state', { cache: 'no-store' })
    if (!res.ok) throw new Error(res.status)
    const state = await res.json()
    document.querySelector('main').classList.remove('off')
    $('down').hidden = true
    if ($('qr').getAttribute('src') !== state.qr) $('qr').src = state.qr
    $('url').textContent = state.url.replace('http://', '')
    $('pin').textContent = state.pin.slice(0, 3) + ' ' + state.pin.slice(3)
    expires = state.expires
    const [tone, text] = states[state.phone]
    $('phone').className = 'pill ' + tone
    $('phone').textContent = text
    $('forget').hidden = state.phone === 'none'
    tick()
  } catch {
    document.querySelector('main').classList.add('off')
    $('down').hidden = false
    $('phone').className = 'pill'
    $('phone').textContent = tr('Durdu')
  }
}

$('forget').addEventListener('click', async () => {
  if (!confirm(tr('Telefonun bağlantısı kapatılsın mı? Tekrar bağlanmak için yeni kodu girmesi gerekir.'))) return
  await fetch('/host/forget', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  load()
})

$('qr').alt = tr('QR kod')
load()
setInterval(load, 2500)
setInterval(tick, 1000)
