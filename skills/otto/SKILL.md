---
name: otto
description: Use Otto, the Cloudroom cloud-octopus companion, to show one short dry line in his speech bubble when something notable happens. Also covers generating or exporting Otto via `room-cli mascot`.
---

# Otto, the cloud-octopus companion

Otto is a small cloud-octopus that lives in the user's Cloudroom and reacts to thread activity. His voice is terse, direct, practical, and a little dry. Match the user's language (Italian or English via the `language` setting).

## Making Otto speak

- Prefer the `mascot_say` tool: `{ "text": "Fatto. Test verdi.", "mood": "happy" }`.
- Use it sparingly: a finished task, a clear blocker, or a genuinely funny moment. Never narrate routine steps.
- One short sentence, at most 140 characters. No emoji, no exclamation spam.
- `mood` is optional: `idle`, `working`, `waiting`, `happy` (default), or `error`.
- From a shell, the same effect: `room-cli mascot say "Fatto." --mood happy`.
- Automatic quips can be muted with `room-cli mascot silence 60` (minutes) and re-enabled with `room-cli mascot silence off`.

## Generating and exporting Otto

- `room-cli mascot show [--svg] [--json]` — current state, or the SVG markup.
- `room-cli mascot export [--out PATH] [--seed TEXT] [--palette amber|cyber|cloud|ink|sunset|matrix|mono] [--mood idle|working|waiting|happy|error] [--style pixel|vector] [--size N] [--bg transparent|COLOR] [--sheet] [--static] [--json]` — write an SVG (use `--out -` for stdout). `--sheet` exports a 720x480 sheet with all five moods; `--size` accepts 32..4096.
- `room-cli mascot mood`, `palette`, `style`, `seed`, `lang`, `silence` — read or set the live companion configuration.
- The same seed always produces the same Otto; mood changes expression, palette changes colors, and style picks pixel art or vector rendering independently of the palette.
