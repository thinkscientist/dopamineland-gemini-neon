import * as THREE from 'three';
import { PaletteConfig } from '../../types';
import { BaseRealm, RealmContext, RealmUpdateState } from './BaseRealm';

interface TunnelRing {
  group: THREE.Group;
  frameMesh: THREE.Mesh;
  innerGlowMesh: THREE.Mesh;
  z: number;
  index: number;
  baseRot: number;
}

/**
 * REALM 3: HYPERDRIVE PRISM
 * Infinite audio-reactive kaleidoscope neon crystal tunnel flying at warp speed!
 * Cursor steers the curvature; clicking sends a shockwave down the tunnel;
 * holding click/Space engages HYPER-WARP with FOV punch & intense velocity.
 */
export class HyperdrivePrismRealm extends BaseRealm {
  private rings: TunnelRing[] = [];
  private readonly ringCount = 34;
  private readonly tunnelDepth = 85;

  private starMesh: THREE.InstancedMesh;
  private readonly starCount = 360;
  private starData: Array<{ x: number; y: number; z: number; speed: number; scale: number }> = [];
  private dummy = new THREE.Object3D();

  private corePrism: THREE.Mesh;
  private pulseWaveZ = -999;
  private steerX = 0;
  private steerY = 0;

  private paletteColors: THREE.Color[] = [
    new THREE.Color('#a855f7'),
    new THREE.Color('#00f5ff'),
    new THREE.Color('#ff70a6'),
  ];

  constructor(ctx: RealmContext) {
    super('hyperdrive', ctx);

    // Hexagonal + octagonal prism tunnel frames
    const hexGeo = new THREE.TorusGeometry(4.4, 0.085, 8, 6);
    const octGeo = new THREE.TorusGeometry(3.85, 0.045, 8, 8);

    for (let i = 0; i < this.ringCount; i++) {
      const g = new THREE.Group();
      const z = -i * (this.tunnelDepth / this.ringCount) + 6;

      const mat1 = new THREE.MeshStandardMaterial({
        color: '#a855f7',
        emissive: '#a855f7',
        emissiveIntensity: 1.5,
        metalness: 0.9,
        roughness: 0.12,
      });

      const mat2 = new THREE.MeshBasicMaterial({
        color: '#00f5ff',
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
      });

      const frameMesh = new THREE.Mesh(hexGeo, mat1);
      const innerGlowMesh = new THREE.Mesh(octGeo, mat2);
      innerGlowMesh.rotation.z = Math.PI / 6;

      g.add(frameMesh);
      g.add(innerGlowMesh);
      g.position.z = z;
      const baseRot = i * 0.16;
      g.rotation.z = baseRot;

      this.group.add(g);
      this.rings.push({ group: g, frameMesh, innerGlowMesh, z, index: i, baseRot });
    }

    // 360 High-speed stretched laser starlight streaks
    const streakGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.8, 6);
    streakGeo.rotateX(Math.PI / 2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    this.starMesh = new THREE.InstancedMesh(streakGeo, streakMat, this.starCount);
    this.starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.starCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 6.5;
      const z = -Math.random() * this.tunnelDepth + 10;
      this.starData.push({
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        z,
        speed: 0.8 + Math.random() * 0.9,
        scale: 0.6 + Math.random() * 1.4,
      });
      this.starMesh.setColorAt(i, this.paletteColors[i % 3]);
    }
    this.group.add(this.starMesh);

    // Floating crystalline prism beacon suspended down the tunnel
    const prismGeo = new THREE.OctahedronGeometry(0.95, 0);
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      emissive: '#00f5ff',
      emissiveIntensity: 0.9,
      metalness: 0.15,
      roughness: 0.04,
      clearcoat: 1.0,
      iridescence: 1.0,
    });
    this.corePrism = new THREE.Mesh(prismGeo, prismMat);
    this.corePrism.position.set(0, 0, -9);
    this.group.add(this.corePrism);
  }

  public applyPalette(palette: PaletteConfig): void {
    this.paletteColors = [
      new THREE.Color(palette.primary),
      new THREE.Color(palette.secondary),
      new THREE.Color(palette.accent),
    ];

    this.rings.forEach((r, i) => {
      const c1 = this.paletteColors[i % 3];
      const c2 = this.paletteColors[(i + 1) % 3];
      const mat1 = r.frameMesh.material as THREE.MeshStandardMaterial;
      mat1.color.copy(c1);
      mat1.emissive.copy(c1);
      const mat2 = r.innerGlowMesh.material as THREE.MeshBasicMaterial;
      mat2.color.copy(c2);
    });

    for (let i = 0; i < this.starCount; i++) {
      this.starMesh.setColorAt(i, this.paletteColors[i % 3]);
    }
    if (this.starMesh.instanceColor) {
      this.starMesh.instanceColor.needsUpdate = true;
    }

    const pMat = this.corePrism.material as THREE.MeshPhysicalMaterial;
    pMat.emissive.copy(this.paletteColors[1]);
  }

  public update(state: RealmUpdateState): void {
    const { dt, elapsed, audio, pointerNdc, overdrive, charge, speedMult } = state;
    const warp = (1.0 + overdrive * 1.35 + charge * 2.4) * speedMult;
    const travelSpeed = 16.5 * warp;

    // Smooth tunnel curvature steering
    this.steerX = THREE.MathUtils.lerp(this.steerX, pointerNdc.x * 3.4, dt * 3.5);
    this.steerY = THREE.MathUtils.lerp(this.steerY, pointerNdc.y * 2.4, dt * 3.5);

    if (this.pulseWaveZ > -this.tunnelDepth - 10) {
      this.pulseWaveZ -= dt * 52.0;
    }

    // Move & curve rings smoothly
    for (const r of this.rings) {
      r.z += travelSpeed * dt;
      if (r.z > 10.5) {
        r.z -= this.tunnelDepth;
      }

      // Normalized depth [0 near camera -> 1 far down tunnel]
      const depth = Math.max(0, (10.5 - r.z) / this.tunnelDepth);
      const bend = depth * depth * 4.5;

      const curveX = Math.sin(elapsed * 0.9 + depth * 3.2) * 1.8 * depth + this.steerX * bend;
      const curveY = Math.cos(elapsed * 0.75 + depth * 2.8) * 1.4 * depth + this.steerY * bend;

      r.group.position.set(curveX, curveY, r.z);
      r.group.rotation.z = r.baseRot + elapsed * (0.45 + overdrive * 0.8) * (r.index % 2 === 0 ? 1 : -1);

      // Audio-reactive equalizer ring scale + shockwave bulge!
      const binIdx = r.index % audio.bins.length;
      const freqVal = (audio.bins[binIdx] || 0) / 255;
      const distToPulse = Math.abs(r.z - this.pulseWaveZ);
      const pulseBoost = Math.exp(-distToPulse * 0.28) * 0.55;

      const ringScale = 1.0 + freqVal * 0.24 + audio.bass * 0.14 + pulseBoost;
      r.group.scale.setScalar(ringScale);

      const mat1 = r.frameMesh.material as THREE.MeshStandardMaterial;
      mat1.emissiveIntensity = 1.2 + freqVal * 1.8 + pulseBoost * 3.5 + overdrive * 1.2;
    }

    // High-speed starlight warp streaks
    const streakLen = 0.7 + warp * 1.5;
    for (let i = 0; i < this.starCount; i++) {
      const s = this.starData[i];
      s.z += travelSpeed * s.speed * 1.4 * dt;
      if (s.z > 11) {
        s.z -= this.tunnelDepth;
      }
      const depth = Math.max(0, (10.5 - s.z) / this.tunnelDepth);
      const bend = depth * depth * 4.5;

      this.dummy.position.set(
        s.x + this.steerX * bend * 0.85,
        s.y + this.steerY * bend * 0.85,
        s.z
      );
      this.dummy.scale.set(s.scale, s.scale, streakLen);
      this.dummy.updateMatrix();
      this.starMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.starMesh.instanceMatrix.needsUpdate = true;

    // Spin floating prism reticle ahead
    this.corePrism.position.x = THREE.MathUtils.lerp(this.corePrism.position.x, this.steerX * 0.55, dt * 5);
    this.corePrism.position.y = THREE.MathUtils.lerp(this.corePrism.position.y, this.steerY * 0.55, dt * 5);
    this.corePrism.rotation.x += dt * (1.2 + warp * 0.7);
    this.corePrism.rotation.y += dt * (1.7 + warp * 0.9);
    this.corePrism.scale.setScalar(1.0 + audio.bass * 0.3 + charge * 0.45);
  }

  public onClick(pointerNdc: THREE.Vector2, screenX: number, screenY: number, combo: number): void {
    this.pulseWaveZ = 8.5;
    const origin = new THREE.Vector3(pointerNdc.x * 3.6, pointerNdc.y * 2.2, 2.0);
    this.ctx.bursts.spawnBurst(origin, 52, 1.3, this.ctx.camera);
    this.ctx.sound.playBurst(combo);
    this.ctx.addCameraKick(0.36);
    this.ctx.addPulse(1.0);

    const labels = ['WARP PULSE!', 'LIGHTSPEED!', 'PRISM SONIC!', 'HYPERSPACE!', 'NOVA SURGE!'];
    this.ctx.emitInteraction({
      type: 'warp',
      label: labels[combo % labels.length],
      points: 140,
      screenX,
      screenY,
      color: '#00f5ff',
    });
  }

  public override getCameraTargetPos(elapsed: number, pointerNdc: THREE.Vector2, autoPilot: boolean): THREE.Vector3 {
    const px = autoPilot ? Math.sin(elapsed * 0.7) * 0.9 : pointerNdc.x * 0.9;
    const py = autoPilot ? Math.cos(elapsed * 0.55) * 0.6 : pointerNdc.y * 0.6;
    return new THREE.Vector3(px, py, 9.2);
  }
}
