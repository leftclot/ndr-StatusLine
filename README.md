# ndr-StatusLine

A Tokyo Night status line for Claude Code, in two versions with the same layout.

**Claude desktop app**

![Desktop version](screenshots/desktop.png)

**VS Code terminal**

![VS Code version](screenshots/vscode.png)

*Rendered with sample data.*

- **Line 1:** activity (🏃 running, ⏳ waiting for you, 🪹 idle), project, git branch, model and effort. Git flags: `+` staged, `!` modified, `?` untracked.
- **Line 2:** context used, tokens in/out, cache read/write (`cr`/`cw`), lines changed, 5-hour and 7-day usage with time to reset, session cost (`~` = estimate on a subscription).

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

1. Copy the two `.ps1` files from [`vscode/`](vscode) to `C:\Users\YOU\.claude\`.
2. Merge [`vscode/settings.example.json`](vscode/settings.example.json) into `.claude\settings.json` there, replacing `YOU` with your Windows user name.
3. Start a new `claude` session in the VS Code terminal.

Other terminals need a [Nerd Font](https://www.nerdfonts.com) for the rounded ends and arrows.
