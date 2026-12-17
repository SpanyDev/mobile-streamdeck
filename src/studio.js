import { cpus, freemem, totalmem } from 'node:os'
import { execFile } from 'node:child_process'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { writeFile } from 'node:fs/promises'
import { lineHelper } from './windows.js'

const run = promisify(execFile)
const folder = join(import.meta.dirname, '..', 'effects')
const sounds = () => readdirSync(folder, { withFileTypes: true })
  .filter(f => f.isFile() && /\.(wav|mp3)$/i.test(f.name)).map(f => f.name)
const cpu = () => cpus().reduce(([idle, sum], { times }) =>
  [idle + times.idle, sum + Object.values(times).reduce((a,b) => a+b)], [0,0])

export async function uploadEffect(name, bytes, destination = folder) {
  if (!/^[\p{L}\p{N}_ -]{1,70}\.(mp3|wav)$/iu.test(name) || /^(con|aux|prn|nul|com\d|lpt\d)\./i.test(name)) throw new Error('Invalid file name.')
  const wav = bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WAVE'
  const mp3 = bytes.toString('ascii',0,3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224)
  if (bytes.length < 44 || bytes.length > 8388608 || !(name.toLowerCase().endsWith('.wav') ? wav : mp3)) throw new Error('Invalid audio format.')
  await writeFile(join(destination,name), bytes, { flag:'wx' })
}

export function createStudio() {
  mkdirSync(folder, { recursive: true })
  const helper = lineHelper(readFileSync(join(import.meta.dirname, 'audio.ps1'), 'utf8'))
  const desktop = lineHelper(readFileSync(join(import.meta.dirname, 'desktop.ps1'), 'utf8'))
  let previous = cpu()
  let gpu = {}, lastGpu = 0
  async function stats() {
    const [idle, sum] = cpu()
    const load = sum === previous[1] ? 0 : Math.round(100 * (1 - (idle - previous[0]) / (sum - previous[1])))
    previous = [idle, sum]
    if (Date.now() - lastGpu > 4000) {
      lastGpu = Date.now()
      try {
        const { stdout } = await run(join(process.env.SystemRoot, 'System32', 'nvidia-smi.exe'),
          ['--query-gpu=utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 1800 })
        const [usage, temp] = stdout.split('\n')[0].split(',').map(Number)
        if (Number.isFinite(usage) && Number.isFinite(temp)) gpu = { usage, temp }
      } catch { gpu = {} }
    }
    return { cpu: load, ram: Math.round(100 * (1 - freemem()/totalmem())), ...gpu }
  }
  async function request({ action, key, value, output, confirmed }) {
    if (action === 'windows' || (['focus','minimize','closeWindow'].includes(action) &&
      typeof key === 'string' && /^\d+-\d+-\d+$/.test(key) && (action !== 'closeWindow' || confirmed === true))) {
      return JSON.parse(await desktop.send(JSON.stringify({action,key})))
    }
    if (action === 'outputs') return JSON.parse(await helper.send('{"action":"outputs"}'))
    if (action === 'mix' && Array.isArray(value) && value.length > 0 && value.length <= 128 &&
        value.every(r => typeof r?.key === 'string' && r.key.length < 512 && typeof r.muted === 'boolean' &&
          Number.isInteger(r.volume) && r.volume >= 0 && r.volume <= 100)) {
      return JSON.parse(await helper.send(JSON.stringify({action,value})))
    }
    if (action === 'effects') return sounds()
    if (action === 'stats') return stats()
    const percent = Number.isInteger(value) && value >= 0 && value <= 100
    const channel = typeof key === 'string' && key.length > 0 && key.length < 512
    if (action === 'play' && sounds().includes(key) && percent) {
      if (output != null && typeof output !== 'string') throw new Error('Invalid output.')
      await helper.send(JSON.stringify({ action, file: join(folder, key), value, output }))
      return {}
    }
    if (action === 'stop') { await helper.send('{"action":"stop"}'); return {} }
    if (action === 'list' || (channel && ((action === 'volume' && percent) || (action === 'mute' && typeof value === 'boolean')))) {
      const rows = JSON.parse(await helper.send(JSON.stringify(action === 'list' ? { action } : { action, key, value })))
      return rows.sort((a,b) => Number(b.active)-Number(a.active) || a.name.localeCompare(b.name))
    }
    throw new Error('Invalid action.')
  }
  return { request, close() { helper.close(); desktop.close() } }
}
