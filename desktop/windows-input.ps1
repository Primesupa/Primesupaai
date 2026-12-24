param([string]$OpsJsonBase64="")
$ErrorActionPreference = "Stop"
function Emit-Result($value) {
  $value | ConvertTo-Json -Depth 4 -Compress
  exit 0
}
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
  $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($OpsJsonBase64))
  $ops = @($json | ConvertFrom-Json)
  function Glide([int]$tx, [int]$ty) {
    $start = [System.Windows.Forms.Cursor]::Position
    $dx = $tx - $start.X; $dy = $ty - $start.Y
    $steps = [Math]::Max(4, [Math]::Min(28, [int]([Math]::Sqrt($dx*$dx + $dy*$dy) / 40)))
    for ($i = 1; $i -le $steps; $i++) {
      $t = $i / $steps; $e = $t * $t * (3 - 2 * $t)
      [void][PInput]::SetCursorPos([int]($start.X + $dx * $e), [int]($start.Y + $dy * $e))
      Start-Sleep -Milliseconds 9
    }
    [void][PInput]::SetCursorPos($tx, $ty)
  }
  function Button-Flags([string]$button) {
    if ($button -eq "right") { return @(8, 16) }
    if ($button -eq "middle") { return @(32, 64) }
    return @(2, 4)
  }
  foreach ($op in $ops) {
    $kind = [string]$op.t
    if ($kind -eq "click") {
      Glide ([int]$op.x) ([int]$op.y)
      $flags = Button-Flags ([string]$op.button)
      $count = if ([int]$op.count -ge 2) { 2 } else { 1 }
      for ($n = 0; $n -lt $count; $n++) {
        [PInput]::mouse_event([uint32]$flags[0], 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 40
        [PInput]::mouse_event([uint32]$flags[1], 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 70
      }
    } elseif ($kind -eq "drag") {
      $points = @($op.points)
      Glide ([int]$points[0].x) ([int]$points[0].y)
      [PInput]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
      Start-Sleep -Milliseconds 60
      for ($p = 1; $p -lt $points.Count; $p++) {
        $from = [System.Windows.Forms.Cursor]::Position
        $tx = [int]$points[$p].x; $ty = [int]$points[$p].y
        $dist = [Math]::Sqrt(($tx-$from.X)*($tx-$from.X) + ($ty-$from.Y)*($ty-$from.Y))
        $steps = [Math]::Max(1, [int]($dist / 10))
        for ($i = 1; $i -le $steps; $i++) {
          [void][PInput]::SetCursorPos([int]($from.X + ($tx-$from.X) * $i / $steps), [int]($from.Y + ($ty-$from.Y) * $i / $steps))
          Start-Sleep -Milliseconds 6
        }
      }
      Start-Sleep -Milliseconds 40
      [PInput]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
    } elseif ($kind -eq "scroll") {
      Glide ([int]$op.x) ([int]$op.y)
      $notches = [Math]::Max(1, [Math]::Min(15, [int]$op.amount))
      for ($n = 0; $n -lt $notches; $n++) {
        if ([string]$op.direction -eq "up") { [PInput]::mouse_event(0x800, 0, 0, 120, [UIntPtr]::Zero) }
        elseif ([string]$op.direction -eq "down") { [PInput]::mouse_event(0x800, 0, 0, -120, [UIntPtr]::Zero) }
        elseif ([string]$op.direction -eq "left") { [PInput]::mouse_event(0x1000, 0, 0, -120, [UIntPtr]::Zero) }
        else { [PInput]::mouse_event(0x1000, 0, 0, 120, [UIntPtr]::Zero) }
        Start-Sleep -Milliseconds 35
      }
    } elseif ($kind -eq "type") {
      $focused = [System.Windows.Automation.AutomationElement]::FocusedElement
      if ($null -ne $focused) {
        $current = $focused.Current
        if ($current.IsPassword -or ([string]$current.Name) -match "password|passcode|security code|verification code|one.?time|cvv|card number") { Emit-Result @{ ok = $false; error = "sensitive-field" } }
      }
      foreach ($ch in ([string]$op.text).ToCharArray()) {
        if ($ch -eq [char]10) { [PInput]::Key(13, $false); [PInput]::Key(13, $true) }
        elseif ($ch -eq [char]13) { continue }
        else { [PInput]::Unicode($ch) }
        Start-Sleep -Milliseconds 8
      }
    } elseif ($kind -eq "keys") {
      $mods = @($op.mods | ForEach-Object { [int]$_ })
      foreach ($m in $mods) { [PInput]::Key([uint16]$m, $false) }
      [PInput]::Key([uint16][int]$op.vk, $false)
      Start-Sleep -Milliseconds 30
      [PInput]::Key([uint16][int]$op.vk, $true)
      [array]::Reverse($mods)
      foreach ($m in $mods) { [PInput]::Key([uint16]$m, $true) }
    } elseif ($kind -eq "close") {
      $h = [IntPtr][int]$op.handle
      if (-not [PInput]::IsWindow($h)) { Emit-Result @{ ok = $false; error = "window-not-found" } }
      [void][PInput]::PostMessage($h, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
    } elseif ($kind -eq "focus") {
      $h = [IntPtr][int]$op.handle
      if (-not [PInput]::IsWindow($h)) { Emit-Result @{ ok = $false; error = "window-not-found" } }
      if ([PInput]::IsIconic($h)) { [void][PInput]::ShowWindow($h, 9) }
      [void][PInput]::SetForegroundWindow($h)
    } elseif ($kind -eq "wait") {
      Start-Sleep -Milliseconds ([Math]::Min(2000, [int]$op.ms))
    }
  }
  Emit-Result @{ ok = $true }
} catch {
  Emit-Result @{ ok = $false; error = "input-failed" }
}
