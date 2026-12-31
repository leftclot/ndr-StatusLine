# Claude Code status line: Tokyo Night powerline style (needs a Nerd Font).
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

# Tokyo Night palette
$dark = "#1a1b26"; $strip = "#292e42"; $text = "#c0caf5"; $dim = "#565f89"
$blue = "#7aa2f7"; $yellow = "#e0af68"; $purple = "#bb9af7"
$green = "#9ece6a"; $red = "#f7768e"; $cyan = "#7dcfff"

function Emoji($cp) { return [char]::ConvertFromUtf32($cp) }
function Rgb($h) { return "$([Convert]::ToInt32($h.Substring(1,2),16));$([Convert]::ToInt32($h.Substring(3,2),16));$([Convert]::ToInt32($h.Substring(5,2),16))" }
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

# 5-cell bar; gradient = per-cell green->yellow->red, otherwise one colour
function Bar($pct, $color) {
    $n = 5; $filled = [math]::Min($n, [math]::Round($pct / 100 * $n)); $s = ""
    for ($i = 0; $i -lt $n; $i++) {
        if ($i -lt $filled) {
            if ($color) { $s += "$(Fg $color)$cellOn" }
            else {
                $t = $i / ($n - 1)
                if ($t -lt 0.5) { $r = [int](255 * $t * 2); $g = 200 } else { $r = 255; $g = [int](200 * (1 - ($t - 0.5) * 2)) }
                $s += "$e[38;2;${r};${g};0m$cellOn"
            }
        } else { $s += "$(Fg $dim)$cellOff" }
    }
    return $s
}

try { $j = [Console]::In.ReadToEnd() | ConvertFrom-Json } catch { $j = $null }
if (-not $j) { Write-Output "claude"; exit 0 }

# ---------- Line 1 ----------
# Activity icon from hook-written state: running / waiting for user / done
$state = "done"
$sf = "$env:USERPROFILE\.claude\state\statusline\$($j.session_id).txt"
if ($j.session_id -and (Test-Path $sf)) { $state = ((Get-Content $sf -Raw).Trim() -split ' ')[0] }
switch ($state) {
    "running" { $icon = Emoji 0x1F3C3 }
    "waiting" { $icon = [char]0x23F3 }
    default   { $icon = Emoji 0x1FAB9 }
}

$pills = @()   # each: @(bgHex, text)
$dir = $j.workspace.project_dir
if (-not $dir) { $dir = $j.cwd }
if ($dir) {
    $pills += ,@($blue, (Split-Path -Leaf $dir))
    $gs = git -C "$dir" status --porcelain=v1 -b 2>$null
    if ($gs) {
        $head = ($gs | Select-Object -First 1) -replace '^## ', '' -replace '\.\.\..*$', '' -replace '^No commits yet on ', ''
        $flags = ""
        $files = @($gs | Select-Object -Skip 1)
        if ($files | Where-Object { $_ -notmatch '^\?\?' -and $_[0] -ne ' ' }) { $flags += "+" }
        if ($files | Where-Object { $_ -notmatch '^\?\?' -and $_[1] -ne ' ' }) { $flags += "!" }
        if ($files | Where-Object { $_ -match '^\?\?' }) { $flags += "?" }
        $pills += ,@($yellow, "$branchG $head$flags")
    }
}
$model = $j.model.display_name
if (-not $model) { $model = $j.model.id }
if ($model) {
    $m = "$diam $model"
    if ($j.effort.level) { $m += " $dot $($j.effort.level)" }
    $pills += ,@($purple, $m)
}

$line1 = "$icon "
if ($pills.Count -gt 0) {
    $line1 += "$(Fg $pills[0][0])$capL"
    for ($i = 0; $i -lt $pills.Count; $i++) {
        $c = $pills[$i][0]
        $line1 += "$(Bg $c)$(Fg $dark) $($pills[$i][1]) "
        if ($i -lt $pills.Count - 1) { $line1 += "$(Fg $c)$(Bg $pills[$i + 1][0])$arrow" }
        else { $line1 += "$off$(Fg $c)$capR$off" }
    }
}

# ---------- Line 2 ----------
$segs = @()
$cw = $j.context_window
if ($cw -and $null -ne $cw.used_percentage) {
    $p = [math]::Round([double]$cw.used_percentage)
    if     ($p -ge 90) { $ci = Emoji 0x1F6A8 }
    elseif ($p -ge 70) { $ci = Emoji 0x1F525 }
    elseif ($p -ge 20) { $ci = [char]0x26A1 }
    else               { $ci = Emoji 0x1F7E2 }
    $segs += "$ci $(Bar $p $null) $(Fg $text)$p%"
}
if ($cw) {
    $t = "$(Fg $cyan)$up$(K $cw.total_input_tokens) $down$(K $cw.total_output_tokens)"
    $cu = $cw.current_usage
    if ($cu) { $t += " $(Fg $dim)cr:$(Fg $text)$(K $cu.cache_read_input_tokens) $(Fg $dim)cw:$(Fg $text)$(K $cu.cache_creation_input_tokens)" }
    $segs += $t
}
$c = $j.cost
if ($c) { $segs += "$(Fg $green)+$([int64]$c.total_lines_added) $(Fg $red)-$([int64]$c.total_lines_removed)" }
$rl = $j.rate_limits
foreach ($w in @(@("5h", $rl.five_hour), @("7d", $rl.seven_day))) {
    if ($w[1] -and $null -ne $w[1].used_percentage) {
        $u = [math]::Round([double]$w[1].used_percentage)
        $lc = LevelColor $u
        $s = "$(Fg $text)$($w[0]) $(Bar $u $lc) $(Fg $lc)$u%"
        if ($w[1].resets_at) { $s += " $(Fg $dim)$clock$(Countdown $w[1].resets_at)" }
        $segs += $s
    }
}

$line2 = "$(Fg $strip)$capL$(Bg $strip) " + ($segs -join "  ") + " "
if ($c -and $null -ne $c.total_cost_usd) {
    # ~ marks an estimate: rate_limits present = subscription, cost not actually billed
    $tilde = if ($rl) { "~" } else { "" }
    $line2 += "$(Fg $strip)$(Bg $red)$arrow$(Fg $dark) $tilde" + ('${0:0.00}' -f [double]$c.total_cost_usd) + " $off$(Fg $red)$capR$off"
} else {
    $line2 += "$off$(Fg $strip)$capR$off"
}

Write-Output $line1
Write-Output $line2
