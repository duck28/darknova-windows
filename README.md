# Darknova for Git™ — Windows

**Darknova** is a free, open-source (MIT) desktop Git client built with **Tauri v2 (Rust)** and **React + TypeScript**, with a multi-colored commit graph, visual merge and rebase tools, and every feature included—no paywalls, no account, no telemetry.

## Features

- **Multi-Lane Commit Graph**: Virtualized multi-lane SVG commit graph with 8 muted lane colors, square nodes and straight edges, a `// WIP` top virtual node, stash nodes, GPG/SSH signature badges, inline Local/Remote/Synced/Tag/Stash pills, and drag-and-drop branch operations.
- **Staging & Diffs**: Unified & Split side-by-side diffs, file/hunk/line-level staging, unstaging & discarding, plus **File Blame** and **File History**.
- **Visual 3-Way Merge Conflict Editor**: Side-by-side Current (Ours) vs Incoming (Theirs) conflict blocks with selection checkboxes and a live editable Output pane.
- **Visual Interactive Rebase**: Drag-and-drop commit reordering with `Pick`, `Reword`, `Edit`, `Squash`, `Fixup`, and `Drop` actions plus inline message editing.
- **Built-in Terminal Drawer**: Dockable multi-tab terminal (`@xterm/xterm` + Rust `portable-pty`) opening directly in the active repository.
- **Launchpad & Workspaces**: Group repositories into Workspaces (bulk Fetch All / Pull All) and manage Pull Requests, Issues, and WIP across GitHub, GitLab, and Gitea/Forgejo.
- **GitFlow, Worktrees, Submodules & Git LFS**: Full visual support in the left sidebar.
- **Patch Sharing & Application**: Export `.patch` files, share via GitHub Gist, or apply local/URL patches with 3-way fallback.
- **Multi-Profile Support**: Switch Git `user.name`, `user.email`, SSH keys, GPG signing, and themes per profile.
- **AI Commit Message Generation**: Bring your own API key (OpenAI, Anthropic, Google Gemini) or run 100% locally via **Ollama**.
- **Themes & Command Palette**: System, Dark, and Light themes in a monochrome, square-cornered design; `Ctrl+P` / `Ctrl+K` fuzzy command palette; Undo/Redo history stack.

## Development & Build

### Prerequisites
- Node.js 20+ & npm
- Rust (`rustup` / `cargo`)
- System `git` CLI installed on `PATH`

### Run in Development
```bash
npm install
npm run tauri dev
```

### Build Desktop Binary
```bash
npm run tauri build
```

### Run Tests
```bash
npm run test
npm run build
cd src-tauri && cargo test
```

## License
MIT — see [LICENSE](LICENSE).

---

Git and the Git logo are trademarks of Software Freedom Conservancy, Inc. Darknova is an independent project and is not affiliated with or endorsed by the Git project.
