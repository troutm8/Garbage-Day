# Garbage Day

A browser-based physics sandbox. You are a raccoon. It is the night before
garbage day. Break into things, eat trash, make a mess.

**Play it:** https://troutm8.github.io/Garbage-Day/

See [PLAN.md](PLAN.md) for the design and milestones. Current state: **M4 —
breaking in**. Every container needs a different trick: tip the open bin,
pull the lid off another, bite through a bungee cord, lift the shed latch,
squeeze through the pet door into the kitchen, pull the fridge open, and climb
the boxes into the dumpster.

## Controls

| Action | Keys |
|---|---|
| Move | WASD or arrow keys |
| Sprint | Shift |
| Jump | Space |
| Grab and drag (hold); lift latches | E or left mouse |
| Chomp: eat trash, tear open bags, bite cords | F or right mouse |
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
- **Break-ins** — one-off points for snapping the bungee cord, unlatching the
  shed, opening the fridge, and getting into the shed, kitchen and dumpster.
- **Rap sheet** — eight goals, each worth a bonus. Completed goals and your best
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
