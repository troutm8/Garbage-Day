import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const SENSITIVITY = 0.0025;
const MIN_PITCH = 0.05;
const MAX_PITCH = 1.35;
const MIN_DIST = 2;
const MAX_DIST = 9;

/** Third-person orbit camera: mouse look under pointer lock, wheel to zoom. */
export class FollowCamera {
  yaw = 0;
  pitch = 0.4;
  distance = 4.5;
  /** Look speed multiplier, from the settings. */
  sensitivity = 1;
  private target = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private initialised = false;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private world: RAPIER.World,
    canvas: HTMLCanvasElement,
  ) {
    canvas.addEventListener('click', () => {
      // Unsupported or denied pointer lock just means no mouse look.
      void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.look(e.movementX, e.movementY);
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.distance = THREE.MathUtils.clamp(this.distance + e.deltaY * 0.005, MIN_DIST, MAX_DIST);
      },
      { passive: false },
    );
  }

  /** Turn the camera by a mouse or finger movement, in pixels. */
  look(dx: number, dy: number) {
    const k = SENSITIVITY * this.sensitivity;
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, MIN_PITCH, MAX_PITCH);
  }

  update(dt: number, subject: THREE.Vector3) {
    const goalX = subject.x;
    const goalY = subject.y + 0.45;
    const goalZ = subject.z;
    if (!this.initialised) {
      this.target.set(goalX, goalY, goalZ);
      this.initialised = true;
    } else {
      const k = 1 - Math.exp(-dt * 12);
      this.target.x += (goalX - this.target.x) * k;
      this.target.y += (goalY - this.target.y) * k;
      this.target.z += (goalZ - this.target.z) * k;
    }

    const cp = Math.cos(this.pitch);
    this.offset.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);

    // Pull the camera in when a wall, fence or the ground is in the way.
    let dist = this.distance;
    const ray = new RAPIER.Ray(this.target, this.offset);
    const hit = this.world.castRay(ray, dist, true, RAPIER.QueryFilterFlags.ONLY_FIXED);
    if (hit) dist = Math.max(0.6, hit.timeOfImpact - 0.25);

    this.camera.position.copy(this.target).addScaledVector(this.offset, dist);
    this.camera.lookAt(this.target);
  }
}
