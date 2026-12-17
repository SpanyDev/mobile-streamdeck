import { join } from 'node:path'
import { loadAccount, saveAccount } from './kick.js'

const file = join(process.env.LOCALAPPDATA || '.', 'MobileStreamdeck', 'spotify.dat')
export const storeSpotify = account => saveAccount(account,file)
export async function spotifyToken(account, params, request = fetch) {
  const response = await request('https://accounts.spotify.com/api/token',{
    method:'POST',body:new URLSearchParams({client_id:account.client_id,...params}),signal:AbortSignal.timeout(8000)
  })
  if (!response.ok) throw new Error('Could not open the Spotify session.')
  const data = await response.json()
  if (!data.access_token || !data.expires_in) throw new Error('Incomplete Spotify session.')
  return { client_id:account.client_id,token:data.access_token,refresh:data.refresh_token || account.refresh,
    expires:Date.now()+data.expires_in*1000 }
}
const valid = uri => /^spotify:(track|playlist):[a-zA-Z0-9]{22}$/.test(uri)
function simplify(items) {
  return (items || []).filter(i => i && valid(i.uri)).map(i => ({
    uri:i.uri,name:i.name,by:i.artists?.map(a => a.name).join(', ') || i.owner?.display_name || '',
    cover:(i.album?.images || i.images || []).at(-1)?.url
  }))
}
export function createSpotify({load = () => loadAccount(file), save = storeSpotify, request = fetch} = {}) {
  let account, pending
  async function ready() {
    account ??= await load()
    if (account.expires < Date.now()+60000) {
      const fresh = await spotifyToken(account,{grant_type:'refresh_token',refresh_token:account.refresh},request)
      await save(fresh)
      account = fresh
    }
    return account
  }
  return async ({action,query,uri,offset=0,device}) => {
    pending ??= ready().finally(() => { pending = null })
    const auth = await pending.catch(() => null)
    if (!auth) return {error:'setup'}
    const call = async (endpoint,method='GET',body) => {
      const response = await request('https://api.spotify.com/v1/'+endpoint,{
        method, headers:{ Authorization:'Bearer '+auth.token,'Content-Type':'application/json' },
        body: body && JSON.stringify(body),signal:AbortSignal.timeout(7500)
      })
      if (response.status === 401) account = undefined
      if (!response.ok) throw new Error('Spotify',{cause:response.status})
      if (method !== 'GET' || response.status === 204) return {}
      return response.json()
    }
    try {
      if (action === 'current') {
        const playback = await call('me/player')
        return {items:simplify([playback.item]),device:playback.device?.name,deviceId:playback.device?.id}
      }
      if (action === 'queue') return {items:simplify((await call('me/player/queue')).queue)}
      if (!Number.isInteger(offset) || offset < 0 || offset > 1000) throw new Error()
      if (action === 'lists' || action === 'search') {
        if (action === 'search' && (typeof query !== 'string' || !query.trim() || query.length > 150)) throw new Error()
        const data = action === 'lists' ? await call('me/playlists?limit=20&offset='+offset) :
          (await call('search?type=track&limit=10&offset='+offset+'&q='+encodeURIComponent(query.trim()))).tracks
        return {items:simplify(data.items),more:!!data.next}
      }
      if (typeof uri !== 'string' || !valid(uri)) throw new Error()
      const track = uri.startsWith('spotify:track:')
      if (action === 'save' && track) return await call('me/library?uris='+encodeURIComponent(uri),'PUT')
      if (typeof device !== 'string' || !device || device.length > 128) return {error:'device'}
      const target = 'device_id='+encodeURIComponent(device)
      if (action === 'play') return await call('me/player/play?'+target,'PUT',track ? {uris:[uri]} : {context_uri:uri})
      if (action === 'enqueue' && track) return await call('me/player/queue?'+target+'&uri='+encodeURIComponent(uri),'POST')
      throw new Error()
    } catch (e) {
      return {error:({401:'setup',403:'permission',404:'device',429:'limit'})[e.cause] || 'request'}
    }
  }
}
