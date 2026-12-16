import { createHash } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

if (!existsSync('node_modules/naudio-local/lib/net35/NAudio.dll')) {
  const res = await fetch('https://api.nuget.org/v3-flatcontainer/naudio/1.10.0/naudio.1.10.0.nupkg')
  const bytes = Buffer.from(await res.arrayBuffer())
  if (createHash('sha256').update(bytes).digest('hex') !== 'e4a80eed41dad794695f9c114432de4667d20bdfa80825aa94d159708cf29217') throw new Error('NAudio checksum mismatch')
  writeFileSync('node_modules/naudio.zip', bytes)
  execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Expand-Archive -LiteralPath node_modules/naudio.zip -DestinationPath node_modules/naudio-local -Force'], { windowsHide: true })
}
