$ErrorActionPreference = 'Stop'
[Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class DesktopWindows {
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hwnd, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
'@
function Get-DesktopApps {
  foreach ($p in Get-Process) {
    try {
      if (!$p.MainWindowHandle -or $p.MainWindowHandle -eq [IntPtr]::Zero -or $p.SessionId -ne $session) { continue }
      if ($p.ProcessName -in 'explorer','WindowsTerminal','powershell','cmd','conhost','ApplicationFrameHost','LockApp','SystemSettings','SecurityHealthSystray','SecHealthUI','Taskmgr') {continue}
      @{id=($p.Id.ToString()+'-'+$p.MainWindowHandle.ToInt64()+'-'+$p.StartTime.Ticks);name=$p.ProcessName;process=$p}
    } catch {continue}
  }
}
$session=[Diagnostics.Process]::GetCurrentProcess().SessionId
while ($null -ne ($line=[Console]::ReadLine())) {
  try {
    $q=ConvertFrom-Json -InputObject $line
    $apps=@(Get-DesktopApps)
    if ($q.action -eq 'windows') {
      $list=@(foreach ($app in $apps) {
        @{id=$app.id;name=$app.name;active=($app.process.MainWindowHandle -eq [DesktopWindows]::GetForegroundWindow())}
      })
      [Console]::WriteLine((ConvertTo-Json -InputObject $list -Compress))
      continue
    }
    $target=$apps | Where-Object { $_.id -ceq $q.key }
    if (!$target) { throw 'missing' }
    $handle=$target.process.MainWindowHandle
    switch ($q.action) {
      'focus' {
        if ([DesktopWindows]::IsIconic($handle)) {
          [void][DesktopWindows]::ShowWindowAsync($handle,9)
          Start-Sleep -Milliseconds 150
        }
        if (![DesktopWindows]::SetForegroundWindow($handle)) {throw 'focus'}
      }
      'minimize' { [void][DesktopWindows]::ShowWindowAsync($handle,6) }
      'closeWindow' {
        if ($target.name -in 'obs64','obs32' -or !$target.process.CloseMainWindow()) {throw 'close'}
      }
      default { throw 'invalid' }
    }
    [Console]::WriteLine('true')
  } catch { [Console]::WriteLine('error') }
}
