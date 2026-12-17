import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp,readFile,rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createSpotify } from '../src/spotify.js'
import { makeServer } from '../src/server.js'
import { uploadEffect } from '../src/studio.js'

test('Spotify refresh, search, queue, device selection, library and validation', async () => {
  const calls = []
  const uri = 'spotify:track:'+'x'.repeat(22)
  const spotify = createSpotify({
    load:async()=>({client_id:'app',refresh:'secret',expires:0}),
    save:async a=>assert.equal(a.refresh,'secret'),
    request:async (url,init) => {
      if (url.includes('/api/token')) return Response.json({access_token:'token',expires_in:3600})
      assert.equal(init.headers.Authorization,'Bearer token')
      calls.push([init.method,new URL(url),init.body])
      if (url.includes('search?')) return Response.json({tracks:{items:[{uri,name:'Test',artists:[{name:'Artist'}]}]}})
      return new Response(null,{status:204})
    }
  })
  assert.equal((await spotify({action:'search',query:'Hello & world'})).items[0].by,'Artist')
  assert.equal(calls[0][1].searchParams.get('q'),'Hello & world')
  assert.equal((await spotify({action:'play',uri})).error,'device')
  await spotify({action:'play',uri,device:'pc'})
  await spotify({action:'enqueue',uri,device:'pc'})
  await spotify({action:'save',uri})
  assert.equal(calls[1][1].searchParams.get('device_id'),'pc')
  assert.deepEqual(JSON.parse(calls[1][2]),{uris:[uri]})
  assert.equal(calls[2][1].pathname,'/v1/me/player/queue')
  assert.equal(calls[3][1].pathname,'/v1/me/library')
  await spotify({action:'play',uri:'../foo',device:'pc'})
  assert.equal(calls.length,4)
})

test('remembered pairing survives a restart, revokes on logout, stores no plain cookie',async t=>{
  const folder = await mkdtemp(join(tmpdir(),'mobile-streamdeck-'))
  const rememberFile = join(folder,'paired.json')
  const network = {address:'127.0.0.1',cidr:'127.0.0.1/32'}
  let pin,app,url
  async function start() {
    app = makeServer({network,rememberFile,displayPin:code=>{pin=code}})
    app.listen(0,network.address)
    await once(app,'listening')
    url = 'http://127.0.0.1:'+app.address().port
  }
  const stop = () => new Promise(resolve=>app.close(resolve))
  const post = (path,cookie='',body={})=>fetch(url+path,{method:'POST',headers:{origin:url,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
  await start()
  t.after(async()=>{await stop();await rm(folder,{recursive:true,force:true})})
  const paired = await post('/pair','',{pin,remember:true})
  const cookie=paired.headers.get('set-cookie').split(';')[0]
  assert.ok(!(await readFile(rememberFile,'utf8')).includes(cookie.slice(8)))
  await stop(); await start()
  assert.equal((await post('/levels',cookie)).status,200)
  assert.equal((await post('/logout',cookie)).status,200)
  await stop(); await start()
  assert.equal((await post('/levels',cookie)).status,401)
  const audio=await readFile(new URL('../effects/Bildirim.wav',import.meta.url))
  await uploadEffect('Test.wav',audio,folder)
  await assert.rejects(uploadEffect('Test.wav',audio,folder))
  await assert.rejects(uploadEffect('../bad.wav',audio,folder))
  await assert.rejects(uploadEffect('bad.mp3',audio,folder))
})
