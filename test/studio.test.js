import test from 'node:test'
import assert from 'node:assert/strict'
import { createStudio } from '../src/studio.js'

test('audio only accepts local effects and valid volumes', async t => {
  const studio = createStudio()
  t.after(() => studio.close())
  assert.ok((await studio.request({action:'effects'})).includes('Bildirim.wav'))
  for (const command of [
    {action:'play',key:'../Bildirim.wav',value:20},
    {action:'play',key:'Bildirim.wav',value:101},
    {action:'volume',key:'test',value:-1},
    {action:'mute',key:'test',value:'true'},
    {action:'arbitrary'}
  ]) await assert.rejects(studio.request(command))
})
