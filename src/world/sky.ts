import * as THREE from 'three';

interface Key {
  sky: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemi: number;
  sun: THREE.Color;
  sunPower: number;
  /** Where the light comes from, relative to whatever it is following. */
  from: THREE.Vector3;
}

const key = (
  sky: number,
  hemiSky: number,
  hemiGround: number,
  hemi: number,
  sun: number,
  sunPower: number,
  from: [number, number, number],
): Key => ({
  sky: new THREE.Color(sky),
  hemiSky: new THREE.Color(hemiSky),
  hemiGround: new THREE.Color(hemiGround),
  hemi,
  sun: new THREE.Color(sun),
  sunPower,
  from: new THREE.Vector3(...from),
});

/** Deep night, first light, and sunrise. */
const KEYS: Key[] = [
  key(0x0b1020, 0x8fa4ff, 0x1a2414, 0.9, 0xbfd0ff, 1.8, [-14, 22, 10]),
  key(0x4b3f72, 0xb0a0e8, 0x242a1c, 1.05, 0xd8c0e0, 1.5, [2, 20, 6]),
  key(0xf4b088, 0xffd9b8, 0x3c4a2c, 1.5, 0xffc890, 2.5, [22, 10, -5]),
];

/** The sky and all the outdoor light: moon and stars at night, sunrise at dawn. */
export class Sky {
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private stars: THREE.PointsMaterial;
  private moon: THREE.MeshBasicMaterial;
  private sunDisc: THREE.Mesh;
  private background = new THREE.Color();
  private from = new THREE.Vector3();
  private shown = -1;

  constructor(private scene: THREE.Scene) {
    scene.background = this.background;
    scene.fog = new THREE.Fog(0x000000, 30, 90);

    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0005;
    scene.add(this.hemi, sun, sun.target);

    const starPos = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      // Random points on the upper half of a big sphere.
      const u = Math.random() * Math.PI * 2;
      const v = Math.acos(Math.random() * 0.95 + 0.05);
      starPos[i * 3] = Math.sin(v) * Math.cos(u) * 220;
      starPos[i * 3 + 1] = Math.cos(v) * 220;
      starPos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 220;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, fog: false, transparent: true });
    scene.add(new THREE.Points(starGeo, this.stars));

    this.moon = new THREE.MeshBasicMaterial({ color: 0xf2f0dc, fog: false, transparent: true });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), this.moon);
    moon.position.set(-90, 130, 60);
    scene.add(moon);

    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(14, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe2a8, fog: false }),
    );
    scene.add(this.sunDisc);

    this.setDawn(0);
  }

  /** 0 = the middle of the night, 1 = sunrise. */
  setDawn(dawn: number) {
    const d = Math.round(THREE.MathUtils.clamp(dawn, 0, 1) * 500) / 500;
    if (d === this.shown) return;
    this.shown = d;
    const i = d < 0.5 ? 0 : 1;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = d < 0.5 ? d * 2 : d * 2 - 1;

    this.background.copy(a.sky).lerp(b.sky, t);
    (this.scene.fog as THREE.Fog).color.copy(this.background);
    this.hemi.color.copy(a.hemiSky).lerp(b.hemiSky, t);
    this.hemi.groundColor.copy(a.hemiGround).lerp(b.hemiGround, t);
    this.hemi.intensity = THREE.MathUtils.lerp(a.hemi, b.hemi, t);
    this.sun.color.copy(a.sun).lerp(b.sun, t);
    this.sun.intensity = THREE.MathUtils.lerp(a.sunPower, b.sunPower, t);
    this.from.copy(a.from).lerp(b.from, t);

    const night = THREE.MathUtils.clamp(1 - d / 0.6, 0, 1);
    this.stars.opacity = night;
    this.moon.opacity = THREE.MathUtils.clamp(1 - d / 0.9, 0, 1);
    // The sun comes up over the far end of the street.
    this.sunDisc.visible = d > 0.45;
    this.sunDisc.position.set(190, -30 + d * 52, -40);
  }

  /** Shadow map size in pixels, or 0 for no shadows at all. */
  setShadows(size: number) {
    const sun = this.sun;
    sun.castShadow = size > 0;
    if (size > 0 && sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  }

  /** Keep the shadows centred on the action. */
  follow(focus: THREE.Vector3) {
    // Move in whole steps so shadow edges do not crawl as the raccoon walks.
    const x = Math.round(focus.x / 2) * 2;
    const z = Math.round(focus.z / 2) * 2;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.from.x, this.from.y, z + this.from.z);
  }
}
