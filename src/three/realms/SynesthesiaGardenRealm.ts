import * as THREE from 'three';
import { PaletteConfig } from '../../types';
import { createJellyfishMaterial, createRippleFloorMaterial } from '../Shaders';
import { BaseRealm, RealmContext, RealmUpdateState } from './BaseRealm';

interface JellyfishEntity {
  group: THREE.Group;
  bell: THREE.Mesh;
  bellMat: THREE.ShaderMaterial;
  coreOrb: THREE.Mesh;
  tentacles: Array<{ line: THREE.Line; baseAngle: number; length: number; radius: number }>;
  homePos: THREE.Vector3;
  phase: number;
  pulseBoost: number;
}

/**
 * REALM 4: SYNESTHESIA GARDEN
 * Dreamy bioluminescent sanctuary with 9 pulsing translucent jellyfish, flowing glowing tentacles,
 * floating luminous lily-orbs, firefly swarms, and a liquid-mirror neon ripple floor.
 */
export class SynesthesiaGardenRealm extends BaseRealm {
  private jellies: JellyfishEntity[] = [];
  private jellyHitTargets: THREE.Mesh[] = [];
  private floorMesh: THREE.Mesh;
  private floorMat: THREE.ShaderMaterial;
  private rippleIdx = 0;

  private lilyOrbs: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }> = [];
  private fireflies: THREE.Points;
  private fireflyBaseY: Float32Array;
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 3.4);

  private primaryCol = new THREE.Color('#00ffaa');
  private secondaryCol = new THREE.Color('#00b4ff');
  private accentCol = new THREE.Color('#f0abfc');

  constructor(ctx: RealmContext) {
    super('garden', ctx);

    // 1. Liquid-Mirror Neon Ripple Floor
    const floorGeo = new THREE.PlaneGeometry(56, 56, 1, 1);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMat = createRippleFloorMaterial(this.primaryCol, this.secondaryCol);
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.position.y = -3.4;
    this.group.add(this.floorMesh);

    // 2. Nine Bioluminescent Shader-Animated Jellyfish
    const bellGeo = new THREE.SphereGeometry(0.95, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.66);
    const orbGeo = new THREE.SphereGeometry(0.28, 16, 16);

    const jellyPositions: Array<[number, number, number, number]> = [
      [0, 1.1, 0.2, 1.35],
      [-3.8, 1.8, -1.6, 1.05],
      [3.9, 1.6, -1.2, 1.12],
      [-2.1, -0.3, 2.2, 0.85],
      [2.5, 0.2, 2.4, 0.88],
      [-5.6, 0.4, -3.5, 0.95],
      [5.5, 0.7, -3.2, 0.92],
      [0.4, 3.0, -3.6, 1.15],
      [-1.5, 2.4, -4.4, 0.98],
    ];

    jellyPositions.forEach(([x, y, z, scale], idx) => {
      const g = new THREE.Group();
      const homePos = new THREE.Vector3(x, y, z);
      g.position.copy(homePos);
      g.scale.setScalar(scale);

      const bellMat = createJellyfishMaterial(
        idx % 2 === 0 ? this.primaryCol : this.accentCol,
        this.secondaryCol
      );
      const bell = new THREE.Mesh(bellGeo, bellMat);
      g.add(bell);
      this.jellyHitTargets.push(bell);

      // Luminous inner heart orb
      const coreMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? this.accentCol : this.primaryCol,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      });
      const coreOrb = new THREE.Mesh(orbGeo, coreMat);
      coreOrb.position.y = 0.15;
      g.add(coreOrb);

      // 8 Flowing bioluminescent tentacles per jellyfish
      const tentacles: JellyfishEntity['tentacles'] = [];
      const tentacleMat = new THREE.LineBasicMaterial({
        color: idx % 2 === 0 ? '#00ffaa' : '#f0abfc',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
      });

      const segs = 14;
      for (let t = 0; t < 8; t++) {
        const angle = (t / 8) * Math.PI * 2;
        const radius = 0.25 + (t % 2) * 0.32;
        const length = 2.1 + (t % 3) * 0.65;
        const pts = new Float32Array((segs + 1) * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const line = new THREE.Line(geo, tentacleMat);
        g.add(line);
        tentacles.push({ line, baseAngle: angle, length, radius });
      }

      this.group.add(g);
      this.jellies.push({
        group: g,
        bell,
        bellMat,
        coreOrb,
        tentacles,
        homePos,
        phase: idx * 1.15,
        pulseBoost: 0,
      });
    });

    // 3. Twelve Luminous Floating Glass Lily-Orbs skimming above the mirror water
    const lilyGeo = new THREE.SphereGeometry(0.32, 24, 24);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#00ffaa',
        emissive: '#00b4ff',
        emissiveIntensity: 1.1,
        roughness: 0.05,
        metalness: 0.1,
        clearcoat: 1.0,
        iridescence: 1.0,
      });
      const mesh = new THREE.Mesh(lilyGeo, mat);
      const a = (i / 12) * Math.PI * 2;
      const r = 3.2 + (i % 3) * 2.1;
      const basePos = new THREE.Vector3(Math.cos(a) * r, -2.95, Math.sin(a) * r - 0.5);
      mesh.position.copy(basePos);
      mesh.scale.set(1.2, 0.55, 1.2);
      this.group.add(mesh);
      this.lilyOrbs.push({ mesh, basePos, phase: i * 0.8 });
    }

    // 4. 320 Drifting Bioluminescent Firefly Spores
    const fCount = 320;
    const fPos = new Float32Array(fCount * 3);
    const fCol = new Float32Array(fCount * 3);
    this.fireflyBaseY = new Float32Array(fCount);

    for (let i = 0; i < fCount; i++) {
      fPos[i * 3] = (Math.random() - 0.5) * 20;
      const y = -3.2 + Math.random() * 10;
      fPos[i * 3 + 1] = y;
      this.fireflyBaseY[i] = y;
      fPos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 1;

      const c = i % 3 === 0 ? this.primaryCol : i % 3 === 1 ? this.secondaryCol : this.accentCol;
      fCol[i * 3] = c.r;
      fCol[i * 3 + 1] = c.g;
      fCol[i * 3 + 2] = c.b;
    }

    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
    const fMat = new THREE.PointsMaterial({
      size: 0.34,
      map: ctx.glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(fGeo, fMat);
    this.group.add(this.fireflies);
  }

  public applyPalette(palette: PaletteConfig): void {
    this.primaryCol.set(palette.primary);
    this.secondaryCol.set(palette.secondary);
    this.accentCol.set(palette.accent);

    this.floorMat.uniforms.uPrimary.value.copy(this.primaryCol);
    this.floorMat.uniforms.uSecondary.value.copy(this.secondaryCol);

    this.jellies.forEach((j, i) => {
      j.bellMat.uniforms.uColorA.value.copy(i % 2 === 0 ? this.primaryCol : this.accentCol);
      j.bellMat.uniforms.uColorB.value.copy(this.secondaryCol);
      (j.coreOrb.material as THREE.MeshBasicMaterial).color.copy(i % 2 === 0 ? this.accentCol : this.primaryCol);
      const tMat = j.tentacles[0].line.material as THREE.LineBasicMaterial;
      tMat.color.copy(i % 2 === 0 ? this.primaryCol : this.accentCol);
    });

    const cols = [this.primaryCol, this.secondaryCol, this.accentCol];
    this.lilyOrbs.forEach((l, i) => {
      const m = l.mesh.material as THREE.MeshPhysicalMaterial;
      m.color.copy(cols[i % 3]);
      m.emissive.copy(cols[(i + 1) % 3]);
    });

    const colAttr = this.fireflies.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < colAttr.count; i++) {
      const c = cols[i % 3];
      colAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colAttr.needsUpdate = true;
  }

  public update(state: RealmUpdateState): void {
    const { dt, elapsed, audio, pointerWorld, overdrive, speedMult } = state;
    const t = elapsed * speedMult;

    this.floorMat.uniforms.uTime.value = elapsed;

    // Update pulsing jellyfish & flowing tentacles
    for (const j of this.jellies) {
      j.pulseBoost = Math.max(0, j.pulseBoost - dt * 1.6);
      j.bellMat.uniforms.uTime.value = t;
      j.bellMat.uniforms.uEnergy.value = audio.energy + j.pulseBoost + overdrive * 0.7;

      const bobY = Math.sin(t * 1.15 + j.phase) * 0.55;
      const swayX = Math.cos(t * 0.6 + j.phase) * 0.35;
      j.group.position.set(j.homePos.x + swayX, j.homePos.y + bobY, j.homePos.z);

      // Gently tilt jellyfish toward cursor
      const dx = pointerWorld.x - j.group.position.x;
      j.group.rotation.z = THREE.MathUtils.lerp(j.group.rotation.z, THREE.MathUtils.clamp(-dx * 0.04, -0.3, 0.3), dt * 2.5);
      j.coreOrb.scale.setScalar(0.85 + Math.sin(t * 2.6 + j.phase) * 0.25 + audio.bass * 0.4 + j.pulseBoost * 0.6);

      // Animate flowing ribbon tentacles
      for (const tent of j.tentacles) {
        const posAttr = tent.line.geometry.attributes.position as THREE.BufferAttribute;
        const count = posAttr.count;
        for (let k = 0; k < count; k++) {
          const frac = k / (count - 1);
          const waveX = Math.sin(t * 2.4 + j.phase + tent.baseAngle - frac * 3.8) * (0.28 * frac + 0.05);
          const waveZ = Math.cos(t * 2.1 + j.phase + tent.baseAngle - frac * 3.4) * (0.28 * frac + 0.05);
          const px = Math.cos(tent.baseAngle) * tent.radius * (1.0 - frac * 0.35) + waveX;
          const py = -0.15 - frac * tent.length;
          const pz = Math.sin(tent.baseAngle) * tent.radius * (1.0 - frac * 0.35) + waveZ;
          posAttr.setXYZ(k, px, py, pz);
        }
        posAttr.needsUpdate = true;
      }
    }

    // Bobbing lily orbs
    for (const l of this.lilyOrbs) {
      l.mesh.position.y = l.basePos.y + Math.sin(t * 1.8 + l.phase) * 0.14;
      const m = l.mesh.material as THREE.MeshPhysicalMaterial;
      m.emissiveIntensity = 0.9 + audio.mid * 1.2 + Math.sin(t * 2.5 + l.phase) * 0.35;
    }

    // Rising gentle firefly spores
    const fPos = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fPos.count; i++) {
      let y = fPos.getY(i) + dt * (0.35 + (i % 5) * 0.08) * (1 + overdrive);
      if (y > 6.8) y = -3.2;
      const x = fPos.getX(i) + Math.sin(t * 0.9 + i) * dt * 0.25;
      fPos.setXY(i, x, y);
    }
    fPos.needsUpdate = true;
  }

  public onClick(pointerNdc: THREE.Vector2, screenX: number, screenY: number, combo: number): void {
    this.ctx.raycaster.setFromCamera(pointerNdc, this.ctx.camera);

    // Check if user tapped a glowing jellyfish!
    const jellyHits = this.ctx.raycaster.intersectObjects(this.jellyHitTargets);
    if (jellyHits.length > 0) {
      const hitBell = jellyHits[0].object;
      const jelly = this.jellies.find((j) => j.bell === hitBell);
      if (jelly) {
        jelly.pulseBoost = 1.6;
        const hitPt = jelly.group.position.clone();
        this.spawnFloorRipple(hitPt.x, hitPt.z);
        this.ctx.bursts.spawnBurst(hitPt, 54, 1.2, this.ctx.camera);
        this.ctx.sound.playChime(combo + 2, 1.0);
        this.ctx.addCameraKick(0.22);
        this.ctx.addPulse(0.8);

        this.ctx.emitInteraction({
          type: 'ripple',
          label: 'BIOLUMINESCENCE!',
          points: 135,
          screenX,
          screenY,
          color: '#00ffaa',
        });
        return;
      }
    }

    // Otherwise intersect the liquid mirror floor to spawn an expanding neon water ripple!
    const hitPoint = new THREE.Vector3();
    const hitFloor = this.ctx.raycaster.ray.intersectPlane(this.floorPlane, hitPoint);
    const burstPos = hitFloor ? hitPoint.clone() : new THREE.Vector3(pointerNdc.x * 5, -2.5, 0);
    burstPos.x = THREE.MathUtils.clamp(burstPos.x, -16, 16);
    burstPos.z = THREE.MathUtils.clamp(burstPos.z, -16, 10);

    this.spawnFloorRipple(burstPos.x, burstPos.z);
    this.ctx.bursts.spawnBurst(burstPos, 40, 1.0, this.ctx.camera);
    this.ctx.sound.playChime(combo, 0.9);
    this.ctx.addCameraKick(0.15);
    this.ctx.addPulse(0.6);

    const labels = ['NEON RIPPLE', 'SPORE BLOOM', 'HARP ECHO', 'MIRROR GLOW'];
    this.ctx.emitInteraction({
      type: 'ripple',
      label: labels[combo % labels.length],
      points: 95,
      screenX,
      screenY,
      color: '#00b4ff',
    });
  }

  private spawnFloorRipple(x: number, z: number): void {
    const ripples = this.floorMat.uniforms.uRipples.value as THREE.Vector4[];
    const now = this.floorMat.uniforms.uTime.value as number;
    ripples[this.rippleIdx].set(x, z, now, 1);
    this.rippleIdx = (this.rippleIdx + 1) % ripples.length;
  }

  public override getCameraTargetPos(elapsed: number, pointerNdc: THREE.Vector2, autoPilot: boolean): THREE.Vector3 {
    const px = autoPilot ? Math.sin(elapsed * 0.3) * 2.5 : pointerNdc.x * 2.4;
    const py = autoPilot ? 0.8 + Math.cos(elapsed * 0.25) * 0.8 : 0.7 + pointerNdc.y * 1.2;
    return new THREE.Vector3(px, py, 10.6);
  }
}
