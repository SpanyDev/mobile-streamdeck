const $ = id => document.getElementById(id)
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`
const escapeText = str => str.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const reasons = {
  disabled: tr('OBS Studio’da Araçlar → WebSocket Sunucu Ayarları bölümünü aç. WebSocket sunucusunu ve kimlik doğrulamayı etkinleştirip ayarları uygula.'),
  password: tr('OBS WebSocket ayarlarında parola ile kimlik doğrulamayı etkinleştir ve ayarları uygula.'),
  config: tr('Bilgisayarda OBS Studio’yu aç. Araçlar menüsünden WebSocket sunucusunu ve kimlik doğrulamayı etkinleştir.'),
  offline: tr('OBS Studio’yu aç ve WebSocket sunucusunun etkin olduğundan emin ol. Bağlantı otomatik kurulacak.')
}
let state = {}, tab = 'broadcast', online = false, busy = false
let lastRender, lastStatus, pollTimer, toastTimer, generation = 0

async function api(path, data = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), path.startsWith('kick/') || path === 'spotify' ? 25000 : 9000)
  try {
    const response = await fetch('/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), signal: controller.signal
    })
    if (!response.ok) throw new Error('Mobile Streamdeck', { cause: response.status })
    return await response.json()
  } finally { clearTimeout(timeout) }
}

function toast(message) {
  clearTimeout(toastTimer)
  $('toast').textContent = message
  $('toast').hidden = false
  toastTimer = setTimeout(() => { $('toast').hidden = true }, 2400)
}

function screen(paired) {
  const entering = paired && $('deck').hidden
  $('loading').hidden = true
  $('pair').hidden = paired
  $('device').hidden = $('deck').hidden = !paired
  if (entering) keepAwake()
  if (!paired) {
    wake?.release().catch(() => {})
    window.workbenchUI?.sync(false)
    stopPlayers()
    generation++
    clearTimeout(pollTimer)
    $('sheet').close()
    $('controls').replaceChildren()
    state = {}
    selected = kickProfile = undefined
    dragging = false
    $('statusbar').replaceChildren()
    lastStatus = undefined
    document.body.classList.remove('air')
    $('details').replaceChildren()
    lastRender = undefined
    $('pin').value = ''
  }
}

function group(title, body, status = '') {
  return `<section><div class="section">${title}<span>${status}</span></div>${body}</section>`
}
function key(action, glyph, label, info = '', style = '') {
  return `<button class="key ${style}" data-action="${action}"><span class="topline">${icon(glyph)}<span>${info}</span></span><b>${escapeText(label)}</b></button>`
}
function pcControls() {
  return group('Spotify',actionButton('spotify',tr('Şarkı ara, listeler ve sıra'),'music','wide')) +
    group('Discord', '<div class="grid">' +
    key('discordMic','mic',tr('Mikrofon aç / kapat'),'F13') +
    key('discordDeafen','headphones',tr('Kulaklık aç / kapat'),'F14') +
    '</div><p>' + tr('Kulaklığı kapatınca Discord mikrofonu da susturur.') + '</p>') +
    group(tr('Genel medya tuşları'), '<div class="grid triple">' +
    key('previous', 'skip-back', tr('Önceki')) + key('playPause', 'play', tr('Oynat / Duraklat'), '', 'ready') +
    key('next', 'skip-forward', tr('Sonraki')) + '</div>') +
    group(tr('Sistem sesi'), '<div class="grid triple">' +
    key('volumeDown', 'volume-1', tr('Azalt')) + key('volumeMute', 'volume-x', tr('Sessiz / Aç')) +
    key('volumeUp', 'volume-2', tr('Artır')) + '</div>') +
    group(tr('Kısayollar'), actionButton('windows',tr('Açık pencereler'),'panels-top-left','wide') + '<div class="grid quick">' + actionButton('desktop', tr('Masaüstü'), 'monitor') +
    actionButton('openObs', tr('OBS Studio’yu aç'), 'monitor-play') +
    actionButton('openSpotify', tr('Spotify aç'), 'music') + actionButton('openDiscord', tr('Discord aç'), 'messages-square') + '</div>')
}
let playerTimer, playerGeneration = 0, chosenApp, player, playerBusy = false
const players = $('players')
function stopPlayers() {
  clearTimeout(playerTimer)
  playerGeneration++
  players.hidden = true
  players.replaceChildren()
  player = undefined
}
function mediaTime(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}
const repeatModes = ['None', 'List', 'Track']
function showPlayers(list) {
  const current = list.find(p => p.app === chosenApp) || (!chosenApp && list[0])
  if (current) chosenApp = current.app
  if (!list.length) {
    player = undefined
    players.innerHTML = '<p>' + tr('Spotify’da veya başka bir oynatıcıda bir parça başlat. Oynatıcı burada otomatik görünecek.') + '</p>'
    return
  }
  const picker = '<select aria-label="' + tr('Medya uygulaması') + '" id="playerApp">' +
    (!current ? '<option selected disabled>' + tr('Oynatıcı seç') + '</option>' : '') +
    list.map((p, i) => '<option value="' + i + '"' + (p === current ? ' selected' : '') + '>' + escapeText(p.label) + '</option>').join('') + '</select>'
  if (!current || list.filter(p => p.app === current.app).length > 1) {
    player = undefined
    players.innerHTML = picker + '<p>' + (!current ? tr('Seçili oynatıcı kapandı.') : tr('Bu uygulamada birden fazla oynatıcı var. Diğer oturumları kapat.')) + '</p>'
  } else {
    const p = current
    const repeat = [tr('Tekrar kapalı'), tr('Listeyi tekrarla'), tr('Şarkıyı tekrarla')][repeatModes.indexOf(p.repeat)] || tr('Tekrar')
    const html = picker + '<div class="now"><div class="cover">' + icon('audio-lines') + '</div><div><b>' +
      escapeText(p.title || tr('Başlıksız')) + '</b><p>' + escapeText(p.artist || p.label) + '</p></div></div>' +
      (p.duration > 0 ? '<div class="timeline"><span id="elapsed"></span><input id="seek" aria-label="' + tr('Parçada konum') + '" type="range" min="0" max="' + Number(p.duration) + '" step="0.1" ' +
        (!p.canSeek ? 'disabled' : '') + '><span>' + mediaTime(p.duration) + '</span></div>' : '') +
      '<div class="row transport">' + actionButton('previous', tr('Önceki'), 'skip-back', '', !p.canPrevious) +
      actionButton(p.playing ? 'pause' : 'play', p.playing ? tr('Duraklat') : tr('Oynat'), p.playing ? 'pause' : 'play', 'ready', !(p.playing ? p.canPause : p.canPlay)) +
      actionButton('next', tr('Sonraki'), 'skip-forward', '', !p.canNext) + '</div><div class="row">' +
      (p.canShuffle ? actionButton('shuffle', p.shuffle ? tr('Karışık açık') : tr('Karıştır'), '', p.shuffle ? 'lit' : '') : '') +
      (p.canRepeat ? actionButton('repeat', repeat, 'refresh-cw', p.repeat !== 'None' ? 'lit' : '') : '') + '</div>'
    if (player?.html !== html) players.innerHTML = html
    player = { ...p, html }
    if ($('seek') && !$('seek').matches(':active') && !$('seek').dataset.editing) {
      $('seek').value = p.position
      $('elapsed').textContent = mediaTime(p.position)
    }
  }
  $('playerApp').onchange = event => {
    chosenApp = list[event.target.value].app
    showPlayers(list)
  }
}
async function pollPlayers() {
  clearTimeout(playerTimer)
  if (players.hidden || document.hidden || playerBusy) return
  const generation = ++playerGeneration
  try {
    const list = await api('media')
    if (generation === playerGeneration) showPlayers(list)
  } catch (error) {
    if (generation !== playerGeneration) return
    if (error.cause === 401) return screen(false)
    player = undefined
    players.innerHTML = '<p>' + tr('Windows medya bilgileri alınamadı. Yeniden deneniyor…') + '</p>'
  }
  if (generation === playerGeneration) playerTimer = setTimeout(pollPlayers, 1200)
}
async function controlPlayer(action, value) {
  if (!player || playerBusy) return
  playerGeneration++
  playerBusy = true
  players.inert = true
  try {
    await api('media/action', { action, value, app: player.app, title: player.title || '' })
  } catch (error) {
    if (error.cause === 401) screen(false)
    else toast(tr('Parça değişti veya oynatıcı bu komutu reddetti.'))
  } finally {
    playerBusy = false
    players.inert = false
    clearTimeout(playerTimer)
    playerTimer = setTimeout(pollPlayers, 250)
  }
}
players.onclick = event => {
  const action = event.target.closest('button')?.dataset.action
  if (!action || !player) return
  controlPlayer(action, action === 'shuffle' ? !player.shuffle :
    action === 'repeat' ? repeatModes[(repeatModes.indexOf(player.repeat) + 1) % 3] : undefined)
}
players.oninput = event => {
  if (event.target.id !== 'seek') return
  event.target.dataset.editing = 'true'
  $('elapsed').textContent = mediaTime(Number(event.target.value))
}
players.onchange = event => {
  if (event.target.id !== 'seek') return
  delete event.target.dataset.editing
  controlPlayer('seek', Number(event.target.value))
}
players.onpointercancel = () => { if ($('seek')) delete $('seek').dataset.editing }

const tabs = ['panel', 'broadcast', 'sources', 'mixer', 'kick', 'computer']
let selected, kickProfile, kickBusy = false, channelName = localStorage.getItem('kickChannel') || ''
let metersTimer, dragging = false, detailId = 0
const sourceKinds = {
  wasapi_input_capture: tr('Mikrofon'), wasapi_output_capture: tr('Ses çıkışı'),
  wasapi_process_output_capture: tr('Uygulama sesi'), browser_source: tr('Tarayıcı'),
  game_capture: tr('Oyun'), monitor_capture: tr('Ekran'), image_source: tr('Görsel'),
  dshow_input: tr('Kamera'), group: tr('Grup'), scene: tr('Sahne'), window_capture: tr('Pencere'),
  ffmpeg_source: tr('Medya'), vlc_source: tr('Medya'), text_gdiplus_v2: tr('Metin')
}
function actionButton(action, label, glyph = '', style = '', disabled = false) {
  return `<button data-action="${action}" class="${style}" ${disabled ? 'disabled' : ''}>${glyph ? icon(glyph) : ''}${escapeText(label)}</button>`
}
function options(names, active) {
  return names.map((name, i) => `<option value="${i}" ${name === active ? 'selected' : ''}>${escapeText(name)}</option>`).join('')
}
function sceneList() {
  return '<div class="scenes">' + state.scenes.map((name, i) => {
    const program = name === state.current
    const preview = state.studio && name === state.preview
    return `<button class="scene ${preview ? 'preview' : ''} ${program && state.streaming ? 'air' : ''}" data-action="scene-${i}" aria-pressed="${program}">
      <i></i>${escapeText(name)}${preview ? '<em>' + tr('Önizleme') + '</em>' : ''}
    </button>`
  }).join('') + '</div>'
}
function broadcastControls() {
  const { streaming, recording, paused, audio, studio, preview, replay, camera } = state
  const output = key('stream', 'radio', streaming ? tr('Yayını bitir') : tr('Yayını başlat'),
    streaming ? '' : tr('Hazır'), streaming ? 'live' : 'ready') +
    key('record', 'circle-dot', recording ? tr('Kaydı durdur') : tr('Kayıt al'),
      recording ? '' : tr('Kapalı'), recording ? 'live' : '')
  const recordingTools = recording ? '<div class="row">' +
    actionButton('pause', paused ? tr('Devam et') : tr('Duraklat'), paused ? 'play' : 'pause', paused ? 'ready' : '') +
    actionButton('split', tr('Dosyayı böl'), 'clapperboard', '', paused) + '</div>' : ''
  const quick = audio.map((a, i) => a.main === false ? '' :
    actionButton('mute-' + i, a.name, a.mic ? (a.muted ? 'mic-off' : 'mic') : (a.muted ? 'volume-x' : 'volume-2'),
      a.muted ? 'quiet' : 'audible')).join('')
  const tools = (typeof replay === 'boolean' ? '<div class="row">' +
    actionButton('replay', replay ? tr('Tamponu durdur') : tr('Tamponu başlat'), 'refresh-cw') +
    actionButton('saveReplay', tr('Klip kaydet'), 'save', '', !replay) + '</div>' : '') +
    (typeof camera === 'boolean' ? actionButton('camera', camera ? tr('Sanal kamerayı kapat') : tr('Sanal kamerayı aç'), 'video', 'wide') : '')
  return '<div>' + group('OBS Studio', '<div class="grid">' + output + '</div>' + recordingTools +
      '<div id="stats"></div>' + (state.scenes.includes(localStorage.getItem('breakScene')) ? actionButton('breakScene',tr('Molaya geç ve mikrofonları sustur'),'mic-off','danger wide') : ''), state.reconnecting ? tr('Yeniden bağlanıyor') : paused ? tr('Kayıt duraklatıldı') : streaming ? tr('Canlı') : tr('Yayın kapalı')) +
    (quick ? group(tr('Hızlı ses'), '<div class="grid quick">' + quick + '</div>', tr('Dokunarak sustur / aç')) : '') + '</div>' +
    '<div>' + group(tr('Sahneler'), sceneList() + (studio && preview ? actionButton('take', tr('Programa al') + ' · ' + preview, 'arrow-right', 'primary') : ''),
      studio ? tr('Dokunarak önizle') : tr('Anında geçiş')) + (tools ? group(tr('Yayın araçları'), tools) : '') + '</div>'
}

function sourceControls() {
  const { selected, scenes, items, studio, transitions = [], transition, duration } = state
  const program = selected === state.current
  const selector = '<select id="chooseScene" aria-label="' + tr('Düzenlenecek sahne') + '">' + options(scenes, selected) + '</select>'
  const buttons = '<div class="row">' + actionButton('snapshot', tr('Görüntü al'), 'camera') +
    actionButton('program', studio ? tr('Önizle') : program ? tr('Programda') : tr('Programa al'), 'monitor-play', '', !studio && program) + '</div>'
  const transitionControls = actionButton('studio', tr('Stüdyo modu') + ' · ' + (studio ? tr('Açık') : tr('Kapalı')), 'panels-top-left', 'wide') +
    (studio && state.preview ? actionButton('take', tr('Programa al') + ' · ' + state.preview, 'arrow-right', 'primary') : '') +
    (transitions.length ? '<div class="row"><select id="transition" aria-label="' + tr('Geçiş efekti') + '">' + options(transitions, transition) +
      '</select>' + (duration != null ? actionButton('duration', duration + ' ms', 'settings-2') : '') + '</div>' : '')
  const rows = items?.map((item, i) =>
    `<div class="sourceRow ${item.child ? 'child' : ''}">
      <button class="sourceName" data-action="item-${i}"><span>${escapeText(item.name)}</span>
        <small>${sourceKinds[item.kind] || tr('Kaynak')} · ${item.enabled ? tr('Görünür') : tr('Gizli')}</small></button>
      <button aria-label="${item.locked ? tr('Kilidi kaldır') : tr('Kilitle')}" data-action="lock-${i}" class="round">${icon(item.locked ? 'lock' : 'lock-open')}</button>
      <button aria-label="${item.enabled ? tr('Gizle') : tr('Göster')}" data-action="visible-${i}" class="round ${item.enabled ? 'lit' : ''}">${icon(item.enabled ? 'eye' : 'eye-off')}</button>
    </div>`).join('')
  return '<div>' + group(tr('Sahne seç'), selector + buttons + actionButton('gallery',tr('Tüm sahneleri görüntüle'),'layout-grid','wide'), program ? tr('Programda') : tr('Düzenleme')) +
    group(tr('Geçiş'), transitionControls) + '</div>' +
    group(tr('Kaynaklar'), rows || '<p>' + (items ? tr('Bu sahnede kaynak yok.') : tr('Kaynaklar okunamadı.')) + '</p>', tr('Ayrıntılar için ada dokun'))
}
function gain(db) { return db <= -60 ? '−∞ dB' : db.toFixed(1).replace('.', lang === 'tr' ? ',' : '.') + ' dB' }
function mixerControls() {
  const channels = state.audio.map((a, i) => {
    const glyph = a.mic ? (a.muted ? 'mic-off' : 'mic') : (a.muted ? 'volume-x' : 'volume-2')
    return `<article class="channel">
      <div class="channelTop">
        <button data-action="mute-${i}" class="round ${a.muted ? 'quiet' : 'audible'}" aria-label="${a.muted ? tr('Sesi aç') : tr('Sustur')}">${icon(glyph)}</button>
        <div><b>${escapeText(a.name)}</b><small>${sourceKinds[a.kind] || tr('Ses')} · ${a.muted ? tr('Sessiz') : tr('Açık')}</small></div>
        <button data-action="audio-${i}" class="round" aria-label="${tr('Ses ayarları')}">${icon('sliders-horizontal')}</button>
      </div>
      <div class="meter" aria-hidden="true"><i data-meter="${i}"></i></div>
      ${Number.isFinite(a.db) ? `<div class="fader"><input type="range" aria-label="${tr('Ses düzeyi')}" data-volume="${i}" min="-60" max="0" step="0.1" value="${a.db}"><output>${gain(a.db)}</output></div>` : ''}
    </article>`
  })
  return [true, false].map(main => {
    const html = channels.filter((_, i) => (state.audio[i].main !== false) === main).join('')
    return html ? group(main ? tr('Giriş ve çıkışlar') : tr('Diğer kaynaklar'), html, main ? tr('OBS ses mikseri') : tr('Kaynağa bağlı ses')) : ''
  }).join('') || '<p>' + tr('Ses kaynağı yok.') + '</p>'
}
async function meters() {
  clearTimeout(metersTimer)
  if (tab !== 'mixer' || !online || !state.connected || document.hidden || $('deck').hidden) return
  try {
    const peaks = new Map(await api('levels'))
    document.querySelectorAll('[data-meter]').forEach(el => { el.style.transform = `scaleX(${1 - (peaks.get(state.audio[el.dataset.meter]?.name) || 0) / 100})` })
  } catch { /* State polling owns connection errors. */ }
  clearTimeout(metersTimer)
  metersTimer = setTimeout(meters, 170)
}

function kickControls() {
  const slug = kickProfile?.slug || channelName
  const url = 'https://kick.com/popout/' + encodeURIComponent(slug) + '/chat'
    const chat = slug ? `<p id="kickLive"></p><iframe title="${tr('Kick sohbeti')}" src="${url}" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>
    <a class="out" href="${url}" rel="noopener noreferrer" target="_blank">${tr('Sohbeti Kick’te aç')} ${icon('external-link')}</a>` : ''
  const setup = '<p>' + tr('Yazmak ve moderasyon için bilgisayarda Kick-Bagla.cmd dosyasını açıp hesabını bağla.') + '</p>'
  const tools = kickProfile?.slug ? group(tr('Sohbet'), '<textarea id="draft" rows="3" maxlength="500" placeholder="' + tr('Sohbete bir mesaj yaz…') + '" aria-label="' + tr('Kick mesajı') + '"></textarea>' +
      actionButton('template',tr('Hazır mesajlar'),'messages-square','wide') +
      actionButton('message', tr('Mesaj gönder'), 'send', 'primary') +
    '<div class="row">' + actionButton('title', tr('Yayın başlığı')) + actionButton('moderate', tr('Moderasyon')) + '</div>' +
    actionButton('category', tr('Kategori değiştir'), 'layers-3', 'wide') +
    actionButton('delete', tr('Mesaj kimliğiyle sil'), '', 'wide danger')) :
    group(tr('Kanal'), actionButton('chooseKick', slug ? tr('Kanalı değiştir') : tr('Kanal adı gir'), 'messages-square', 'wide') +
      (kickProfile?.error === 'auth' ? '<p>' + tr('Kick oturumu yenilenemedi.') + '</p>' : '') + setup)
  return group('Kick', chat, escapeText(slug || tr('Sohbet'))) + tools
}

function render() {
  window.workbenchUI?.sync(online && tab === 'panel')
  if (online && tab === 'computer' && players.hidden) {
    players.hidden = false
    players.innerHTML = '<p>' + tr('Oynatıcılar aranıyor…') + '</p>'
    pollPlayers()
  } else if ((!online || tab !== 'computer') && !players.hidden) stopPlayers()
  $('link').textContent = online ? tr('Bağlı') : tr('Koptu')
  $('link').classList.toggle('off', !online)
  for (const id of tabs) $(id).setAttribute('aria-pressed', String(tab === id))
  $('statusbar').hidden = !online || !state.connected
  document.body.classList.toggle('air', online && !!state.streaming)
  if (online && state.connected) {
    const status = '<b>' + escapeText(state.current || 'OBS Studio') + '</b><span><strong class="' +
      (state.streaming ? 'on' : '') + '">' + (state.streaming ? tr('Canlı') + ' ' + escapeText(state.time) : tr('Yayın kapalı')) +
      '</strong>' + (state.recording ? '<strong class="rec">' + (state.paused ? 'Ⅱ ' : 'REC ') + escapeText(state.recordTime) + '</strong>' : '') + '</span>'
    if (status !== lastStatus) $('statusbar').innerHTML = lastStatus = status
  }
  const html = !online ? `<div class="notice">${icon('wifi-off')}<h2>${tr('Bilgisayara ulaşılamıyor')}</h2><p>${tr('Wi-Fi bağlantısını ve Mobile Streamdeck penceresini kontrol et. Yeniden deneniyor…')}</p></div>`
    : tab === 'panel' ? '' : tab === 'computer' ? pcControls() : tab === 'kick' ? kickControls()
    : !state.connected ? `<div class="notice">${icon('unplug')}<h2>${tr('OBS bağlantısı bekleniyor')}</h2>
      <p>${reasons[state.reason] || reasons.offline}</p>
      <button data-action="openObs">${icon('monitor-play')} ${tr('OBS Studio’yu aç')}</button></div>`
    : tab === 'sources' ? sourceControls() : tab === 'mixer' ? mixerControls() : broadcastControls()
  if (html !== lastRender) {
    $('controls').innerHTML = html
    lastRender = html
    if (tab === 'mixer') meters()
  }
  if (online && state.connected && tab === 'broadcast') {
    if (state.streaming) document.querySelector('[data-action="stream"] .topline span').textContent = state.time
    if (state.recording) document.querySelector('[data-action="record"] .topline span').textContent = state.recordTime
    $('stats').textContent = state.fps ? state.fps + ' FPS  ·  CPU ' + percentText(state.cpu) + '  ·  ' + state.disk + ' ' + tr('GB boş') + '  ·  ' + state.dropped + ' ' + tr('kare kaybı') : ''
  }
}

async function refresh() {
  clearTimeout(pollTimer)
  const id = ++generation
  try {
    const result = await api('state', { scene: selected, tab })
    if (id !== generation) return
    if (dragging) { pollTimer = setTimeout(refresh, 400); return }
    state = result
    online = true
  } catch (error) {
    if (id !== generation) return
    if (error.cause === 401) return screen(false)
    online = false
    $('sheet').close()
  }
  screen(true)
  render()
  if (!document.hidden) pollTimer = setTimeout(refresh, state.streaming || state.recording ? 1000 : 2000)
}

function dialog(title, html) {
  detailId++
  $('details').onclick = null
  $('heading').textContent = title
  $('details').innerHTML = html
  if (!$('sheet').open) $('sheet').showModal()
  $('sheet').scrollTop = 0
}
async function send(command, path = 'action') {
  const isKick = path === 'kick/action'
  if (!online || (isKick ? kickBusy : busy)) return false
  if (isKick) {
    kickBusy = true
    toast(tr('Kick yanıtı bekleniyor…'))
  } else {
    busy = true
    generation++
    clearTimeout(pollTimer)
  }
  try {
    await api(path, command)
    if (path === 'kick/action') toast(tr('Kick işlemi tamamlandı.'))
    if (command.action === 'saveReplay') toast(tr('Klip kaydedildi.'))
    if (command.action === 'split') toast(tr('Yeni kayıt dosyasına geçildi.'))
    if (command.action === 'openObs') toast(tr('OBS Studio başlatılıyor…'))
      if (command.action === 'discordMic') toast(tr('Discord mikrofon kısayolu gönderildi.'))
      if (command.action === 'discordDeafen') toast(tr('Discord kulaklık kısayolu gönderildi.'))
    return true
  } catch (error) {
    if (error.cause === 401) return screen(false)
    if (!isKick) $('sheet').close()
    if (command.action === 'breakScene') return toast(tr('Mola işlemi tam doğrulanamadı. Sahneyi ve mikrofonları kontrol et.'))
    toast(error.cause === 429 ? tr('Biraz bekleyip tekrar dene.') : path === 'kick/action' ? tr('Kick işlemi doğrulanamadı. Yetkileri ve bilgileri kontrol et.') : command.action.startsWith('discord') ? tr('Discord kısayolu gönderilemedi. Masaüstü uygulamasını kontrol et.') : tr('İşlem uygulanamadı. OBS ayarlarını kontrol et.'))
  } finally {
    if (isKick) kickBusy = false
    else {
      if (!$('deck').hidden) await refresh()
      busy = false
    }
  }
}
function confirmAction(title, text, label, command, kick = false) {
  dialog(title, '<p>' + escapeText(text) + '</p>' +
    `<button id="confirm" class="${command.action === 'stream' && command.value ? 'primary' : 'danger'}">${escapeText(label)}</button><button id="cancel">${tr('Vazgeç')}</button>`)
  $('cancel').onclick = () => $('sheet').close()
  $('confirm').onclick = async () => {
    $('sheet').close()
    const success = await send({ ...command, confirmed: true }, kick ? 'kick/action' : 'action')
    if (success && kick && command.action === 'message' && $('draft')?.value.trim() === command.value) $('draft').value = ''
  }
}
function edit(title, html, submit) {
  dialog(title, '<form id="editForm">' + html + '<button class="primary">' + tr('Devam et') + '</button></form>')
  $('editForm').onsubmit = event => {
    event.preventDefault()
    const value = $('field').value.trim()
    if (!value) return
    const target = $('target')?.value
    $('sheet').close()
    submit(value, target)
  }
}
const textField = (label, extra = '') => `<label>${label}<input id="field" required ${extra}></label>`
let kickTimer
async function kickStats() {
  clearTimeout(kickTimer)
  const el = $('kickLive')
  if (!el || !kickProfile?.slug || document.hidden) return
  try {
    const data = await api('kick/info')
    el.textContent = [data.live ? data.viewers + ' ' + tr('izleyici') : tr('Çevrimdışı'), data.category, data.title].filter(Boolean).join(' · ')
  } catch { el.textContent = tr('Kanal bilgileri alınamadı.') }
  if (el.isConnected) kickTimer = setTimeout(kickStats, 30000)
}
function kickAction(action) {
  if (kickBusy) return toast(tr('Önceki Kick işlemi sürüyor.'))
  if (action === 'chooseKick') return edit(tr('Kick kanalı'), textField(tr('Kanal adı'), 'pattern="[a-zA-Z0-9_\\-]{1,25}" autocomplete="off"'), value => {
    channelName = value.toLowerCase()
    localStorage.setItem('kickChannel', channelName)
    render()
  })
  if (!kickProfile?.slug) return
  if (action === 'template') {
    const templates = JSON.parse(localStorage.getItem('kick.templates')) || ['Yayına hoş geldiniz!','Kısa bir mola, birazdan buradayım.','İzlediğiniz için teşekkürler!'].map(tr)
    dialog(tr('Hazır mesajlar'),templates.map((t,i) => actionButton('text-' + i,t)).join('') + actionButton('addText',tr('Mesaj ekle'),'plus'))
    $('details').onclick = event => {
      const a = event.target.closest('button')?.dataset.action
      if (!a) return
      if (a === 'addText') return edit(tr('Yeni hazır mesaj'),textField(tr('Mesaj'),'maxlength="500"'),value => {
        templates.push(value)
        localStorage.setItem('kick.templates',JSON.stringify(templates))
        $('draft').value = value
      })
      $('draft').value = templates[Number(a.slice(5))]
      $('sheet').close()
    }
    return
  }
  if (action === 'category') return edit(tr('Kategori ara'), textField(tr('Kategori adı'),'minlength="3" maxlength="100"'), async query => {
    try {
      const results = await api('kick/info',{ query })
      if (!results.length) return toast(tr('Kategori bulunamadı.'))
      if (tab !== 'kick' || $('deck').hidden || $('sheet').open) return
      dialog(tr('Kategori seç'), results.map((r,i) => actionButton('category-' + i,r.name)).join(''))
      $('details').onclick = e => {
        const r = results[e.target.closest('button')?.dataset.action.slice(9)]
        if (r) confirmAction(tr('Kategori değişsin mi?'), r.name, tr('Güncelle'), { action, value:r.name, target:r.id }, true)
      }
    } catch { toast(tr('Kategori araması başarısız.')) }
  })
  if (action === 'message') {
    const value = $('draft').value.trim()
    if (!value) return $('draft').focus()
    return confirmAction(tr('Sohbete gönderilsin mi?'), value, tr('Gönder'), { action, value }, true)
  }
  if (action === 'moderate') {
    const labels = { 1: tr('1 dakika sustur'), 5: tr('5 dakika sustur'), 10: tr('10 dakika sustur'), 60: tr('1 saat sustur'), ban: tr('Kalıcı yasakla'), unban: tr('Yasağı kaldır') }
    return edit(tr('Moderasyon'), textField(tr('Kullanıcı adı'), 'maxlength="25" autocapitalize="none"') +
      '<label>' + tr('İşlem') + '<select id="target">' + Object.entries(labels).map(([k, label]) => '<option value="' + k + '">' + label + '</option>').join('') + '</select></label>',
      (value, target) => confirmAction(tr('İşlemi onayla'), '@' + value + ' · ' + labels[target], labels[target], { action, value, target }, true))
  }
  const deleting = action === 'delete'
  edit(deleting ? tr('Mesaj sil') : tr('Yayın başlığı'), textField(deleting ? tr('Kick mesaj kimliği (UUID)') : tr('Yeni başlık'), 'maxlength="140"'),
    value => confirmAction(deleting ? tr('Mesaj silinsin mi?') : tr('Başlık güncellensin mi?'), value, deleting ? tr('Sil') : tr('Güncelle'), { action, value }, true))
}

function itemTarget(item) {
  return { scene: state.selected, id: item.id, parent: item.parent, name: item.name }
}
async function showDetails(type, target) {
  const title = type === 'snapshot' ? target.scene : target.name
  dialog(title, '<p>' + tr('OBS’den alınıyor…') + '</p>')
  const id = detailId
  let info
  try { info = await api('details', { type, ...target }) }
  catch {
    if (id === detailId) $('details').innerHTML = '<p>' + tr('OBS bilgileri alınamadı. Kaynağı tekrar seç.') + '</p>'
    return
  }
  if (id !== detailId || !$('sheet').open) return
  if (type === 'snapshot') {
    $('details').innerHTML = '<p>' + tr('Anlık görüntü') + ' · ' + new Date().toLocaleTimeString(lang) + '</p><img id="snapshot" alt="' + tr('Sahne önizlemesi') + '"><button id="reload">' + tr('Yenile') + '</button>'
    $('snapshot').src = info.imageData
    $('reload').textContent = tr('Canlı önizleme başlat')
    let live = false
    async function previewFrame() {
      if (!live || id !== detailId || !$('sheet').open || document.hidden) return
      try {
        const frame = await api('details', { type, ...target })
        if (id !== detailId || !live || !$('sheet').open) return
        $('snapshot').src = frame.imageData
        $('details').querySelector('p').textContent = tr('Önizleme') + ' · ' + new Date().toLocaleTimeString(lang)
        setTimeout(previewFrame, 700)
      } catch { if (id === detailId) { live = false; $('reload').textContent = tr('Tekrar dene') } }
    }
    $('reload').onclick = () => {
      live = !live
      $('reload').textContent = live ? tr('Önizlemeyi durdur') : tr('Canlı önizleme başlat')
      if (live) previewFrame()
    }
    return
  }
  let body = ''
  if (type === 'source') {
    const item = state.items?.find(i => i.id === target.id && i.parent === target.parent && i.name === target.name)
    if (!item) return $('sheet').close()
    body = group(tr('Katman sırası'), '<div class="row">' +
      actionButton('up', tr('Yukarı'), 'arrow-up', '', item.locked || item.index === item.count - 1) +
      actionButton('down', tr('Aşağı'), 'arrow-down', '', item.locked || !item.index) + '</div>', item.locked ? tr('Kilitli') : '')
    if (item.transform && !item.locked) {
      const field = (id,label,v) => '<label>' + label + '<input type="number" required step="any" id="' + id + '" value="' + Number(v) + '"></label>'
      const t = item.transform
      body += group(tr('Konum ve ölçek'),'<div class="row">' + field('posX',tr('X (piksel)'),t.x) + field('posY',tr('Y (piksel)'),t.y) + '</div>' +
        (t.bounded ? '<p>' + tr('Bu kaynağın boyutunu OBS sınırları belirliyor.') + '</p>' : '<div class="row">' + field('sizeX',tr('Genişlik %'),t.scaleX*100) + field('sizeY',tr('Yükseklik %'),t.scaleY*100) + '</div>') +
        actionButton('transform',tr('Konumu uygula')))
    }
    if (item.kind === 'browser_source') body += actionButton('refreshBrowser', tr('Tarayıcı kaynağını yenile'), 'refresh-cw')
    if (['ffmpeg_source', 'vlc_source'].includes(item.kind)) {
      body += group(tr('Medya'), '<div class="grid">' + [tr('Oynat'), tr('Duraklat'), tr('Durdur'), tr('Başa dön')]
        .map((label, i) => actionButton('media-' + i, label)).join('') + '</div>')
    }
  } else {
    const modes = [tr('İzleme kapalı'), tr('Sadece izle (çıkış kapalı)'), tr('İzle ve çıkışa gönder')]
    if (info.devices?.length) {
      const names = info.devices.map(d => d.name)
      body += '<label>' + tr('Aygıt') + '<select id="deviceList"><option value="">' + tr('Aygıt seç') + '</option>' + options(names, info.devices.find(d => d.selected)?.name) + '</select></label>'
    }
    if (info.monitor >= 0) body += '<label>' + tr('Ses izleme') + '<select id="monitorMode">' + options(modes, modes[info.monitor]) + '</select></label>'
    if (info.tracks) body += group(tr('Ses izleri'), '<div class="tracks">' + Object.entries(info.tracks).map(([n, on]) =>
      `<button data-action="track-${Number(n)}" aria-pressed="${on}">${Number(n)}</button>`).join('') + '</div>')
    if (info.balance != null) body += `<label>${tr('Sol / sağ dengesi')}<input id="balance" type="range" min="0" max="100" value="${Math.round(info.balance * 100)}"></label>` +
      actionButton('center', tr('Ortala'))
    if (info.offset != null) body += `<label>${tr('Ses gecikmesi (ms)')}<input id="offset" type="number" min="-950" max="20000" value="${info.offset}" required></label>` + actionButton('offset', tr('Gecikmeyi uygula'))
  }
  if (info.filters.length) body += group(tr('Filtreler'), info.filters.map((filter, i) =>
    actionButton('filter-' + i, filter.name, filter.enabled ? 'check' : 'x', filter.enabled ? 'audible' : '') +
    (filter.fields || []).map((field,j) => '<label>' + escapeText(tr(field.label)) +
      '<input id="param-' + i + '-' + j + '" type="number" required min="' + field.min + '" max="' + field.max +
      '" step="' + (field.key === 'release_time' ? 1 : 'any') + '" placeholder="' + tr('OBS varsayılanı') + '" value="' +
      (field.current ?? '') + '"></label>' + actionButton('param-' + i + '-' + j, tr('Uygula'))).join('')).join(''))
  $('details').innerHTML = body
  async function update(command) {
    if (busy) return
    $('details').inert = true
    const ok = await send({ ...target, ...command })
    $('details').inert = false
    if (!ok || id !== detailId || !$('sheet').open) return
    if (command.action === 'media' || command.action === 'refreshBrowser') {
      $('sheet').close()
      toast(tr('Kaynak güncellendi.'))
    } else {
      const top = $('sheet').scrollTop
      await showDetails(type, target)
      if (detailId === id + 1) $('sheet').scrollTop = top
    }
  }
  if ($('deviceList')) $('deviceList').onchange = event => {
    const value = info.devices[event.target.selectedIndex - 1]?.name
    if (value) confirmAction(tr('Aygıt değişsin mi?'), target.name + ' → ' + value, tr('Aygıtı değiştir'), { ...target, action: 'device', value })
  }
  if ($('monitorMode')) $('monitorMode').onchange = event => update({ action: 'monitor', value: Number(event.target.value) })
  if ($('balance')) $('balance').onchange = event => update({ action: 'balance', value: Number(event.target.value) / 100 })
  $('details').onclick = event => {
    const action = event.target.closest('button')?.dataset.action
    if (!action || busy) return
    const [kind, index] = action.split('-')
    if (kind === 'track') update({ action: 'track', track: Number(index), value: !info.tracks[index] })
    if (kind === 'filter') update({ action: 'filter', filter: info.filters[index].name, value: !info.filters[index].enabled })
    if (kind === 'param' && $(action).reportValidity()) {
      const filter = info.filters[index]
      const field = filter.fields[action.split('-')[2]]
      update({action:'filterValue',filter:filter.name,value:{key:field.key,number:$(action).valueAsNumber}})
    }
    if (action === 'center') update({ action: 'balance', value: 0.5 })
    if (action === 'offset' && $('offset').reportValidity()) update({ action, value: Number($('offset').value) })
    if (action === 'up' || action === 'down') update({ action: 'move', value: action === 'up' ? 1 : -1 })
    if (action === 'refreshBrowser') update({ action })
    if (action === 'transform') {
      if (![...$('details').querySelectorAll('input')].every(input => input.reportValidity())) return
      update({ action, value:{x:$('posX').valueAsNumber,y:$('posY').valueAsNumber,
        scaleX:$('sizeX')?.valueAsNumber/100,scaleY:$('sizeY')?.valueAsNumber/100} })
    }
    if (kind === 'media') update({ action: kind, value: ['PLAY', 'PAUSE', 'STOP', 'RESTART'][index] })
  }
}

$('controls').oninput = event => {
  const input = event.target
  if (input.dataset.volume == null) return
  dragging = true
  input.nextElementSibling.textContent = gain(Number(input.value))
}
$('controls').onpointercancel = () => { dragging = false }
$('controls').onchange = event => {
  const input = event.target
  if (input.id === 'chooseScene') {
    selected = state.scenes[input.value]
    $('controls').inert = true
    refresh().finally(() => { $('controls').inert = false })
  } else if (input.id === 'transition') send({ action: 'transition', name: state.transitions[input.value] })
  else if (input.dataset.volume != null) {
    dragging = false
    lastRender = undefined
    send({ action: 'volume', name: state.audio[input.dataset.volume].name, value: Number(input.value) })
  }
}
$('controls').onclick = event => {
  const action = event.target.closest('button')?.dataset.action
  if (!action || busy) return
  const [kind, index] = action.split('-')
  if (tab === 'kick') return kickAction(action)
  if (action === 'spotify') return spotifyPanel()
  if (action === 'windows') return windowPicker()
  if (action === 'gallery') return sceneGallery()
  if (action === 'breakScene') return send({action,name:localStorage.getItem('breakScene')})
  if (action === 'stream') {
    const value = !state.streaming
    return confirmAction(value ? tr('Yayın başlasın mı?') : tr('Yayın bitsin mi?'),
      value ? tr('OBS Studio ayarlarındaki platformda canlı yayına geçeceksin.') : tr('Mevcut canlı yayın sonlandırılacak.'),
      value ? tr('Yayını başlat') : tr('Yayını bitir'), { action, value })
  }
  if (action === 'record') {
    if (state.recording) return confirmAction(tr('Kayıt durdurulsun mu?'), tr('Mevcut dosya tamamlanacak.'), tr('Kaydı durdur'), { action, value: false })
    return send({ action, value: true })
  }
  if (action === 'split') return confirmAction(tr('Kayıt bölünsün mü?'), tr('Kayıt yeni bir dosyada sürecek.'), tr('Dosyayı böl'), { action })
  if (action === 'pause') return send({ action, value: !state.paused })
  if (['studio', 'replay', 'camera'].includes(action)) return send({ action, value: !state[action] })
  if (action === 'take') return send({ action, name: state.preview })
  if (action === 'duration') return edit(tr('Geçiş süresi'), textField(tr('Milisaniye'), 'type="number" min="50" max="20000" value="' + state.duration + '"'), value => send({ action, value: Number(value) }))
  if (action === 'snapshot') return showDetails('snapshot', { scene: state.selected })
  if (kind === 'scene' || action === 'program') {
    const name = action === 'program' ? state.selected : state.scenes[index]
    if (state.studio || name !== state.current) send({ action: state.studio ? 'preview' : 'scene', name })
    return
  }
  if (kind === 'mute' || kind === 'audio') {
    const { name, muted } = state.audio[index]
    return kind === 'mute' ? send({ action: 'mute', name, value: !muted }) : showDetails('audio', { name })
  }
  if (['visible', 'lock', 'item'].includes(kind)) {
    const item = state.items[index]
    if (kind === 'item') return showDetails('source', itemTarget(item))
    return send({ ...itemTarget(item), action: kind, value: kind === 'visible' ? !item.enabled : !item.locked })
  }
  send({ action })
}

$('settings').onclick = () => {
  dialog(tr('Bağlantı'), `<p>${tr('Bilgisayar')} · ${location.host}<br>OBS Studio · ${state.connected && online ? tr('Bağlı') : tr('Bağlı değil')}</p>
    <p>${tr('iPhone’da hızlı erişim için Safari’nin Paylaş menüsünden “Ana Ekrana Ekle”yi seç.')}</p>
    <div id="breakSetup"></div><label>Dil / Language<select id="langSelect"><option value="tr">Türkçe</option><option value="en">English</option></select></label><button id="wakeButton"></button><button class="danger" id="logout">${icon('unplug')} ${tr('Eşleştirmeyi kaldır')}</button>`)
  if (state.connected) {
    const scenes = state.scenes.slice()
    $('breakSetup').innerHTML = '<label>' + tr('Mola sahnesi') + '<select id="breakSelect"><option value="">' + tr('Kapalı') + '</option>' +
      options(scenes,localStorage.getItem('breakScene')) + '</select></label><p>' + tr('Mola düğmesi seçtiğin sahneyi programa alır ve OBS mikrofonlarını susturur. Ekran veya kamera içermeyen bir sahne seç.') + '</p>'
    $('breakSelect').onchange = e => {
      if (e.target.value === '') localStorage.removeItem('breakScene')
      else localStorage.setItem('breakScene',scenes[e.target.value])
      render()
    }
  }
  $('langSelect').value = lang
  $('langSelect').onchange = e => setLang(e.target.value)
  wakeSetting()
  $('logout').onclick = async () => {
    try { await api('logout'); screen(false) }
    catch { $('sheet').close(); toast(tr('Bağlantıyı kontrol et.')) }
  }
}
$('langSwitch').textContent = lang === 'tr' ? 'English' : 'Türkçe'
$('langSwitch').onclick = () => setLang(lang === 'tr' ? 'en' : 'tr')
$('close').onclick = () => $('sheet').close()
$('sheet').onclick = event => {
  const box = $('sheet').getBoundingClientRect()
  if (event.target === $('sheet') && (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right)) $('sheet').close()
}
$('sheet').onclose = () => {
  if (!$('sheet').open) { detailId++; $('details').replaceChildren() }
}
for (const id of tabs) $(id).onclick = async () => {
  tab = id
  dragging = false
  render()
  window.scrollTo(0, 0)
  refresh()
  if (tab === 'kick') {
    kickProfile = await api('kick/status').catch(() => ({ error: 'auth' }))
    if (!$('deck').hidden && tab === 'kick') { render(); kickStats() }
  }
}
$('login').onsubmit = async event => {
  event.preventDefault()
  const submit = $('login').querySelector('button')
  submit.disabled = true
  $('pairError').textContent = ''
  try {
    await api('pair', { pin: $('pin').value, remember:$('remember').checked })
    $('pin').value = ''
    await refresh()
  } catch (error) {
    $('pairError').textContent = error.cause === 401 ? tr('Kod geçersiz. Bilgisayardaki güncel kodu gir.')
      : error.cause === 429 ? tr('Çok fazla deneme. Bir dakika bekle.') : tr('Bilgisayara ulaşılamadı.')
    $('pin').select()
  } finally { submit.disabled = false }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { dragging = false; clearTimeout(pollTimer) }
  else if ($('pair').hidden) { refresh(); meters(); pollPlayers(); kickStats() }
})
refresh()
