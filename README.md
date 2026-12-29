# room-plugin-mascot — Otto

Otto is a cloud-octopus companion for Cloudroom: a draggable floating React overlay that reacts to live thread state, a studio page to generate and export SVG/PNG portraits and sprite sheets, and a CLI plus agent tool so Otto can speak. The default palette, **Ambra Pixel**, renders Otto as crisp 48x48 pixel art in amber and orange phosphor colors on near-black, with stepped animations. The art style is independent of the palette: any palette can be rendered in **pixel** or **vector** style, and **Cyber Neon** adds vector neon effects.

## Features

- **Live companion overlay**: eight arms follow up to eight live threads (waiting raises an arm, working moves, errors droop), and each active thread keeps its arm while it runs. Click Otto to open a card with clickable waiting/error/working threads and a 1-hour silence toggle. Speech bubbles from `mascot_say` are clickable and jump to their thread.
- **Contextual reactions**: server-side bubbles react to `thread.failed`, `interaction.pending`, `thread.idle` and low Cloud Credits (checked every 5 minutes, at most one warning per 12 hours). Automatic quips respect the silence mode (DND) and an 8-second cooldown.
- **Less invasive**: compact 48px mode, fade when idle, drag with corner snap, a "Blocca posizione" toggle, and a "Reimposta posizione" button in the studio. Mobile visibility is controlled by the `showOnMobile` setting (default off).
- **Studio**: palette, art style, mood, seed, language, behavior toggles, real-size 86px/48px previews, transparent background toggle, export at 256/512/1024/2048px as SVG/PNG, plus a five-mood sprite sheet in SVG/PNG.
- **Languages**: Italian (default) and English for quips, overlay/studio UI, event bubbles, and CLI output.
- **CLI and agent tool**: `room-cli mascot` commands and `mascot_say` for agents.

## Files

- `server.ts` — settings, RPC, realtime bubbles, contextual reactions, credit watcher, `room-cli mascot`, and the `mascot_say` agent tool.
- `app.tsx` — floating companion (`experimental_appOverlay`) and the **Otto** sidebar studio (`navPanel`).
- `shared/otto.ts` — deterministic seed-varied SVG generator, palettes, styles, moods, and sprite-sheet generator.
- `shared/otto-pixel.ts` — the 48x48 pixel-art renderer.
- `shared/reactions.ts` — thread-to-mood and eight-arm state mapping.
- `shared/viewport.ts` — mobile viewport detection.
- `shared/credits.ts` — remaining Cloud Credits and low-credit threshold helpers.
- `shared/i18n.ts` — Italian and English UI/CLI strings.
- `shared/quips.ts` — Otto's Italian and English one-liners.
- `skills/otto/SKILL.md` — agent skill for using Otto's voice and CLI.
- `test/otto.test.ts`, `test/features.test.ts` — generator, quip, reaction, viewport, credit, and i18n tests.

## Develop

```sh
npm install
npm run typecheck
npm test
room-cli plugin build .
room-cli plugin install . --yes
```

## CLI

```sh
room-cli mascot show
room-cli mascot show --svg
room-cli mascot export --out otto.svg --seed otto --palette amber --mood happy
room-cli mascot export --out otto.svg --style vector --palette cyber --size 1024 --bg transparent
room-cli mascot export --sheet --out otto-sheet.svg --bg "#0a0b05"
room-cli mascot say "Fatto." --mood happy
room-cli mascot mood working
room-cli mascot palette sunset
room-cli mascot style vector
room-cli mascot seed polpo-42
room-cli mascot lang en
room-cli mascot lock on
room-cli mascot lock off
room-cli mascot silence 60
room-cli mascot silence off
```

## Notes

Otto's expression follows `experimental_useSidebarThreads`: waiting when a thread needs input, error when a thread failed, working while agents run, happy when a thread finished unread, idle otherwise. Each arm maps to a live thread's state. The studio and overlay update in realtime through `mascot:changed`, `mascot:bubble`, and `mascot:silence` signals. The overlay is draggable (unless `lockPosition` is on) and remembers its position per plugin id in `localStorage`; the studio's reset button clears it. Silent mode is stored in the plugin key-value store (`silentUntil`). Cloudroom's built-in `Restored`/`Archived` thread toasts are hidden while the overlay is active so they don't cover Otto.
