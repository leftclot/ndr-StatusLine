# Hook script: records what the session is doing, for the status line's icon.
# Writes "<state> <agents> <stopped> <mark> <tasks>" to ~/.claude/state/statusline/<session_id>.txt
#   state    running | waiting | done
#   agents   background agents still going
#   stopped  1 once Claude's reply has ended
#   mark     length of the transcript when the reply ended
#   tasks    ids of the background commands still going then, or -
try { $j = [Console]::In.ReadToEnd() | ConvertFrom-Json } catch { exit 0 }
if (-not $j.session_id) { exit 0 }

$dir  = "$env:USERPROFILE\.claude\state\statusline"
$file = "$dir\$($j.session_id).txt"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

$state = "done"; $agents = 0; $stopped = 1; $mark = 0; $tasks = "-"
if (Test-Path $file) {
    $old = (Get-Content $file -Raw).Trim() -split ' '
    $state = $old[0]; $agents = [int]$old[1]; $stopped = [int]$old[2]
    if ($old.Count -ge 5) { $mark = [int64]$old[3]; $tasks = $old[4] }
}
# What is left once Claude's reply has ended
function Rest { if ($agents -gt 0 -or $tasks -ne "-") { "running" } else { "done" } }

switch ($j.hook_event_name) {
    "SessionStart"      { $state = "done"; $agents = 0; $stopped = 1; $tasks = "-" }
    "UserPromptSubmit"  { $state = "running"; $stopped = 0 }
    "PreToolUse"        { if ($j.tool_name -eq "AskUserQuestion") { $state = "waiting" } else { $state = "running" } }
    "PostToolUse"       { $state = "running" }
    "PermissionRequest" { $state = "waiting" }
    "Notification"      {
        # idle_prompt: Claude has been idle a while, so a reply that was interrupted is over too
        if ($j.notification_type -eq "idle_prompt") { $stopped = 1; $state = Rest } else { $state = "waiting" }
    }
    "SubagentStart"     { $agents++ }
    "SubagentStop"      { $agents = [math]::Max(0, $agents - 1); if ($stopped) { $state = Rest } }
    "StopFailure"       { $stopped = 1; $state = Rest }
    "Stop"              {
        $stopped = 1
        # Claude Code names all the background work still going
        if ($null -ne $j.background_tasks) {
            $live = @($j.background_tasks | Where-Object { $_.status -eq "running" -or $_.status -eq "pending" })
            $agents = @($live | Where-Object { $_.type -eq "subagent" }).Count
            $ids = @($live | Where-Object { $_.type -ne "subagent" -and $_.type -ne "teammate" } | ForEach-Object { $_.id })
            $tasks = if ($ids.Count -gt 0) { $ids -join "," } else { "-" }
            try { $mark = (Get-Item -LiteralPath $j.transcript_path -ErrorAction Stop).Length } catch { $mark = 0 }
        }
        $state = Rest
    }
}

Set-Content -Path $file -Value "$state $agents $stopped $mark $tasks" -Encoding ASCII
exit 0
