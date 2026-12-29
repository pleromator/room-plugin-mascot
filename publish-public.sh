#!/usr/bin/env bash
# Mirror the plugins in this monorepo to their public install repos.
set -euo pipefail
cd "$(dirname "$0")"
for p in arsenal blackbox cockpit recon scope; do
  branch="publish-$p-$$"
  git subtree split --prefix="$p" -b "$branch" >/dev/null
  git push -f "https://github.com/pleromator/room-plugin-$p.git" "$branch:main"
  git branch -D "$branch" >/dev/null
done
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git archive HEAD | tar -x -C "$tmp"
rm -rf "$tmp/arsenal" "$tmp/blackbox" "$tmp/cockpit" "$tmp/recon" "$tmp/scope" "$tmp/ui-kit" "$tmp/.github"
git -C "$tmp" init -q -b main
git -C "$tmp" add -A
git -C "$tmp" -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -q -m "Sync plugins from cloudroom-plugins $(git rev-parse --short HEAD)"
git -C "$tmp" push -f https://github.com/pleromator/room-plugin-mascot.git main:main
