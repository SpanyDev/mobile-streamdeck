import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('every tr() text has an English translation', () => {
  const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8')
  const keys = new Set([...read('lang.js').matchAll(/^ {2}"(.+?)": "/gm)].map(m => m[1]))
  const used = ['app.js', 'panel.js', 'extras.js', 'host.js'].flatMap(name => [...read(name).matchAll(/\btr\('([^']+)'\)/g)].map(m => m[1]))
  assert.ok(used.length > 300)
  assert.deepEqual(used.filter(text => !keys.has(text)), [])
})
