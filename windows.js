import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'

const keys = new Map([
  ['discordMic', 124], ['discordDeafen', 125],
  ['volumeDown', 174], ['volumeUp', 175], ['volumeMute', 173],
  ['previous', 177], ['playPause', 179], ['next', 176], ['desktop', 68]
])

// Only numeric key codes from the map above are sent to the helper.
const helper = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class MediaKey {
    [DllImport("user32.dll")]
    static extern uint MapVirtualKey(uint code, uint type);
    [DllImport("user32.dll")]
    static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    public static void Press(byte key) {
        if (key == 124 || key == 125) {
            byte scan = (byte)MapVirtualKey(key, 0);
            keybd_event(key, scan, 0, UIntPtr.Zero);
            try { System.Threading.Thread.Sleep(85); }
            finally { keybd_event(key, scan, 2, UIntPtr.Zero); }
            return;
        }
        if (key == 68) keybd_event(91, 0, 1, UIntPtr.Zero);
        uint flags = key < 173 ? 0u : 1u;
        keybd_event(key, 0, flags, UIntPtr.Zero);
        keybd_event(key, 0, flags | 2u, UIntPtr.Zero);
        if (key == 68) keybd_event(91, 0, 3, UIntPtr.Zero);
    }
}
'@
while ($null -ne ($line = [Console]::ReadLine())) {
  if ($line -in '124','125' -and !(Get-Process -Name Discord,DiscordPTB,DiscordCanary -ErrorAction SilentlyContinue)) {
    [Console]::WriteLine('error')
    continue
  }
  if ($line -ne 'ping') { [MediaKey]::Press([byte]$line) }
  [Console]::WriteLine('ok')
}
`

export function lineHelper(script) {
  let child
  const pending = []
  function start() {
    const exe = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const proc = spawn(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(script, 'utf16le').toString('base64')], { cwd: import.meta.dirname, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    child = proc
    const fail = () => {
      if (child !== proc) return
      child = undefined
      proc.kill()
      for (const task of pending.splice(0)) task.finish(new Error('Could not send the Windows key.'))
    }
    proc.on('error', fail)
    proc.stdin.on('error', fail)
    proc.on('close', fail)
    createInterface({ input: proc.stdout }).on('line', line => {
      if (child === proc) pending.shift()?.finish(line === 'error' ? new Error('Command rejected.') : null, line)
    })
    return fail
  }
  let onTimeout
  function send(key) {
    if (!child) onTimeout = start()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(onTimeout, 4000)
      pending.push({ finish(error, result) {
        clearTimeout(timer)
        if (error) reject(error)
        else resolve(result)
      } })
      child.stdin.write(key + '\n')
    })
  }
  return { send, close: () => child?.stdin.end() }
}

export function createKeyboard() {
  const { send, close } = lineHelper(helper)
  return { ping: () => send('ping'), press: action => {
    if (!keys.has(action)) throw new Error('Invalid key.')
    return send(keys.get(action))
  }, close }
}

export function createMedia() {
  const { send, close } = lineHelper(readFileSync(new URL('./media.ps1', import.meta.url), 'utf8'))
  return {
    close,
    async list() {
      const players = JSON.parse(await send('{"action":"list"}'))
      return players.sort((a, b) => Number(b.label === 'Spotify') - Number(a.label === 'Spotify'))
    },
    async act({ app, title, action, value }) {
      if (typeof app !== 'string' || !app || typeof title !== 'string' ||
          !['play', 'pause', 'previous', 'next', 'shuffle', 'repeat', 'seek'].includes(action) ||
          (action === 'seek' && (!Number.isFinite(value) || value < 0 || value > 604800)) ||
          (action === 'shuffle' && typeof value !== 'boolean') ||
          (action === 'repeat' && !['None', 'Track', 'List'].includes(value))) throw new Error('Invalid media action.')
      await send(JSON.stringify({ app, title, action, value }))
    }
  }
}

export async function launchObs() {
  const cwd = join(process.env.ProgramFiles, 'obs-studio', 'bin', '64bit')
  const obs = spawn(join(cwd, 'obs64.exe'), ['--minimize-to-tray'], { cwd, detached: true, stdio: 'ignore' })
  await once(obs, 'spawn')
  obs.unref()
}

export async function launchPlayer(action) {
  const discord = action === 'openDiscord'
  const path = discord ? join(process.env.LOCALAPPDATA, 'Discord', 'Update.exe') : join(process.env.SystemRoot, 'explorer.exe')
  const proc = spawn(path, discord ? ['--processStart', 'Discord.exe'] : ['spotify:'], { detached: true, stdio: 'ignore' })
  await once(proc, 'spawn')
  proc.unref()
}
