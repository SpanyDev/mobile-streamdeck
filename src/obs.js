import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import OBSWebSocket, { EventSubscription } from 'obs-websocket-js/json'

export const obsActions = new Set([
  'stream', 'record', 'pause', 'split', 'replay', 'saveReplay', 'camera', 'breakScene',
  'scene', 'studio', 'preview', 'take', 'transition', 'duration',
  'visible', 'lock', 'move', 'transform', 'refreshBrowser', 'media', 'filter', 'filterValue',
  'mute', 'volume', 'balance', 'offset', 'monitor', 'track', 'device'
])
const devices = ['wasapi_input_capture', 'wasapi_output_capture']
const filterFields = new Map([
  ['gain_filter',{db:['Kazanç (dB)',-30,30]}],
  ['compressor_filter',{threshold:['Eşik (dB)',-60,0],ratio:['Oran',1,32],output_gain:['Çıkış kazancı (dB)',-20,20]}],
  ['limiter_filter',{threshold:['Sınır (dB)',-60,0],release_time:['Bırakma (ms)',1,1000]}],
  ['noise_gate_filter',{open_threshold:['Açılma eşiği (dB)',-96,0],close_threshold:['Kapanma eşiği (dB)',-96,0]}]
])
const monitorModes = ['OBS_MONITORING_TYPE_NONE', 'OBS_MONITORING_TYPE_MONITOR_ONLY', 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT']
const optional = promise => promise.catch(() => ({}))
const between = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
function check(valid) {
  if (!valid) throw new Error('Invalid or stale OBS action.')
}

async function sceneItems(ws, sceneName, group = false) {
  const { sceneItems: rows } = await ws.call(group ? 'GetGroupSceneItemList' : 'GetSceneItemList', { sceneName })
  const result = []
  for (const row of rows.slice().reverse()) {
    result.push({
      parent: sceneName, name: row.sourceName, id: row.sceneItemId,
      kind: row.isGroup ? 'group' : row.inputKind || 'scene', child: group,
      enabled: row.sceneItemEnabled, locked: row.sceneItemLocked,
      index: row.sceneItemIndex, count: rows.length,
      transform: row.sceneItemTransform && {
        x: row.sceneItemTransform.positionX, y: row.sceneItemTransform.positionY,
        scaleX: row.sceneItemTransform.scaleX, scaleY: row.sceneItemTransform.scaleY,
        bounded: row.sceneItemTransform.boundsType !== 'OBS_BOUNDS_NONE'
      }
    })
    if (row.isGroup && !group) result.push(...await sceneItems(ws, row.sourceName, true))
  }
  return result
}

async function mixer(ws, special, inputs) {
  const byName = new Map(inputs.map(i => [i.inputName, i.unversionedInputKind || i.inputKind]))
  for (const name of Object.values(special)) if (name && !byName.has(name)) byName.set(name, 'special')
  const channels = await Promise.all([...byName].map(async ([name, kind]) => {
    const { inputMuted } = await optional(ws.call('GetInputMute', { inputName: name }))
    if (typeof inputMuted !== 'boolean') return
    const { inputVolumeDb, inputVolumeMul } = await optional(ws.call('GetInputVolume', { inputName: name }))
    const mic = kind === 'wasapi_input_capture' || Object.entries(special).some(([key, v]) => key.startsWith('mic') && v === name)
    const main = mic || devices.includes(kind) || kind === 'wasapi_process_output_capture' || Object.values(special).includes(name)
    const db = inputVolumeMul === 0 ? -100 : Number.isFinite(inputVolumeDb) ? Math.round(inputVolumeDb * 10) / 10 : null
    return { name, mic, main, kind, muted: inputMuted, db }
  }))
  return channels.filter(Boolean).sort((a, b) => Number(b.main) - Number(a.main) || Number(b.mic) - Number(a.mic))
}

async function deviceList(ws, inputName) {
  const { propertyItems } = await ws.call('GetInputPropertiesListPropertyItems', { inputName, propertyName: 'device_id' })
  return propertyItems.filter(item => item.itemEnabled && typeof item.itemValue === 'string')
}

async function settings() {
  const file = join(process.env.APPDATA, 'obs-studio', 'plugin_config', 'obs-websocket', 'config.json')
  return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
}

async function deadline(request) {
  let timer
  try {
    return await Promise.race([request, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('OBS timeout')), 3500)
    })])
  } finally {
    clearTimeout(timer)
  }
}

export function createObs(readSettings = settings) {
  let client
  let connecting
  let levels = []

  function drop(ws) {
    if (client === ws) { client = undefined; levels = [] }
    ws.disconnect().catch(() => {})
  }

  async function connect() {
    const config = await readSettings()
    if (!config.server_enabled) return { reason: 'disabled' }
    if (!config.auth_required || !config.server_password) return { reason: 'password' }
    const port = Number(config.server_port)
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { reason: 'config' }
    const ws = new OBSWebSocket()
    ws.on('ConnectionClosed', () => {
      if (client === ws) { client = undefined; levels = [] }
    })
    try {
      ws.on('InputVolumeMeters', ({ inputs }) => {
        if (client !== ws) return
        levels = inputs.map(({ inputName, inputLevelsMul }) => {
          const peak = Math.max(0, ...inputLevelsMul.map(channel => channel[1] || 0))
          return [inputName, Math.round(100 * Math.max(0, Math.min(1, 1 + Math.log10(peak) / 3)))]
        })
      })
      await deadline(ws.connect('ws://127.0.0.1:' + port, config.server_password, { eventSubscriptions: EventSubscription.InputVolumeMeters }))
      client = ws
      return { ws }
    } catch (e) {
      drop(ws)
      return { reason: e.code === 4009 ? 'password' : 'offline' }
    }
  }

  async function status({ scene, tab } = {}) {
    if (!client) {
      connecting ??= connect().catch(() => ({ reason: 'config' })).finally(() => { connecting = undefined })
      const { reason } = await connecting
      if (reason) return { connected: false, reason }
    }
    const ws = client
    if (!ws) return { connected: false, reason: 'offline' }
    try {
      const [stream, record, list, special, all, stats, studio, transitions, transition, replay, camera] =
        await deadline(Promise.all([
          ws.call('GetStreamStatus'), ws.call('GetRecordStatus'), ws.call('GetSceneList'),
          ws.call('GetSpecialInputs'), ws.call('GetInputList'),
          ...['GetStats', 'GetStudioModeEnabled', 'GetSceneTransitionList', 'GetCurrentSceneTransition',
            'GetReplayBufferStatus', 'GetVirtualCamStatus'].map(method => optional(ws.call(method)))
        ]))
      const scenes = list.scenes.sort((a, b) => b.sceneIndex - a.sceneIndex).map(s => s.sceneName)
      const selected = scenes.includes(scene) ? scene : list.currentProgramSceneName
      const [audio, items] = await deadline(Promise.all([
        mixer(ws, special, all.inputs),
        tab === 'sources' && selected ? sceneItems(ws, selected).catch(() => null) : []
      ]))
      return {
        connected: true, streaming: stream.outputActive, recording: record.outputActive,
        reconnecting: stream.outputReconnecting, paused: !!record.outputPaused,
        time: stream.outputTimecode.split('.')[0], recordTime: record.outputTimecode.split('.')[0],
        fps: Math.round(stats.activeFps || 0), cpu: Math.round(stats.cpuUsage || 0),
        disk: Math.round((stats.availableDiskSpace || 0) / 1024), dropped: stream.outputSkippedFrames || 0,
        current: list.currentProgramSceneName, preview: list.currentPreviewSceneName,
        studio: !!studio.studioModeEnabled, transition: transitions.currentSceneTransitionName,
        transitions: (transitions.transitions || []).map(t => t.transitionName),
        duration: transition.transitionFixed ? null : transition.transitionDuration,
        replay: replay.outputActive, camera: camera.outputActive,
        scenes, audio, selected, items
      }
    } catch {
      drop(ws)
      return { connected: false, reason: 'offline' }
    }
  }

  async function details({ name, scene, type }) {
    const state = await status({ scene, tab: type === 'source' ? 'sources' : '' })
    check(state.connected && client)
    const ws = client
    if (type === 'snapshot') {
      check(state.scenes.includes(scene))
      const { imageData } = await ws.call('GetSourceScreenshot', {
        sourceName: scene, imageFormat: 'jpg', imageWidth: 640, imageCompressionQuality: 70
      })
      return { imageData }
    }
    const audio = state.audio.find(a => a.name === name)
    check(type === 'audio' ? audio : type === 'source' && state.selected === scene && state.items?.some(i => i.name === name))
    const { filters = [] } = await optional(ws.call('GetSourceFilterList', { sourceName: name }))
    const info = { filters: filters.map(f => {
      const fields = Object.entries(filterFields.get(f.filterKind) || {}).map(([key,[label,min,max]]) => ({
        key,label,min,max,current:Number.isFinite(f.filterSettings?.[key]) ? f.filterSettings[key] : null
      }))
      return { name:f.filterName,enabled:f.filterEnabled,...(fields.length ? {fields} : {}) }
    }) }
    if (type !== 'audio') return info
    const [monitor, tracks, balance, offset] = await Promise.all([
      'GetInputAudioMonitorType', 'GetInputAudioTracks', 'GetInputAudioBalance', 'GetInputAudioSyncOffset'
    ].map(method => optional(ws.call(method, { inputName: name }))))
    if (devices.includes(audio.kind)) {
      const options = await deviceList(ws, name).catch(() => [])
      const { inputSettings } = await optional(ws.call('GetInputSettings', { inputName: name }))
      info.devices = options.map(i => ({ name: i.itemName, selected: i.itemValue === (inputSettings?.device_id ?? 'default') }))
    }
    return { ...info, monitor: monitorModes.indexOf(monitor.monitorType), tracks: tracks.inputAudioTracks,
      balance: balance.inputAudioBalance, offset: offset.inputAudioSyncOffset }
  }

  async function act({ action, name, value, confirmed, scene, parent, id, track, filter }) {
    check(obsActions.has(action))
    const state = await status({ scene, tab: scene ? 'sources' : '' })
    check(state.connected && client)
    const ws = client
    const call = (method, params) => ws.call(method, params)
    if (action === 'breakScene') {
      check(state.scenes.includes(name))
      const tasks = [call('SetCurrentProgramScene',{sceneName:name})]
      for (const mic of state.audio.filter(a => a.mic && !a.muted)) {
        tasks.push(call('SetInputMute',{inputName:mic.name,inputMuted:true}))
      }
      const results = await Promise.allSettled(tasks)
      check(results.every(r => r.status === 'fulfilled'))
      return
    }
    const bool = typeof value === 'boolean'
    const toggles = {
      stream: ['streaming', 'StartStream', 'StopStream'],
      record: ['recording', 'StartRecord', 'StopRecord'],
      pause: ['paused', 'PauseRecord', 'ResumeRecord'],
      camera: ['camera', 'StartVirtualCam', 'StopVirtualCam'],
      replay: ['replay', 'StartReplayBuffer', 'StopReplayBuffer']
    }
    if (Object.hasOwn(toggles, action)) {
      const [key, start, stop] = toggles[action]
      check(bool && typeof state[key] === 'boolean')
      if (action === 'stream' || (action === 'record' && !value)) check(confirmed === true)
      if (action === 'pause') check(state.recording)
      if (state[key] !== value) await call(value ? start : stop)
      return
    }
    if (action === 'saveReplay' && state.replay) return call('SaveReplayBuffer')
    if (action === 'split' && state.recording && !state.paused && confirmed === true) return call('SplitRecordFile')
    if (action === 'studio' && bool) return call('SetStudioModeEnabled', { studioModeEnabled: value })
    if (action === 'take' && state.studio && name && name === state.preview) return call('TriggerStudioModeTransition')
    if (action === 'transition' && state.transitions.includes(name)) return call('SetCurrentSceneTransition', { transitionName: name })
    if (action === 'duration' && state.duration != null && Number.isInteger(value) && between(value, 50, 20000)) {
      return call('SetCurrentSceneTransitionDuration', { transitionDuration: value })
    }
    if (action === 'scene' && state.scenes.includes(name)) return call('SetCurrentProgramScene', { sceneName: name })
    if (action === 'preview' && state.studio && state.scenes.includes(name)) return call('SetCurrentPreviewScene', { sceneName: name })
    const audio = state.audio.find(a => a.name === name)
    const item = scene && scene === state.selected && state.items?.find(i => i.parent === parent && i.id === id && i.name === name)
    if (item) {
      const target = { sceneName: parent, sceneItemId: id }
      if (action === 'transform' && !item.locked && item.transform && value) {
        check(between(value.x,-32000,32000) && between(value.y,-32000,32000))
        const sceneItemTransform = { positionX:value.x, positionY:value.y }
        if (!item.transform.bounded) {
          check(between(Math.abs(value.scaleX),0.001,100) && between(Math.abs(value.scaleY),0.001,100) &&
            Number.isFinite(value.scaleX) && Number.isFinite(value.scaleY))
          Object.assign(sceneItemTransform,{ scaleX:value.scaleX, scaleY:value.scaleY })
        }
        return call('SetSceneItemTransform', { ...target, sceneItemTransform })
      }
      if (action === 'visible' && bool) return call('SetSceneItemEnabled', { ...target, sceneItemEnabled: value })
      if (action === 'lock' && bool) return call('SetSceneItemLocked', { ...target, sceneItemLocked: value })
      if (action === 'move' && !item.locked && [-1, 1].includes(value) && between(item.index + value, 0, item.count - 1)) {
        return call('SetSceneItemIndex', { ...target, sceneItemIndex: item.index + value })
      }
      if (action === 'refreshBrowser' && item.kind === 'browser_source') {
        return call('PressInputPropertiesButton', { inputName: name, propertyName: 'refreshnocache' })
      }
      if (action === 'media' && ['ffmpeg_source', 'vlc_source'].includes(item.kind) && ['PLAY', 'PAUSE', 'STOP', 'RESTART'].includes(value)) {
        return call('TriggerMediaInputAction', { inputName: name, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + value })
      }
    }
    if (action === 'filterValue' && (item || audio) && typeof value?.key === 'string') {
      const { filters } = await call('GetSourceFilterList', { sourceName:name })
      const current = filters.find(f => f.filterName === filter)
      const fields = filterFields.get(current?.filterKind)
      check(fields && Object.hasOwn(fields,value.key))
      const [,min,max] = fields[value.key]
      check(between(value.number,min,max) && (value.key !== 'release_time' || Number.isInteger(value.number)))
      return call('SetSourceFilterSettings',{sourceName:name,filterName:filter,filterSettings:{[value.key]:value.number},overlay:true})
    }
    if (action === 'filter' && (item || audio) && bool) {
      const { filters } = await call('GetSourceFilterList', { sourceName: name })
      check(filters.some(f => f.filterName === filter))
      return call('SetSourceFilterEnabled', { sourceName: name, filterName: filter, filterEnabled: value })
    }
    check(audio)
    const inputName = name
    if (action === 'mute' && bool) return call('SetInputMute', { inputName, inputMuted: value })
    if (action === 'volume' && between(value, -60, 0)) {
      return call('SetInputVolume', value === -60 ? { inputName, inputVolumeMul: 0 } : { inputName, inputVolumeDb: value })
    }
    if (action === 'balance' && between(value, 0, 1)) return call('SetInputAudioBalance', { inputName, inputAudioBalance: value })
    if (action === 'offset' && Number.isInteger(value) && between(value, -950, 20000)) {
      return call('SetInputAudioSyncOffset', { inputName, inputAudioSyncOffset: value })
    }
    if (action === 'monitor' && Number.isInteger(value) && monitorModes[value]) {
      return call('SetInputAudioMonitorType', { inputName, monitorType: monitorModes[value] })
    }
    if (action === 'track' && Number.isInteger(track) && between(track, 1, 6) && bool) {
      const { inputAudioTracks } = await call('GetInputAudioTracks', { inputName })
      return call('SetInputAudioTracks', { inputName, inputAudioTracks: { ...inputAudioTracks, [track]: value } })
    }
    if (action === 'device' && confirmed === true && devices.includes(audio.kind)) {
      const options = (await deviceList(ws, name)).filter(i => i.itemName === value)
      check(options.length === 1)
      return call('SetInputSettings', { inputName, inputSettings: { device_id: options[0].itemValue }, overlay: true })
    }
    throw new Error('Unsupported action.')
  }

  return {
    status, levels: () => client ? levels : [],
    details: body => deadline(details(body)), act: body => deadline(act(body)),
    close() { if (client) drop(client) }
  }
}
