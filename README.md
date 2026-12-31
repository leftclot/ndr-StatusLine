# ndr-StatusLine

A customizable status line for Claude Code, in two versions with the same layout.

## Is it still running?

Claude's reply can end while a background task is still going, and nothing on screen makes that obvious. The icon at the start of the bar answers it at a glance:

![The three icons](screenshots/icons.png)

| Icon | Means |
|---|---|
| 🏃 Running | Claude, an agent **or a background command** is still working, even if the reply has ended |
| ⏳ Waiting for you | A question or a permission needs your answer |
| 🪹 Finished | Nothing is left running |

A dev server left on in the background counts as running until it stops.

## What it shows

**Claude desktop app**

![Desktop version](screenshots/desktop.png)

**VS Code terminal**

![VS Code version](screenshots/vscode.png)

*Rendered with sample data.*

- **Line 1:** the icon, project, git branch, model and effort. Git flags: `+` staged, `!` modified, `?` untracked.
- **Line 2:** context used, tokens in/out, cache read/write (`cr`/`cw`), lines changed, 5-hour and 7-day usage with time to reset, session cost (`~` = estimate on a subscription).

## Customize

Pick a look from the pictures and use its keyword.

**Desktop app:** type the keywords after the command, or click **⚙** beside the bar to choose from a panel.

```
/ndr-statusline neon light capsule
/ndr-statusline project=#ff8800 running=🚀
/ndr-statusline +forecast -cost
/ndr-statusline reset
```

**VS Code:** put the same keywords in `ndr-statusline.json`, beside the script:

```json
{ "theme": "neon", "mode": "light", "shape": "capsule",
  "colors": { "project": "#ff8800" }, "emoji": { "running": "🚀" },
  "show": { "forecast": true, "cost": false } }
```

### Themes

Each has a `dark` and a `light` version.

![Themes](screenshots/themes.png)

### Looks

![Looks](screenshots/looks.png)

| Option | Keywords (first is the default) |
|---|---|
| `theme` | `tokyo-night` `mono` `claude` `neon` `forest` |
| `mode` | `dark` `light` |
| `shape` | `arrow` `capsule` `text` |
| `meter` | `cells` `bar` `percent` |
| `icons` | `emoji` `dot` |
| `font` (desktop) | `system` `jetbrains` `space` |
| `size` (desktop) | `medium` `small` `large` |

### Your own colours and emojis

![Your own colours and emojis](screenshots/custom.png)

- **Colours** take a hex code: `project` `git` `model` `cost` `strip` (bar background) `text`. Find a set on [Coolors](https://coolors.co) or [Color Hunt](https://colorhunt.co).
- **Emojis:** `running` `waiting` `idle`, and for context used `low` `mid` (20%) `high` (70%) `full` (90%).
- Leave one empty (`project=`) to go back to the usual.

### What to show

Turn any item on with `+` or off with `-` (`true` / `false` in VS Code).

- **On by default:** `project` `git` `model` `effort` `context` `tokens` `cache` `lines` `fiveHour` `sevenDay` `cost`
- **Extras:** `sync` (git ahead/behind), `cacheHit`, `duration`, `costRate` (cost per hour), `forecast` (where 5-hour usage lands at this pace); desktop only: `turns`, `cacheTimer`

## Install: desktop app

Click **+** next to the prompt box, then **Plugins** > **Add marketplace**, enter `leftclot/ndr-StatusLine`, then **Add plugin**.

Or from a shell:

```
claude plugin install ndr-statusline --marketplace leftclot/ndr-StatusLine
```

Or at the prompt of a terminal session:

```
/plugin install ndr-statusline --marketplace leftclot/ndr-StatusLine
```

Start a new session to see it. It draws only in the desktop app, so it can sit alongside the VS Code version. Lines changed count Claude's file edits since the mod loaded.

## Install: VS Code (Windows)

1. Copy the two `.ps1` files and `ndr-statusline.json` from [`vscode/`](vscode) to `C:\Users\YOU\.claude\`.
2. Merge [`vscode/settings.example.json`](vscode/settings.example.json) into `.claude\settings.json` there, replacing `YOU` with your Windows user name.
3. Start a new `claude` session in the VS Code terminal.

Updating from an earlier version? Replace both scripts, then add the `StopFailure` hook and `"refreshInterval": 5` from the example settings, so the icon also updates while Claude is idle.

Other terminals need a [Nerd Font](https://www.nerdfonts.com) for the rounded ends and arrows.

## Credits

The default palette is based on [Tokyo Night](https://github.com/folke/tokyonight.nvim). JetBrains Mono and Space Mono are from [Google Fonts](https://github.com/google/fonts) under the [SIL Open Font License](desktop/fonts). Ideas for the extras came from [ccstatusline](https://github.com/sirmalloc/ccstatusline) and [claude-powerline](https://github.com/Owloops/claude-powerline). Not affiliated with Anthropic.
