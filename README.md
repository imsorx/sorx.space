# Sourabh Patel (`sorx.space` v3)

Personal showcase and interactive WebGL shader portfolio built with **SolidJS**, **Vite**, **TypeScript**, and **Bun**.

## Development

```bash
# Install dependencies
bun install

# Sync projects from GitHub Repos API
bun run sync

# Start local dev server
bun run dev

# Sync + production build
bun run build
```

## Structure

- `src/App.tsx` — Split-screen manifesto layout + interactive dossier
- `src/components/OdinforceScene.tsx` — Frameless retro comic pixel-art Mjölnir & Odinforce scene with full-pane rising embers
- `src/components/DossierSection.tsx` — Expandable borderless section list
- `scripts/sync-github.ts` — Build-time sync of recent public repos into `src/data/projects.json` (timeline and resources/setup are maintained locally in `src/data/`)
