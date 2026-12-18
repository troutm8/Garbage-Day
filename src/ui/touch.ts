import type { Input } from '../engine/input';
import type { FollowCamera } from '../raccoon/camera';

/** A phone or tablet: a touch screen with no mouse. */
export function isTouchDevice() {
  return navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;
}

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'];
/** How far the thumb must push before the raccoon moves, and before it sprints. */
const DEAD_ZONE = 0.3;
const SPRINT_ZONE = 0.88;
const LOOK_SPEED = 2;

/**
 * On-screen controls: a thumbstick on the left, buttons on the right, and
 * dragging anywhere else looks around. They drive the same keys as a keyboard.
 */
export class TouchControls {
  constructor(input: Input, camera: FollowCamera, canvas: HTMLCanvasElement, onPause: () => void) {
    const root = document.getElementById('touch')!;
    root.hidden = false;
    document.body.classList.add('touch');

    // --- Thumbstick ---
    const stick = document.getElementById('stick')!;
    const knob = document.getElementById('knob')!;
    let stickPointer = -1;
    const steer = (e: PointerEvent) => {
      const box = stick.getBoundingClientRect();
      const reach = box.width / 2;
      let x = (e.clientX - (box.left + reach)) / reach;
      let y = (e.clientY - (box.top + reach)) / reach;
      const size = Math.hypot(x, y);
      if (size > 1) {
        x /= size;
        y /= size;
      }
      knob.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`;
      const set = (code: string, on: boolean) => (on ? input.press(code) : input.release(code));
      set('KeyW', y < -DEAD_ZONE);
      set('KeyS', y > DEAD_ZONE);
      set('KeyA', x < -DEAD_ZONE);
      set('KeyD', x > DEAD_ZONE);
      set('ShiftLeft', size > SPRINT_ZONE);
    };
    const letGo = (e: PointerEvent) => {
      if (e.pointerId !== stickPointer) return;
      stickPointer = -1;
      knob.style.transform = '';
      for (const code of MOVE_KEYS) input.release(code);
    };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stickPointer = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      steer(e);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId === stickPointer) steer(e);
    });
    stick.addEventListener('pointerup', letGo);
    stick.addEventListener('pointercancel', letGo);

    // --- Buttons ---
    for (const button of root.querySelectorAll<HTMLElement>('[data-key]')) {
      const code = button.dataset.key!;
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        button.classList.add('held');
        input.press(code);
      });
      const up = () => {
        button.classList.remove('held');
        input.release(code);
      };
      button.addEventListener('pointerup', up);
      button.addEventListener('pointercancel', up);
    }
    document.getElementById('touch-pause')!.addEventListener('click', onPause);

    // --- Drag to look ---
    let lookPointer = -1;
    let lastX = 0;
    let lastY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || lookPointer !== -1) return;
      lookPointer = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookPointer) return;
      camera.look((e.clientX - lastX) * LOOK_SPEED, (e.clientY - lastY) * LOOK_SPEED);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === lookPointer) lookPointer = -1;
    };
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);
  }
}
