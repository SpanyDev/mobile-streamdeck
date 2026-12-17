import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createKick } from '../src/kick.js'

test('Kick refreshes tokens, validates target and sends channel-scoped actions', async () => {
  const sent = []
  const kick = createKick({
    load: async () => ({ id: 52, slug: 'studio', refresh: 'test', expires: 0 }),
    save: async account => assert.equal(account.token, 'refreshed'),
    request: async (url, options) => {
      if (url.endsWith('/token')) return Response.json({ access_token: 'refreshed', expires_in: 3600 })
      assert.equal(options.headers.Authorization, 'Bearer refreshed')
      if (url.endsWith('channels?slug=viewer')) return Response.json({ data: [{ broadcaster_user_id: 100, slug: 'viewer' }] })
      if (url.includes('/v2/categories?')) return Response.json({ data: [{id:7,name:'Music'}] })
      if (options.method === 'GET') return Response.json({ data:[{stream:{is_live:true,viewer_count:14,key:'hidden'},category:{name:'Music'},stream_title:'Test'}] })
      sent.push([options.method, new URL(url).pathname, JSON.parse(options.body)])
      return Response.json({ data: { is_sent: true } })
    }
  })
  assert.deepEqual(await kick.status(), { slug: 'studio' })
  assert.deepEqual(await kick.info({}), {live:true,viewers:14,category:'Music',title:'Test'})
  assert.deepEqual(await kick.info({query:'Music'}), [{id:7,name:'Music'}])
  await assert.rejects(kick.act({ action: 'message', value: 'test' }))
  await assert.rejects(kick.act({ action: 'moderate', value: 'studio', target: 'ban', confirmed: true }))
  await kick.act({ action: 'message', value: 'test', confirmed: true })
  await kick.act({ action: 'moderate', value: 'viewer', target: '5', confirmed: true })
  await kick.act({ action: 'moderate', value: 'viewer', target: 'unban', confirmed: true })
  assert.deepEqual(sent, [
    ['POST', '/public/v1/chat', { broadcaster_user_id: 52, content: 'test', type: 'user' }],
    ['POST', '/public/v1/moderation/bans', { broadcaster_user_id: 52, user_id: 100, duration: 5 }],
    ['DELETE', '/public/v1/moderation/bans', { broadcaster_user_id: 52, user_id: 100 }]
  ])
})
