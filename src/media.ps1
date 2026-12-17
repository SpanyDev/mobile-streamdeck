$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$mediaType=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 } | Select-Object -First 1
function Wait-MediaResult($Operation, $ResultType) {
  $task=$asTask.MakeGenericMethod($ResultType).Invoke($null,@($Operation))
  if (!$task.Wait(2500)) { throw 'timeout' }
  $task.Result
}
$manager=Wait-MediaResult ($managerType::RequestAsync()) $managerType
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
function Read-Player($session) {
  $p=$session.GetPlaybackInfo()
  $c=$p.Controls
  $m=Wait-MediaResult ($session.TryGetMediaPropertiesAsync()) $mediaType
  $t=$session.GetTimelineProperties()
  $playing=$p.PlaybackStatus.ToString() -eq 'Playing'
  $position=$t.Position.TotalSeconds
  if ($playing -and $t.LastUpdatedTime.Year -gt 2000) {
    $position+=([DateTimeOffset]::Now - $t.LastUpdatedTime).TotalSeconds
  }
  $app=$session.SourceAppUserModelId
  $label=($app -split '[!\\/]')[-1] -replace '\.exe$',''
  if ($app -match 'spotify') { $label='Spotify' }
  @{
    app=$app; label=$label; title=$m.Title; artist=$m.Artist; playing=$playing
    position=[math]::Round([math]::Max(0.0,[math]::Min($position,$t.EndTime.TotalSeconds)),2)
    duration=$t.EndTime.TotalSeconds; canSeek=$c.IsPlaybackPositionEnabled
    canPrevious=$c.IsPreviousEnabled; canNext=$c.IsNextEnabled
    canPlay=$c.IsPlayEnabled; canPause=$c.IsPauseEnabled
    shuffle=$p.IsShuffleActive; repeat=[string]$p.AutoRepeatMode
    canShuffle=$c.IsShuffleEnabled; canRepeat=$c.IsRepeatEnabled
  }
}
while ($null -ne ($line=[Console]::ReadLine())) {
  try {
    $q=ConvertFrom-Json -InputObject $line
    $sessions=@($manager.GetSessions())
    if ($q.action -eq 'list') {
      $players=@(foreach ($session in $sessions) {
        try { Read-Player $session } catch { continue }
      })
      [Console]::WriteLine((ConvertTo-Json -InputObject $players -Compress -Depth 4))
      continue
    }
    $matchesByApp=@($sessions | Where-Object { $_.SourceAppUserModelId -ceq $q.app })
    if ($matchesByApp.Count -ne 1) { throw 'ambiguous' }
    $s=$matchesByApp[0]
    $current=Read-Player $s
    if ($current.title -cne $q.title) { throw 'stale' }
    $operation=switch ($q.action) {
      'play' { $s.TryPlayAsync() }
      'pause' { $s.TryPauseAsync() }
      'previous' { $s.TrySkipPreviousAsync() }
      'next' { $s.TrySkipNextAsync() }
      'seek' {
        if (!$current.canSeek -or $q.value -gt $current.duration) { throw 'invalid' }
        $s.TryChangePlaybackPositionAsync([long]($q.value * 10000000))
      }
      'shuffle' { $s.TryChangeShuffleActiveAsync([bool]$q.value) }
      'repeat' { $s.TryChangeAutoRepeatModeAsync($q.value) }
      default { throw 'unknown' }
    }
    if (!(Wait-MediaResult $operation ([bool]))) { throw 'rejected' }
    [Console]::WriteLine('true')
  } catch { [Console]::WriteLine('error') }
}
