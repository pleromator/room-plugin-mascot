Otto is a cloud-octopus companion that lives inside Cloudroom and reacts to what your threads are doing.

## What you get

- **A floating companion** in the corner of the app. Drag him anywhere; on release he snaps to the nearest corner if close, remembers his position, can be locked in place, and can be reset from the studio. His expression follows your live threads: working while agents run, waiting when you have a question to answer, happy when a thread finishes green, grumpy when something fails. Each of his eight arms maps to a live thread: waiting raises a hand, working moves, errors droop, and an active thread keeps its arm while it runs. Click him for a card listing waiting, error, and working threads — click a thread to jump straight to it — plus a **Silenzia 1h** (DND) toggle. Speech bubbles from agents are clickable and open their thread.
- **Compact and mobile-aware**. Enable **Modalità compatta** to shrink Otto to 48px and let him fade while idle. On phones, Otto is hidden by default and can be shown again with **Mostra sul telefono**.
- **Two art styles, any palette.** Pick **Pixel art** or **Vettoriale** independently of the palette. Ambra Pixel defaults to crisp 48x48 pixel art; Cyber Neon adds glow, scanlines, antenna, and holo ring. Every palette works in both styles.
- **Contextual reactions with DND.** Otto comments on real events (`thread.failed`, `interaction.pending`, `thread.idle`) and warns once when Cloud Credits run low (checked every 5 minutes, at most once per 12 hours). Automatic quips respect the silence timer and an 8-second cooldown.
- **An Otto studio** page in the sidebar. Pick palette, style, mood (auto or manual), type a seed, switch between Italian and English, toggle behavior, pause automatic quips for an hour, and see real-size 86px/48px previews. Export SVG/PNG at 256, 512, 1024, or 2048px with an optional transparent background, or download a five-mood sprite sheet as SVG/PNG.
- **A voice** for your agents. The bundled `mascot_say` tool lets any agent make Otto say one short, dry line in his speech bubble at notable moments. Otto speaks Italian or English and keeps it brief.
- **A CLI**: `room-cli mascot show`, `export`, `say`, `mood`, `palette`, `style`, `seed`, `lang`, `lock`, `silence`.

## How it works

Everything runs locally inside the plugin: configuration lives in Cloudroom plugin settings, the current bubble and silence timer in the plugin's key-value store, and the mascot is a deterministic SVG generated from its seed, palette, style, mood, and arm states. No external accounts, API keys, or network services are needed. Exports happen in your browser; nothing leaves your machine.

## For agents

Use `mascot_say` sparingly for a finished task, a blocker, or a small joke: one short line in the user's language. Use `room-cli mascot export --out file.svg` to save a portrait of Otto, or `--sheet` for all five moods.
