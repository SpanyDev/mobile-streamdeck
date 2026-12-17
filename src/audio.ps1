$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -Path (Resolve-Path 'node_modules/naudio-local/lib/net35/NAudio.dll')
$enumerator=New-Object NAudio.CoreAudioApi.MMDeviceEnumerator
$player=$null
$reader=$null
function Stop-Effect {
  if ($script:player) { $script:player.Stop(); $script:player.Dispose(); $script:player=$null }
  if ($script:reader) { $script:reader.Dispose(); $script:reader=$null }
  if ($script:outDevice) { $script:outDevice.Dispose(); $script:outDevice=$null }
}
function Get-Channels($q) {
  $rows=@{}
  $targets=@{}
  if ($q.action -eq 'mix') { foreach ($item in $q.value) { $targets[$item.key]=$item } }
  foreach($device in $enumerator.EnumerateAudioEndPoints(0,1)) {
    try {
      if ($q.key -and !$q.key.StartsWith($device.ID+'|')) { continue }
      $sessions=$device.AudioSessionManager.Sessions
      for($i=0;$i -lt $sessions.Count;$i++) {
        $s=$sessions[$i]
        try {
          if (!$s.GetProcessID -or [int]$s.State -eq 2) {continue}
          $name=[Diagnostics.Process]::GetProcessById($s.GetProcessID).ProcessName
          if ($name -eq 'audiodg') {continue}
          $key=$device.ID+'|'+$name
          $volume=$s.SimpleAudioVolume
          if ($targets.ContainsKey($key)) {
            $target=$targets[$key]
            if ($target.muted) { $volume.Mute=$true }
            $volume.Volume=[single]($target.volume / 100.0)
            if (!$target.muted) { $volume.Mute=$false }
          }
          if ($key -ceq $q.key) {
            if ($q.action -eq 'volume') { $volume.Volume=[single]($q.value / 100.0) }
            if ($q.action -eq 'mute') { $volume.Mute=$q.value }
          }
          if (!$rows.ContainsKey($key) -or [int]$s.State -eq 1) {
            $rows[$key]=@{key=$key;name=$name;device=$device.FriendlyName;volume=[math]::Round($volume.Volume*100);muted=$volume.Mute;active=([int]$s.State -eq 1)}
          }
        } catch {continue} finally { $s.Dispose() }
      }
    } finally { $device.Dispose() }
  }
  if ($q.key -and !$rows.ContainsKey($q.key)) {throw 'missing'}
  $rows.Values
}
while ($null -ne ($line=[Console]::ReadLine())) {
  try {
    $q=ConvertFrom-Json -InputObject $line
    if ($q.action -eq 'outputs') {
      $devices=@(foreach($d in $enumerator.EnumerateAudioEndPoints(0,1)) {
        @{id=$d.ID;name=$d.FriendlyName}
        $d.Dispose()
      })
      [Console]::WriteLine((ConvertTo-Json -InputObject $devices -Compress))
    } elseif ($q.action -in 'play','stop') {
      Stop-Effect
      if ($q.action -eq 'play') {
        $reader=New-Object NAudio.Wave.AudioFileReader($q.file)
        $reader.Volume=[single]($q.value/100.0)
        if ($q.output) {
          $outDevice=$enumerator.GetDevice($q.output)
          if ([int]$outDevice.DataFlow -ne 0) {throw 'output'}
          $player=[NAudio.Wave.WasapiOut]::new($outDevice,[NAudio.CoreAudioApi.AudioClientShareMode]::Shared,$false,100)
        } else { $player=New-Object NAudio.Wave.WaveOutEvent }
        $player.Init($reader)
        $player.Play()
      }
      [Console]::WriteLine('true')
    } else {
      $rows=@(Get-Channels $q)
      [Console]::WriteLine((ConvertTo-Json -InputObject $rows -Depth 4 -Compress))
    }
  } catch { [Console]::WriteLine('error') }
}
Stop-Effect
