# Hook script: records per-session activity state for the status line icon.
# Writes "<state> <agentCount> <mainStopped>" to ~/.claude/state/statusline/<session_id>.txt
# state: running | waiting | done
try { $j = [Console]::In.ReadToEnd() | ConvertFrom-Json } catch { exit 0 }
if (-not $j.session_id) { exit 0 }

$dir  = "$env:USERPROFILE\.claude\state\statusline"
$file = "$dir\$($j.session_id).txt"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$state = "done"; $agents = 0; $stopped = 1
if (Test-Path $file) {
    $old = (Get-Content $file -Raw).Trim() -split ' '
    $state = $old[0]; $agents = [int]$old[1]; $stopped = [int]$old[2]
}

switch ($j.hook_event_name) {
    "SessionStart"      { $state = "done"; $agents = 0; $stopped = 1 }
    "UserPromptSubmit"  { $state = "running"; $stopped = 0 }
    "PreToolUse"        { if ($j.tool_name -eq "AskUserQuestion") { $state = "waiting" } else { $state = "running" } }
    "PostToolUse"       { $state = "running" }
    "PermissionRequest" { $state = "waiting" }
    "Notification"      { if ($j.notification_type -ne "idle_prompt") { $state = "waiting" } }
    "SubagentStart"     { $agents++ }
    "SubagentStop"      { $agents = [math]::Max(0, $agents - 1); if ($stopped -and $agents -eq 0) { $state = "done" } }
    "Stop"              { $stopped = 1; if ($agents -gt 0) { $state = "running" } else { $state = "done" } }
}

Set-Content -Path $file -Value "$state $agents $stopped" -Encoding ASCII
exit 0
