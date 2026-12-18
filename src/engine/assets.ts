import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * The 3D models: CC0 packs by Kenney (kenney.nl), stored under public/models.
 * Everything is loaded once at start-up, so the world can be built without
 * waiting on anything.
 */
const NAMES = [
  'food/soda-can', 'food/can', 'food/soda-bottle', 'food/carton', 'food/pizza-box', 'food/apple-half',
  'food/banana', 'food/pizza', 'food/fish-bones', 'food/donut-sprinkles', 'food/donut-chocolate',
  'food/turkey', 'food/cake-birthday', 'food/peanut-butter', 'food/honey',
  'cars/garbage-truck', 'cars/cone',
  'suburban/building-type-a', 'suburban/building-type-b', 'suburban/building-type-c', 'suburban/building-type-d',
  'suburban/building-type-e', 'suburban/building-type-f', 'suburban/building-type-g', 'suburban/building-type-h',
  'suburban/tree-large', 'suburban/tree-small', 'suburban/planter',
  'roads/light-curved', 'roads/construction-barrier',
  'pets/animal-dog', 'people/character-a',
  'furniture/table', 'furniture/chair', 'furniture/cardboardBoxClosed', 'furniture/cardboardBoxOpen',
  'furniture/kitchenCabinet', 'furniture/kitchenStove', 'furniture/kitchenSink',
] as const;

export type ModelName = (typeof NAMES)[number];

interface Loaded {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

const cache = new Map<string, Loaded>();

/** Fetch every model. Resolves when all are ready; `onProgress` gets 0..1. */
export async function loadModels(onProgress: (fraction: number) => void = () => {}) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(
    NAMES.map(async (name) => {
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = true;
        o.receiveShadow = true;
        // These are matte toy-like models; none of them should gleam.
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.metalness = 0;
            m.roughness = Math.max(m.roughness, 0.75);
          }
        }
      });
      cache.set(name, { scene: gltf.scene, animations: gltf.animations });
      onProgress(++done / NAMES.length);
    }),
  );
}

export interface ModelOptions {
  /** Use only this named part of the model, e.g. one slice of a pizza. */
  node?: string;
  /** Scale evenly until the model just fits inside a box this big. */
  fit?: [number, number, number];
  /** Scale each axis separately to fill this box exactly. */
  stretch?: [number, number, number];
  /** Scale evenly to this height. */
  height?: number;
  /** Put the origin under the model's feet rather than at its middle. */
  grounded?: boolean;
  /** Turn the model before measuring it (radians, XYZ order). */
  rotation?: [number, number, number];
}

const box = new THREE.Box3();
const size = new THREE.Vector3();
const centre = new THREE.Vector3();

/** A fresh copy of a model, sized and centred as asked. */
export function model(name: ModelName, options: ModelOptions = {}): THREE.Group {
  const loaded = cache.get(name);
  if (!loaded) throw new Error(`Model not loaded: ${name}`);
  let source = loaded.scene;
  if (options.node) {
    const part = source.getObjectByName(options.node);
    if (!part) throw new Error(`No part "${options.node}" in ${name}`);
    source = part;
  }
  const inner = source.clone(true);
  if (options.node) {
    inner.position.set(0, 0, 0);
    inner.rotation.set(0, 0, 0);
    inner.scale.set(1, 1, 1);
  }
  const turned = new THREE.Group();
  turned.add(inner);
  if (options.rotation) turned.rotation.set(...options.rotation);

  const out = new THREE.Group();
  out.add(turned);
  out.updateMatrixWorld(true);
  box.setFromObject(out);
  box.getSize(size);
  box.getCenter(centre);
  turned.position.set(-centre.x, options.grounded ? -box.min.y : -centre.y, -centre.z);

  if (options.stretch) {
    out.scale.set(options.stretch[0] / size.x, options.stretch[1] / size.y, options.stretch[2] / size.z);
  } else if (options.fit) {
    out.scale.setScalar(Math.min(options.fit[0] / size.x, options.fit[1] / size.y, options.fit[2] / size.z));
  } else if (options.height) {
    out.scale.setScalar(options.height / size.y);
  }
  return out;
}

/** The animation clips that came with a model. */
export function clips(name: ModelName): THREE.AnimationClip[] {
  return cache.get(name)?.animations ?? [];
}
