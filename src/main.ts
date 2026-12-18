import { loadModels } from './engine/assets';
import { Input } from './engine/input';
import { BodySync, FIXED_STEP, createWorld } from './engine/physics';
import { createStage } from './engine/stage';
import { FollowCamera } from './raccoon/camera';
import { Raccoon, type RaccoonState } from './raccoon/controller';
import { Interaction } from './raccoon/interact';
import { Trouble } from './npc/trouble';
import { GameAudio } from './systems/audio';
import { Belly } from './systems/belly';
import { NIGHT_LENGTH, NightClock, TRUCK_LEAD } from './systems/clock';
import { Noise } from './systems/noise';
import { MessTracker } from './systems/mess';
import { GOALS, RapSheet } from './systems/rapsheet';
import { clearSave, loadSave, writeSave } from './systems/save';
import { Score, type ScoreKind } from './systems/score';
import { type Quality, loadSettings, saveSettings } from './systems/settings';
import { Hud } from './ui/hud';
import { TouchControls, isTouchDevice } from './ui/touch';
import { Props } from './world/props';
import { Sky } from './world/sky';
import { buildChristmas } from './world/christmas';
import { STREET, buildStreet } from './world/street';
import { Truck } from './world/truck';
import { YARD_HALF, buildYard } from './world/yard';

const loading = document.getElementById('loading')!;
const [world] = await Promise.all([
  createWorld(),
  loadModels((done) => (loading.textContent = `Loading… ${Math.round(done * 100)}%`)),
]).catch((error) => {
  // A dropped connection, most likely. Say so rather than hang on the loading screen.
  loading.textContent = 'Could not load the game. Check your connection and reload.';
  throw error;
});
const { renderer, scene, camera } = createStage();
const input = new Input();

const props = new Props(scene, world);
const sky = new Sky(scene);
const yard = buildYard(props);
const street = buildStreet(props);
const christmas = buildChristmas(props, yard.lawn);
const zones = [...yard.zones, street.zone];
const raccoon = new Raccoon(world, yard.spawn, Math.PI);
scene.add(raccoon.model.root);
const raccoonSync = new BodySync(raccoon.body, raccoon.model.root);

// --- Scoring, belly, rap sheet, saves --------------------------------------
const save = loadSave();
const hud = new Hud();
const score = new Score();
const belly = new Belly(score);
const mess = new MessTracker(props, score);
const rapSheet = new RapSheet(score, save.goals);
const noise = new Noise();
score.onEvent((e) => noise.heard(e.kind));

// --- Sound -----------------------------------------------------------------
const touch = isTouchDevice();
const settings = loadSettings(touch ? 'medium' : 'high');
const audio = new GameAudio();
const SOUNDS: Partial<Record<ScoreKind, () => void>> = {
  eat: () => audio.chomp(),
  topple: () => audio.clang(),
  shove: () => audio.thud(),
  burst: () => audio.rip(),
  scatter: () => audio.tick(),
  breakin: () => audio.bonus(),
  stuffed: () => audio.burp(),
  goal: () => audio.jingle(),
};
let lastMultiplier = 1;
score.onEvent((e) => {
  SOUNDS[e.kind]?.();
  if (e.multiplier > lastMultiplier) audio.combo(e.multiplier);
  lastMultiplier = e.multiplier;
});
// What happened tonight, for the results screen.
const tally: Partial<Record<ScoreKind, number>> = {};
score.onEvent((e) => {
  tally[e.kind] = (tally[e.kind] ?? 0) + 1;
  // Bins knocked over out on the street.
  if (e.kind === 'topple' && raccoon.position.z < STREET.fenceZ) rapSheet.advance('kerb-crawler');
});

score.onEvent((e) => {
  if (e.kind === 'goal') return; // goals get a banner instead
  hud.feed(e.multiplier > 1 ? `${e.label}  ×${e.multiplier}` : e.label, e.points, e.kind === 'topple' || e.kind === 'stuffed' || e.kind === 'breakin' || e.kind === 'trouble');
});
rapSheet.onComplete((goal) => {
  hud.toast(goal.title, `Rap sheet updated: ${goal.description.toLowerCase()}`);
  persist();
});

function persist() {
  save.goals = rapSheet.completed;
  save.best = Math.max(save.best, score.total);
  writeSave(save);
}
// Keep the best score safe without writing every frame.
setInterval(() => {
  if (score.total > save.best) persist();
}, 5000);
window.addEventListener('pagehide', persist);

props.award = (label, points) => score.mess('breakin', label, points);
const entered = new Set<string>();

const interaction = new Interaction(world, raccoon, props, scene, FIXED_STEP, {
  onEat: (prop) => {
    score.mess('eat', `Ate ${prop.label}`, 10);
    belly.eat();
  },
  onBurst: (prop) => score.mess('burst', `Tore open ${prop.label}`, 30),
});

const follow = new FollowCamera(camera, world, renderer.domElement);

const truck = new Truck(props, {
  onHit: (speed, side) => {
    raccoon.knock({ x: speed * 1.4, y: 8, z: side * 5.5 });
    audio.honk();
    score.bonus('trouble', 'Hit by the garbage truck', 75);
    rapSheet.advance('roadkill');
  },
  onRide: () => rapSheet.advance('hitchhiker'),
});

const trouble = new Trouble(props, raccoon, noise, yard.kitchen, {
  warn: (title, subtitle) => {
    hud.toast(title, subtitle);
    if (title === 'Woof!') audio.bark();
    else audio.hey();
  },
  score: (label, points) => {
    score.bonus('trouble', label, points);
    if (label.includes('dog')) audio.bark();
    else if (label.includes('Swept')) audio.whoosh();
    else {
      audio.thud();
      audio.hey();
    }
  },
  goal: (id) => rapSheet.advance(id),
});

// --- HUD -------------------------------------------------------------------
const HINTS: Record<RaccoonState, string> = {
  run: 'WASD move · Shift sprint · Space jump · E / left mouse grab · F / right mouse chomp · Q flop · Tab rap sheet',
  flop: 'WASD wriggle · Q or Space get up',
  recover: 'WASD wriggle · Q or Space get up',
};

// --- Modes: title screen, pause, and the end of the night ----------------------
type Mode = 'night' | 'free';
type GameState = 'title' | 'playing' | 'paused' | 'over';
const clock = new NightClock();
const game = {
  mode: 'free' as Mode,
  state: 'title' as GameState,
  start(mode: Mode) {
    if (game.state !== 'title') return;
    game.mode = mode;
    game.state = 'playing';
    clock.running = mode === 'night';
    startScreen.hidden = true;
    modes.hidden = true;
    resume.hidden = false;
    bestNight.hidden = true;
    audio.unlock();
    if (mode === 'night') hud.toast('Night Shift', `The truck comes at ${clock.truckLabel}. Make a mess.`);
  },
  finish() {
    if (game.state === 'over') return;
    game.state = 'over';
    rapSheet.advance('night-shift');
    if (score.total >= 5000) rapSheet.advance('menace');
    if (truck.state === 'gone' && truck.collected === 0) rapSheet.advance('nothing-left');
    audio.sunrise();
    audio.setTruck(null, false, 0);
    const best = score.total > save.bestNight;
    save.bestNight = Math.max(save.bestNight, score.total);
    persist();
    el('toast').style.display = 'none';
    showResults(best);
    if (document.pointerLockElement) document.exitPointerLock();
  },
  pause() {
    if (game.state !== 'playing') return;
    game.state = 'paused';
    startScreen.hidden = false;
    audio.setPaused(true);
    if (document.pointerLockElement) document.exitPointerLock();
  },
  resume() {
    if (game.state !== 'paused') return;
    game.state = 'playing';
    startScreen.hidden = true;
    audio.setPaused(false);
  },
};

const el = (id: string) => document.getElementById(id)!;
const startScreen = el('start');
const modes = el('modes');
const resume = el('resume');
const bestNight = el('best-night');
if (save.bestNight > 0) bestNight.textContent = `Best night: ${save.bestNight.toLocaleString()}`;

const lock = () => {
  if (!touch) void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
};
el('mode-night').addEventListener('click', () => (game.start('night'), lock()));
el('mode-free').addEventListener('click', () => (game.start('free'), lock()));
resume.addEventListener('click', () => (game.resume(), lock()));
document.addEventListener('pointerlockchange', () => {
  // Esc releases the mouse, which is how a desktop player pauses.
  if (document.pointerLockElement !== renderer.domElement) game.pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.pause();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') {
    e.preventDefault();
    hud.toggleGoals();
  }
  // For when the mouse could not be captured, so Esc has nothing to release.
  if (e.code === 'KeyP' && !document.pointerLockElement) {
    if (game.state === 'playing') game.pause();
    else game.resume();
  }
});
el('rap').addEventListener('click', () => hud.toggleGoals());

// --- Settings ---------------------------------------------------------------
const QUALITY: Record<Quality, { pixels: number; shadows: number }> = {
  low: { pixels: 1, shadows: 0 },
  medium: { pixels: 1.5, shadows: 1024 },
  high: { pixels: 2, shadows: 2048 },
};
function applySettings() {
  audio.setVolume(settings.volume, settings.music);
  follow.sensitivity = settings.sensitivity;
  const q = QUALITY[settings.quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixels));
  sky.setShadows(q.shadows);
}
const sliders: [string, 'volume' | 'music' | 'sensitivity'][] = [
  ['set-volume', 'volume'],
  ['set-music', 'music'],
  ['set-sensitivity', 'sensitivity'],
];
for (const [id, key] of sliders) {
  const slider = el(id) as HTMLInputElement;
  slider.value = String(settings[key]);
  slider.addEventListener('input', () => {
    settings[key] = Number(slider.value);
    applySettings();
    saveSettings(settings);
  });
}
const qualitySelect = el('set-quality') as HTMLSelectElement;
qualitySelect.value = settings.quality;
qualitySelect.addEventListener('change', () => {
  settings.quality = qualitySelect.value as Quality;
  applySettings();
  saveSettings(settings);
});
applySettings();

if (touch) new TouchControls(input, follow, renderer.domElement, () => game.pause());
loading.remove();
modes.hidden = false;

el('reset').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!confirm('Wipe your rap sheet and best scores?')) return;
  window.removeEventListener('pagehide', persist);
  clearSave();
  location.reload();
});
el('again').addEventListener('click', () => location.reload());

const RANKS: [number, string][] = [
  [12000, 'Legend of Garbage Day'],
  [7000, 'Neighbourhood Menace'],
  [3500, 'Trash Panda'],
  [1200, 'Bin Dipper'],
  [0, 'Polite Visitor'],
];

function showResults(newBest: boolean) {
  el('results-rank').textContent = RANKS.find(([min]) => score.total >= min)![1];
  el('results-score').textContent = score.total.toLocaleString();
  el('results-best').textContent = newBest ? 'New best night!' : `Best night: ${save.bestNight.toLocaleString()}`;
  const rows: [string, number][] = [
    ['Bins knocked over', tally.topple ?? 0],
    ['Bags torn open', tally.burst ?? 0],
    ['Trash eaten', tally.eat ?? 0],
    ['Break-ins', tally.breakin ?? 0],
    ['Run-ins with the locals', tally.trouble ?? 0],
    ['Bins the truck still got', truck.collected],
    ['Rap sheet', rapSheet.completed.length],
  ];
  const table = el('results-stats');
  table.innerHTML = '';
  for (const [label, value] of rows) {
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    name.textContent = label;
    const count = document.createElement('td');
    count.textContent = label === 'Rap sheet' ? `${value} / ${GOALS.length}` : String(value);
    tr.append(name, count);
    table.append(tr);
  }
  el('results').hidden = false;
}

let warnedDawn = false;
let wasGrounded = true;

// --- Game loop: fixed-step physics, render every frame ------------------------
let last = performance.now();
let accumulator = 0;

renderer.setAnimationLoop((now) => {
  // Clamp so a backgrounded tab does not cause a huge catch-up burst.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  // Nothing moves while paused or on the results screen.
  if (game.state === 'paused' || game.state === 'over') accumulator = 0;
  else accumulator += dt;

  while (accumulator >= FIXED_STEP) {
    raccoon.fixedUpdate(input, follow.yaw);
    raccoon.belly = belly.level;
    interaction.fixedUpdate(input);
    trouble.fixedUpdate(FIXED_STEP);
    truck.fixedUpdate(FIXED_STEP, raccoon.position, raccoon.grounded);
    world.step();
    truck.capture();
    if (wasGrounded && !raccoon.grounded && raccoon.state === 'run' && raccoon.body.linvel().y > 3) audio.jump();
    wasGrounded = raccoon.grounded;
    clock.update(FIXED_STEP);
    if (clock.running) {
      if (!warnedDawn && clock.secondsLeft < TRUCK_LEAD + 60) {
        warnedDawn = true;
        hud.toast('Getting light', `The truck is due at ${clock.truckLabel}.`);
      }
      if (clock.secondsLeft <= TRUCK_LEAD && truck.state === 'parked') {
        truck.start();
        hud.toast('Garbage Day!', 'The truck is here. Whatever is still standing at the kerb is gone.');
      }
      if (clock.finished) game.finish();
    }
    noise.update(FIXED_STEP);
    // Sprinting is louder than creeping about.
    if (raccoon.grounded && raccoon.speed > 5) noise.add(0.02 * FIXED_STEP);
    score.update(FIXED_STEP);
    belly.update(FIXED_STEP);
    mess.update(FIXED_STEP);
    // The shed roof is the only place this high in the yard that a raccoon can stand.
    if (raccoon.grounded && raccoon.position.y > 2.4 && raccoon.position.z > -YARD_HALF) rapSheet.advance('roof-rat');
    // Getting inside somewhere scores once.
    const rp = raccoon.position;
    for (const zone of zones) {
      if (entered.has(zone.label)) continue;
      if (rp.x < zone.min[0] || rp.x > zone.max[0] || rp.y < zone.min[1] || rp.y > zone.max[1]) continue;
      if (rp.z < zone.min[2] || rp.z > zone.max[2]) continue;
      entered.add(zone.label);
      score.mess('breakin', zone.label, zone.points);
      if (zone.goal) rapSheet.advance(zone.goal);
    }
    props.capture();
    raccoonSync.capture();
    input.endStep();
    accumulator -= FIXED_STEP;
  }

  const alpha = accumulator / FIXED_STEP;
  props.apply(alpha);
  raccoonSync.apply(alpha);
  interaction.frameUpdate();
  trouble.frameUpdate(dt);
  truck.frameUpdate(alpha);
  sky.setDawn(clock.dawn);
  sky.follow(raccoon.model.root.position);
  street.setLamps(clock.dawn < 0.7);
  christmas.update(performance.now() / 1000, dt, camera.position);
  const tp = truck.position;
  const rp = raccoon.model.root.position;
  audio.setTruck(truck.isOut ? Math.hypot(tp.x - rp.x, tp.z - rp.z) : null, truck.state === 'loading', dt);
  audio.setMood(trouble.homeowner.isOut, 1 - clock.dawn);
  audio.update();

  raccoon.model.update(dt, {
    speed: raccoon.speed,
    vy: raccoon.body.linvel().y,
    grounded: raccoon.grounded,
    flopped: raccoon.state === 'flop',
    belly: belly.level,
  });
  follow.update(dt, raccoon.model.root.position);

  hud.setHint(HINTS[raccoon.state]);
  hud.setPrompt(touch ? interaction.prompt.replace('E — ', 'Grab — ').replace('F — ', 'Chomp — ') : interaction.prompt);
  hud.setScore(score.total, game.mode === 'night' ? save.bestNight : Math.max(save.best, score.total));
  if (game.mode === 'night' && game.state !== 'title') {
    const left = Math.ceil(clock.secondsLeft);
    const note = truck.state === 'parked' ? `Truck at ${clock.truckLabel}` : `Sunrise in ${left}s`;
    hud.setClock(clock.label, note, clock.secondsLeft < TRUCK_LEAD + 60);
  } else {
    hud.setClock('', game.state === 'title' ? '' : 'Free roam', false);
  }
  hud.setCombo(score.multiplier, score.comboLeft);
  hud.setBelly(belly.level);
  hud.setNoise(noise.level, trouble.status);
  hud.setGoals(GOALS.map((goal) => ({ goal, done: rapSheet.isDone(goal.id), progress: rapSheet.progressOf(goal) })));

  renderer.render(scene, camera);
});

if (import.meta.env.DEV) {
  // Handy in the browser console and for automated checks.
  Object.assign(window, { __gd: { raccoon, follow, world, props, interaction, score, belly, rapSheet, noise, trouble, game, clock, truck, sky, NIGHT_LENGTH, audio, settings, hud } });
}
