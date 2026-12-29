# Cloudroom Plugins — Agent Rules

- Source of truth: this repository (`pleromator/cloudroom-plugins`, branch `main`).
- After every completed change to any plugin, theme, shell style, background, or UI kit:
  1. Run the relevant typecheck and tests.
  2. Deploy/build/reload the plugin on the user's PC when the change affects runtime UI.
  3. Commit the change on `main` with a clear message.
  4. Push immediately to `origin main` so GitHub is always up to date.
- Also run `./publish-public.sh` so the public per-plugin repos (`pleromator/room-plugin-*`) used by setup sync stay current.
- Never commit `node_modules/`, `dist/`, `.env*`, `.cloudroom/`, logs, or archives.
- Keep `/code/ui-kit/hacker-ui.tsx` synced into each plugin's `shared/ui.tsx` with `/code/ui-kit/sync.sh`.
