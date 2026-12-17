import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocketServer } from 'ws'
import { createObs } from '../src/obs.js'
import { makeServer, findLan } from '../src/server.js'

test('Wi-Fi preferred, virtual and public addresses ignored', () => {
  const item = address => [{ address, family: 'IPv4', cidr: address + '/24' }]
  assert.equal(findLan({ Ethernet: item('10.0.0.1'), 'Wi-Fi': item('192.168.1.2') }).name, 'Wi-Fi')
  assert.equal(findLan({ 'vEthernet (WSL)': item('172.16.2.1'), other: item('8.8.8.8') }), undefined)
})

test('pairing, origin, session revocation, command allowlist, throttling', async t => {
  const network = { address: '127.0.0.1', cidr: '127.0.0.1/32' }
  let pin
  const server = makeServer({ network, displayPin: code => { pin = code } })
  server.listen(0, network.address)
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const post = (path, body, cookie = '', origin = url) => fetch(url + path, {
    method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: JSON.stringify(body)
  })
  const page = await fetch(url + '/app.js')
  assert.equal(page.headers.get('content-encoding'), 'gzip')
  const again = await fetch(url + '/app.js', { headers: { 'if-none-match': page.headers.get('etag') } })
  assert.equal(again.status, 304)
  assert.equal((await post('/state', {})).status, 401)
  assert.equal((await post('/pair', { pin }, '', 'https://example.com')).status, 403)
  const old = pin
  const response = await post('/pair', { pin })
  assert.equal(response.status, 200)
  const session = response.headers.get('set-cookie').split(';')[0]
  assert.equal((await post('/pair', { pin: old })).status, 401)
  assert.equal((await post('/action', { action: 'arbitrary' }, session)).status, 422)
  const next = await post('/pair', { pin })
  assert.equal((await post('/state', {}, session)).status, 401)
  const newSession = next.headers.get('set-cookie').split(';')[0]
  const host = await (await fetch(url + '/host/state')).json()
  assert.equal(host.pin, pin)
  assert.equal(host.phone, 'online')
  assert.match(host.qr, /^data:image\/svg\+xml;base64,/)
  assert.equal((await fetch(url + '/host')).status, 200)
  assert.equal((await post('/host/forget', {}, '', 'https://example.com')).status, 403)
  assert.equal((await post('/host/forget', {})).status, 200)
  assert.equal((await post('/state', {}, newSession)).status, 401)
  assert.equal((await (await fetch(url + '/host/state')).json()).phone, 'none')
  const last = await post('/pair', { pin: (await (await fetch(url + '/host/state')).json()).pin })
  const lastSession = last.headers.get('set-cookie').split(';')[0]
  assert.equal((await post('/logout', {}, lastSession)).status, 200)
  assert.equal((await post('/state', {}, lastSession)).status, 401)
  for (let i = 0; i < 6; i++) assert.equal((await post('/pair', { pin: '000000' })).status, 401)
  assert.equal((await post('/pair', { pin })).status, 429)
})

test('OBS WebSocket reads sources, handles scenes, mute, stream confirmation and recording', async t => {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' })
  await once(server, 'listening')
  const actions = []
  const data = {
    GetStreamStatus: { outputActive: false, outputTimecode: '00:00:00.000' },
    GetRecordStatus: { outputActive: true, outputTimecode: '00:00:42.000' },
    GetSceneList: { currentProgramSceneName: 'Oyun', scenes: [{ sceneIndex: 0, sceneName: 'Oyun' }, { sceneIndex: 1, sceneName: 'Mola' }] },
    GetSpecialInputs: { mic1: 'Mic/Aux', desktop1: null },
    GetInputList: { inputs: [{ inputName: 'Ses', inputKind: 'wasapi_output_capture' }] },
    GetInputMute: { inputMuted: false },
    GetInputVolume: { inputVolumeDb: -12 },
    GetInputAudioTracks: { inputAudioTracks: { 1: true, 2: false, 3: true } },
    GetSceneItemList: { sceneItems: [{ sceneItemId: 4, sourceName: 'Chat', sceneItemEnabled: true, inputKind: 'browser_source' }] },
    GetSourceFilterList: { filters: [{ filterName: 'Gate', filterEnabled: true, filterSettings: { secret: 'hidden' } }] },
    GetStudioModeEnabled: { studioModeEnabled: true },
    GetInputPropertiesListPropertyItems: { propertyItems: [{ itemName: 'Speakers', itemValue: 'internal', itemEnabled: true }] },
    GetInputSettings: { inputSettings: { device_id: 'internal', secret: 'hidden' } }
  }
  server.on('connection', socket => {
    const send = (op, d) => socket.send(JSON.stringify({ op, d }))
    send(0, { rpcVersion: 1, authentication: { challenge: 'test', salt: 'test' } })
    socket.on('message', message => {
      const { op, d } = JSON.parse(message)
      if (op === 1) {
        assert.ok(d.authentication)
        return send(2, { negotiatedRpcVersion: 1 })
      }
      const { requestId, requestType, requestData } = d
      if (!requestType.startsWith('Get')) actions.push([requestType, requestData])
      send(7, { requestId, requestType, requestStatus: { result: true, code: 100 }, responseData: data[requestType] || {} })
    })
  })
  const obs = createObs(async () => ({
    server_enabled: true, server_password: 'test', auth_required: true, server_port: server.address().port
  }))
  t.after(() => { obs.close(); server.close() })
  const status = await obs.status()
  assert.equal(status.recordTime, '00:00:42')
  assert.equal(status.audio.length, 2)
  await assert.rejects(obs.act({ action: 'stream', value: true }))
  await assert.rejects(obs.act({ action: 'scene', name: 'missing' }))
  await obs.act({ action: 'scene', name: 'Mola' })
  await obs.act({ action: 'mute', name: 'Mic/Aux', value: true })
  await obs.act({ action: 'stream', value: true, confirmed: true })
  await obs.act({ action: 'record', value: false, confirmed: true })
  assert.deepEqual(actions.map(a => a[0]), ['SetCurrentProgramScene', 'SetInputMute', 'StartStream', 'StopRecord'])
  assert.deepEqual(actions[1][1], { inputName: 'Mic/Aux', inputMuted: true })
  const details = await obs.details({ type: 'audio', name: 'Ses' })
  assert.deepEqual(details.devices, [{ name: 'Speakers', selected: true }])
  assert.deepEqual(details.filters, [{ name: 'Gate', enabled: true }])
  const source = { scene: 'Oyun', parent: 'Oyun', id: 4, name: 'Chat' }
  await assert.rejects(obs.act({ ...source, action: 'visible', id: 9, value: false }))
  await assert.rejects(obs.act({ action: 'volume', name: 'Ses', value: 10 }))
  await assert.rejects(obs.act({ action: 'device', name: 'Ses', value: 'Speakers' }))
  await assert.rejects(obs.act({ action: 'record', value: false }))
  await obs.act({ ...source, action: 'visible', value: false })
  await obs.act({ ...source, action: 'lock', value: true })
  await obs.act({ action: 'volume', name: 'Ses', value: -14 })
  await obs.act({ action: 'filter', name: 'Ses', filter: 'Gate', value: false })
  await obs.act({ action: 'preview', name: 'Mola' })
  await obs.act({ action: 'pause', value: true })
  data.GetRecordStatus.outputPaused = true
  await obs.act({ action: 'pause', value: false })
  await obs.act({ action: 'device', name: 'Ses', value: 'Speakers', confirmed: true })
  await obs.act({ action: 'track', name: 'Ses', track: 2, value: true })
  assert.deepEqual(actions.slice(4).map(a => a[0]), ['SetSceneItemEnabled', 'SetSceneItemLocked',
    'SetInputVolume', 'SetSourceFilterEnabled', 'SetCurrentPreviewScene', 'PauseRecord', 'ResumeRecord',
    'SetInputSettings', 'SetInputAudioTracks'])
  assert.deepEqual(actions.at(-1)[1].inputAudioTracks, { 1: true, 2: true, 3: true })
  assert.deepEqual(actions.at(-2)[1].inputSettings, { device_id: 'internal' })
  await obs.act({action:'breakScene',name:'Mola'})
  assert.deepEqual(actions.slice(-2).map(a=>a[0]),['SetCurrentProgramScene','SetInputMute'])
  assert.equal(actions.at(-1)[1].inputMuted,true)
  data.GetSourceFilterList.filters[0].filterKind = 'gain_filter'
  const change = {action:'filterValue',name:'Ses',filter:'Gate'}
  await assert.rejects(obs.act({...change,value:{key:'url',number:0}}))
  await assert.rejects(obs.act({...change,value:{key:'db',number:100}}))
  await obs.act({...change,value:{key:'db',number:-4}})
  assert.deepEqual(actions.at(-1)[1].filterSettings,{db:-4})
})
