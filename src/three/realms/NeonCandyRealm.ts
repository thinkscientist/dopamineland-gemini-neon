import * as THREE from 'three';
import { PaletteConfig } from '../../types';
import { BaseRealm, RealmContext, RealmUpdateState } from './BaseRealm';

interface CandyItem {
  mesh: THREE.Mesh;
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  baseScale: number;
  scale: number;
  scaleVel: number;
  colorIndex: number;
  popCooldown: number;
  hovered: boolean;
  floatPhase: number;
}

/**
 * REALM 2: NEON CANDY CASCADE
 * Zero-G tactile playground of 42 glossy gummy-chrome capsules, twisted donuts,
 * crystal gems & soap bubbles that swirl around your cursor and POP with springy juice!
 */
export class NeonCandyRealm extends BaseRealm {
  private candies: CandyItem[] = [];
  private candyMeshes: THREE.Mesh[] = [];
  private ambientBubbles: THREE.Points;
  private paletteColors: THREE.Color[] = [
    new THREE.Color('#ff5e3a'),
    new THREE.Color('#ff2e97'),
    new THREE.Color('#ffe600'),
    new THREE.Color('#00f5d4'),
  ];

  private tempVec = new THREE.Vector3();

  constructor(ctx: RealmContext) {
    super('candy', ctx);

    const geometries = [
      new THREE.CapsuleGeometry(0.42, 0.72, 12, 24),
      new THREE.TorusGeometry(0.55, 0.24, 20, 44),
      new THREE.IcosahedronGeometry(0.62, 0),
      new THREE.TorusKnotGeometry(0.44, 0.16, 72, 16),
      new THREE.SphereGeometry(0.58, 32, 32),
      new THREE.OctahedronGeometry(0.65, 0),
    ];

    const count = 42;
    for (let i = 0; i < count; i++) {
      const geo = geometries[i % geometries.length];
      const isBubble = i % 6 === 4;

      const mat = isBubble
        ? new THREE.MeshPhysicalMaterial({
            color: '#ffffff',
            emissive: '#220a33',
            emissiveIntensity: 0.35,
            roughness: 0.04,
            metalness: 0.05,
            transmission: 0.78,
            thickness: 0.6,
            ior: 1.38,
            clearcoat: 1.0,
            iridescence: 1.0,
            iridescenceIOR: 1.33,
            transparent: true,
            opacity: 0.92,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#ff2e97',
            emissive: '#330022',
            emissiveIntensity: 0.4,
            roughness: 0.1,
            metalness: 0.25,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            iridescence: 0.85,
            iridescenceIOR: 1.5,
          });

      const mesh = new THREE.Mesh(geo, mat);

      // Arrange in a lush 3D cloud filling the viewport nicely
      const angle = (i / count) * Math.PI * 2 * 3.1;
      const radius = 1.4 + Math.sqrt(i / count) * 5.6;
      const hx = Math.cos(angle) * radius * 1.25;
      const hy = Math.sin(angle) * radius * 0.85;
      const hz = (Math.random() - 0.5) * 4.5;

      const homePos = new THREE.Vector3(hx, hy, hz);
      mesh.position.copy(homePos);
      mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);

      const baseScale = 0.68 + Math.random() * 0.62;
      mesh.scale.setScalar(baseScale);

      this.group.add(mesh);
      this.candyMeshes.push(mesh);
      this.candies.push({
        mesh,
        homePos,
        pos: homePos.clone(),
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 1.2
        ),
        baseScale,
        scale: baseScale,
        scaleVel: 0,
        colorIndex: i % 4,
        popCooldown: 0,
        hovered: false,
        floatPhase: Math.random() * Math.PI * 2,
      });
    }

    // Sugar-sparkle background particles
    const pCount = 220;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 20;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 12 - 2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.36,
      map: ctx.glowTexture,
      color: '#ffd166',
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientBubbles = new THREE.Points(pGeo, pMat);
    this.group.add(this.ambientBubbles);
  }

  public applyPalette(palette: PaletteConfig): void {
    this.paletteColors = [
      new THREE.Color(palette.primary),
      new THREE.Color(palette.secondary),
      new THREE.Color(palette.accent),
      new THREE.Color(palette.primary).lerp(new THREE.Color(palette.secondary), 0.5),
    ];

    this.candies.forEach((c) => {
      const mat = c.mesh.material as THREE.MeshPhysicalMaterial;
      const col = this.paletteColors[c.colorIndex];
      if (!mat.transparent) {
        mat.color.copy(col);
      }
      mat.emissive.copy(col).multiplyScalar(0.32);
    });
    (this.ambientBubbles.material as THREE.PointsMaterial).color.set(palette.accent);
  }

  public update(state: RealmUpdateState): void {
    const { dt, elapsed, audio, pointerNdc, pointerWorld, overdrive, charge, speedMult } = state;
    const t = elapsed * speedMult;

    // Hover detection for juicy tactile feedback
    this.ctx.raycaster.setFromCamera(pointerNdc, this.ctx.camera);
    const hoveredHits = this.ctx.raycaster.intersectObjects(this.candyMeshes);
    const hoveredMesh = hoveredHits.length > 0 ? hoveredHits[0].object : null;

    for (const c of this.candies) {
      c.hovered = c.mesh === hoveredMesh;

      if (c.popCooldown > 0) {
        c.popCooldown -= dt;
        if (c.popCooldown <= 0) {
          // Juicy elastic pop-in respawn!
          c.scale = 0.05;
          c.scaleVel = 9.5;
          c.mesh.visible = true;
        }
      }

      // Gently floating home target
      const floatX = Math.sin(t * 0.9 + c.floatPhase) * 0.45;
      const floatY = Math.cos(t * 1.15 + c.floatPhase * 1.3) * 0.45;
      const floatZ = Math.sin(t * 0.7 + c.floatPhase * 0.7) * 0.35;

      // Spring back toward home
      const dx = c.homePos.x + floatX - c.pos.x;
      const dy = c.homePos.y + floatY - c.pos.y;
      const dz = c.homePos.z + floatZ - c.pos.z;
      c.vel.x += dx * 4.8 * dt;
      c.vel.y += dy * 4.8 * dt;
      c.vel.z += dz * 4.8 * dt;

      // Magnetic cursor vortex repulsion / attraction (pull in during charge!)
      this.tempVec.subVectors(c.pos, pointerWorld);
      const dist = this.tempVec.length();
      if (dist < 4.2 && dist > 0.01) {
        const strength = (1.0 - dist / 4.2) * (charge > 0.1 ? -14.0 : 12.0);
        this.tempVec.normalize();
        c.vel.addScaledVector(this.tempVec, strength * dt);
        // Tangential swirl
        c.vel.x += -this.tempVec.y * 5.0 * dt;
        c.vel.y += this.tempVec.x * 5.0 * dt;
      }

      // Smooth viscous zero-G damping
      c.vel.multiplyScalar(Math.pow(0.14, dt));
      c.pos.addScaledVector(c.vel, dt);
      c.mesh.position.copy(c.pos);

      // Spin with momentum
      const spinMult = (1.0 + overdrive * 1.5 + (c.hovered ? 2.2 : 0)) * speedMult;
      c.mesh.rotation.x += c.rotVel.x * dt * spinMult;
      c.mesh.rotation.y += c.rotVel.y * dt * spinMult;
      c.mesh.rotation.z += c.rotVel.z * dt * spinMult;

      // Springy squash-and-stretch scale
      const targetScale =
        c.baseScale *
        (1.0 + audio.bass * 0.16 + (c.hovered ? 0.28 : 0) + overdrive * 0.12);
      const sForce = (targetScale - c.scale) * 165;
      c.scaleVel = (c.scaleVel + sForce * dt) * Math.pow(0.04, dt);
      c.scale += c.scaleVel * dt;
      const s = Math.max(0.01, c.scale);
      c.mesh.scale.setScalar(s);

      // Emissive highlight when hovered or in overdrive
      const mat = c.mesh.material as THREE.MeshPhysicalMaterial;
      const targetEmissive = c.hovered ? 1.45 : 0.35 + audio.mid * 0.45 + overdrive * 0.55;
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetEmissive, dt * 10);
    }

    this.ambientBubbles.rotation.y = t * 0.06;
    this.ambientBubbles.position.y = Math.sin(t * 0.5) * 0.5;
  }

  public onClick(pointerNdc: THREE.Vector2, screenX: number, screenY: number, combo: number): void {
    this.ctx.raycaster.setFromCamera(pointerNdc, this.ctx.camera);
    const hits = this.ctx.raycaster.intersectObjects(this.candyMeshes);

    if (hits.length > 0) {
      const hitMesh = hits[0].object as THREE.Mesh;
      const candy = this.candies.find((c) => c.mesh === hitMesh);
      if (candy) {
        // POP the candy with confetti & shockwave!
        candy.mesh.visible = false;
        candy.popCooldown = 1.65;

        // Impulse nearby candies outward
        for (const other of this.candies) {
          if (other === candy) continue;
          const diff = this.tempVec.subVectors(other.pos, candy.pos);
          const dist = diff.length();
          if (dist < 4.5 && dist > 0.01) {
            diff.normalize();
            other.vel.addScaledVector(diff, (1 - dist / 4.5) * 9.5);
            other.scaleVel += 3.5;
          }
        }

        this.ctx.bursts.spawnBurst(candy.pos, 56, 1.25, this.ctx.camera);
        this.ctx.sound.playPop(combo, candy.colorIndex);
        this.ctx.addCameraKick(0.26);
        this.ctx.addPulse(0.85);

        const popLabels = ['CANDY POP!', 'SUGAR RUSH!', 'FIZZ BLAST!', 'HYPER SWEET!', 'JUICY COMBO!'];
        const hex = '#' + this.paletteColors[candy.colorIndex].getHexString();
        this.ctx.emitInteraction({
          type: 'pop',
          label: popLabels[combo % popLabels.length],
          points: 120,
          screenX,
          screenY,
          color: hex,
        });
        return;
      }
    }

    // Clicked open space -> radial magnetic burst that bounces all nearby candies!
    const origin = new THREE.Vector3(pointerNdc.x * 5.8, pointerNdc.y * 3.5, 0);
    for (const c of this.candies) {
      const diff = this.tempVec.subVectors(c.pos, origin);
      const dist = diff.length();
      if (dist < 6.0 && dist > 0.01) {
        diff.normalize();
        c.vel.addScaledVector(diff, (1 - dist / 6.0) * 11.0);
        c.scaleVel += 4.2;
      }
    }
    this.ctx.bursts.spawnBurst(origin, 36, 0.95, this.ctx.camera);
    this.ctx.sound.playPop(combo, 2);
    this.ctx.addCameraKick(0.16);
    this.ctx.addPulse(0.55);
    this.ctx.emitInteraction({
      type: 'burst',
      label: 'BOUNCE WAVE',
      points: 75,
      screenX,
      screenY,
      color: '#ffd166',
    });
  }

  public override getCameraTargetPos(elapsed: number, pointerNdc: THREE.Vector2, autoPilot: boolean): THREE.Vector3 {
    const px = autoPilot ? Math.sin(elapsed * 0.35) * 2.0 : pointerNdc.x * 1.8;
    const py = autoPilot ? Math.cos(elapsed * 0.28) * 1.1 : pointerNdc.y * 1.2;
    return new THREE.Vector3(px, py, 11.2);
  }
}
