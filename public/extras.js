async function windowPicker() {
  dialog(tr('Açık pencereler'),'<p>' + tr('Windows uygulamaları alınıyor…') + '</p>')
  const id = detailId
  const apps = await api('studio',{action:'windows'}).catch(() => [])
  if (detailId !== id || !$('sheet').open) return
  $('details').innerHTML = apps.map((app,i) => '<article class="channel"><b>' + escapeText(app.name) +
    (app.active ? ' · ' + tr('Önde') : '') + '</b><div class="row">' + actionButton('focus-'+i,tr('Öne al')) +
    actionButton('minimize-'+i,tr('Küçült')) + (/^obs(32|64)$/i.test(app.name) ? '' : actionButton('closeWindow-'+i,tr('Kapat'),'','danger')) +
    '</div></article>').join('') || '<p>' + tr('Pencere bulunamadı.') + '</p>'
  $('details').onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    const [action,i] = button.dataset.action.split('-')
    const app = apps[i]
    async function apply() {
      $('sheet').close()
      try {
        await api('studio',{action,key:app.id,confirmed:action === 'closeWindow'})
        toast(action === 'closeWindow' ? tr('Kapatma isteği gönderildi.') : tr('Pencere güncellendi.'))
      } catch { toast(tr('Windows işlemi uygulayamadı. Pencereyi kontrol et.')) }
    }
    if (action !== 'closeWindow') return apply()
    dialog(tr('Pencere kapatılsın mı?'), '<p>' + escapeText(app.name) + ' ' + tr('için kapatma isteği gönderilecek. Kaydetme sorusu bilgisayarda görünebilir.') + '</p><button id="closeApp" class="danger">' + tr('Kapatma isteği gönder') + '</button>')
    $('closeApp').onclick = apply
  }
}

async function spotifyPanel() {
  dialog('Spotify','<p>' + tr('Hesap kontrol ediliyor…') + '</p>')
  const id = detailId
  let target, requestId = 0
  const errors = {setup:tr('Bilgisayardaki tepsi simgesinden Hesap bağla → Spotify seçeneğini aç.'),
    device:tr('Spotify uygulamasında bir parça başlat ve bu ekranı tekrar aç.'),
    permission:tr('Spotify Premium üyeliğini ve uygulama izinlerini kontrol et.'),
    limit:tr('Spotify istek sınırına ulaşıldı. Biraz sonra tekrar dene.'), request:tr('Spotify isteği tamamlanamadı.')}
  const call = data => api('spotify',data).catch(() => ({error:'request'}))
  const current = await call({action:'current'})
  if (id !== detailId || !$('sheet').open) return
  if (current.error) { $('details').textContent = errors[current.error]; return }
  target = current.deviceId
  $('details').innerHTML = '<p id="deviceName"></p><form id="searchMusic"><input id="song" placeholder="' + tr('Şarkı veya sanatçı') + '" maxlength="150" required><button>' + tr('Ara') + '</button></form>' +
    '<div class="row"><button id="lists">' + tr('Listelerim') + '</button><button id="queue">' + tr('Sıradakiler') + '</button></div><p id="musicStatus" role="status"></p><div id="results"></div>'
  $('deviceName').textContent = current.device ? tr('Çıkış') + ' · ' + current.device : errors.device
  async function load(action,query,offset=0) {
    const serial = ++requestId
    const results = $('results'), status = $('musicStatus')
    status.textContent = tr('Yükleniyor…')
    const data = action === 'current' ? current : await call({action,query,offset})
    if (id !== detailId || requestId !== serial) return
    results.replaceChildren()
    status.textContent = data.error ? errors[data.error] : data.items.length ? '' : tr('Sonuç yok.')
    if (data.error) return
    for (const item of data.items) {
      const row = document.createElement('article')
      row.className = 'channel'
      const track = item.uri.startsWith('spotify:track:')
      row.innerHTML = '<div class="channelTop"><div><a target="_blank" rel="noopener noreferrer"></a><small></small></div></div><div class="row">' +
        actionButton('play',tr('Çal'),'play','',!target) + (track ? actionButton('enqueue',tr('Sıraya ekle'),'','',!target) + actionButton('save',tr('Kaydet')) : '') + '</div>'
      row.querySelector('a').href = 'https://open.spotify.com/' + item.uri.slice(8).replace(':','/')
      row.querySelector('a').textContent = item.name
      row.querySelector('small').textContent = item.by
      if (item.cover && /^https:\/\/(i\.scdn\.co|image-cdn-ak\.spotifycdn\.com)\//.test(item.cover)) {
        const art = new Image(56,56)
        art.alt = ''
        art.src = item.cover
        row.firstChild.prepend(art)
      }
      row.onclick = async event => {
        const button = event.target.closest('button')
        if (!button) return
        button.disabled = true
        const result = await call({action:button.dataset.action,uri:item.uri,device:target})
        button.disabled = false
        status.textContent = result.error ? errors[result.error] : tr('İşlem tamamlandı.')
        if (!result.error) button.textContent = '✓'
      }
      results.append(row)
    }
    const size = action === 'lists' ? 20 : 10
    for (const [label,next] of [[tr('Önceki'),offset-size],[tr('Sonraki'),offset+size]]) {
      if (next < 0 || next > 1000 || next > offset && !data.more) continue
      const b = document.createElement('button')
      b.textContent = label
      b.onclick = () => load(action,query,next)
      results.append(b)
    }
    $('sheet').scrollTop = 0
  }
  $('searchMusic').onsubmit = event => { event.preventDefault(); load('search',$('song').value.trim()) }
  $('lists').onclick = () => load('lists')
  $('queue').onclick = () => load('queue')
  load('current')
}

async function sceneGallery() {
  const names = state.scenes.slice()
  dialog(tr('Sahne önizlemeleri'),'<p>' + tr('Görüntüye dokunarak sahneyi incele. Yayın değişmez.') + '</p><div id="gallery" class="grid"></div>')
  const id = detailId
  for (const scene of names) {
    if (id !== detailId || !$('sheet').open || document.hidden) break
    const b = document.createElement('button')
    b.textContent = scene
    b.onclick = () => showDetails('snapshot',{scene})
    $('gallery').append(b)
    try {
      const frame = await api('details',{type:'snapshot',scene})
      const image = new Image()
      image.src = frame.imageData
      image.alt = ''
      b.prepend(image)
    } catch { b.title = tr('Önizleme alınamadı.') }
    await new Promise(resolve => setTimeout(resolve,200))
  }
}

let wake
async function keepAwake() {
  if (wake || !navigator.wakeLock || document.hidden || $('deck').hidden || localStorage.getItem('awake') !== 'yes') return
  try {
    wake = await navigator.wakeLock.request('screen')
    wake.addEventListener('release',()=>{ wake = null },{once:true})
  } catch { wake = null }
}
document.addEventListener('visibilitychange',keepAwake)
function wakeSetting() {
  const b = $('wakeButton')
  if (!navigator.wakeLock) {
    b.replaceWith(tr('Bu bağlantıda ekranı açık tutma desteklenmiyor.'))
    return
  }
  const label = () => { b.textContent = tr('Ekranı açık tut') + ' · ' + (wake ? tr('Açık') : tr('Kapalı')) }
  label()
  b.onclick = async () => {
    localStorage.setItem('awake',wake ? 'no' : 'yes')
    if (wake) await wake.release()
    else await keepAwake()
    label()
  }
}
