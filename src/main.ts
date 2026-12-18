import { Input } from './engine/input';
import { BodySync, FIXED_STEP, createWorld } from './engine/physics';
import { createStage } from './engine/stage';
import { FollowCamera } from './raccoon/camera';
import { Raccoon, type RaccoonState } from './raccoon/controller';
import { buildYard } from './world/yard';

const world = await createWorld();
const { renderer, scene, camera } = createStage();
const input = new Input();

const yard = buildYard(scene, world);
const raccoon = new Raccoon(world, yard.spawn, Math.PI);
scene.add(raccoon.model.root);
const synced = [...yard.synced, new BodySync(raccoon.body, raccoon.model.root)];

const follow = new FollowCamera(camera, world, renderer.domElement);

// --- HUD -------------------------------------------------------------------
const hint = document.getElementById('hint')!;
const HINTS: Record<RaccoonState, string> = {
  run: 'WASD move · Shift sprint · Space jump · Q flop · mouse look',
  flop: 'WASD wriggle · Q or Space get up',
  recover: 'WASD wriggle · Q or Space get up',
};
let shownState: RaccoonState | null = null;

const start = document.getElementById('start')!;
document.addEventListener('pointerlockchange', () => {
  start.hidden = document.pointerLockElement === renderer.domElement;
});
// Any key also dismisses the prompt, for when pointer lock is unavailable.
window.addEventListener('keydown', () => (start.hidden = true), { once: true });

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
    world.step();
    for (const s of synced) s.capture();
    input.endStep();
    accumulator -= FIXED_STEP;
  }

  const alpha = accumulator / FIXED_STEP;
  for (const s of synced) s.apply(alpha);

  raccoon.model.update(dt, {
    speed: raccoon.speed,
    vy: raccoon.body.linvel().y,
    grounded: raccoon.grounded,
    flopped: raccoon.state === 'flop',
  });
  follow.update(dt, raccoon.model.root.position);

  if (raccoon.state !== shownState) {
    shownState = raccoon.state;
    hint.textContent = HINTS[shownState];
  }

  renderer.render(scene, camera);
});

if (import.meta.env.DEV) {
  // Handy in the browser console and for automated checks.
  Object.assign(window, { __gd: { raccoon, follow, world } });
}
