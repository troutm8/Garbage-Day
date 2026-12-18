# Garbage Day

A browser-based physics sandbox. You are a raccoon. It is the night before
garbage day. Break into things, eat trash, make a mess.

**Play it:** https://troutm8.github.io/Garbage-Day/

See [PLAN.md](PLAN.md) for the design and milestones. Current state: **M2 —
knock things over**. A placeholder raccoon can tip bins, tear open trash bags,
drag things around and eat what falls out.

## Controls

| Action | Keys |
|---|---|
| Move | WASD or arrow keys |
| Sprint | Shift |
| Jump | Space |
| Grab and drag (hold) | E or left mouse |
| Chomp: eat trash, tear open bags | F or right mouse |
| Flop (go limp) / get up | Q |
| Wriggle while limp | WASD |
| Look around | Mouse (click the game first) |
| Zoom | Mouse wheel |

Sprinting into a bin topples it; walking into it only pushes it. Grabbing a
bin by the rim and backing away pulls it over. Small things are carried in the
mouth, big things are dragged. Trash inside an upright bin is out of reach
until the bin is tipped. Falling from high enough knocks the raccoon limp on
landing.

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
