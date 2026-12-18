import { Input } from './engine/input';
import { BodySync, FIXED_STEP, createWorld } from './engine/physics';
import { createStage } from './engine/stage';
import { FollowCamera } from './raccoon/camera';
import { Raccoon, type RaccoonState } from './raccoon/controller';
import { Interaction } from './raccoon/interact';
import { Trouble } from './npc/trouble';
import { Belly } from './systems/belly';
import { Noise } from './systems/noise';
import { MessTracker } from './systems/mess';
import { GOALS, RapSheet } from './systems/rapsheet';
import { clearSave, loadSave, writeSave } from './systems/save';
import { Score } from './systems/score';
import { Hud } from './ui/hud';
import { Props } from './world/props';
import { buildYard } from './world/yard';

const world = await createWorld();
const { renderer, scene, camera } = createStage();
const input = new Input();

const props = new Props(scene, world);
const yard = buildYard(props);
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

const trouble = new Trouble(props, raccoon, noise, yard.kitchen, {
  warn: (title, subtitle) => hud.toast(title, subtitle),
  score: (label, points) => score.bonus('trouble', label, points),
  goal: (id) => rapSheet.advance(id),
});

// --- HUD -------------------------------------------------------------------
const HINTS: Record<RaccoonState, string> = {
  run: 'WASD move · Shift sprint · Space jump · E / left mouse grab · F / right mouse chomp · Q flop',
  flop: 'WASD wriggle · Q or Space get up',
  recover: 'WASD wriggle · Q or Space get up',
};

const start = document.getElementById('start')!;
document.addEventListener('pointerlockchange', () => {
  start.hidden = document.pointerLockElement === renderer.domElement;
});
// Any key also dismisses the prompt, for when pointer lock is unavailable.
window.addEventListener('keydown', () => (start.hidden = true), { once: true });
document.getElementById('reset')!.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!confirm('Wipe your rap sheet and best score?')) return;
  window.removeEventListener('pagehide', persist);
  clearSave();
  location.reload();
});

// --- Game loop: fixed-step physics, render every frame ------------------------
let last = performance.now();
let accumulator = 0;

renderer.setAnimationLoop((now) => {
  // Clamp so a backgrounded tab does not cause a huge catch-up burst.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  accumulator += dt;

  while (accumulator >= FIXED_STEP) {
    raccoon.fixedUpdate(input, follow.yaw);
    raccoon.belly = belly.level;
    interaction.fixedUpdate(input);
    trouble.fixedUpdate(FIXED_STEP);
    world.step();
    noise.update(FIXED_STEP);
    // Sprinting is louder than creeping about.
    if (raccoon.grounded && raccoon.speed > 5) noise.add(0.02 * FIXED_STEP);
    score.update(FIXED_STEP);
    belly.update(FIXED_STEP);
    mess.update(FIXED_STEP);
    // The shed roof is the only place this high that a raccoon can stand.
    if (raccoon.grounded && raccoon.position.y > 2.4) rapSheet.advance('roof-rat');
    // Getting inside somewhere scores once.
    const rp = raccoon.position;
    for (const zone of yard.zones) {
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

  raccoon.model.update(dt, {
    speed: raccoon.speed,
    vy: raccoon.body.linvel().y,
    grounded: raccoon.grounded,
    flopped: raccoon.state === 'flop',
    belly: belly.level,
  });
  follow.update(dt, raccoon.model.root.position);

  hud.setHint(HINTS[raccoon.state]);
  hud.setPrompt(interaction.prompt);
  hud.setScore(score.total, Math.max(save.best, score.total));
  hud.setCombo(score.multiplier, score.comboLeft);
  hud.setBelly(belly.level);
  hud.setNoise(noise.level, trouble.status);
  hud.setGoals(GOALS.map((goal) => ({ goal, done: rapSheet.isDone(goal.id), progress: rapSheet.progressOf(goal) })));

  renderer.render(scene, camera);
});

if (import.meta.env.DEV) {
  // Handy in the browser console and for automated checks.
  Object.assign(window, { __gd: { raccoon, follow, world, props, interaction, score, belly, rapSheet, noise, trouble } });
}
