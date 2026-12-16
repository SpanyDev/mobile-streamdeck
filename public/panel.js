// Personal controls live on this device. Commands use the same authenticated routes as the main deck.
window.workbenchUI = (() => {
  const root = $('workbench')
  const studio = (action, key, value) => api('studio', { action, key, value, output: action === 'play' ? localStorage.getItem('effects.output') : undefined })
  let outputs = [], mixes = []
  try { mixes = JSON.parse(localStorage.getItem('audio.mixes') || '[]') } catch {}
  const glyphs = ['zap','mic','radio','headphones','video','gamepad-2','music','monitor','heart','timer','camera','layers-3','pause','play','save','volume-2','volume-x','sparkles']
  const colors = [tr('Limon'),tr('Mavi'),tr('Mor'),tr('Mercan'),tr('Turkuaz'),tr('Grafit')]
  const button = (id, label, glyph, css = '', disabled = false) => actionButton(id, label, glyph, css, disabled)
  const picks = (name, label, labels, active, content) => '<div class="picks ' + name + 's" role="radiogroup" aria-label="' + label + '">' + labels.map((text, i) =>
    `<label class="${name}${i}"><input type="radio" name="${name}" value="${i}" aria-label="${text}" ${i === active ? 'checked' : ''}>${content(i)}</label>`).join('') + '</div>'
  const picked = name => Number($('details').querySelector(`[name=${name}]:checked`).value)
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  let mode = 'keys', profile = 0, editing = false, moving = null, effects = [], rows = [], sources = []
  let timer, serial = 0, job, pages, dragIndex, touchTarget
  const storage = 'streamdeck.panels.v1'
  const card = (name, glyph, color, ...steps) => ({ name, glyph, color, steps })
  const step = (action, value) => ({ action, value })
  try { pages = JSON.parse(localStorage.getItem(storage) || localStorage.getItem('kumanda.panels.v1')) } catch {}
  if (!Array.isArray(pages) || !pages.length) pages = [tr('Yayın'),tr('Oyun'),tr('Günlük')].map(name => ({
    name, cols: 3, keys: [
      card(tr('Mikrofonları sustur'), 'mic', 3, step('micMute')),
      card(tr('Kayıt al'), 'camera', 1, step('record', true)),
      card(tr('Klip kaydet'), 'save', 2, step('saveReplay')),
      card(tr('Önceki'), 'music', 5, step('previous')),
      card(tr('Oynat / Dur'), 'play', 0, step('playPause')),
      card(tr('Sonraki'), 'music', 5, step('next')),
      card(tr('OBS aç'), 'video', 4, step('openObs')),
      card(tr('Geri sayım'), 'timer', 1, step('wait', 3), step('effect','Bildirim.wav')),
      card(tr('Sessiz'), 'volume-x', 3, step('volumeMute'))
    ]
  }))
  profile = Math.max(0,pages.findIndex(p => p.name === localStorage.getItem('activeProfile')))
  const save = () => {
    try {
      localStorage.setItem(storage, JSON.stringify(pages))
      localStorage.setItem('activeProfile',pages[profile].name)
    } catch { toast(tr('Tarayıcı bu düzeni kaydedemedi. Daha küçük görsel seç.')) }
  }
  const page = () => pages[profile]
  const percent = name => Number(localStorage.getItem('gain:' + name) ?? 40)
  function keys() {
    const p = page()
    const toolbar = '<div class="row"><select aria-label="' + tr('Profil') + '" id="profile">' + options(pages.map(x => x.name), p.name) +
      '</select>' + button('edit', editing ? tr('Bitti') : tr('Düzenle'), editing ? 'check' : 'pencil') + '</div>'
    const layout = editing ? '<div class="row">' + button('new',tr('Profil'),'plus') +
      '<select aria-label="' + tr('Sütun sayısı') + '" id="cols">' + [2,3,4,5].map(n => '<option ' + (p.cols === n ? 'selected' : '') + ' value="' + n + '">' + n + ' ' + tr('sütun') + '</option>').join('') +
      '</select></div><div class="row">' + button('rename',tr('Ad değiştir')) + button('copy',tr('Kopyala')) +
      (pages.length > 1 ? button('deleteProfile',tr('Sil'),'','danger') : '') + '</div><p>' + tr('Düzenlemek için dokun, sıralamak için sürükle.') + '</p>' : ''
    const cards = p.keys.map((k,i) => `<button class="pad tone${k.color}" draggable="${editing}" data-action="pad" data-i="${i}">
      ${/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(k.art) ? '<img alt="" width="42" height="42" src="' + k.art + '">' : icon(k.glyph)}<b>${escapeText(k.name)}</b>${k.steps.length > 1 ? '<small>' + k.steps.length + ' ' + tr('adım') + '</small>' : ''}</button>`).join('')
    return toolbar + layout + '<div id="pads" class="cols' + p.cols + '">' + cards +
      (editing || !cards ? button('add',tr('Tuş ekle'),'plus','pad') : '') + '</div>'
  }
  function catalog() {
    const list = []
    const add = (title, action, value, extra = {}) => list.push({ title, cmd: { action, value, ...extra } })
    for (const p of pages) if (p !== page()) add(tr('Profil aç') + ' · ' + p.name,'profile',p.name)
    for (const [name, action] of [
      [tr('Tüm mikrofonları sustur'),'micMute'],[tr('OBS aç'),'openObs'],[tr('Spotify aç'),'openSpotify'],[tr('Discord aç'),'openDiscord'],
      [tr('Discord mikrofon · F13'),'discordMic'],[tr('Discord kulaklık · F14'),'discordDeafen'],
      [tr('Medya oynat / duraklat'),'playPause'],[tr('Sonraki şarkı'),'next'],[tr('Önceki şarkı'),'previous'],
      [tr('Sistem sesini değiştir · sessiz/aç'),'volumeMute'],[tr('Ses artır'),'volumeUp'],[tr('Ses azalt'),'volumeDown'],
      [tr('Masaüstünü göster'),'desktop'],[tr('Klip kaydet'),'saveReplay'],[tr('Efekti kes'),'stopEffect']
    ]) add(name,action)
    for (const [action, yes, no] of [['stream',tr('Yayına başla'),tr('Yayını bitir')],['record',tr('Kayıt al'),tr('Kaydı durdur')],['pause',tr('Kaydı duraklat'),tr('Kayda devam et')],['camera',tr('Sanal kamera aç'),tr('Sanal kamera kapat')]]) {
      add(yes,action,true); add(no,action,false)
    }
    for (const name of state.scenes || []) add(tr('Sahne') + ' · ' + name,'scene',undefined,{ name })
    for (const name of state.scenes || []) add(tr('Mola ve mikrofonları sustur') + ' · ' + name,'breakScene',undefined,{ name })
    for (const {scene, id, name, parent} of sources) for (const value of [false,true]) {
      add((value ? tr('Göster') + ' · ' : tr('Gizle') + ' · ') + scene + ' / ' + name,'visible',value,{scene,id,name,parent})
    }
    for (const a of state.audio || []) for (const value of [true,false]) add((value ? tr('Sustur') + ' · ' : tr('Ses aç') + ' · ') + a.name,'mute',value,{ name:a.name })
    for (const f of effects) add(tr('Efekt') + ' · ' + tr(f),'effect',f)
    for (const seconds of [1,3,5,10,15,30,60]) add(seconds + ' ' + tr('sn bekle'),'wait',seconds)
    return list
  }
  async function editor(index) {
    const currentPage = page()
    if (state.connected && !sources.length) {
      const scenes = state.scenes.slice()
      const results = []
      for (const scene of scenes) {
        if (root.hidden || !editing || currentPage !== page()) return
        const result = await api('state',{tab:'sources',scene}).catch(() => null)
        if (result?.selected === scene && result.items) results.push(...result.items.map(item => ({ ...item, scene })))
      }
      sources = results
    }
    if (root.hidden || currentPage !== page() || $('sheet').open) return
    const cards = page().keys
    const k = cards[index] || card('', 'zap', 0)
    const items = catalog()
    let art = k.art
    const chosen = k.steps.map(cmd => {
      let i = items.findIndex(item => JSON.stringify(item.cmd) === JSON.stringify(cmd))
      if (i < 0) i = items.push({ cmd, title: tr('Şu anda yok') + ' · ' + (cmd.name || cmd.value || cmd.action) }) - 1
      return i
    })
    dialog(tr('Tuş ayarları'), '<label>' + tr('Tuş adı') + '<input id="padName" maxlength="32" placeholder="' + tr('Örn. Mola') + '"></label>' +
      picks('tone', tr('Renk'), colors, k.color, () => '<b></b>') +
      picks('glyph', tr('Simge'), [tr('Şimşek'),tr('Mikrofon'),tr('Yayın'),tr('Kulaklık'),'Video',tr('Oyun'),tr('Müzik'),tr('Ekran'),tr('Kalp'),tr('Saat'),tr('Kamera'),tr('Sahne'),tr('Duraklat'),tr('Oynat'),tr('Kaydet'),tr('Ses'),tr('Sessiz'),tr('Efekt')], glyphs.indexOf(k.glyph), i => icon(glyphs[i])) +
      '<label>' + tr('Özel görsel veya GIF (en çok 250 KB)') + '<input id="customArt" type="file" accept="image/png,image/jpeg,image/gif,image/webp"></label>' +
      (art ? button('clearArt',tr('Simgeye dön')) : '') +
      '<div id="steps"></div><label>' + tr('Yeni işlem') + '<select id="command">' + options(items.map(x => x.title),'') + '</select></label>' +
      button('append',tr('Adım ekle'),'plus') + button('save',tr('Kaydet'),'check','primary') +
      (cards[index] ? '<div class="row">' + button('left',tr('Öne taşı'),'arrow-up') + button('right',tr('Arkaya taşı'),'arrow-down') + '</div>' + button('remove',tr('Tuşu sil'),'trash-2','danger') : ''))
    $('padName').value = k.name
    $('customArt').onchange = e => {
      const file = e.target.files[0]
      if (!file) return
      if (file.size > 250000 || !/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
        e.target.value = ''
        return alert(tr('En çok 250 KB boyutunda PNG, JPG, GIF veya WebP seç.'))
      }
      const reader = new FileReader()
      const submit = $('details').querySelector('[data-action="save"]')
      submit.disabled = true
      reader.onload = () => { art = reader.result }
      reader.onloadend = () => { submit.disabled = false }
      reader.readAsDataURL(file)
    }
    function steps() {
      $('steps').innerHTML = chosen.map((n,i) => button('del-' + i, (i+1) + '. ' + items[n].title, 'x')).join('')
      $('command').disabled = chosen.length >= 12
    }
    steps()
    $('details').onclick = e => {
      const a = e.target.closest('button')?.dataset.action
      if (!a) return
      if (a === 'clearArt') { art = undefined; $('customArt').value = ''; e.target.hidden = true; return }
      if (a === 'append' && chosen.length < 12) chosen.push(Number($('command').value))
      if (a.startsWith('del-')) chosen.splice(Number(a.slice(4)),1)
      if (a === 'save') {
        if (!chosen.length) chosen.push(Number($('command').value))
        cards[index] = card($('padName').value.trim() || items[chosen[0]].title, glyphs[picked('glyph')], picked('tone'), ...chosen.map(i => items[i].cmd))
        cards[index].art = art
      } else if (a === 'remove') cards.splice(index,1)
      else if (a === 'left' || a === 'right') reorder(index, index + (a === 'left' ? -1 : 1))
      else return steps()
      $('sheet').close()
      save(); draw()
    }
  }
  function reorder(from, to) {
    const cards = page().keys
    if (!cards[from] || !cards[to] || from === to) return
    cards.splice(to,0,...cards.splice(from,1))
    save(); draw()
  }
  function cancel() {
    job = null
    $('progress')?.replaceChildren()
  }
  async function execute(k) {
    if (job) return toast(tr('Önce çalışan makroyu durdur.'))
    const active = job = {}
    const progress = text => {
      if ($('progress')) $('progress').innerHTML = button('cancel',text + ' · ' + tr('Durdur'),'x','danger wide')
    }
    let n = 0
    try {
      for (const cmd of k.steps) {
        if (job !== active) return
        progress(k.name + ' · ' + (++n) + '/' + k.steps.length)
        if (cmd.action === 'profile') {
          const next = pages.findIndex(p => p.name === cmd.value)
          if (next < 0) throw new Error()
          profile = next; save(); draw()
        } else if (cmd.action === 'wait') {
          for (let i=cmd.value; i>0 && job===active; i--) { progress(k.name + ' · ' + i + ' ' + tr('sn')); await sleep(1000) }
        } else if (cmd.action === 'effect') await studio('play',cmd.value,percent(cmd.value))
        else if (cmd.action === 'stopEffect') await studio('stop')
        else if (cmd.action === 'micMute') {
          const mics = state.audio?.filter(a => a.mic)
          if (!mics?.length) throw new Error()
          for (const m of mics) {
            if (job !== active) return
            await api('action',{action:'mute',name:m.name,value:true})
          }
        } else await api('action',{ ...cmd, confirmed:true })
        if (k.steps.length > 1) await sleep(160)
      }
      if (job === active) toast(k.steps.some(c => c.action.startsWith('discord')) ? tr('Discord kısayolu gönderildi.') : k.name + ' ' + tr('tamamlandı.'))
    } catch { toast(tr('Adım') + ' ' + n + ' ' + tr('başarısız. Kalan adımlar durduruldu.')) }
    finally { if (job === active) { cancel(); refresh() } }
  }
  function trigger(k) {
    if (!k.steps.some(c => c.action === 'stream' || c.action === 'record' && !c.value)) return execute(k)
    const list = catalog()
    dialog(tr('İşlemleri onayla'), '<p>' + k.steps.map(c => escapeText(list.find(x => JSON.stringify(x.cmd) === JSON.stringify(c))?.title || c.action)).join('<br>') + '</p><button id="runMacro" class="danger">' + tr('Onayla ve çalıştır') + '</button>')
    $('runMacro').onclick = () => { $('sheet').close(); execute(k) }
  }
  function sounds() {
    const output = localStorage.getItem('effects.output')
    const available = outputs.some(d => d.id === output)
    return '<label>' + tr('Efekt çıkışı') + '<select id="effectOut"><option value="">' + tr('Windows varsayılanı') + '</option>' +
      (output && !available ? '<option selected disabled>' + tr('Çıkış bulunamadı') + '</option>' : '') +
      outputs.map((d,i) => '<option value="' + i + '"' + (d.id === output ? ' selected' : '') + '>' + escapeText(d.name) + '</option>').join('') +
      '</select></label><label>' + tr('MP3 veya WAV yükle · 8 MB') + '<input type="file" accept=".mp3,.wav" id="uploadEffect"></label>' +
      button('stop',tr('Efekti durdur'),'x','wide danger') + effects.map((name,i) =>
      '<article class="channel sound">' + button('sound-' + i,tr(name),'play','wide') +
      '<div class="fader"><input aria-label="' + tr('Efekt sesi') + '" type="range" data-effect="' + i + '" value="' + percent(name) + '"><output>' + percentText(percent(name)) + '</output></div></article>'
    ).join('') + '<p>' + tr('Yayın için OBS’nin yakaladığı ses çıkışını seç.') + '</p>'
  }
  async function upload(file) {
    if (!file) return
    if (file.size > 8388608) return toast(tr('8 MB veya daha küçük bir dosya seç.'))
    try {
      const name = file.name.replace(/[^\p{L}\p{N}_ -](?![a-z0-9]{3}$)/giu,'_')
      const response = await fetch('/effect-upload',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Name':encodeURIComponent(name)},body:file})
      if (response.status === 409) return toast(tr('Bu isim zaten var. Farklı ad seç.'))
      if (!response.ok) throw new Error()
      effects = await studio('effects')
      if (mode === 'fx' && !root.hidden) draw()
      toast(tr('Efekt eklendi.'))
    } catch { toast(tr('Yükleme başarısız. Dosya adını ve biçimini kontrol et.')) }
  }
  function mixPicker() {
    dialog(tr('Ses profilleri'),button('capture',tr('Mevcut sesleri kaydet'),'plus','primary') +
      mixes.map((m,i) => button('load-' + i, m.name + ' · ' + m.rows.length + ' ' + tr('kanal'),'audio-lines')).join(''))
    $('details').onclick = e => {
      const a = e.target.closest('button')?.dataset.action
      if (!a) return
      if (a === 'capture') {
        const snapshot = rows.map(({key,volume,muted}) => ({key,volume,muted}))
        return edit(tr('Ses profili kaydet'),textField(tr('Profil adı'),'maxlength="30"'),name => {
          if (mixes.some(m => m.name === name)) return toast(tr('Bu ad kullanılıyor.'))
          mixes.push({name, rows:snapshot})
          localStorage.setItem('audio.mixes',JSON.stringify(mixes))
          toast(tr('Ses profili kaydedildi.'))
        })
      }
      const index = Number(a.slice(5)), mix = mixes[index]
      const targets = mix.rows.filter(x => rows.some(r => r.key === x.key))
      dialog(mix.name, '<p>' + targets.length + ' ' + tr('eşleşen ses kanalının ses seviyesi ve sessiz durumu değişecek. Diğer uygulamalar korunacak.') + '</p>' +
        button('apply',tr('Uygula'),'check','primary',!targets.length) + button('forget',tr('Profili sil'),'trash-2','danger'))
      $('details').onclick = async event => {
        const action = event.target.closest('button')?.dataset.action
        if (action === 'forget') {
          mixes.splice(index,1)
          localStorage.setItem('audio.mixes',JSON.stringify(mixes))
          $('sheet').close()
        }
        if (action === 'apply' && targets.length) {
          $('sheet').close()
          try {
            const result = await studio('mix',undefined,targets)
            const applied = targets.filter(t => result.some(r => r.key === t.key && r.muted === t.muted && r.volume === t.volume))
            toast(applied.length + '/' + targets.length + ' ' + tr('kanal uygulandı.'))
          } catch { toast(tr('Ses profili doğrulanamadı.')) }
          poll()
        }
      }
    }
  }
  function channels() {
    if (!rows.length) return '<p>' + tr('Ses oturumu yok.') + '</p>'
    return button('mixes',tr('Ses profilleri'),'sliders-horizontal','wide') + rows.map((r,i) => '<article class="channel"><div class="channelTop">' +
      button('mute-' + i,'',r.muted ? 'volume-x' : 'volume-2', r.muted ? 'round quiet' : 'round audible') +
      '<div><b>' + escapeText(r.name) + '</b><small>' + escapeText(r.device) + '</small></div></div>' +
      '<div class="fader"><input type="range" aria-label="' + tr('Uygulama sesi') + '" data-channel="' + i + '" value="' + r.volume + '"><output>' + percentText(r.volume) + '</output></div></article>').join('') || '<p>' + tr('Ses oturumu yok.') + '</p>'
  }
  let changing = false
  async function poll() {
    clearTimeout(timer)
    const id = ++serial
    if (root.hidden || document.hidden) return
    try {
      const data = await studio(mode === 'audio' ? 'list' : 'stats')
      if (serial !== id || root.hidden) return
      if (mode === 'audio') {
        if (!changing && !root.querySelector('input:active')) { rows = data; $('board').innerHTML = channels() }
      } else $('pcStats').textContent = 'CPU ' + percentText(data.cpu) + '   ·   RAM ' + percentText(data.ram) + (data.usage == null ? '' : '   ·   GPU ' + percentText(data.usage) + '   ·   ' + data.temp + ' °C')
    } catch {
      if (id === serial) $('pcStats').textContent = tr('Bilgiler alınamadı. Yeniden deneniyor…')
    }
    if (id === serial) timer = setTimeout(poll,mode === 'audio' ? 3000 : 5000)
  }
  function draw() {
    root.innerHTML = '<div class="row segment">' + [tr('Tuşlar'),tr('PC mikseri'),tr('Efektler')].map((t,i) => {
      const id = ['keys','audio','fx'][i]
      return button(id,t,'',mode===id ? 'lit' : '')
    }).join('') + '</div><div id="pcStats"></div><div id="progress"></div><div id="board">' +
      (mode === 'keys' ? keys() : mode === 'fx' ? sounds() : '<p>' + tr('Ses oturumları alınıyor…') + '</p>') + '</div>'
    changing = false
    poll()
  }
  async function update(cmd) {
    changing = true
    try { await cmd } catch { toast(tr('Ses işlemi uygulanamadı.')) }
    finally { changing = false; if (mode === 'audio') poll() }
  }
  root.oninput = e => {
    if (e.target.type !== 'range') return
    changing = true
    e.target.nextElementSibling.textContent = percentText(e.target.value)
  }
  root.onchange = e => {
    const el = e.target, value = Number(el.value)
    changing = false
    if (el.id === 'uploadEffect') upload(el.files[0])
    if (el.id === 'effectOut') {
      if (el.value === '') localStorage.removeItem('effects.output')
      else localStorage.setItem('effects.output',outputs[value].id)
    }
    if (el.id === 'profile') { profile = value; save(); draw() }
    if (el.id === 'cols') { page().cols = value; save(); draw() }
    if (el.dataset.channel != null) update(studio('volume',rows[el.dataset.channel].key,value))
    if (el.dataset.effect != null) localStorage.setItem('gain:' + effects[el.dataset.effect],String(value))
  }
  root.onclick = e => {
    const b = e.target.closest('button')
    if (!b) return
    const a = b.dataset.action
    if (a === 'cancel') return cancel()
    if (job) return toast(tr('Makro çalışıyor.'))
    if (a === 'mixes') return mixPicker()
    if (['keys','audio','fx'].includes(a)) {
      mode = a; draw()
      if (a === 'fx') studio('outputs').then(data => {
        outputs = data
        if (!root.hidden && mode === 'fx' && !changing) $('board').innerHTML = sounds()
      }).catch(() => toast(tr('Ses aygıtları alınamadı.')))
    }
    if (a === 'edit') { editing = !editing; sources = []; draw() }
    if (a === 'deleteProfile' && pages.length > 1) {
      if (pages.some(p => p !== page() && p.keys.some(k => k.steps.some(s => s.action === 'profile' && s.value === page().name)))) return toast(tr('Önce bu profile giden tuşları kaldır.'))
      dialog(tr('Profil silinsin mi?'), '<p>' + escapeText(page().name) + ' ' + tr('ve tüm tuşları kaldırılacak.') + '</p><button id="eraseProfile" class="danger">' + tr('Profili sil') + '</button>')
      $('eraseProfile').onclick = () => { pages.splice(profile,1); profile = 0; save(); draw(); $('sheet').close() }
    }
    if (['new','copy','rename'].includes(a)) edit(a === 'rename' ? tr('Ad değiştir') : tr('Yeni profil'),textField(tr('Profil adı'),'maxlength="25"'),name => {
      if (pages.some(p => p.name === name)) return toast(tr('Bu isim zaten kullanılıyor.'))
      if (a === 'rename') {
        for (const p of pages) for (const k of p.keys) for (const s of k.steps) if (s.action === 'profile' && s.value === page().name) s.value = name
        page().name = name
      } else profile = pages.push(a === 'copy' ? { ...JSON.parse(JSON.stringify(page())), name } : { name, cols:3, keys:[] }) - 1
      save(); draw()
    })
    if (a === 'add') editor(page().keys.length)
    if (a === 'pad') editing ? editor(Number(b.dataset.i)) : trigger(page().keys[b.dataset.i])
    if (a.startsWith('mute-')) {
      const r = rows[a.slice(5)]
      update(studio('mute',r.key,!r.muted))
    }
    if (a.startsWith('sound-')) {
      const f = effects[a.slice(6)]
      update(studio('play',f,percent(f)))
    }
    if (a === 'stop') update(studio('stop'))
  }
  root.ondragstart = e => {
    dragIndex = e.target.closest('[data-i]')?.dataset.i
    if (dragIndex != null) e.dataTransfer.setData('text/plain',dragIndex)
  }
  root.ondragover = e => { if (editing) e.preventDefault() }
  root.ondrop = e => { e.preventDefault(); if (editing) reorder(Number(dragIndex), Number(e.target.closest('[data-i]')?.dataset.i)) }
  root.ontouchstart = e => { if (editing) moving = e.target.closest('[data-i]') }
  root.addEventListener('touchmove', e => {
    if (!moving) return
    e.preventDefault()
    const t = e.touches[0]
    touchTarget?.classList.remove('drop')
    touchTarget = document.elementFromPoint(t.clientX,t.clientY)?.closest('[data-i]')
    touchTarget?.classList.add('drop')
  }, { passive:false })
  root.ontouchend = () => {
    if (moving && touchTarget) reorder(Number(moving.dataset.i),Number(touchTarget.dataset.i))
    touchTarget?.classList.remove('drop')
    moving = touchTarget = null
  }
  root.ontouchcancel = () => { moving = touchTarget = null; changing = false }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancel()
    else if (!root.hidden) poll()
  })
  return { sync(show) {
    if (show === !root.hidden) return
    root.hidden = !show
    if (!show) { clearTimeout(timer); serial++; cancel(); root.replaceChildren(); return }
    draw()
    studio('effects').then(data => {
      effects = data
      if (!root.hidden && mode === 'fx') $('board').innerHTML = sounds()
    }).catch(() => toast(tr('Efektler yüklenemedi.')))
  } }
})()
