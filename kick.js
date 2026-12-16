import { spawn } from 'node:child_process'
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'

const directory = join(process.env.LOCALAPPDATA || '.', 'MobileStreamdeck')
const file = join(directory, 'kick.dat')

// Windows DPAPI binds these credentials to the current Windows account.
function protect(text, decrypt = false) {
  const operation = decrypt
    ? '[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($s),$null,"CurrentUser"))'
    : '[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($s),$null,"CurrentUser"))'
  const script = '$ErrorActionPreference="Stop";Add-Type -AssemblyName System.Security;[Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);$s=[Console]::In.ReadToEnd();[Console]::Write(' + operation + ')'
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, timeout: 8000 })
    let result = ''
    child.stdout.setEncoding('utf8').on('data', chunk => { result += chunk })
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.on('close', code => code === 0 && result ? resolve(result) : reject(new Error('Could not protect the Kick session.')))
    child.stdin.end(text)
  })
}

export async function saveAccount(account, destination = file) {
  await mkdir(directory, { recursive: true })
  await writeFile(destination + '.tmp', await protect(JSON.stringify(account)))
  await rename(destination + '.tmp', destination)
}
export async function loadAccount(source = file) {
  return JSON.parse(await protect(await readFile(source, 'utf8'), true))
}

export async function exchange(credentials, params, request = fetch) {
  const response = await request('https://id.kick.com/oauth/token', {
    method: 'POST', body: new URLSearchParams({
      client_id: credentials.client_id, client_secret: credentials.client_secret, ...params
    }), signal: AbortSignal.timeout(7000)
  })
  if (!response.ok) throw new Error('Could not open the Kick session.')
  const token = await response.json()
  if (!token.access_token || !token.expires_in) throw new Error('Incomplete Kick session.')
  return {
    ...credentials, token: token.access_token, refresh: token.refresh_token || credentials.refresh,
    expires: Date.now() + Number(token.expires_in) * 1000
  }
}

const slugPattern = /^[a-z0-9_-]{1,25}$/i
async function endpoint(request, token, path, method = 'GET', body) {
  const version = path.startsWith('categories?') ? 'v2' : 'v1'
  const response = await request('https://api.kick.com/public/' + version + '/' + path, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(7000)
  })
  if (!response.ok) throw new Error('Kick rejected the request.', { cause: response.status })
  if (response.status === 204) return
  const text = await response.text()
  return text ? JSON.parse(text).data : undefined
}

export async function channel(token, slug, request = fetch) {
  if (slug && !slugPattern.test(slug)) throw new Error('Invalid channel.')
  const data = await endpoint(request, token, slug ? 'channels?slug=' + encodeURIComponent(slug) : 'channels')
  const result = data?.[0]
  if (!result?.broadcaster_user_id || !slugPattern.test(result.slug) ||
    (slug && result.slug.toLowerCase() !== slug.toLowerCase())) throw new Error('Channel not found.')
  return { slug: result.slug, id: result.broadcaster_user_id }
}

export function createKick({ load = loadAccount, save = saveAccount, request = fetch } = {}) {
  let account, pending
  async function ready() {
    account ??= await load()
    if (account.expires < Date.now() + 60000) {
      account = await exchange(account, { grant_type: 'refresh_token', refresh_token: account.refresh }, request)
      await save(account)
    }
    return account
  }
  async function auth() {
    pending ??= ready().finally(() => { pending = null })
    return pending
  }
  return {
    async status() {
      try { return { slug: (await auth()).slug } }
      catch (error) { return { error: error.code === 'ENOENT' ? 'setup' : 'auth' } }
    },
    async info({ query }) {
      const { token } = await auth()
      if (typeof query === 'string' && query.length >= 3 && query.length <= 100) {
        const list = await endpoint(request, token, 'categories?limit=12&name=' + encodeURIComponent(query))
        return list.map(({id,name}) => ({id,name}))
      }
      const [channel] = await endpoint(request, token, 'channels')
      return { live: !!channel.stream?.is_live, viewers: channel.stream?.viewer_count || 0, category: channel.category?.name, title: channel.stream_title }
    },
    async act({ action, value, target, confirmed }) {
      if (confirmed !== true || typeof value !== 'string' || !value.trim()) throw new Error('Confirmation required.')
      const { token, id, slug } = await auth()
      const body = { broadcaster_user_id: id }
      const content = value.trim()
      if (action === 'category' && Number.isSafeInteger(target) && target > 0) {
        return endpoint(request, token, 'channels', 'PATCH', { category_id: target })
      }
      if (action === 'message' && content.length <= 500 && Buffer.byteLength(content) <= 2048) {
        const data = await endpoint(request, token, 'chat', 'POST', { ...body, content, type: 'user' })
        if (!data?.is_sent) throw new Error('Message was not sent.')
        return
      }
      if (action === 'title' && content.length <= 140) {
        return endpoint(request, token, 'channels', 'PATCH', { stream_title: content })
      }
      if (action === 'delete' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(content)) {
        return endpoint(request, token, 'chat/' + content, 'DELETE')
      }
      if (action === 'moderate' && ['1', '5', '10', '60', 'ban', 'unban'].includes(target) &&
          slugPattern.test(content) && content.toLowerCase() !== slug.toLowerCase()) {
        const user = await channel(token, content, request)
        if (user.id === id) throw new Error('Invalid user.')
        body.user_id = user.id
        if (!['ban', 'unban'].includes(target)) body.duration = Number(target)
        return endpoint(request, token, 'moderation/bans', target === 'unban' ? 'DELETE' : 'POST', body)
      }
      throw new Error('Invalid Kick action.')
    }
  }
}
