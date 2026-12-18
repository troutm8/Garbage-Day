# Garbage Day

A browser-based physics sandbox. You are a raccoon. It is the night before
garbage day. Break into things, eat trash, make a mess.

**Play it:** https://troutm8.github.io/Garbage-Day/

See [PLAN.md](PLAN.md) for the design and milestones. Current state: **M3 —
the loop**. Tip bins, tear open trash bags and eat what falls out to build a
mess score, chain combos, fill your belly and tick off the rap sheet.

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

## Scoring

- **Mess** — points for every bin toppled, bag torn open, and thing scattered
  or shoved from where it belongs, plus every piece of trash eaten.
- **Combo** — mess events within 3.5 seconds of each other chain; every four
  in a chain raise the multiplier, up to ×5.
- **Belly** — fills as you eat and slowly digests. A full belly is worth a
  bonus and makes the raccoon rounder, slower and bouncier.
- **Rap sheet** — six goals, each worth a bonus. Completed goals and your best
  score are saved in the browser; "Reset progress" on the pause screen wipes
  them.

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
