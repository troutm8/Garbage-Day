# Garbage Day

A browser-based physics sandbox. You are a raccoon. It is the night before
garbage day. Break into things, eat trash, make a mess.

**Play it:** https://troutm8.github.io/Garbage-Day/

See [PLAN.md](PLAN.md) for the design and milestones. Current state: **M7 —
polish**: sound and music, settings, touch controls for phones and tablets,
and a 24-goal rap sheet. A gate in the fence leads out to the street, where
the neighbours have put their bins out for collection. Pick a mode on the
title screen:

- **Night Shift** — eight minutes from 10 PM to sunrise. The sky lightens,
  the garbage truck drives the street taking whatever is still standing at the
  kerb, and at 6 AM you get a score, a rank and the night's tally.
- **Free Roam** — the same yard and street with no clock and no truck.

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
| Show the whole rap sheet | Tab, or click it |
| Pause | Esc (P if the mouse was not captured) |

On a phone or tablet the game shows a thumbstick on the left (push it all the
way to sprint), Jump, Grab, Chomp and Flop buttons on the right, and dragging
anywhere else looks around. It plays best held sideways.

Volume, music volume, look speed and graphics quality are on the title and
pause screen and are remembered. All the sound is synthesised in the browser,
so there are no audio files to download.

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
- **Trouble** — the noise bar rises with every crash and drains when you keep
  quiet. The dog chases and nips but stops for any food left on the lawn. The
  homeowner follows you indoors and out, and goes back to bed once things
  calm down. Sprint into them to bowl them over.
- **The truck** — it does not brake for raccoons. Getting hit scores, and so
  does hitching a ride on the back.
- **Rap sheet** — twenty-four goals, each worth a bonus. Completed goals and your best
  scores are saved in the browser; "Reset progress" on the pause screen wipes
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

## Credits

3D models for the trash, truck, neighbouring houses, trees, street
furniture, kitchen units, dog and homeowner are from [Kenney](https://kenney.nl)'s
CC0 packs — see `public/models/LICENSE.md`. Everything else, including the
raccoon and all the sound, is made in code.

## Christmas

The Santa hat lives in `src/raccoon/model.ts`; every other decoration is in
`src/world/christmas.ts`. To take the decorations down after the holidays,
remove the `buildChristmas` call in `src/main.ts`.
