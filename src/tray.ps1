Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$root = Split-Path $PSScriptRoot -Parent
$data = Join-Path $env:LOCALAPPDATA 'MobileStreamdeck'
New-Item -ItemType Directory -Force $data | Out-Null
$urlFile = Join-Path $data 'url.txt'
$logFile = Join-Path $data 'server.log'
$pairedFile = Join-Path $data 'paired.json'
$startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) 'Mobile Streamdeck.lnk'
$menuLink = Join-Path ([Environment]::GetFolderPath('Programs')) 'Mobile Streamdeck.lnk'

$language = if ($env:STREAMDECK_LANG) { $env:STREAMDECK_LANG } else { (Get-Culture).Name }
$turkish = $language -like 'tr*'
function T($tr, $en) { if ($turkish) { $tr } else { $en } }

$mutex = New-Object System.Threading.Mutex($false, 'Local\MobileStreamdeck')
if (-not $mutex.WaitOne(0)) {
  if (Test-Path $urlFile) { Start-Process ((Get-Content $urlFile -Raw).Trim()) }
  exit
}

$png = [System.Drawing.Bitmap]::FromFile((Join-Path $root 'public\icon.png'))
$icon = [System.Drawing.Icon]::FromHandle((New-Object System.Drawing.Bitmap $png, 32, 32).GetHicon())

$iconFile = Join-Path $data 'icon.ico'
if (-not (Test-Path $iconFile)) {
  $bytes = [IO.File]::ReadAllBytes((Join-Path $root 'public\icon.png'))
  $header = [byte[]](0,0,1,0,1,0, 180,180,0,0,1,0,32,0) + [BitConverter]::GetBytes([int]$bytes.Length) + [BitConverter]::GetBytes([int]22)
  [IO.File]::WriteAllBytes($iconFile, [byte[]]($header + $bytes))
}

function New-Shortcut($path) {
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
  $link.TargetPath = (Get-Command powershell.exe).Source
  $link.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $PSCommandPath + '"'
  $link.WorkingDirectory = $root
  $link.WindowStyle = 7
  $link.IconLocation = $iconFile
  $link.Description = T 'iPhone ile OBS ve Windows kontrolü' 'Control OBS and Windows from your iPhone'
  $link.Save()
}
New-Shortcut $menuLink
if (Test-Path $startupLink) { New-Shortcut $startupLink }

$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = $icon
$notify.Text = T 'Mobile Streamdeck başlatılıyor…' 'Mobile Streamdeck is starting…'
$notify.Visible = $true

$script:server = $null
$script:ready = $false
$script:stopping = $false

function Start-Server {
  Remove-Item $urlFile -ErrorAction SilentlyContinue
  if ((Test-Path $logFile) -and (Get-Item $logFile).Length -gt 1MB) { Remove-Item $logFile }
  $info = New-Object System.Diagnostics.ProcessStartInfo 'cmd.exe'
  $info.Arguments = '/d /s /c "(node src\audio-install.js && node src\server.js) >> "' + $logFile + '" 2>&1"'
  $info.WorkingDirectory = $root
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $info.EnvironmentVariables['STREAMDECK_TRAY'] = '1'
  $info.EnvironmentVariables['STREAMDECK_PARENT'] = "$PID"
  $script:ready = $false
  $script:server = [System.Diagnostics.Process]::Start($info)
  $notify.Text = T 'Mobile Streamdeck başlatılıyor…' 'Mobile Streamdeck is starting…'
}

function Stop-Server {
  if ($script:server -and -not $script:server.HasExited) {
    taskkill.exe /PID $script:server.Id /T /F 2>&1 | Out-Null
    $script:server.WaitForExit(3000) | Out-Null
  }
  $script:server = $null
  Remove-Item $urlFile -ErrorAction SilentlyContinue
}

function Open-Page {
  if ($script:ready) { Start-Process ((Get-Content $urlFile -Raw).Trim()) }
  elseif ($script:server) { $notify.ShowBalloonTip(3000, 'Mobile Streamdeck', (T 'Hâlâ başlatılıyor, birkaç saniye bekle.' 'Still starting, wait a few seconds.'), 'Info') }
  else { $notify.ShowBalloonTip(5000, 'Mobile Streamdeck', (T 'Sunucu kapalı. Menüden yeniden başlat.' 'The server is stopped. Restart it from the menu.'), 'Warning') }
}

function Connect-Account($file, $port) {
  $info = New-Object System.Diagnostics.ProcessStartInfo 'node.exe'
  $info.Arguments = 'src\' + $file
  $info.WorkingDirectory = $root
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  [void][System.Diagnostics.Process]::Start($info)
  Start-Sleep -Milliseconds 800
  Start-Process ('http://127.0.0.1:' + $port)
}

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$pair = $menu.Items.Add((T 'Telefonu eşleştir' 'Pair phone'))
$pair.Font = New-Object System.Drawing.Font($pair.Font, [System.Drawing.FontStyle]::Bold)
$pair.Add_Click({ Open-Page })
$accounts = New-Object System.Windows.Forms.ToolStripMenuItem (T 'Hesap bağla' 'Connect account')
$accounts.DropDownItems.Add('Spotify').Add_Click({ Connect-Account 'spotify-login.js' 8790 })
$accounts.DropDownItems.Add('Kick').Add_Click({ Connect-Account 'kick-login.js' 8789 })
[void]$menu.Items.Add($accounts)
[void]$menu.Items.Add('-')
$auto = New-Object System.Windows.Forms.ToolStripMenuItem (T 'Windows açılınca başlat' 'Start with Windows')
$auto.CheckOnClick = $true
$auto.Checked = Test-Path $startupLink
$auto.Add_Click({ if ($auto.Checked) { New-Shortcut $startupLink } else { Remove-Item $startupLink -ErrorAction SilentlyContinue } })
[void]$menu.Items.Add($auto)
$menu.Items.Add((T 'Kayıtları göster' 'Show log')).Add_Click({ if (Test-Path $logFile) { Start-Process notepad.exe $logFile } })
$menu.Items.Add((T 'Yeniden başlat' 'Restart')).Add_Click({ Stop-Server; Start-Server })
[void]$menu.Items.Add('-')
$menu.Items.Add((T 'Çıkış' 'Quit')).Add_Click({
  $script:stopping = $true
  $timer.Stop()
  Stop-Server
  $notify.Visible = $false
  [System.Windows.Forms.Application]::Exit()
})
$notify.ContextMenuStrip = $menu
$notify.Add_MouseClick({ if ($_.Button -eq 'Left') { Open-Page } })

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 700
$timer.Add_Tick({
  if (-not $script:ready -and $script:server -and (Test-Path $urlFile)) {
    $script:ready = $true
    $notify.Text = T 'Mobile Streamdeck çalışıyor' 'Mobile Streamdeck is running'
    if (Test-Path $pairedFile) {
      $notify.ShowBalloonTip(4000, 'Mobile Streamdeck', (T 'Arka planda çalışıyor. Eşleştirmek için simgeye tıkla.' 'Running in the background. Click the icon to pair.'), 'Info')
    } else { Open-Page }
  }
  if ($script:server -and $script:server.HasExited -and -not $script:stopping) {
    $script:server = $null
    $script:ready = $false
    $notify.Text = T 'Mobile Streamdeck durdu' 'Mobile Streamdeck stopped'
    $reason = Get-Content $logFile -Tail 5 -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_.Trim() } | Select-Object -Last 1
    if (-not $reason) { $reason = T 'Node.js 22 veya daha yenisinin kurulu olduğundan emin ol.' 'Make sure Node.js 22 or newer is installed.' }
    $notify.ShowBalloonTip(10000, (T 'Mobile Streamdeck durdu' 'Mobile Streamdeck stopped'), "$reason", 'Warning')
  }
})

Start-Server
$timer.Start()
[System.Windows.Forms.Application]::Run()
$mutex.ReleaseMutex()
