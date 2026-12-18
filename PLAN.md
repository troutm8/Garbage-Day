# Garbage Day — Build Plan

A browser-based physics sandbox. You are a raccoon. It is the night before
garbage day, every bin on the street is full, and the truck arrives at dawn.
Break into things, eat trash, make a mess.

## 1. Design pillars

1. **Chaos is the reward.** Everything that looks knockable is knockable. The
   game scores mess, not tidiness or stealth.
2. **Funny physics over precise physics.** The raccoon tumbles, bins roll
   downhill, bags burst. Jank that makes people laugh stays in.
3. **Play in ten seconds.** Open a URL, press a key, be a raccoon. No install,
   no login, no tutorial wall.
4. **Small and dense.** One street packed with things to do beats a big
   empty map.

## 2. The game

### Core loop

Explore → find a container → work out how to get into it → eat what is inside
→ the mess you leave behind scores points → noise attracts trouble → escape or
cause more chaos.

### Raccoon abilities

| Ability | Input (desktop) | Notes |
|---|---|---|
| Run / sprint | WASD, Shift | Sprinting is louder |
| Jump / climb | Space | Auto-climbs fences, bins and low roofs |
| Paw (grab, pull, open) | Left mouse / E | Hold to drag objects, pull lids, work latches |
| Chomp | Right mouse / F | Eat trash, bite through bags and bungee cords |
| Flop | Q | Go limp on demand — ragdoll for squeezing through gaps or just for fun |
| Chitter | C | Does nothing useful. Scares cats |

### Things to break into

Each is a small physical puzzle, in rising difficulty:

- **Open bin** — tip it over.
- **Lidded wheelie bin** — knock it down or pull the lid.
- **Bungee-corded bin** — chomp the cord first.
- **Trash bags** — bite to burst; contents scatter.
- **Recycling crate** — cans and bottles roll everywhere (great for noise).
- **Compost heap** — dig.
- **Garden shed** — lift the latch with a paw.
- **Pet door** — push through the flap into a kitchen. (Originally "flop
  through it"; a tumbling raccoon cannot be steered through a small hole, so
  it became a hinged flap to walk through.)
- **Kitchen** — fridge, cupboards, the good bin under the sink.
- **Dumpster** — climb in via stacked boxes; the jackpot.

### Scoring

- **Mess score** — points for every object knocked over, spilled, broken or
  dragged somewhere it should not be. Chained events within a few seconds
  build a combo multiplier.
- **Belly** — fills as you eat. A full belly makes you rounder, slower and
  bouncier. Purely for comedy plus a "stuffed" bonus.
- **Rap sheet** — a checklist of absurd goals in the spirit of the genre
  ("Roll a bin down the whole street", "Eat an entire birthday cake",
  "Get stuck in a pet door", "Wear a traffic cone"). This is the long-term
  progression.

### Trouble

- **Noise meter** — crashes and clatter raise it; it decays over time.
- **Porch lights** — motion-sensor lights snap on; staying lit raises alert.
- **Homeowner** — comes out with a broom when noise peaks. Gets bowled over
  by physics like everything else. Being swept just launches you — no fail
  state, no health bar.
- **Dog** — chases; can be distracted with food.
- **The truck** — in Night Shift mode, dawn arrives after ~8 minutes and the
  garbage truck drives the street collecting whatever trash is left. Final
  score screen follows.

### Modes

- **Night Shift** — timed run ending at dawn, with a score and a rap-sheet
  update.
- **Free Roam** — no timer, same street. Unlocked from the start.

## 3. Technology

| Concern | Choice | Why |
|---|---|---|
| Rendering | Three.js | Mature, small, huge ecosystem |
| Physics | Rapier (WASM) | Fast, stable stacking, good joints for ragdoll |
| Language | TypeScript | Catches mistakes as the game grows |
| Build | Vite | Instant reload, simple static output |
| Hosting | GitHub Pages via GitHub Actions | Free, deploys from this repo on push |
| Audio | Web Audio API, CC0 samples | No library needed |
| Saves | localStorage | Rap sheet and high scores only |
| Tests | Vitest for logic, Playwright smoke test | Game boots, raccoon moves, score increments |

No backend, no accounts.

### Art direction

Chunky low-poly with flat colours and night-time lighting (moonlight, warm
porch lights, long shadows). The first milestones use primitive shapes built
in code; these are later replaced with CC0 low-poly models (Kenney,
Quaternius) or custom assets if supplied. All third-party assets are recorded
in `CREDITS.md` with their licence.

### Code layout

```
src/
  main.ts            boot, game loop
  engine/            renderer, physics world, input, audio, asset loading
  raccoon/           controller, ragdoll, abilities, camera
  world/             street layout, props, containers, lighting
  systems/           mess scoring, noise, belly, rap sheet, day/night clock
  npc/               homeowner, dog, truck
  ui/                HUD, menus, score screen
public/models/       CC0 models (see LICENSE.md there)
```

Props are data-driven: each has a definition (shape, mass, mess value, noise,
edible or not) so adding a new piece of trash is a few lines, not new code.

### Performance budget

- 60 fps on a mid-range laptop, 30 fps on a recent phone.
- At most ~400 active physics bodies; bodies at rest go to sleep, and small
  debris far from the player is frozen in place.
- Initial download under 5 MB.

## 4. Milestones

Each milestone ends with something playable at the public URL.

### M0 — Skeleton
Vite + TypeScript + Three.js + Rapier project, a lit ground plane, a falling
cube, automatic deploy to GitHub Pages.
**Done when:** the URL shows a cube landing on the ground.

### M1 — Be a raccoon
Third-person camera, run, sprint, jump, a placeholder raccoon made of shapes,
flop-to-ragdoll and recovery.
**Done when:** running and flopping around an empty yard is already fun.

### M2 — Knock things over
One backyard: fence, bins, lids, bags, bottles, cans. Paw and chomp. Bags
burst and spill.
**Done when:** you can empty a bin across the lawn.

### M3 — The loop
Eating, belly, mess score with combos, HUD, a first six rap-sheet goals,
saves.
**Done when:** a stranger can play for five minutes without explanation.

### M4 — Breaking in
Bungee cords, shed latch, pet door, one kitchen interior, the dumpster.
**Done when:** each container needs a different trick.

### M5 — Trouble
Noise meter, porch lights, homeowner with broom, dog.
**Done when:** being loud has funny consequences.

### M6 — The street and the truck
A street out front, reached through a gate in the fence, with the neighbours'
bins out at the kerb. Day/night clock, dawn, garbage truck, Night Shift mode,
score screen, title screen.
**Done when:** a full run has a beginning, middle and end.

Built as one street of kerbside bins rather than four or five explorable
yards plus an alley; the neighbours' houses are scenery. More yards can come
later if the street feels thin.

### M7 — Polish
Real models, sound effects and music, touch controls for phones, settings
(volume, sensitivity, graphics quality), 20+ rap-sheet goals, performance
pass.
**Done when:** it is ready to share publicly.

Done: synthesised sound effects and music, touch controls, settings, 24
rap-sheet goals, a compact rap-sheet panel, loading state, graphics quality
levels. Real models were added afterwards from Kenney's CC0 packs: trash,
the garbage truck, neighbouring houses, trees, street lamps, barriers, cones,
kitchen units, chairs, the dog and the homeowner (both animated). The
raccoon, bins, bags, the raccoon's own house, fridge, shed, dumpster, fence
and kennel are still built in code, because no matching CC0 model was found.
The raccoon was rebuilt from bevelled blocks so it matches the blocky models.

### Later, maybe
Wearable hats, a second level (campground, restaurant alley), photo mode,
shareable score cards, multiplayer raccoon gangs.

## 5. Risks

| Risk | Mitigation |
|---|---|
| Raccoon movement feels bad | It gets a whole milestone (M1) before any content is built |
| Too many physics bodies slow the game | Sleeping bodies, debris freezing, hard cap from the start |
| Ragdoll is unstable | Start with a simple "go limp" capsule tumble; add jointed ragdoll only if it behaves |
| Scope creep | Every milestone ships playable; "Later, maybe" stays there until M7 is done |
| Phone controls are awkward | Desktop first; touch controls designed in M7 against a working game |
| Asset licensing | CC0 only unless you supply assets; everything logged in `CREDITS.md` |

## 6. Decisions needed before M0

1. **Art** — start with code-built shapes and swap in free CC0 models later
   (recommended), or do you have or want custom art?
2. **Phones** — desktop first with touch added in M7 (recommended), or touch
   from day one?
3. **Tone of trouble** — no fail state, trouble is just more chaos
   (recommended), or should getting caught end the run?
4. **Hosting** — GitHub Pages from this repo (recommended; the repo or its
   Pages site must be public), or somewhere else?
