# Sourabh Patel (`sorx.space` v3)

Personal portfolio built with **SolidJS**, **Vite**, **TypeScript**, and **Bun**, featuring a WebGL ambient backdrop and a Canvas 2D pixel-art Mjölnir scene.

## Development

```bash
# Install dependencies
bun install

# Optional: sync projects from GitHub Repos API into src/data/projects.json
bun run sync

# Optional: sync latest 3 tracks from a public Spotify playlist (unofficial embed parser + iTunes previews)
bun run sync:music -- --playlist "https://open.spotify.com/playlist/<id>"

# Optional: add a single track (keeps latest 3) into src/data/music.json via iTunes API
bun run sync:music "Artist Song" --spotify "<url>"

# Start local dev server
bun run dev

# Typecheck
bun run typecheck

# Production build (uses local src/data/projects.json)
bun run build
```

## Structure

- `src/App.tsx`: Split-screen layout, navigation, and email copy action
- `src/components/AmbientBg.tsx`: Subtle WebGL ambient glow, dot-matrix, and film-grain background
- `src/components/OdinforceScene.tsx`: Frameless retro comic pixel-art Mjölnir & Odinforce Canvas 2D scene with full-pane rising embers
- `src/components/DossierSection.tsx`: Expandable borderless project list
- `src/components/TimelineSection.tsx`: Git-graph style career timeline ending at `origin`
- `src/components/SetupSection.tsx`: Local hardware, editor, and terminal setup view (`#setup`)
- `src/components/MusicSection.tsx`: Native 30-second audio preview mini player (`04 / On Repeat`)
- `scripts/sync-github.ts`: Opt-in sync of recent public repos into `src/data/projects.json` (timeline and setup are maintained locally in `src/data/`)

## Design Decisions

- **Dark-only theme (`#07080d` obsidian + gold/amber):** Built around the Odinforce/Mjölnir pixel-art scene; no light mode toggle shipped.
- **`Geist Mono` & uppercase tracked section tags:** Fits the git-graph timeline and code-editor portfolio motif.
- **Dot-matrix & ambient glow backdrop (`AmbientBg.tsx`):** Grounds the pixel-art hammer scene across the full viewport without visible borders.
- **`↗` on external links:** Marks links that open in a new tab next to internal tab switches (`Overview` / `Setup`).
