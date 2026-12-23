param([Parameter(Mandatory=$true)][string]$WindowTitle,[string]$ActionJsonBase64="")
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
      $allowedApps = @("notepad.exe","calc.exe","mspaint.exe","explorer.exe")
      if ($allowedApps -notcontains [string]$action.appName) { Emit-Result @{ok=$false;error="app-not-allowed"} }
      Start-Process -FilePath ([string]$action.appName) | Out-Null
      Emit-Result @{ok=$true;actionType=$actionType;appName=[string]$action.appName}
    }
    $desktop = [System.Windows.Automation.AutomationElement]::RootElement
    $windowCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $WindowTitle)
    $window = $desktop.FindFirst([System.Windows.Automation.TreeScope]::Children, $windowCondition)
    if ($null -eq $window) { Emit-Result @{ok=$false;error="selected-window-not-found"} }
    $target = $window
    if ([string]$action.targetAutomationId) {
      $targetCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::AutomationIdProperty, [string]$action.targetAutomationId)
      $target = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $targetCondition)
    } elseif ([string]$action.targetName) {
      $targetCondition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, [string]$action.targetName)
      $target = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $targetCondition)
    }
    if ($null -eq $target) { Emit-Result @{ok=$false;error="control-not-found"} }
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
  $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, $WindowTitle)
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
      $items.Add([ordered]@{ controlType = $type; name = $name; automationId = $automationId; enabled = [bool]$current.IsEnabled; offscreen = [bool]$current.IsOffscreen; bounds = $bounds })
      if ($entry.depth -lt 5) {
        $child = $walker.GetFirstChild($entry.element)
        while ($null -ne $child -and $queue.Count -lt 500) {
          $queue.Enqueue(@{ element = $child; depth = $entry.depth + 1 })
          $child = $walker.GetNextSibling($child)
        }
      }
    } catch { }
  }
  Emit-Result @{ ok = $true; processName = $processName; windowBounds = $windowBounds; elements = @($items.ToArray()) }
} catch {
  Emit-Result @{ ok = $false; error = "accessibility-unavailable" }
}
