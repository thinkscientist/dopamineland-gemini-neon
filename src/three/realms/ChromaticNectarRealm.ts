import * as THREE from 'three';
import { PaletteConfig } from '../../types';
import { createLiquidCoreMaterial } from '../Shaders';
import { BaseRealm, RealmContext, RealmUpdateState } from './BaseRealm';

interface Droplet {
  mesh: THREE.Mesh;
  radius: number;
  speed: number;
  angle: number;
  inclination: number;
  bobOffset: number;
  baseScale: number;
}

/**
 * REALM 1: CHROMATIC NECTAR
 * Colossal morphing iridescent ferrofluid core surrounded by glowing kinetic prism rings,
 * glossy chrome-candy orbiting droplets, and swirling luminous stardust.
 */
export class ChromaticNectarRealm extends BaseRealm {
  private coreMesh: THREE.Mesh;
  private coreMat: THREE.ShaderMaterial;
  private coreScaleVel = 0;
  private coreScale = 1;
  private corePulse = 0;

  private rings: THREE.Mesh[] = [];
  private droplets: Droplet[] = [];
  private dustPoints: THREE.Points;
  private dustGeo: THREE.BufferGeometry;

  private primaryCol = new THREE.Color('#ff2a85');
  private secondaryCol = new THREE.Color('#00f5d4');
  private accentCol = new THREE.Color('#ffd166');

  constructor(ctx: RealmContext) {
    super('nectar', ctx);

    // 1. Hyper-Liquid Iridescent Core
    const coreGeo = new THREE.IcosahedronGeometry(2.35, 36);
    this.coreMat = createLiquidCoreMaterial(this.primaryCol, this.secondaryCol, this.accentCol);
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.group.add(this.coreMesh);

    // 2. Three Kinetic Neon-Glass Orbital Halos
    const ringConfigs = [
      { r: 3.7, tube: 0.055, tiltX: 1.15, tiltY: 0.3, color: this.primaryCol },
      { r: 4.45, tube: 0.042, tiltX: -0.9, tiltY: 0.75, color: this.secondaryCol },
      { r: 5.2, tube: 0.032, tiltX: 0.45, tiltY: -1.1, color: this.accentCol },
    ];

    ringConfigs.forEach((cfg) => {
      const geo = new THREE.TorusGeometry(cfg.r, cfg.tube, 18, 128);
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 1.35,
        metalness: 0.9,
        roughness: 0.12,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.set(cfg.tiltX, cfg.tiltY, 0);
      this.rings.push(ring);
      this.group.add(ring);
    });

    // 3. 26 Glossy Iridescent Candy-Chrome Orbiting Droplets
    const sphereGeo = new THREE.SphereGeometry(0.28, 28, 28);
    const gemGeo = new THREE.OctahedronGeometry(0.32, 0);
    const pillGeo = new THREE.CapsuleGeometry(0.18, 0.34, 8, 16);

    for (let i = 0; i < 26; i++) {
      const geo = i % 3 === 0 ? gemGeo : i % 3 === 1 ? sphereGeo : pillGeo;
      const mat = new THREE.MeshPhysicalMaterial({
        color: i % 3 === 0 ? '#ff2a85' : i % 3 === 1 ? '#00f5d4' : '#ffd166',
        emissive: i % 3 === 0 ? '#660830' : i % 3 === 1 ? '#004d44' : '#553a00',
        emissiveIntensity: 0.55,
        metalness: 0.35,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        iridescence: 1.0,
        iridescenceIOR: 1.4,
      });

      const mesh = new THREE.Mesh(geo, mat);
      const baseScale = 0.65 + Math.random() * 1.05;
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);

      this.droplets.push({
        mesh,
        radius: 3.4 + Math.random() * 3.6,
        speed: (0.35 + Math.random() * 0.55) * (i % 2 === 0 ? 1 : -1),
        angle: Math.random() * Math.PI * 2,
        inclination: (Math.random() - 0.5) * 1.5,
        bobOffset: Math.random() * Math.PI * 2,
        baseScale,
      });
    }

    // 4. 260 Floating Bioluminescent Stardust Motes
    const dustCount = 260;
    const pos = new Float32Array(dustCount * 3);
    const col = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 4.2 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);

      const c = i % 3 === 0 ? this.primaryCol : i % 3 === 1 ? this.secondaryCol : this.accentCol;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const dustMat = new THREE.PointsMaterial({
      size: 0.32,
      map: ctx.starTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, dustMat);
    this.group.add(this.dustPoints);
  }

  public applyPalette(palette: PaletteConfig): void {
    this.primaryCol.set(palette.primary);
    this.secondaryCol.set(palette.secondary);
    this.accentCol.set(palette.accent);

    this.coreMat.uniforms.uColorA.value.copy(this.primaryCol);
    this.coreMat.uniforms.uColorB.value.copy(this.secondaryCol);
    this.coreMat.uniforms.uColorC.value.copy(this.accentCol);

    const cols = [this.primaryCol, this.secondaryCol, this.accentCol];
    this.rings.forEach((ring, i) => {
      const mat = ring.material as THREE.MeshStandardMaterial;
      mat.color.copy(cols[i % 3]);
      mat.emissive.copy(cols[i % 3]);
    });

    this.droplets.forEach((d, i) => {
      const mat = d.mesh.material as THREE.MeshPhysicalMaterial;
      const c = cols[i % 3];
      mat.color.copy(c);
      mat.emissive.copy(c).multiplyScalar(0.35);
    });

    const colorAttr = this.dustGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < colorAttr.count; i++) {
      const c = cols[i % 3];
      colorAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colorAttr.needsUpdate = true;
  }

  public update(state: RealmUpdateState): void {
    const { dt, elapsed, audio, pointerNdc, pointerWorld, overdrive, charge, speedMult } = state;
    const t = elapsed * speedMult;

    // Spring-damper physics on the core scale (bouncy squeeze on click!)
    const targetScale = 1.0 + audio.bass * 0.14 + charge * 0.24 + overdrive * 0.12;
    const force = (targetScale - this.coreScale) * 140;
    this.coreScaleVel = (this.coreScaleVel + force * dt) * Math.pow(0.06, dt);
    this.coreScale += this.coreScaleVel * dt;
    this.corePulse = Math.max(0, this.corePulse - dt * 1.9);

    this.coreMesh.scale.setScalar(Math.max(0.6, this.coreScale));
    this.coreMesh.rotation.y += dt * (0.28 + overdrive * 0.5 + charge * 0.8) * speedMult;
    this.coreMesh.rotation.x = THREE.MathUtils.lerp(this.coreMesh.rotation.x, -pointerNdc.y * 0.55, dt * 3.5);
    this.coreMesh.rotation.z = THREE.MathUtils.lerp(this.coreMesh.rotation.z, pointerNdc.x * 0.35, dt * 3.5);

    this.coreMat.uniforms.uTime.value = t;
    this.coreMat.uniforms.uBass.value = audio.bass;
    this.coreMat.uniforms.uPulse.value = this.corePulse + charge * 0.65;
    this.coreMat.uniforms.uOverdrive.value = overdrive;
    this.coreMat.uniforms.uPointer.value.lerp(pointerWorld, dt * 6);

    // Animate glowing orbital halos
    this.rings.forEach((ring, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      ring.rotation.z += dt * (0.45 + i * 0.22 + overdrive * 0.9 + charge * 1.2) * dir * speedMult;
      ring.rotation.x += Math.sin(t * 0.7 + i) * dt * 0.25;
      const ringScale = 1.0 + audio.mid * 0.1 + this.corePulse * 0.16 + Math.sin(t * 1.8 + i * 2) * 0.03;
      ring.scale.setScalar(ringScale);
      const mat = ring.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.25 + audio.bass * 1.2 + this.corePulse * 1.6 + overdrive * 0.9;
    });

    // Orbiting candy-chrome droplets
    this.droplets.forEach((d, i) => {
      d.angle += dt * d.speed * (1.0 + overdrive * 1.1 + charge * 1.6) * speedMult;
      const r = d.radius + Math.sin(t * 1.6 + d.bobOffset) * 0.35 + this.corePulse * 0.65;
      const x = Math.cos(d.angle) * r;
      const z = Math.sin(d.angle) * r;
      const y = Math.sin(d.angle * 1.5 + d.bobOffset) * r * 0.45 * Math.sin(d.inclination + 0.8);

      d.mesh.position.set(x, y, z);
      d.mesh.rotation.x += dt * (1.1 + i * 0.03);
      d.mesh.rotation.y += dt * 1.4;
      const sc = d.baseScale * (1.0 + audio.high * 0.25 + this.corePulse * 0.28);
      d.mesh.scale.setScalar(sc);
    });

    // Gentle vortex rotation for stardust
    this.dustPoints.rotation.y = t * 0.09;
    this.dustPoints.rotation.x = Math.sin(t * 0.15) * 0.2;
  }

  public onClick(pointerNdc: THREE.Vector2, screenX: number, screenY: number, combo: number): void {
    this.ctx.raycaster.setFromCamera(pointerNdc, this.ctx.camera);
    const hits = this.ctx.raycaster.intersectObject(this.coreMesh);

    const burstOrigin =
      hits.length > 0
        ? hits[0].point.clone()
        : new THREE.Vector3(pointerNdc.x * 5.2, pointerNdc.y * 3.2, 0.5);

    const hitCore = hits.length > 0;
    this.corePulse = 1.0;
    this.coreScaleVel += hitCore ? 4.8 : 2.6;

    this.ctx.bursts.spawnBurst(burstOrigin, hitCore ? 64 : 42, hitCore ? 1.35 : 1.0, this.ctx.camera);
    this.ctx.sound.playBurst(combo);
    this.ctx.addCameraKick(hitCore ? 0.32 : 0.18);
    this.ctx.addPulse(hitCore ? 1.0 : 0.65);

    const labels = ['NECTAR SURGE', 'LIQUID BLISS', 'PRISM PULSE', 'CHROME BLOOM', 'PURE DOPAMINE'];
    this.ctx.emitInteraction({
      type: 'burst',
      label: hitCore ? labels[combo % labels.length] : 'SPARK WAVE',
      points: hitCore ? 150 : 90,
      screenX,
      screenY,
      color: hitCore ? '#ff2a85' : '#00f5d4',
    });
  }
}
