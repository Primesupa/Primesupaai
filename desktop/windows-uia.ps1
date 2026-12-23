param([Parameter(Mandatory=$true)][string]$WindowTitle)
$ErrorActionPreference = "Stop"
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  $desktop = [System.Windows.Automation.AutomationElement]::RootElement
  $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $WindowTitle)
  $window = $desktop.FindFirst([System.Windows.Automation.TreeScope]::Children, $condition)
  if ($null -eq $window) {
    [ordered]@{ ok = $false; error = "selected-window-not-found" } | ConvertTo-Json -Compress
    exit 0
  }
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $queue = New-Object System.Collections.Queue
  $queue.Enqueue(@{ element = $window; depth = 0 })
  $items = New-Object System.Collections.Generic.List[object]
  $safeNameTypes = @("Button", "CheckBox", "RadioButton", "TabItem", "MenuItem", "Hyperlink", "ListItem", "ComboBox", "TreeItem")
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
      if ($safeNameTypes -contains $type) {
        $candidate = [string]$current.Name
        if ($candidate.Length -gt 0 -and $candidate.Length -le 80) { $name = $candidate }
      }
      $rect = $current.BoundingRectangle
      $bounds = $null
      if ($rect.Width -gt 0 -and $rect.Height -gt 0 -and $rect.Width -lt 10000 -and $rect.Height -lt 10000) {
        $bounds = [ordered]@{ x = [math]::Round($rect.X, 1); y = [math]::Round($rect.Y, 1); width = [math]::Round($rect.Width, 1); height = [math]::Round($rect.Height, 1) }
      }
      $items.Add([ordered]@{ controlType = $type; name = $name; enabled = [bool]$current.IsEnabled; offscreen = [bool]$current.IsOffscreen; bounds = $bounds })
      if ($entry.depth -lt 5) {
        $child = $walker.GetFirstChild($entry.element)
        while ($null -ne $child -and $queue.Count -lt 500) {
          $queue.Enqueue(@{ element = $child; depth = $entry.depth + 1 })
          $child = $walker.GetNextSibling($child)
        }
      }
    } catch { }
  }
  [ordered]@{ ok = $true; processName = $processName; windowBounds = $windowBounds; elements = @($items.ToArray()) } | ConvertTo-Json -Depth 6 -Compress
} catch {
  [ordered]@{ ok = $false; error = "accessibility-unavailable" } | ConvertTo-Json -Compress
}