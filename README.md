# Garbage Day

A browser-based physics sandbox. You are a raccoon. It is the night before
garbage day. Break into things, eat trash, make a mess.

**Play it:** https://troutm8.github.io/Garbage-Day/

See [PLAN.md](PLAN.md) for the design and milestones. Current state: **M1 —
be a raccoon**. A placeholder raccoon can run, jump and flop around a test
yard.

## Controls

| Action | Keys |
|---|---|
| Move | WASD or arrow keys |
| Sprint | Shift |
| Jump | Space |
| Flop (go limp) / get up | Q |
| Wriggle while limp | WASD |
| Look around | Mouse (click the game first) |
| Zoom | Mouse wheel |

Falling from high enough knocks the raccoon limp on landing.

## Develop

```
npm install
npm run dev      # local dev server with hot reload
npm run build    # type-check and build to dist/
npm run preview  # serve the production build
```

## Deploy

Pushing to `main` builds the game and deploys it to GitHub Pages
(`.github/workflows/deploy.yml`). One-time setup: in the repository's
Settings → Pages, set **Source** to **GitHub Actions**.
