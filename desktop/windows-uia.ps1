param([Parameter(Mandatory=$true)][string]$WindowTitle,[int]$WindowHandle=0,[string]$ActionJsonBase64="")
$ErrorActionPreference = "Stop"
function Emit-Result($value) {
  $value | ConvertTo-Json -Depth 6 -Compress
  exit 0
}
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  if ($ActionJsonBase64) {
    $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ActionJsonBase64))
    $action = $json | ConvertFrom-Json
    $actionType = [string]$action.type
    if ($actionType -eq "openApp") {
      $allowedApps = @("notepad.exe","calc.exe","mspaint.exe","explorer.exe","msedge.exe","chrome.exe","firefox.exe")
      if ($allowedApps -notcontains [string]$action.appName) { Emit-Result @{ok=$false;error="app-not-allowed"} }
      if (-not $action.confirmed) { Emit-Result @{ok=$false;error="confirmation-required"} }
      $process = Start-Process -FilePath ([string]$action.appName) -PassThru
      $windowHandle = 0
      $windowTitle = ""
      for ($attempt = 0; $attempt -lt 12; $attempt++) {
        try {
          $process.Refresh()
          $windowHandle = [int]$process.MainWindowHandle
          $windowTitle = [string]$process.MainWindowTitle
          if ($windowHandle -gt 0) { break }
        } catch { }
        Start-Sleep -Milliseconds 250
      }
      Emit-Result @{ok=$true;actionType=$actionType;appName=[string]$action.appName;processId=[int]$process.Id;nativeWindowHandle=$windowHandle;windowTitle=$windowTitle}
    }
    if ($WindowHandle -lt 1) { Emit-Result @{ok=$false;error="invalid-window-handle"} }
    $desktop = [System.Windows.Automation.AutomationElement]::RootElement
    $titleCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $WindowTitle)
    $handleCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NativeWindowHandleProperty, $WindowHandle)
    $windowCondition = [System.Windows.Automation.AndCondition]::new([System.Windows.Automation.Condition[]]@($titleCondition,$handleCondition))
    $window = $desktop.FindFirst([System.Windows.Automation.TreeScope]::Children, $windowCondition)
    if ($null -eq $window) { Emit-Result @{ok=$false;error="selected-window-not-found"} }
    $target = $window
    if ([string]$action.targetAutomationId) {
      $targetCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::AutomationIdProperty, [string]$action.targetAutomationId)
      $target = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $targetCondition)
    } elseif ([string]$action.targetName) {
      $targetCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, [string]$action.targetName)
      $target = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $targetCondition)
    } elseif ($actionType -eq "scroll") {
      $bestArea = 0.0
      $scrollTarget = $null
      $descendants = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
      foreach ($candidate in $descendants) {
        try {
          $candidateCurrent = $candidate.Current
          if (-not $candidateCurrent.IsEnabled -or $candidateCurrent.IsOffscreen) { continue }
          $scrollPattern = $candidate.GetCurrentPattern([System.Windows.Automation.ScrollPattern]::Pattern)
          $canScroll = if ([string]$action.direction -in @("up","down")) { $scrollPattern.Current.VerticallyScrollable } else { $scrollPattern.Current.HorizontallyScrollable }
          if (-not $canScroll) { continue }
          $candidateRect = $candidateCurrent.BoundingRectangle
          $area = $candidateRect.Width * $candidateRect.Height
          if ($area -gt $bestArea) { $bestArea = $area; $scrollTarget = $candidate }
        } catch { }
      }
      if ($null -eq $scrollTarget) { Emit-Result @{ok=$false;error="scroll-control-not-found"} }
      $target = $scrollTarget
    }
    if ($null -eq $target) { Emit-Result @{ok=$false;error="control-not-found"} }
    if ($actionType -in @("invoke","toggle","select","expand","collapse") -and -not $action.confirmed) { Emit-Result @{ok=$false;error="confirmation-required"} }
    $current = $target.Current
    if (-not $current.IsEnabled) { Emit-Result @{ok=$false;error="control-disabled"} }
    if ($current.IsOffscreen) { Emit-Result @{ok=$false;error="control-offscreen"} }
    $name = [string]$current.Name
    if ($actionType -eq "setText") {
      if ($current.ControlType -ne [System.Windows.Automation.ControlType]::Edit) { Emit-Result @{ok=$false;error="not-an-edit-control"} }
      if ($current.IsPassword -or $name -match "(?i)password|passcode|security code|verification code|one.?time|\botp\b|cvv|card number|account number|routing number|social security|\bssn\b|iban|sort code|security answer|recovery phrase|private key|secret") { Emit-Result @{ok=$false;error="sensitive-field-blocked"} }
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
      $pattern.SetValue([string]$action.text)
    } elseif ($actionType -eq "invoke") {
      $invokeTypes = @([System.Windows.Automation.ControlType]::Button,[System.Windows.Automation.ControlType]::MenuItem,[System.Windows.Automation.ControlType]::Hyperlink,[System.Windows.Automation.ControlType]::TabItem,[System.Windows.Automation.ControlType]::ListItem,[System.Windows.Automation.ControlType]::TreeItem)
      if ($invokeTypes -notcontains $current.ControlType) { Emit-Result @{ok=$false;error="control-type-not-allowed"} }
      if ($name -match "(?i)delete|remove|send|submit|pay|purchase|buy|checkout|place order|confirm|save changes" -and -not $action.confirmed) { Emit-Result @{ok=$false;error="confirmation-required"} }
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
      $pattern.Invoke()
    } elseif ($actionType -eq "toggle") {
      if ($current.ControlType -notin @([System.Windows.Automation.ControlType]::CheckBox,[System.Windows.Automation.ControlType]::RadioButton,[System.Windows.Automation.ControlType]::Button)) { Emit-Result @{ok=$false;error="control-type-not-allowed"} }
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern)
      $pattern.Toggle()
    } elseif ($actionType -eq "select") {
      if ($current.ControlType -notin @([System.Windows.Automation.ControlType]::ListItem,[System.Windows.Automation.ControlType]::TreeItem,[System.Windows.Automation.ControlType]::TabItem)) { Emit-Result @{ok=$false;error="control-type-not-allowed"} }
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
      $pattern.Select()
    } elseif ($actionType -eq "expand") {
      if ($current.ControlType -notin @([System.Windows.Automation.ControlType]::TreeItem,[System.Windows.Automation.ControlType]::ComboBox,[System.Windows.Automation.ControlType]::MenuItem)) { Emit-Result @{ok=$false;error="control-type-not-allowed"} }
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
      $pattern.Expand()
    } elseif ($actionType -eq "collapse") {
      if ($current.ControlType -notin @([System.Windows.Automation.ControlType]::TreeItem,[System.Windows.Automation.ControlType]::ComboBox,[System.Windows.Automation.ControlType]::MenuItem)) { Emit-Result @{ok=$false;error="control-type-not-allowed"} }
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
      $pattern.Collapse()
    } elseif ($actionType -eq "pressKey") {
      if (-not $action.confirmed) { Emit-Result @{ok=$false;error="confirmation-required"} }
      if ($current.IsPassword -or $name -match "(?i)password|passcode|security code|verification code|one.?time|\botp\b|cvv|card number|account number|routing number|social security|\bssn\b|iban|sort code|security answer|recovery phrase|private key|secret") { Emit-Result @{ok=$false;error="sensitive-field-blocked"} }
      $keyMap = @{
        "ENTER"="{ENTER}"; "TAB"="{TAB}"; "ESC"="{ESC}"; "BACKSPACE"="{BACKSPACE}"; "SPACE"=" ";
        "UP"="{UP}"; "DOWN"="{DOWN}"; "LEFT"="{LEFT}"; "RIGHT"="{RIGHT}";
        "HOME"="{HOME}"; "END"="{END}"; "PAGEUP"="{PGUP}"; "PAGEDOWN"="{PGDN}"; "PLUS"="{ADD}"; "MINUS"="{SUBTRACT}"
      }
      $key = [string]$action.key
      if (-not $keyMap.ContainsKey($key)) { Emit-Result @{ok=$false;error="action-not-allowed"} }
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class PrimesupaNativeWindow {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr handle);
}
"@
      $windowHandle = [IntPtr]$window.Current.NativeWindowHandle
      if ($windowHandle -eq [IntPtr]::Zero) { Emit-Result @{ok=$false;error="window-handle-unavailable"} }
      [void][PrimesupaNativeWindow]::SetForegroundWindow($windowHandle)
      Start-Sleep -Milliseconds 80
      if ([PrimesupaNativeWindow]::GetForegroundWindow() -ne $windowHandle) { Emit-Result @{ok=$false;error="selected-window-not-foreground"} }
      $target.SetFocus()
      Start-Sleep -Milliseconds 50
      $focused = [System.Windows.Automation.AutomationElement]::FocusedElement
      if ($null -eq $focused) { Emit-Result @{ok=$false;error="focus-target-unavailable"} }
      $focusedCurrent = $focused.Current
      $focusedName = [string]$focusedCurrent.Name
      if ($focusedCurrent.ProcessId -ne $window.Current.ProcessId) { Emit-Result @{ok=$false;error="focus-outside-selected-window"} }
      $focusedRect = $focusedCurrent.BoundingRectangle
      $selectedRect = $window.Current.BoundingRectangle
      if ($focusedRect.Width -le 0 -or $focusedRect.Height -le 0 -or $focusedRect.X -lt $selectedRect.X -or $focusedRect.Y -lt $selectedRect.Y -or ($focusedRect.X + $focusedRect.Width) -gt ($selectedRect.X + $selectedRect.Width) -or ($focusedRect.Y + $focusedRect.Height) -gt ($selectedRect.Y + $selectedRect.Height)) { Emit-Result @{ok=$false;error="focus-outside-selected-window"} }
      if ($focusedCurrent.IsPassword -or $focusedName -match "(?i)password|passcode|security code|verification code|one.?time|\botp\b|cvv|card number|account number|routing number|social security|\bssn\b|iban|sort code|security answer|recovery phrase|private key|secret") { Emit-Result @{ok=$false;error="sensitive-field-blocked"} }
      [System.Windows.Forms.SendKeys]::SendWait($keyMap[$key])
    } elseif ($actionType -eq "scroll") {
      $pattern = $target.GetCurrentPattern([System.Windows.Automation.ScrollPattern]::Pattern)
      $horizontal = [System.Windows.Automation.ScrollAmount]::NoAmount
      $vertical = [System.Windows.Automation.ScrollAmount]::NoAmount
      $large = ([string]$action.amount -eq "large")
      switch ([string]$action.direction) {
        "up" { if ($large) { $vertical = [System.Windows.Automation.ScrollAmount]::LargeDecrement } else { $vertical = [System.Windows.Automation.ScrollAmount]::SmallDecrement } }
        "down" { if ($large) { $vertical = [System.Windows.Automation.ScrollAmount]::LargeIncrement } else { $vertical = [System.Windows.Automation.ScrollAmount]::SmallIncrement } }
        "left" { if ($large) { $horizontal = [System.Windows.Automation.ScrollAmount]::LargeDecrement } else { $horizontal = [System.Windows.Automation.ScrollAmount]::SmallDecrement } }
        "right" { if ($large) { $horizontal = [System.Windows.Automation.ScrollAmount]::LargeIncrement } else { $horizontal = [System.Windows.Automation.ScrollAmount]::SmallIncrement } }
        default { Emit-Result @{ok=$false;error="invalid-scroll"} }
      }
      $pattern.Scroll($horizontal,$vertical)
    } else {
      Emit-Result @{ok=$false;error="action-not-allowed"}
    }
    Emit-Result @{ok=$true;actionType=$actionType}
  }

  $desktop = [System.Windows.Automation.AutomationElement]::RootElement
  if ($WindowHandle -lt 1) { Emit-Result @{ok=$false;error="invalid-window-handle"} }
  $titleCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $WindowTitle)
  $handleCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NativeWindowHandleProperty, $WindowHandle)
  $condition = [System.Windows.Automation.AndCondition]::new([System.Windows.Automation.Condition[]]@($titleCondition,$handleCondition))
  $window = $desktop.FindFirst([System.Windows.Automation.TreeScope]::Children, $condition)
  if ($null -eq $window) { Emit-Result @{ ok = $false; error = "selected-window-not-found" } }
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $queue = New-Object System.Collections.Queue
  $queue.Enqueue(@{ element = $window; depth = 0 })
  $items = New-Object System.Collections.Generic.List[object]
  $safeNameTypes = @("Button", "CheckBox", "RadioButton", "TabItem", "MenuItem", "Hyperlink", "ListItem", "ComboBox", "TreeItem", "Edit")
  $processName = "unknown"
  try { $processName = [Diagnostics.Process]::GetProcessById($window.Current.ProcessId).ProcessName } catch {}
  $windowRect = $window.Current.BoundingRectangle
  $windowBounds = [ordered]@{ x = [math]::Round($windowRect.X, 1); y = [math]::Round($windowRect.Y, 1); width = [math]::Round($windowRect.Width, 1); height = [math]::Round($windowRect.Height, 1) }
  while ($queue.Count -gt 0 -and $items.Count -lt 120) {
    $entry = $queue.Dequeue()
    try {
      $current = $entry.element.Current
      $type = [string]$current.ControlType.ProgrammaticName
      $type = $type -replace "^ControlType\.", ""
      $name = $null
      $automationId = $null
      if ($safeNameTypes -contains $type) {
        $candidate = [string]$current.Name
        if ($candidate.Length -gt 0 -and $candidate.Length -le 80) { $name = $candidate }
        $candidateId = [string]$current.AutomationId
        if ($candidateId.Length -gt 0 -and $candidateId.Length -le 100) { $automationId = $candidateId }
      }
      $rect = $current.BoundingRectangle
      $bounds = $null
      if ($rect.Width -gt 0 -and $rect.Height -gt 0 -and $rect.Width -lt 10000 -and $rect.Height -lt 10000) {
        $bounds = [ordered]@{ x = [math]::Round($rect.X, 1); y = [math]::Round($rect.Y, 1); width = [math]::Round($rect.Width, 1); height = [math]::Round($rect.Height, 1) }
      }
      $toggleState = $null
      $selected = $null
      try {
        $togglePattern = $entry.element.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern)
        $toggleState = [string]$togglePattern.Current.ToggleState
      } catch { }
      try {
        $selectionPattern = $entry.element.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
        $selected = [bool]$selectionPattern.Current.IsSelected
      } catch { }
      $items.Add([ordered]@{ controlType = $type; name = $name; automationId = $automationId; enabled = [bool]$current.IsEnabled; offscreen = [bool]$current.IsOffscreen; toggleState = $toggleState; selected = $selected; bounds = $bounds })
      if ($entry.depth -lt 5) {
        $child = $walker.GetFirstChild($entry.element)
        while ($null -ne $child -and $queue.Count -lt 500) {
          $queue.Enqueue(@{ element = $child; depth = $entry.depth + 1 })
          $child = $walker.GetNextSibling($child)
        }
      }
    } catch { }
  }
  Emit-Result @{ ok = $true; processName = $processName; processId = [int]$window.Current.ProcessId; nativeWindowHandle = [int]$window.Current.NativeWindowHandle; windowBounds = $windowBounds; elements = @($items.ToArray()) }
} catch {
  Emit-Result @{ ok = $false; error = "accessibility-unavailable" }
}
