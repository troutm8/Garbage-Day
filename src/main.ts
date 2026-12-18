import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const FIXED_STEP = 1 / 60;
const MAX_CUBES = 60;

await RAPIER.init();

// --- Renderer -------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1020);
scene.fog = new THREE.Fog(0x0b1020, 20, 60);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(6, 4.5, 9);
camera.lookAt(0, 1, 0);

// --- Night lighting -------------------------------------------------------
scene.add(new THREE.HemisphereLight(0x8fa4ff, 0x1a2414, 0.7));

const moon = new THREE.DirectionalLight(0xbfd0ff, 1.6);
moon.position.set(-8, 14, 6);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.left = -15;
moon.shadow.camera.right = 15;
moon.shadow.camera.top = 15;
moon.shadow.camera.bottom = -15;
scene.add(moon);

const porch = new THREE.PointLight(0xffb060, 30, 18);
porch.position.set(4, 3, -3);
scene.add(porch);

// --- Physics world --------------------------------------------------------
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = FIXED_STEP;

// Ground: a lawn.
const GROUND_HALF = 25;
const ground = new THREE.Mesh(
  new THREE.BoxGeometry(GROUND_HALF * 2, 1, GROUND_HALF * 2),
  new THREE.MeshStandardMaterial({ color: 0x2f5d34, roughness: 1 }),
);
ground.position.y = -0.5;
ground.receiveShadow = true;
scene.add(ground);
world.createCollider(
  RAPIER.ColliderDesc.cuboid(GROUND_HALF, 0.5, GROUND_HALF).setTranslation(0, -0.5, 0),
);

// Dynamic bodies and the meshes that follow them.
interface Prop {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
}
const props: Prop[] = [];

const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
const cubeColors = [0xe07a3f, 0x5f8fd9, 0xd9c45f, 0x9a6fd0, 0x5fc48a];

function spawnCube(x: number, y: number, z: number): Prop {
  if (props.length >= MAX_CUBES) {
    const oldest = props.shift()!;
    world.removeRigidBody(oldest.body);
    scene.remove(oldest.mesh);
    (oldest.mesh.material as THREE.Material).dispose();
  }

  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation(randomQuaternion())
      .setAngvel({ x: Math.random() * 4 - 2, y: Math.random() * 4 - 2, z: Math.random() * 4 - 2 }),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setRestitution(0.3), body);

  const mesh = new THREE.Mesh(
    cubeGeometry,
    new THREE.MeshStandardMaterial({
      color: cubeColors[props.length % cubeColors.length],
      roughness: 0.6,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const prop = { body, mesh };
  props.push(prop);
  return prop;
}

function randomQuaternion() {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
  );
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

spawnCube(0, 6, 0);

window.addEventListener('pointerdown', () => {
  spawnCube(Math.random() * 2 - 1, 7, Math.random() * 2 - 1);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Game loop: fixed-step physics, render every frame ---------------------
const clock = new THREE.Clock();
let accumulator = 0;

renderer.setAnimationLoop(() => {
  // Clamp so a backgrounded tab does not cause a huge catch-up burst.
  accumulator += Math.min(clock.getDelta(), 0.1);
  while (accumulator >= FIXED_STEP) {
    world.step();
    accumulator -= FIXED_STEP;
  }

  for (const { body, mesh } of props) {
    const t = body.translation();
    const r = body.rotation();
    mesh.position.set(t.x, t.y, t.z);
    mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  renderer.render(scene, camera);
});
