# Claude Code status line, powerline style (VS Code's terminal draws the arrows; others need a Nerd Font).
# Options: ndr-statusline.json beside this script. Every key is optional; see the README.
# Line 1: status icon, project, git, model + effort. Line 2: context, tokens, lines, 5h/7d usage, cost.
# Non-ASCII glyphs are built from char codes so the file stays ASCII-safe for PowerShell 5.1.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$e      = [char]27
$off    = "$e[0m"
$capL   = [char]0xE0B6   # rounded left cap
$capR   = [char]0xE0B4   # rounded right cap
$arrow  = [char]0xE0B0   # powerline arrow
$branchG= [char]0xE0A0   # git branch glyph
$cellOn = [char]0x2588   # full block
$cellOff= [char]0x2591   # light shade
$dot    = [char]0x00B7
$diam   = [char]0x25C6
$up     = [char]0x2191
$down   = [char]0x2193
$clock  = [char]0x2299

# strip, text, dim, project, git, model, cost, good, warn, bad, info, dark ink, light ink, meter low, middle, full
$themes = @{
    'tokyo-night' = '#292e42 #c0caf5 #565f89 #7aa2f7 #e0af68 #bb9af7 #f7768e #9ece6a #e0af68 #f7768e #7dcfff #1a1b26 #c0caf5 #00c800 #ffc800 #ff0000'
    'tokyo-night light' = '#d5d9e8 #343b58 #6a7096 #2e5fc7 #e0af68 #7847bd #b82a47 #40691f #8a5a12 #b82a47 #0f6a86 #1a1b26 #ffffff #40691f #8a5a12 #b82a47'
    'mono' = '#2f2f2f #ededed #9a9a9a #f0f0f0 #c8c8c8 #a3a3a3 #ffffff #d6d6d6 #ffd479 #ff8080 #ffffff #161616 #ffffff #d6d6d6 #ffd479 #ff8080'
    'mono light' = '#e4e4e4 #1c1c1c #6b6b6b #1c1c1c #4a4a4a #757575 #000000 #3a3a3a #8a5a00 #b3261e #000000 #161616 #ffffff #3a3a3a #8a5a00 #b3261e'
    'claude' = '#30302e #faf9f5 #b0aea5 #d97757 #faf9f5 #b0aea5 #6a9bcc #9caf7c #e3b087 #ec7f5e #e8e6dc #141413 #faf9f5 #9caf7c #e3b087 #ec7f5e'
    'claude light' = '#e8e6dc #141413 #6f6d66 #d97757 #141413 #b0aea5 #6a9bcc #59683f #96551f #b4472a #30302e #141413 #faf9f5 #59683f #96551f #b4472a'
    'neon' = '#0d0d12 #f5f5ff #8a8aa3 #c6ff00 #00f0ff #ff2bd6 #ffe600 #39ff14 #ffe600 #ff3b5c #00f0ff #08080c #ffffff #39ff14 #ffe600 #ff3b5c'
    'neon light' = '#ececf6 #14141f #66667d #b4f000 #00d9f0 #f01fc4 #ffd900 #1b7a00 #866200 #d1003a #00718c #08080c #ffffff #1b7a00 #866200 #d1003a'
    'forest' = '#18261d #e9edc9 #8fa382 #1f6f50 #a3b18a #3a5a40 #bc6c25 #a7c957 #dda15e #ef7b55 #ccd5ae #0d1a12 #fefae0 #a7c957 #dda15e #ef7b55'
    'forest light' = '#e4e8d0 #243324 #647458 #1f6f50 #a3b18a #3a5a40 #a8591a #3f6b1f #8a5312 #a83a1c #2f5d46 #0d1a12 #fefae0 #3f6b1f #8a5312 #a83a1c'
}

# ---------- Options ----------
$cfg = $null
try { $cfg = Get-Content "$PSScriptRoot\ndr-statusline.json" -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json } catch {}
$themeName = if ($cfg.theme -and $themes.ContainsKey([string]$cfg.theme)) { [string]$cfg.theme } else { 'tokyo-night' }
if ($cfg.mode -eq 'light') { $themeName += ' light' }
$t = $themes[$themeName] -split ' '
$strip, $text, $dim, $cProject, $cGit, $cModel, $cCost, $green, $yellow, $red, $cyan, $inkDark, $inkLight = $t[0..12]
$ramp = $t[13..15]
function Own($v, $default) { if ("$v" -match '^#[0-9a-fA-F]{6}$') { return "$v" } return $default }
$cProject = Own $cfg.colors.project $cProject
$cGit     = Own $cfg.colors.git $cGit
$cModel   = Own $cfg.colors.model $cModel
$cCost    = Own $cfg.colors.cost $cCost
$strip    = Own $cfg.colors.strip $strip
$text     = Own $cfg.colors.text $text
function My($k, $usual) { if ($cfg.emoji.$k) { return "$($cfg.emoji.$k)" } return "$usual" }
$shape = if (@('arrow', 'capsule', 'text') -contains $cfg.shape) { $cfg.shape } else { 'arrow' }
$meter = if (@('cells', 'bar', 'percent') -contains $cfg.meter) { $cfg.meter } else { 'cells' }
$icons = if (@('emoji', 'dot') -contains $cfg.icons) { $cfg.icons } else { 'emoji' }
$off_by_default = @('sync', 'cacheHit', 'duration', 'forecast', 'costRate')
function Show($k) {
    $v = $cfg.show.$k
    if ($v -is [bool]) { return $v }
    return ($off_by_default -notcontains $k)
}
if ($meter -eq 'bar') { $cellOn = [char]0x2501; $cellOff = [char]0x2501 }

function Emoji($cp) { return [char]::ConvertFromUtf32($cp) }
function Rgb($h) { return "$([Convert]::ToInt32($h.Substring(1,2),16));$([Convert]::ToInt32($h.Substring(3,2),16));$([Convert]::ToInt32($h.Substring(5,2),16))" }
function Light($h) {
    $v = (Rgb $h) -split ';' | ForEach-Object { $c = [int]$_ / 255; if ($c -le 0.04045) { $c / 12.92 } else { [math]::Pow(($c + 0.055) / 1.055, 2.4) } }
    return 0.2126 * $v[0] + 0.7152 * $v[1] + 0.0722 * $v[2]
}
# Text on a pill: whichever ink reads better
function Ink($fill) {
    $f = Light $fill; $d = Light $inkDark; $l = Light $inkLight
    if (($f + 0.05) / ($d + 0.05) -ge ($l + 0.05) / ($f + 0.05)) { return $inkDark }
    return $inkLight
}
function RampAt($at) {
    if ($at -lt 0.5) { $a = $ramp[0]; $b = $ramp[1]; $k = $at * 2 } else { $a = $ramp[1]; $b = $ramp[2]; $k = ($at - 0.5) * 2 }
    $a = (Rgb $a) -split ';'; $b = (Rgb $b) -split ';'
    $mix = 0..2 | ForEach-Object { [int]([int]$a[$_] + ([int]$b[$_] - [int]$a[$_]) * $k) }
    return "$e[38;2;$($mix -join ';')m"
}
# A colour as bare text: moved towards black or white until it reads
function Readable($h) {
    $isLight = $cfg.mode -eq 'light'
    $back = Light $(if ($isLight) { '#faf9f5' } else { '#262624' })
    for ($i = 0; $i -lt 12; $i++) {
        $l = Light $h
        if (([math]::Max($l, $back) + 0.05) / ([math]::Min($l, $back) + 0.05) -ge 4) { break }
        $h = '#' + ((((Rgb $h) -split ';') | ForEach-Object { $v = [int]$_; if ($isLight) { $v = $v * 0.88 } else { $v = $v + (255 - $v) * 0.12 }; '{0:x2}' -f [int]$v }) -join '')
    }
    return $h
}
function Fg($h) { return "$e[38;2;$(Rgb $h)m" }
function Bg($h) { return "$e[48;2;$(Rgb $h)m" }

function K($n) {
    $n = [double]$n
    if ($n -ge 1000000) { return ('{0:0.0}M' -f ($n / 1000000)) }
    if ($n -ge 1000)    { return ('{0:0.0}k' -f ($n / 1000)) }
    return "$n"
}

function Countdown($epoch) {
    $secs = [int64]$epoch - [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    if ($secs -le 0) { return "now" }
    $d = [math]::Floor($secs / 86400); $h = [math]::Floor(($secs % 86400) / 3600); $m = [math]::Floor(($secs % 3600) / 60)
    if ($d -gt 0) { return "${d}d${h}h" }
    if ($h -gt 0) { return "${h}h${m}m" }
    return "${m}m"
}

function LevelColor($pct) {
    if ($pct -ge 80) { return $red }
    if ($pct -ge 50) { return $yellow }
    return $green
}

# 5-cell meter and a space; no colour = low to full gradient, otherwise one colour
function Bar($pct, $color) {
    if ($meter -eq 'percent') { return "" }
    $n = 5; $filled = [math]::Min($n, [math]::Round($pct / 100 * $n)); $s = ""
    for ($i = 0; $i -lt $n; $i++) {
        if ($i -lt $filled) {
            if ($color) { $s += "$(Fg $color)$cellOn" }
            else { $s += "$(RampAt ($i / ($n - 1)))$cellOn" }
        } else { $s += "$(Fg $dim)$cellOff" }
    }
    return "$s "
}

# Joins pills in the chosen shape; each is @(fill, text), text already coloured when it is the strip's
function Pills($list) {
    $o = ""
    for ($i = 0; $i -lt $list.Count; $i++) {
        $c = $list[$i][0]; $body = $list[$i][1]
        $last = $i -eq $list.Count - 1
        if ($shape -eq 'text') { $o += "$(Fg (Readable $c))$body$off"; if (-not $last) { $o += "  " }; continue }
        if ($i -eq 0 -or $shape -eq 'capsule') { $o += "$(Fg $c)$capL" }
        $o += "$(Bg $c)$(Fg (Ink $c)) $body "
        if ($last -or $shape -eq 'capsule') { $o += "$off$(Fg $c)$capR$off"; if (-not $last) { $o += " " } }
        else { $o += "$(Fg $c)$(Bg $list[$i + 1][0])$arrow" }
    }
    return $o
}

try { $j = [Console]::In.ReadToEnd() | ConvertFrom-Json } catch { $j = $null }
if (-not $j) { Write-Output "claude"; exit 0 }

# ---------- Line 1 ----------
# Activity icon from hook-written state: running / waiting for user / done
$state = "done"
$sf = "$env:USERPROFILE\.claude\state\statusline\$($j.session_id).txt"
if ($j.session_id -and (Test-Path $sf)) {
    $st = (Get-Content $sf -Raw).Trim() -split ' '
    $state = $st[0]
    # Only a background command is left. One stopped by hand fires no hook, so look in the transcript's new lines.
    if ($state -eq "running" -and $st.Count -ge 5 -and $st[1] -eq "0" -and $st[2] -eq "1" -and $st[4] -ne "-") {
        try {
            $fs = [IO.File]::Open($j.transcript_path, 'Open', 'Read', 'ReadWrite')
            [void]$fs.Seek([math]::Min([int64]$st[3], $fs.Length), 'Begin')
            $new = (New-Object IO.StreamReader($fs)).ReadToEnd()
            $fs.Close()
            $left = @($st[4] -split ',' | Where-Object { $new -notmatch "<task-id>$([regex]::Escape($_))</task-id>((?!</task-notification>).)*?<status>" })
            if ($left.Count -eq 0) { $state = "done" }
        } catch {}
    }
}
$icon = switch ($state) {
    "running" { My 'running' (Emoji 0x1F3C3) }
    "waiting" { My 'waiting' ([char]0x23F3) }
    default   { My 'idle' (Emoji 0x1FAB9) }
}
if ($icons -eq 'dot') {
    $sc = switch ($state) { "running" { $green } "waiting" { $yellow } default { $dim } }
    $icon = "$(Fg $sc)$([char]0x25CF)$off"
}

$pills = @()   # each: @(bgHex, text)
$dir = $j.workspace.project_dir
if (-not $dir) { $dir = $j.cwd }
if ($dir) {
    if (Show 'project') { $pills += ,@($cProject, (Split-Path -Leaf $dir)) }
    $gs = if (Show 'git') { git -C "$dir" status --porcelain=v1 -b 2>$null }
    if ($gs) {
        $first = $gs | Select-Object -First 1
        $head = $first -replace '^## ', '' -replace '\.\.\..*$', '' -replace '^No commits yet on ', ''
        $flags = ""
        $files = @($gs | Select-Object -Skip 1)
        if ($files | Where-Object { $_ -notmatch '^\?\?' -and $_[0] -ne ' ' }) { $flags += "+" }
        if ($files | Where-Object { $_ -notmatch '^\?\?' -and $_[1] -ne ' ' }) { $flags += "!" }
        if ($files | Where-Object { $_ -match '^\?\?' }) { $flags += "?" }
        if (Show 'sync') {
            if ($first -match '\[.*ahead (\d+)')  { $flags += " $up$($Matches[1])" }
            if ($first -match '\[.*behind (\d+)') { $flags += " $down$($Matches[1])" }
        }
        $pills += ,@($cGit, "$branchG $head$flags")
    }
}
$model = $j.model.display_name
if (-not $model) { $model = $j.model.id }
$m = @()
if ($model -and (Show 'model')) { $m += $model }
if ($j.effort.level -and (Show 'effort')) { $m += $j.effort.level }
if ($m.Count -gt 0) { $pills += ,@($cModel, "$diam $($m -join " $dot ")") }

$line1 = "$icon " + (Pills $pills)

# ---------- Line 2 ----------
$segs = @()
$cw = $j.context_window
if ((Show 'context') -and $cw -and $null -ne $cw.used_percentage) {
    $p = [math]::Round([double]$cw.used_percentage)
    if     ($p -ge 90) { $ci = My 'full' (Emoji 0x1F6A8) }
    elseif ($p -ge 70) { $ci = My 'high' (Emoji 0x1F525) }
    elseif ($p -ge 20) { $ci = My 'mid' ([char]0x26A1) }
    else               { $ci = My 'low' (Emoji 0x1F7E2) }
    if ($icons -ne 'emoji') { $ci = "$(Fg $dim)ctx" }
    $segs += "$ci $(Bar $p $null)$(Fg $text)$p%"
}
if ($cw) {
    $tk = @(); $cu = $cw.current_usage
    if (Show 'tokens') { $tk += "$(Fg $cyan)$up$(K $cw.total_input_tokens) $down$(K $cw.total_output_tokens)" }
    if ($cu -and (Show 'cache')) { $tk += "$(Fg $dim)cr:$(Fg $text)$(K $cu.cache_read_input_tokens) $(Fg $dim)cw:$(Fg $text)$(K $cu.cache_creation_input_tokens)" }
    if ($cu -and (Show 'cacheHit')) {
        $all = [double]$cu.cache_read_input_tokens + [double]$cu.cache_creation_input_tokens + [double]$cu.input_tokens
        if ($all -gt 0) { $tk += "$(Fg $dim)hit:$(Fg $text)$([math]::Round($cu.cache_read_input_tokens / $all * 100))%" }
    }
    if ($tk.Count -gt 0) { $segs += $tk -join ' ' }
}
$c = $j.cost
if ($c -and (Show 'lines')) { $segs += "$(Fg $green)+$([int64]$c.total_lines_added) $(Fg $red)-$([int64]$c.total_lines_removed)" }
$ms = [double]$c.total_duration_ms
if ($ms -gt 0 -and (Show 'duration')) {
    $mins = [math]::Floor($ms / 60000)
    $segs += "$(Fg $dim)up $(Fg $text)" + $(if ($mins -ge 60) { "$([math]::Floor($mins / 60))h$($mins % 60)m" } else { "${mins}m" })
}
$rl = $j.rate_limits
foreach ($w in @(@("5h", $rl.five_hour, 'fiveHour'), @("7d", $rl.seven_day, 'sevenDay'))) {
    if ((Show $w[2]) -and $w[1] -and $null -ne $w[1].used_percentage) {
        $u = [math]::Round([double]$w[1].used_percentage)
        $lc = LevelColor $u
        $s = "$(Fg $text)$($w[0]) $(Bar $u $lc)$(Fg $lc)$u%"
        if ($w[0] -eq "5h" -and $w[1].resets_at -and (Show 'forecast')) {
            $gone = 18000 - ([int64]$w[1].resets_at - [DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
            if ($gone -ge 1800 -and $gone -le 18000) {
                $ends = [math]::Round([double]$w[1].used_percentage * 18000 / $gone)
                $s += "$(Fg $dim)$([char]0x2192)$(Fg (LevelColor $ends))$ends%"
            }
        }
        if ($w[1].resets_at) { $s += " $(Fg $dim)$clock$(Countdown $w[1].resets_at)" }
        $segs += $s
    }
}

if ($ms -ge 300000 -and $null -ne $c.total_cost_usd -and (Show 'costRate')) {
    $segs += "$(Fg $text)" + ('${0:0.00}' -f ([double]$c.total_cost_usd / ($ms / 3600000))) + "$(Fg $dim)/h"
}

$row = @()
if ($segs.Count -gt 0) { $row += ,@($strip, ($segs -join "  ")) }
if ($c -and $null -ne $c.total_cost_usd -and (Show 'cost')) {
    # ~ marks an estimate: rate_limits present = subscription, cost not actually billed
    $tilde = if ($rl) { "~" } else { "" }
    $row += ,@($cCost, ($tilde + ('${0:0.00}' -f [double]$c.total_cost_usd)))
}
$line2 = Pills $row

Write-Output $line1
Write-Output $line2
