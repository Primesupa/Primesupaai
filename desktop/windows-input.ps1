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
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int index);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder sb, int max);
  [DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint ms);
  // Modern apps (Paint, Settings, browsers, Electron, games) ignore posted mouse messages, so a "background" click would report Done and do nothing.
  static bool Modern(IntPtr h) {
    string[] bad = { "Windows.UI", "Microsoft.UI", "WinUI", "ApplicationFrame", "Chrome_", "Mozilla", "Qt", "SDL", "Unity", "XAML", "Xaml", "DesktopChildSiteBridge", "Intermediate D3D", "Edge" };
    IntPtr root = GetAncestor(h, 2);
    foreach (IntPtr w in new IntPtr[] { h, root }) {
      if (w == IntPtr.Zero) continue;
      var sb = new System.Text.StringBuilder(256);
      GetClassName(w, sb, 256);
      string n = sb.ToString();
      foreach (string b in bad) if (n.StartsWith(b, StringComparison.Ordinal)) return true;
    }
    return false;
  }
  // A real, absolute pointer move. Apps like Paint and browsers only see hover and drag strokes from genuine input, not from SetCursorPos.
  public static void MoveAbs(int x, int y) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
    if (vw < 2) vw = 2; if (vh < 2) vh = 2;
    INPUT[] i = new INPUT[1];
    i[0].type = 0;
    i[0].u.mi.dx = (int)Math.Round((x - vx) * 65535.0 / (vw - 1));
    i[0].u.mi.dy = (int)Math.Round((y - vy) * 65535.0 / (vh - 1));
    i[0].u.mi.dwFlags = 0x0001u | 0x8000u | 0x4000u;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X; public int Y; }
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h, ref PT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  // Brings a window to the front even when Windows would normally refuse (the helper is not the foreground app).
  public static void ForceFront(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    uint pid; IntPtr fg = GetForegroundWindow();
    uint fgThread = fg == IntPtr.Zero ? 0 : GetWindowThreadProcessId(fg, out pid);
    uint me = GetCurrentThreadId();
    bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    if (attached) AttachThreadInput(me, fgThread, false);
  }
  static void Focus(IntPtr h) {
    IntPtr root = GetAncestor(h, 2);
    if (root != IntPtr.Zero && root != GetForegroundWindow()) SetForegroundWindow(root);
  }
  // Sends a click straight to the window under the point. The real pointer never moves, so the person keeps their own mouse.
  public static bool BgClick(int x, int y, int button, int count) {
    PT p; p.X = x; p.Y = y;
    IntPtr h = WindowFromPoint(p);
    if (h == IntPtr.Zero || Modern(h)) return false;
    PT c = p;
    if (!ScreenToClient(h, ref c)) return false;
    Focus(h);
    IntPtr lp = new IntPtr((c.Y << 16) | (c.X & 0xFFFF));
    uint down = button == 1 ? 0x204u : button == 2 ? 0x207u : 0x201u;
    IntPtr wp = new IntPtr(button == 1 ? 2 : button == 2 ? 0x10 : 1);
    PostMessage(h, 0x200, IntPtr.Zero, lp);
    System.Threading.Thread.Sleep(25);
    for (int n = 0; n < count; n++) {
      PostMessage(h, n == 0 ? down : down + 2, wp, lp);
      System.Threading.Thread.Sleep(30);
      PostMessage(h, down + 1, IntPtr.Zero, lp);
      System.Threading.Thread.Sleep(40);
    }
    return true;
  }
  public static bool BgWheel(int x, int y, bool horizontal, int delta) {
    PT p; p.X = x; p.Y = y;
    IntPtr h = WindowFromPoint(p);
    if (h == IntPtr.Zero || Modern(h)) return false;
    Focus(h);
    IntPtr wp = new IntPtr(unchecked((int)(((uint)(ushort)(short)delta) << 16)));
    IntPtr lp = new IntPtr((y << 16) | (x & 0xFFFF));
    return PostMessage(h, horizontal ? 0x20Eu : 0x20Au, wp, lp);
  }
  public static void MoveRel(int dx, int dy) {
    INPUT[] i = new INPUT[1];
    i[0].type = 0; i[0].u.mi.dx = dx; i[0].u.mi.dy = dy; i[0].u.mi.dwFlags = 0x0001u;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Button(uint flag) {
    INPUT[] i = new INPUT[1];
    i[0].type = 0; i[0].u.mi.dwFlags = flag;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Wheel(uint flag, int amount) {
    INPUT[] i = new INPUT[1];
    i[0].type = 0; i[0].u.mi.dwFlags = flag; i[0].u.mi.mouseData = unchecked((uint)amount);
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }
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
    // Delete, the arrows, Home, End, Page Up/Down and Insert are "extended" keys: flag them so apps never read them as the number pad.
    bool ext = (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E;
    i[0].type = 1; i[0].u.ki.wVk = vk; i[0].u.ki.wScan = (ushort)MapVirtualKey(vk, 0); i[0].u.ki.dwFlags = (up ? 2u : 0u) | (ext ? 1u : 0u);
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
  [void][PInput]::timeBeginPeriod(1)

  $script:Speed = 1.0
  $script:Prev = ""
  function Pause([int]$ms) { Start-Sleep -Milliseconds ([Math]::Max(1, [int]($ms * $script:Speed))) }
  function Glide([int]$tx, [int]$ty) {
    $start = [System.Windows.Forms.Cursor]::Position
    $dx = $tx - $start.X; $dy = $ty - $start.Y
    $steps = [Math]::Max(3, [Math]::Min(8, [int]([Math]::Sqrt($dx*$dx + $dy*$dy) / 90)))
    for ($i = 1; $i -le $steps; $i++) {
      $t = $i / $steps; $e = $t * $t * (3 - 2 * $t)
      [PInput]::MoveAbs([int]($start.X + $dx * $e), [int]($start.Y + $dy * $e))
      Pause 2
    }
    [PInput]::MoveAbs($tx, $ty)
    # Let the app see the pointer arrive (hover) before anything is pressed.
    Pause 25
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
      $script:Speed = switch ([string]$op.speed) { "slow" { 2.2 } "fast" { 0.5 } default { 1.0 } }
      $origin = [System.Windows.Forms.Cursor]::Position
      # A selection needs a moment to register before a key such as Delete acts on it.
      if ($kind -eq "keys" -and ($script:Prev -eq "click" -or $script:Prev -eq "drag")) { Start-Sleep -Milliseconds 130 }
      $script:Prev = $kind
      if ($kind -eq "click") {
        $count = if ([int]$op.count -ge 2) { 2 } else { 1 }
        $sent = $false
        if ($op.bg -eq $true) {
          $bi = if ([string]$op.button -eq "right") { 1 } elseif ([string]$op.button -eq "middle") { 2 } else { 0 }
          $sent = [PInput]::BgClick([int]$op.x, [int]$op.y, $bi, $count)
        }
        if (-not $sent) {
          Glide ([int]$op.x) ([int]$op.y)
          $flags = Button-Flags ([string]$op.button)
          for ($n = 0; $n -lt $count; $n++) {
            [PInput]::Button([uint32]$flags[0])
            Start-Sleep -Milliseconds 40
            [PInput]::Button([uint32]$flags[1])
            Start-Sleep -Milliseconds 50
          }
          if ($op.restore -eq $true) { [PInput]::MoveAbs($origin.X, $origin.Y) }
        }
      } elseif ($kind -eq "drag") {
        $points = @($op.points)
        Glide ([int]$points[0].x) ([int]$points[0].y)
        Start-Sleep -Milliseconds 40
        $dragDown = $false
        try {
        [PInput]::Button(2)
        $dragDown = $true
        Start-Sleep -Milliseconds 50
        for ($p = 1; $p -lt $points.Count; $p++) {
          $from = [System.Windows.Forms.Cursor]::Position
          $tx = [int]$points[$p].x; $ty = [int]$points[$p].y
          $dist = [Math]::Sqrt(($tx-$from.X)*($tx-$from.X) + ($ty-$from.Y)*($ty-$from.Y))
          $steps = [Math]::Max(2, [int]($dist / 12))
          for ($i = 1; $i -le $steps; $i++) {
            [PInput]::MoveAbs([int]($from.X + ($tx-$from.X) * $i / $steps), [int]($from.Y + ($ty-$from.Y) * $i / $steps))
            Pause 2
          }
        }
        Start-Sleep -Milliseconds 50
        } finally {
          # The button is always let go, even if the stroke failed half way.
          if ($dragDown) { [PInput]::Button(4) }
        }
        if ($op.restore -eq $true) { [PInput]::MoveAbs($origin.X, $origin.Y) }
      } elseif ($kind -eq "release") {
        # Used after a cancel: let go of every mouse button and every modifier key, whether or not they are down.
        [PInput]::Button(4); [PInput]::Button(16); [PInput]::Button(64)
        foreach ($k in @(0x10, 0x11, 0x12)) { [PInput]::ScanKey([uint16]$k, $true) }
      } elseif ($kind -eq "scroll") {
        $notches = [Math]::Max(1, [Math]::Min(15, [int]$op.amount))
        $horizontal = ([string]$op.direction -eq "left" -or [string]$op.direction -eq "right")
        $delta = if ([string]$op.direction -eq "up" -or [string]$op.direction -eq "right") { 120 } else { -120 }
        if ([string]$op.direction -eq "left") { $delta = -120 }
        $sent = $false
        if ($op.bg -eq $true) {
          $sent = $true
          for ($n = 0; $n -lt $notches; $n++) {
            if (-not [PInput]::BgWheel([int]$op.x, [int]$op.y, $horizontal, $delta)) { $sent = $false; break }
            Start-Sleep -Milliseconds 10
          }
        }
        if (-not $sent) {
          Glide ([int]$op.x) ([int]$op.y)
          for ($n = 0; $n -lt $notches; $n++) {
            if ($horizontal) { [PInput]::Wheel(0x1000, $delta) } else { [PInput]::Wheel(0x800, $delta) }
            Start-Sleep -Milliseconds 10
          }
          if ($op.restore -eq $true) { [PInput]::MoveAbs($origin.X, $origin.Y) }
        }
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
      } elseif ($kind -eq "seq") {
        # Timed key and mouse-look sequence for games: keys that stay pressed across steps are never released in between.
        $down = @{}
        $btn = ""
        try {
          foreach ($st in @($op.steps)) {
            $want = @($st.vks | ForEach-Object { [int]$_ })
            foreach ($k in @($down.Keys)) { if ($want -notcontains $k) { [PInput]::ScanKey([uint16]$k, $true); $down.Remove($k) } }
            foreach ($k in $want) { if (-not $down.ContainsKey($k)) { [PInput]::ScanKey([uint16]$k, $false); $down[$k] = $true } }
            $flags = Button-Flags ([string]$st.btn)
            if ([string]$st.btn -ne "") { [PInput]::Button([uint32]$flags[0]) }
            $ms = [int]$st.ms; $dx = [int]$st.dx; $dy = [int]$st.dy
            if ($dx -ne 0 -or $dy -ne 0) {
              $n = [Math]::Max(1, [int]($ms / 16)); $sx = 0; $sy = 0
              for ($i = 1; $i -le $n; $i++) {
                $tx = [int][Math]::Round($dx * $i / $n); $ty = [int][Math]::Round($dy * $i / $n)
                if ($tx -ne $sx -or $ty -ne $sy) { [PInput]::MoveRel($tx - $sx, $ty - $sy); $sx = $tx; $sy = $ty }
                Start-Sleep -Milliseconds 16
              }
            } else { Start-Sleep -Milliseconds $ms }
            if ([string]$st.btn -ne "") { [PInput]::Button([uint32]$flags[1]) }
          }
        } finally {
          foreach ($k in @($down.Keys)) { [PInput]::ScanKey([uint16]$k, $true) }
        }
      } elseif ($kind -eq "close") {
        $h = [IntPtr][int64]$op.handle
        if (-not [PInput]::IsWindow($h)) { Fail-With "window-not-found"; return }
        [void][PInput]::PostMessage($h, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
      } elseif ($kind -eq "focus") {
        $h = [IntPtr][int64]$op.handle
        if (-not [PInput]::IsWindow($h)) { Fail-With "window-not-found"; return }
        if ([PInput]::IsIconic($h)) { [void][PInput]::ShowWindow($h, 9) }
        [PInput]::ForceFront($h)
      } elseif ($kind -eq "winstate") {
        $h = [IntPtr][int64]$op.handle
        if (-not [PInput]::IsWindow($h)) { Fail-With "window-not-found"; return }
        $cmd = switch ([string]$op.state) { "maximize" { 3 } "minimize" { 6 } default { 9 } }
        [void][PInput]::ShowWindow($h, $cmd)
        if ($cmd -ne 6) { [PInput]::ForceFront($h) }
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
