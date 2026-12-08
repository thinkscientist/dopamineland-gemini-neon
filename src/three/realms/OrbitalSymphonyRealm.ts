import * as THREE from 'three';
import { PaletteConfig } from '../../types';
import { BaseRealm, RealmContext, RealmUpdateState } from './BaseRealm';

interface CrystalMonolith {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  noteIndex: number;
  glow: number;
  cooldown: number;
  angle: number;
  radius: number;
}

interface OrbitComet {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  trailLine: THREE.Line;
  trailHistory: THREE.Vector3[];
  life: number;
  maxLife: number;
}

/**
 * REALM 5: ORBITAL SYMPHONY
 * Interactive gravitational cosmic music box!
 * A glowing pulsar sun surrounded by 16 crystal chime monoliths and ringed mini-planets.
 * Clicking launches glowing energy comets that orbit under gravity and strike crystal chimes,
 * generating a living, evolving polyrhythmic 3D bell symphony!
 */
export class OrbitalSymphonyRealm extends BaseRealm {
  private pulsarMesh: THREE.Mesh;
  private pulsarCorona: THREE.Mesh;
  private monoliths: CrystalMonolith[] = [];
  private monolithMeshes: THREE.Mesh[] = [];
  private comets: OrbitComet[] = [];
  private planets: Array<{ group: THREE.Group; radius: number; speed: number; angle: number; tilt: number }> = [];
  private nebulaStars: THREE.Points;

  private readonly maxComets = 14;
  private readonly trailLen = 28;
  private clickPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  private primaryCol = new THREE.Color('#ffbe0b');
  private secondaryCol = new THREE.Color('#ff006e');
  private accentCol = new THREE.Color('#a855f7');

  constructor(ctx: RealmContext) {
    super('orbital', ctx);

    // 1. Central Harmonic Pulsar Star
    const sunGeo = new THREE.IcosahedronGeometry(1.15, 3);
    const sunMat = new THREE.MeshStandardMaterial({
      color: '#fff3c4',
      emissive: '#ffbe0b',
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.6,
    });
    this.pulsarMesh = new THREE.Mesh(sunGeo, sunMat);
    this.group.add(this.pulsarMesh);

    const coronaGeo = new THREE.TorusGeometry(1.85, 0.045, 16, 96);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: '#ff006e',
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    this.pulsarCorona = new THREE.Mesh(coronaGeo, coronaMat);
    this.group.add(this.pulsarCorona);

    // 2. 16 Suspended Crystal Chime Monoliths arranged in a golden-ratio spiral
    const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    crystalGeo.scale(0.62, 1.85, 0.62);

    for (let i = 0; i < 16; i++) {
      const goldenAngle = i * 2.39996;
      const radius = 2.6 + i * 0.24;
      const x = Math.cos(goldenAngle) * radius;
      const y = Math.sin(goldenAngle) * radius * 0.78;
      const z = Math.sin(i * 1.1) * 0.8;

      const mat = new THREE.MeshPhysicalMaterial({
        color: i % 3 === 0 ? '#ffbe0b' : i % 3 === 1 ? '#ff006e' : '#a855f7',
        emissive: i % 3 === 0 ? '#ffbe0b' : i % 3 === 1 ? '#ff006e' : '#a855f7',
        emissiveIntensity: 0.55,
        roughness: 0.06,
        metalness: 0.2,
        clearcoat: 1.0,
        iridescence: 1.0,
      });

      const mesh = new THREE.Mesh(crystalGeo, mat);
      const basePos = new THREE.Vector3(x, y, z);
      mesh.position.copy(basePos);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);

      this.group.add(mesh);
      this.monolithMeshes.push(mesh);
      this.monoliths.push({
        mesh,
        basePos,
        noteIndex: i,
        glow: 0,
        cooldown: 0,
        angle: goldenAngle,
        radius,
      });
    }

    // 3. Three Orbiting Glossy Ringed Planets in the background
    for (let i = 0; i < 3; i++) {
      const pg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.45 + i * 0.14, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: i === 0 ? '#ffbe0b' : i === 1 ? '#ff006e' : '#a855f7',
          emissive: '#220833',
          emissiveIntensity: 0.4,
          roughness: 0.12,
          metalness: 0.45,
          clearcoat: 1.0,
          iridescence: 0.9,
        })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.85 + i * 0.22, 0.04, 12, 48),
        new THREE.MeshBasicMaterial({
          color: '#ffd166',
          transparent: true,
          opacity: 0.7,
        })
      );
      ring.rotation.x = Math.PI * 0.42;
      pg.add(body);
      pg.add(ring);
      this.group.add(pg);
      this.planets.push({
        group: pg,
        radius: 6.2 + i * 1.4,
        speed: (0.28 - i * 0.05) * (i % 2 === 0 ? 1 : -1),
        angle: i * 2.1,
        tilt: (i - 1) * 0.45,
      });
    }

    // 4. Nebula Starfield
    const sCount = 340;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 26;
      sPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
      sPos[i * 3 + 2] = -3 - Math.random() * 12;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const sMat = new THREE.PointsMaterial({
      size: 0.3,
      map: ctx.starTexture,
      color: '#ffe8a3',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.nebulaStars = new THREE.Points(sGeo, sMat);
    this.group.add(this.nebulaStars);

    // Seed 3 initial orbiting comets so the music box is alive right away!
    this.spawnComet(new THREE.Vector3(3.8, 1.4, 0), new THREE.Vector3(-1.8, 4.4, 0.2), 999);
    this.spawnComet(new THREE.Vector3(-4.6, -1.6, 0.2), new THREE.Vector3(1.6, -4.1, -0.2), 999);
    this.spawnComet(new THREE.Vector3(0.5, 5.2, -0.3), new THREE.Vector3(-4.2, -0.6, 0.3), 999);
  }

  private spawnComet(origin: THREE.Vector3, velocity: THREE.Vector3, maxLife = 16): void {
    if (this.comets.length >= this.maxComets) {
      const oldest = this.comets.shift();
      if (oldest) {
        this.group.remove(oldest.mesh);
        this.group.remove(oldest.trailLine);
        oldest.trailLine.geometry.dispose();
      }
    }

    const col = this.comets.length % 2 === 0 ? this.primaryCol : this.secondaryCol;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#ffffff' })
    );
    mesh.position.copy(origin);
    this.group.add(mesh);

    const trailHistory: THREE.Vector3[] = [];
    const pts = new Float32Array(this.trailLen * 3);
    for (let i = 0; i < this.trailLen; i++) {
      trailHistory.push(origin.clone());
      pts[i * 3] = origin.x;
      pts[i * 3 + 1] = origin.y;
      pts[i * 3 + 2] = origin.z;
    }

    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const tMat = new THREE.LineBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const trailLine = new THREE.Line(tGeo, tMat);
    this.group.add(trailLine);

    this.comets.push({
      mesh,
      pos: origin.clone(),
      vel: velocity.clone(),
      trailLine,
      trailHistory,
      life: 0,
      maxLife,
    });
  }

  public applyPalette(palette: PaletteConfig): void {
    this.primaryCol.set(palette.primary);
    this.secondaryCol.set(palette.secondary);
    this.accentCol.set(palette.accent);

    const sunMat = this.pulsarMesh.material as THREE.MeshStandardMaterial;
    sunMat.emissive.copy(this.primaryCol);
    (this.pulsarCorona.material as THREE.MeshBasicMaterial).color.copy(this.secondaryCol);

    const cols = [this.primaryCol, this.secondaryCol, this.accentCol];
    this.monoliths.forEach((m, i) => {
      const mat = m.mesh.material as THREE.MeshPhysicalMaterial;
      mat.color.copy(cols[i % 3]);
      mat.emissive.copy(cols[i % 3]);
    });

    this.comets.forEach((c, i) => {
      (c.trailLine.material as THREE.LineBasicMaterial).color.copy(cols[i % 3]);
    });
    (this.nebulaStars.material as THREE.PointsMaterial).color.copy(this.accentCol);
  }

  public update(state: RealmUpdateState): void {
    const { dt, elapsed, audio, overdrive, charge, speedMult } = state;
    const t = elapsed * speedMult;

    // Pulse central star
    this.pulsarMesh.rotation.y += dt * 0.55 * speedMult;
    this.pulsarMesh.rotation.x += dt * 0.35 * speedMult;
    const sunScale = 1.0 + audio.bass * 0.25 + charge * 0.35 + overdrive * 0.16;
    this.pulsarMesh.scale.setScalar(sunScale);

    this.pulsarCorona.rotation.x = Math.sin(t * 0.6) * 0.9;
    this.pulsarCorona.rotation.y = t * 0.7;
    this.pulsarCorona.scale.setScalar(1.0 + audio.mid * 0.22 + overdrive * 0.2);

    // Gently revolve crystal monoliths
    for (const m of this.monoliths) {
      m.cooldown = Math.max(0, m.cooldown - dt);
      m.glow = Math.max(0, m.glow - dt * 1.9);

      const curAngle = m.angle + t * 0.14;
      const r = m.radius + m.glow * 0.25;
      m.mesh.position.set(
        Math.cos(curAngle) * r,
        Math.sin(curAngle) * r * 0.78,
        m.basePos.z + Math.sin(t * 1.3 + m.noteIndex) * 0.25
      );
      m.mesh.rotation.y += dt * (0.9 + m.glow * 4.5);

      const scale = 1.0 + m.glow * 0.65 + audio.high * 0.15;
      m.mesh.scale.setScalar(scale);

      const mat = m.mesh.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = 0.5 + m.glow * 3.2 + overdrive * 0.75;
    }

    // Orbit background ringed planets
    for (const p of this.planets) {
      p.angle += dt * p.speed * (1 + overdrive * 0.8) * speedMult;
      p.group.position.set(
        Math.cos(p.angle) * p.radius,
        Math.sin(p.angle) * p.radius * 0.55 + Math.sin(p.angle) * p.tilt * 2,
        -2.5 + Math.sin(p.angle) * 2.2
      );
      p.group.rotation.y += dt * 0.5;
    }

    // Update gravitational comets & check crystal chime collisions!
    const gravityStrength = 46.0 * (1 + charge * 0.9);
    for (let ci = this.comets.length - 1; ci >= 0; ci--) {
      const c = this.comets[ci];
      c.life += dt;
      if (c.life > c.maxLife) {
        this.group.remove(c.mesh);
        this.group.remove(c.trailLine);
        c.trailLine.geometry.dispose();
        this.comets.splice(ci, 1);
        continue;
      }

      // Gravitational pull toward origin (clamped min distance to prevent slingshot infinity)
      const distSq = Math.max(2.6, c.pos.lengthSq());
      const dist = Math.sqrt(distSq);
      const accel = -gravityStrength / distSq;
      c.vel.addScaledVector(c.pos, (accel / dist) * dt * speedMult);

      // Gentle orbital speed stabilizer so comets stay in hypnotic orbits
      const speed = c.vel.length();
      if (speed > 8.5) c.vel.multiplyScalar(8.5 / speed);
      if (speed < 2.8) c.vel.multiplyScalar(2.8 / Math.max(0.1, speed));

      c.pos.addScaledVector(c.vel, dt * speedMult);
      // Softly tether Z back toward orbital plane
      c.pos.z *= Math.pow(0.65, dt);
      c.mesh.position.copy(c.pos);

      // Shift ribbon trail history
      c.trailHistory.pop();
      c.trailHistory.unshift(c.pos.clone());
      const posAttr = c.trailLine.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < this.trailLen; k++) {
        const pt = c.trailHistory[k];
        posAttr.setXYZ(k, pt.x, pt.y, pt.z);
      }
      posAttr.needsUpdate = true;

      // Check chime proximity with crystals!
      for (const m of this.monoliths) {
        if (m.cooldown > 0) continue;
        if (c.pos.distanceToSquared(m.mesh.position) < 0.72) {
          m.glow = 1.0;
          m.cooldown = 0.65;
          this.ctx.sound.playChime(m.noteIndex, 0.72);
          this.ctx.bursts.spawnBurst(m.mesh.position, 14, 0.6, this.ctx.camera);
        }
      }
    }

    this.nebulaStars.rotation.z = t * 0.03;
  }

  public onClick(pointerNdc: THREE.Vector2, screenX: number, screenY: number, combo: number): void {
    this.ctx.raycaster.setFromCamera(pointerNdc, this.ctx.camera);

    // Direct tap on a crystal monolith plays it loud & launches a comet from it!
    const hits = this.ctx.raycaster.intersectObjects(this.monolithMeshes);
    if (hits.length > 0) {
      const hitMesh = hits[0].object;
      const mono = this.monoliths.find((m) => m.mesh === hitMesh);
      if (mono) {
        mono.glow = 1.4;
        const tangent = new THREE.Vector3(-mono.mesh.position.y, mono.mesh.position.x, 0)
          .normalize()
          .multiplyScalar(5.2);
        this.spawnComet(mono.mesh.position.clone(), tangent, 18);
        this.ctx.bursts.spawnBurst(mono.mesh.position, 45, 1.15, this.ctx.camera);
        this.ctx.sound.playChime(mono.noteIndex, 1.0);
        this.ctx.addCameraKick(0.22);
        this.ctx.addPulse(0.75);

        this.ctx.emitInteraction({
          type: 'chime',
          label: 'CRYSTAL HARMONIC!',
          points: 130,
          screenX,
          screenY,
          color: '#ffbe0b',
        });
        return;
      }
    }

    // Otherwise launch a luminous orbiting comet from clicked point!
    const spawnPt = new THREE.Vector3();
    this.ctx.raycaster.ray.intersectPlane(this.clickPlane, spawnPt);
    if (spawnPt.length() < 1.8) {
      spawnPt.normalize().multiplyScalar(2.6);
    }
    spawnPt.x = THREE.MathUtils.clamp(spawnPt.x, -7, 7);
    spawnPt.y = THREE.MathUtils.clamp(spawnPt.y, -4.5, 4.5);

    // Tangential orbital launch velocity
    const dir = combo % 2 === 0 ? 1 : -1;
    const tangent = new THREE.Vector3(-spawnPt.y * dir, spawnPt.x * dir, (Math.random() - 0.5) * 1.4)
      .normalize()
      .multiplyScalar(4.8 + Math.random() * 1.2);

    this.spawnComet(spawnPt, tangent, 18);
    this.ctx.bursts.spawnBurst(spawnPt, 34, 0.9, this.ctx.camera);
    this.ctx.sound.playChime(combo + 3, 0.9);
    this.ctx.addCameraKick(0.18);
    this.ctx.addPulse(0.65);

    const labels = ['COMET LAUNCH!', 'ORBIT CHIME!', 'STARLIGHT ARC!', 'COSMIC NOTE!'];
    this.ctx.emitInteraction({
      type: 'chime',
      label: labels[combo % labels.length],
      points: 110,
      screenX,
      screenY,
      color: '#ff006e',
    });
  }

  public override getCameraTargetPos(elapsed: number, pointerNdc: THREE.Vector2, autoPilot: boolean): THREE.Vector3 {
    const px = autoPilot ? Math.sin(elapsed * 0.32) * 2.2 : pointerNdc.x * 2.0;
    const py = autoPilot ? Math.cos(elapsed * 0.24) * 1.4 : pointerNdc.y * 1.4;
    return new THREE.Vector3(px, py, 11.4);
  }
}
