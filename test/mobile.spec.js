import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { makeServer } from '../src/server.js'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'tr-TR' })
test('mobile pairing and controller', async ({ page }, testInfo) => {
  const network = { address: '127.0.0.1', cidr: '127.0.0.1/32' }
  const state = {
    connected: true, current: 'Yayın Ekran Paylaşımı', scenes: ['Yayın Ekran Paylaşımı', 'Sahne 2'],
    selected: 'Sahne 2', items: [{ id: 4, parent: 'Sahne 2', name: 'Chat', enabled: true }],
    audio: [{ name: 'Mic/Aux', mic: true, muted: false, db: -12 }, { name: 'Masaüstü Sesi', muted: true }],
    streaming: false, recording: false, time: '00:04:11', recordTime: '00:01:25'
  }
  const commands = []
  const mediaCommands = []
  const track = { title: 'Parça', artist: 'Sanatçı', position: 12, duration: 180, canNext: true, canSeek: true, canShuffle: true, canRepeat: true, repeat: 'None' }
  let pin
  const server = makeServer({
    spotify: async ({action}) => ({items:action === 'search' ? [{name:'Örnek şarkı',uri:'spotify:track:'+'a'.repeat(22),by:'Sanatçı'}] : [],device:'PC',deviceId:'mock'}),
    network, displayPin(code) { pin = code },
    media: {
      list: () => [{ ...track, label: 'Spotify', app: 'spotify.exe' }, { ...track, label: 'Player', app: 'player.exe' }],
      act: command => mediaCommands.push(command), close() {}
    },
    keyboard: { press(action) { commands.push(action) }, close() {} },
    kick: { status: () => ({ slug: 'test' }), info: () => ({ live:true, viewers:12 }), act(command) { commands.push(command.action) } },
    obs: { status: () => state, details: () => ({ filters: [], tracks: { 1: true, 2: false } }), act(command) {
      commands.push(command.action)
      if (command.action === 'stream') state.streaming = command.value
      if (command.action === 'scene') state.current = command.name
      if (command.action === 'visible') state.items[0].enabled = command.value
      if (command.action === 'record') state.recording = command.value
      if (command.action === 'pause') state.paused = command.value
    }, close() {} }
  })
  server.listen(0, network.address)
  await once(server, 'listening')
  const shot = name => page.screenshot({ path: testInfo.outputPath(name + '.png') })
  const button = name => page.getByRole('button', { name })
  try {
    await page.goto('http://127.0.0.1:' + server.address().port)
    await expect(page.locator('#pin')).toBeVisible()
    await shot('pair')
    await page.locator('#pin').fill(pin)
    await button('Bağlan').tap()
    await expect(button('Yayını başlat')).toBeVisible()
    await shot('deck')
    await button('Ayarlar').tap()
    await page.locator('#breakSelect').selectOption('1')
    await page.locator('#close').tap()
    await expect(button('Molaya geç')).toBeVisible()
    await page.locator('#panel').tap()
    await expect(page.locator('.pad')).toHaveCount(9)
    await shot('panel')
    await button('Düzenle').tap()
    await button('Tuş ekle').tap()
    await page.locator('#padName').fill('Test makrosu')
    for (const label of ['Kayıt al', 'Kaydı duraklat']) {
      await page.locator('#command').selectOption({ label })
      await button('Adım ekle').tap()
    }
    await page.locator('#details [data-action="save"]').tap()
    await button('Bitti').tap()
    await page.reload()
    await page.locator('#panel').tap()
    await button('Test makrosu').tap()
    await expect.poll(() => commands.slice()).toEqual(['record','pause'])
    await expect(page.locator('#progress button')).toHaveCount(0)
    commands.length = 0
    state.recording = state.paused = false
    await button('Geri sayım').tap()
    await page.locator('#progress button').tap()
    await expect(page.locator('#progress button')).toHaveCount(0)
    await button('Efektler').tap()
    await expect(button('Bildirim.wav')).toBeVisible()
    await page.locator('#broadcast').tap()
    await button('Yayını başlat').tap()
    await button('Vazgeç').tap()
    expect(commands).toHaveLength(0)
    await button('Yayını başlat').tap()
    await page.locator('#confirm').tap()
    await expect(button('Yayını bitir')).toBeVisible()
    await button('Sahne 2').tap()
    await expect(button('Sahne 2')).toHaveAttribute('aria-pressed', 'true')
    await button('Bilgisayar').tap()
    await expect(page.locator('.now')).toContainText('Sanatçı')
    await shot('pc')
    await button('Şarkı ara').tap()
    await page.locator('#song').fill('Örnek')
    await page.locator('#searchMusic button').tap()
    await expect(page.locator('#results')).toContainText('Örnek şarkı')
    await page.locator('#close').tap()
    await page.locator('#players [data-action="next"]').tap()
    await expect.poll(() => mediaCommands[0]?.app).toBe('spotify.exe')
    await page.locator('#playerApp').selectOption('1')
    await page.locator('#seek').fill('45')
    await expect.poll(() => mediaCommands[1]).toEqual({ app: 'player.exe', title: 'Parça', action: 'seek', value: 45 })
    await button('Artır').tap()
    await expect.poll(() => commands).toEqual(['stream', 'scene', 'volumeUp'])
    await button('Mikrofon aç / kapat').tap()
    await expect.poll(() => commands.at(-1)).toBe('discordMic')
    await button('Kulaklık aç / kapat').tap()
    await expect.poll(() => commands.at(-1)).toBe('discordDeafen')
    await page.locator('#broadcast').tap()
    await button('Kayıt al').tap()
    await button('Duraklat').tap()
    await button('Devam et').tap()
    await expect(button('Duraklat')).toBeVisible()
    await page.locator('#sources').tap()
    await button('Gizle').tap()
    await expect(button('Göster')).toBeVisible()
    await page.locator('#mixer').tap()
    await button('Ses ayarları').first().tap()
    await page.locator('[data-action="track-2"]').tap()
    await expect.poll(() => commands.at(-1)).toBe('track')
    await page.locator('#close').tap()
    await page.route('https://kick.com/**', route => route.fulfill({ body: 'Chat' }))
    await page.locator('#kick').tap()
    await page.locator('#draft').fill('Test')
    await button('Mesaj gönder').tap()
    await page.locator('#cancel').tap()
    expect(commands).not.toContain('message')
    await button('Moderasyon').tap()
    await page.locator('#field').fill('example')
    await button('Devam et').tap()
    await page.locator('#confirm').tap()
    await expect.poll(() => commands.at(-1)).toBe('moderate')
    await page.setViewportSize({ width: 320, height: 568 })
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320)
    state.connected = false
    state.reason = 'disabled'
    await page.reload()
    await expect(page.getByText('OBS bağlantısı bekleniyor')).toBeVisible()
    await page.route('**/state', route => route.abort())
    await expect(page.getByText('Bilgisayara ulaşılamıyor')).toBeVisible()
    await page.unroute('**/state')
    await expect(page.getByText('OBS bağlantısı bekleniyor')).toBeVisible()
    await button('Ayarlar').tap()
    await page.locator('#langSelect').selectOption('en')
    await expect(page.getByText('Waiting for OBS')).toBeVisible()
    await button('Settings').tap()
    await button('Unpair').tap()
    await expect(button('Connect')).toBeVisible()
    await button('Türkçe').tap()
    await expect(button('Bağlan')).toBeVisible()
  } finally { server.close() }
})
