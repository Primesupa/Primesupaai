param([string]$OpsJsonBase64="", [switch]$Server)
$ErrorActionPreference = "Stop"
$script:Fail = $null
function Fail-With($code) { $script:Fail = $code }
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class PInput {
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public InputUnion u; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, int data, UIntPtr extra);
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint count, INPUT[] inputs, int size);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint mapType);
  public static void ScanKey(ushort vk, bool up) {
    uint scan = MapVirtualKey(vk, 0);
    bool ext = (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E;
    INPUT[] i = new INPUT[1];
    i[0].type = 1; i[0].u.ki.wVk = 0; i[0].u.ki.wScan = (ushort)scan;
    i[0].u.ki.dwFlags = 8u | (up ? 2u : 0u) | (ext ? 1u : 0u);
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Key(ushort vk, bool up) {
    INPUT[] i = new INPUT[1];
    i[0].type = 1; i[0].u.ki.wVk = vk; i[0].u.ki.dwFlags = up ? 2u : 0u;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Unicode(char c) {
    INPUT[] i = new INPUT[2];
    i[0].type = 1; i[0].u.ki.wScan = c; i[0].u.ki.dwFlags = 4u;
    i[1].type = 1; i[1].u.ki.wScan = c; i[1].u.ki.dwFlags = 6u;
    SendInput(2, i, Marshal.SizeOf(typeof(INPUT)));
  }
}
"@
  [void][PInput]::SetProcessDPIAware()

  function Glide([int]$tx, [int]$ty) {
    $start = [System.Windows.Forms.Cursor]::Position
    $dx = $tx - $start.X; $dy = $ty - $start.Y
    $steps = [Math]::Max(3, [Math]::Min(10, [int]([Math]::Sqrt($dx*$dx + $dy*$dy) / 80)))
    for ($i = 1; $i -le $steps; $i++) {
      $t = $i / $steps; $e = $t * $t * (3 - 2 * $t)
      [void][PInput]::SetCursorPos([int]($start.X + $dx * $e), [int]($start.Y + $dy * $e))
      Start-Sleep -Milliseconds 5
    }
    [void][PInput]::SetCursorPos($tx, $ty)
  }
  function Button-Flags([string]$button) {
    if ($button -eq "right") { return @(8, 16) }
    if ($button -eq "middle") { return @(32, 64) }
    return @(2, 4)
  }
  function Focus-IsSensitive() {
    $focused = [System.Windows.Automation.AutomationElement]::FocusedElement
    if ($null -eq $focused) { return $false }
    $current = $focused.Current
    return ($current.IsPassword -or ([string]$current.Name) -match "password|passcode|security code|verification code|one.?time|cvv|card number")
  }
  function Run-Ops($ops) {
    $script:Fail = $null
    foreach ($op in $ops) {
      $kind = [string]$op.t
      $origin = [System.Windows.Forms.Cursor]::Position
      if ($kind -eq "click") {
        Glide ([int]$op.x) ([int]$op.y)
        $flags = Button-Flags ([string]$op.button)
        $count = if ([int]$op.count -ge 2) { 2 } else { 1 }
        for ($n = 0; $n -lt $count; $n++) {
          [PInput]::mouse_event([uint32]$flags[0], 0, 0, 0, [UIntPtr]::Zero)
          Start-Sleep -Milliseconds 35
          [PInput]::mouse_event([uint32]$flags[1], 0, 0, 0, [UIntPtr]::Zero)
          Start-Sleep -Milliseconds 55
        }
        if ($op.restore -eq $true) { [void][PInput]::SetCursorPos($origin.X, $origin.Y) }
      } elseif ($kind -eq "drag") {
        $points = @($op.points)
        Glide ([int]$points[0].x) ([int]$points[0].y)
        Start-Sleep -Milliseconds 40
        [PInput]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 70
        for ($p = 1; $p -lt $points.Count; $p++) {
          $from = [System.Windows.Forms.Cursor]::Position
          $tx = [int]$points[$p].x; $ty = [int]$points[$p].y
          $dist = [Math]::Sqrt(($tx-$from.X)*($tx-$from.X) + ($ty-$from.Y)*($ty-$from.Y))
          $steps = [Math]::Max(1, [int]($dist / 6))
          for ($i = 1; $i -le $steps; $i++) {
            [void][PInput]::SetCursorPos([int]($from.X + ($tx-$from.X) * $i / $steps), [int]($from.Y + ($ty-$from.Y) * $i / $steps))
            Start-Sleep -Milliseconds 4
          }
        }
        Start-Sleep -Milliseconds 60
        [PInput]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
      } elseif ($kind -eq "scroll") {
        Glide ([int]$op.x) ([int]$op.y)
        $notches = [Math]::Max(1, [Math]::Min(15, [int]$op.amount))
        for ($n = 0; $n -lt $notches; $n++) {
          if ([string]$op.direction -eq "up") { [PInput]::mouse_event(0x800, 0, 0, 120, [UIntPtr]::Zero) }
          elseif ([string]$op.direction -eq "down") { [PInput]::mouse_event(0x800, 0, 0, -120, [UIntPtr]::Zero) }
          elseif ([string]$op.direction -eq "left") { [PInput]::mouse_event(0x1000, 0, 0, -120, [UIntPtr]::Zero) }
          else { [PInput]::mouse_event(0x1000, 0, 0, 120, [UIntPtr]::Zero) }
          Start-Sleep -Milliseconds 12
        }
        if ($op.restore -eq $true) { [void][PInput]::SetCursorPos($origin.X, $origin.Y) }
      } elseif ($kind -eq "type") {
        if (Focus-IsSensitive) { Fail-With "sensitive-field"; return }
        Start-Sleep -Milliseconds 120
        foreach ($ch in ([string]$op.text).ToCharArray()) {
          if ($ch -eq [char]10) { [PInput]::Key(13, $false); [PInput]::Key(13, $true) }
          elseif ($ch -eq [char]13) { continue }
          else { [PInput]::Unicode($ch) }
          Start-Sleep -Milliseconds 25
        }
      } elseif ($kind -eq "paste") {
        # Long text is pasted in one go: typing it key by key can drop letters in busy apps.
        if (Focus-IsSensitive) { Fail-With "sensitive-field"; return }
        $previous = $null
        try { if ([System.Windows.Forms.Clipboard]::ContainsText()) { $previous = [System.Windows.Forms.Clipboard]::GetText() } } catch { $previous = $null }
        try { [System.Windows.Forms.Clipboard]::SetText([string]$op.text) } catch { Fail-With "clipboard-unavailable"; return }
        Start-Sleep -Milliseconds 80
        [PInput]::Key(17, $false); [PInput]::Key(86, $false); Start-Sleep -Milliseconds 30; [PInput]::Key(86, $true); [PInput]::Key(17, $true)
        Start-Sleep -Milliseconds 350
        try { if ($null -ne $previous) { [System.Windows.Forms.Clipboard]::SetText($previous) } else { [System.Windows.Forms.Clipboard]::Clear() } } catch { }
      } elseif ($kind -eq "keys") {
        $mods = @($op.mods | ForEach-Object { [int]$_ })
        foreach ($m in $mods) { [PInput]::Key([uint16]$m, $false) }
        [PInput]::Key([uint16][int]$op.vk, $false)
        Start-Sleep -Milliseconds 30
        [PInput]::Key([uint16][int]$op.vk, $true)
        [array]::Reverse($mods)
        foreach ($m in $mods) { [PInput]::Key([uint16]$m, $true) }
      } elseif ($kind -eq "hold") {
        # Scan-code input so games that ignore ordinary key events still see the key held down.
        [PInput]::ScanKey([uint16][int]$op.vk, $false)
        Start-Sleep -Milliseconds ([Math]::Max(50, [Math]::Min(5000, [int]$op.ms)))
        [PInput]::ScanKey([uint16][int]$op.vk, $true)
      } elseif ($kind -eq "close") {
        $h = [IntPtr][int]$op.handle
        if (-not [PInput]::IsWindow($h)) { Fail-With "window-not-found"; return }
        [void][PInput]::PostMessage($h, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
      } elseif ($kind -eq "focus") {
        $h = [IntPtr][int]$op.handle
        if (-not [PInput]::IsWindow($h)) { Fail-With "window-not-found"; return }
        if ([PInput]::IsIconic($h)) { [void][PInput]::ShowWindow($h, 9) }
        [void][PInput]::SetForegroundWindow($h)
      } elseif ($kind -eq "wait") {
        Start-Sleep -Milliseconds ([Math]::Min(2000, [int]$op.ms))
      }
    }
  }
  function Result-Json() {
    if ($script:Fail) { return (@{ ok = $false; error = $script:Fail } | ConvertTo-Json -Compress) }
    return (@{ ok = $true } | ConvertTo-Json -Compress)
  }
  if ($Server) {
    [Console]::Out.WriteLine('{"ready":true}'); [Console]::Out.Flush()
    while ($true) {
      $line = [Console]::In.ReadLine()
      if ($null -eq $line) { break }
      try {
        $request = $line | ConvertFrom-Json
        $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$request.ops))
        Run-Ops @($json | ConvertFrom-Json)
        $out = Result-Json
      } catch { $out = '{"ok":false,"error":"input-failed"}' }
      [Console]::Out.WriteLine(('{"id":' + [int]$request.id + ',"result":' + $out + '}')); [Console]::Out.Flush()
    }
  } else {
    $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($OpsJsonBase64))
    Run-Ops @($json | ConvertFrom-Json)
    Result-Json
  }
} catch {
  if ($Server) { [Console]::Out.WriteLine('{"fatal":true}') } else { '{"ok":false,"error":"input-failed"}' }
}
