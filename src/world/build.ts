import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Prop, Props } from './props';

export type Vec3 = [number, number, number];

export const mat = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });

/** A place that scores the first time the raccoon gets inside it. */
export interface Zone {
  label: string;
  points: number;
  /** Rap-sheet goal completed by getting in, if any. */
  goal?: string;
  min: Vec3;
  max: Vec3;
}

/** A fixed box, given by its corners, with a matching collider. */
export function wall(props: Props, min: Vec3, max: Vec3, material: THREE.Material): THREE.Mesh {
  const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const pos: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...pos);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  props.scene.add(mesh);
  props.world.createCollider(
    RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos),
  );
  return mesh;
}

/** A flat rectangle with no collider: wallpaper, floor tiles, door paint. */
export function panel(
  props: Props,
  width: number,
  height: number,
  pos: Vec3,
  rotation: Vec3,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(...pos);
  mesh.rotation.set(...rotation);
  mesh.receiveShadow = true;
  props.scene.add(mesh);
  return mesh;
}

/**
 * Hinge a prop to the world. `worldAnchor` is where the hinge sits, `localAnchor`
 * the same point in the prop's own space, and it may swing `limit` radians either way.
 */
export function hinge(props: Props, prop: Prop, worldAnchor: Vec3, localAnchor: Vec3, axis: Vec3, limit: number) {
  const joint = props.world.createImpulseJoint(
    RAPIER.JointData.revolute(
      { x: worldAnchor[0], y: worldAnchor[1], z: worldAnchor[2] },
      { x: localAnchor[0], y: localAnchor[1], z: localAnchor[2] },
      { x: axis[0], y: axis[1], z: axis[2] },
    ),
    props.anchor,
    prop.body,
    true,
  ) as RAPIER.RevoluteImpulseJoint;
  joint.setLimits(-limit, limit);
}

/** Free a prop that started out fixed in place (a latched door, a shut fridge). */
export function unfix(prop: Prop) {
  if (prop.body.isFixed()) prop.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
}
