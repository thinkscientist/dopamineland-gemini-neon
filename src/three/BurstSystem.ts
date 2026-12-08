import * as THREE from 'three';

interface Shard {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  age: number;
  life: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  maxAge: number;
  maxScale: number;
}

/**
 * Pooled 3D Dopamine Burst System:
 * - High-gloss tumbling iridescent crystal shards (InstancedMesh)
 * - Expanding neon energy shockwave rings
 * - Luminous 3D cursor magic sparkle trail
 */
export class BurstSystem {
  public readonly group = new THREE.Group();

  private readonly maxShards = 420;
  private shardMesh: THREE.InstancedMesh;
  private shards: Shard[] = [];
  private nextShardIdx = 0;

  private shockwaves: Shockwave[] = [];
  private nextRingIdx = 0;

  // 3D Sparkle Cursor Trail
  private readonly trailCount = 72;
  private trailGeo: THREE.BufferGeometry;
  private trailPositions: Float32Array;
  private trailColors: Float32Array;
  private trailAges: Float32Array;
  private trailVels: Float32Array;
  private nextTrailIdx = 0;
  private trailPoints: THREE.Points;

  private dummy = new THREE.Object3D();
  private tempColor = new THREE.Color();
  private paletteColors: THREE.Color[] = [
    new THREE.Color('#ff2a85'),
    new THREE.Color('#00f5d4'),
    new THREE.Color('#ffd166'),
    new THREE.Color('#ffffff'),
  ];

  constructor(sparkTexture: THREE.Texture) {
    // 1. Tumbling crystal confetti shards
    const shardGeo = new THREE.OctahedronGeometry(0.18, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.12,
      metalness: 0.85,
      emissive: '#331144',
      emissiveIntensity: 0.55,
    });
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.maxShards);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.maxShards; i++) {
      this.shards.push({
        active: false,
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 0,
        age: 0,
        life: 1,
      });
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
      this.shardMesh.setColorAt(i, this.paletteColors[i % this.paletteColors.length]);
    }
    this.group.add(this.shardMesh);

    // 2. Expanding neon energy shockwaves
    const ringGeo = new THREE.TorusGeometry(1.0, 0.045, 12, 64);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#00f5d4',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        mesh,
        active: false,
        age: 0,
        maxAge: 0.9,
        maxScale: 7,
      });
    }

    // 3. 3D Pointer Magic Sparkle Trail
    this.trailPositions = new Float32Array(this.trailCount * 3);
    this.trailColors = new Float32Array(this.trailCount * 3);
    this.trailAges = new Float32Array(this.trailCount);
    this.trailVels = new Float32Array(this.trailCount * 3);
    for (let i = 0; i < this.trailCount; i++) {
      this.trailAges[i] = 99;
      this.trailPositions[i * 3 + 1] = -999;
    }

    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeo.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));

    const trailMat = new THREE.PointsMaterial({
      size: 0.46,
      map: sparkTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trailPoints = new THREE.Points(this.trailGeo, trailMat);
    this.trailPoints.frustumCulled = false;
    this.group.add(this.trailPoints);
  }

  public setPalette(primary: THREE.Color, secondary: THREE.Color, accent: THREE.Color): void {
    this.paletteColors = [
      primary.clone().multiplyScalar(1.45),
      secondary.clone().multiplyScalar(1.45),
      accent.clone().multiplyScalar(1.45),
      new THREE.Color('#ffffff').multiplyScalar(1.3),
    ];
  }

  /** Explode glossy crystal confetti & neon shockwave at a 3D world position */
  public spawnBurst(origin: THREE.Vector3, count = 48, power = 1.0, camera?: THREE.Camera): void {
    for (let i = 0; i < count; i++) {
      const idx = this.nextShardIdx;
      this.nextShardIdx = (this.nextShardIdx + 1) % this.maxShards;
      const s = this.shards[idx];

      s.active = true;
      s.pos.copy(origin);

      // Uniform spherical velocity burst
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = (2.6 + Math.random() * 6.8) * power;
      s.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * Math.sin(theta) * speed + 1.2,
        Math.cos(phi) * speed
      );

      s.rot.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      s.rotVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      s.scale = (0.55 + Math.random() * 1.15) * Math.min(1.4, power);
      s.age = 0;
      s.life = 0.85 + Math.random() * 0.95;

      const c = this.paletteColors[Math.floor(Math.random() * this.paletteColors.length)];
      this.tempColor.copy(c);
      this.shardMesh.setColorAt(idx, this.tempColor);
    }
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }

    // Spawn 1 or 2 concentric shockwave rings facing the camera
    const ringCount = power > 1.2 ? 2 : 1;
    for (let r = 0; r < ringCount; r++) {
      const sw = this.shockwaves[this.nextRingIdx];
      this.nextRingIdx = (this.nextRingIdx + 1) % this.shockwaves.length;
      sw.active = true;
      sw.age = -r * 0.08;
      sw.maxAge = 0.75 + r * 0.25;
      sw.maxScale = (4.5 + r * 2.5) * power;
      sw.mesh.position.copy(origin);
      if (camera) {
        sw.mesh.quaternion.copy(camera.quaternion);
      }
      sw.mesh.scale.setScalar(0.1);
      sw.mesh.visible = true;
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.color.copy(this.paletteColors[(this.nextRingIdx + r) % 3]);
      mat.opacity = 0.95;
    }
  }

  /** Emit a sparkling trail particle at the 3D cursor position */
  public emitTrailSpark(worldPos: THREE.Vector3, overdrive = 0): void {
    const i = this.nextTrailIdx;
    this.nextTrailIdx = (this.nextTrailIdx + 1) % this.trailCount;

    const i3 = i * 3;
    this.trailPositions[i3] = worldPos.x + (Math.random() - 0.5) * 0.16;
    this.trailPositions[i3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.16;
    this.trailPositions[i3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.16;

    this.trailVels[i3] = (Math.random() - 0.5) * 0.9;
    this.trailVels[i3 + 1] = 0.35 + Math.random() * 0.7;
    this.trailVels[i3 + 2] = (Math.random() - 0.5) * 0.9;
    this.trailAges[i] = 0;

    let c: THREE.Color;
    if (overdrive > 0.2) {
      c = this.tempColor.setHSL((performance.now() * 0.0005 + Math.random() * 0.2) % 1, 1.0, 0.65);
    } else {
      c = this.paletteColors[i % 3];
    }
    this.trailColors[i3] = Math.min(1.5, c.r);
    this.trailColors[i3 + 1] = Math.min(1.5, c.g);
    this.trailColors[i3 + 2] = Math.min(1.5, c.b);
  }

  public update(dt: number): void {
    // 1. Update tumbling crystal shards
    let needsMatrixUpdate = false;
    for (let i = 0; i < this.maxShards; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      needsMatrixUpdate = true;

      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const t = s.age / s.life;
      s.vel.multiplyScalar(Math.pow(0.24, dt)); // smooth air drag
      s.vel.y -= 1.8 * dt; // light dreamy gravity
      s.pos.addScaledVector(s.vel, dt);

      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;

      // Pop-in then smooth shrink-out
      const pop = t < 0.12 ? t / 0.12 : 1.0 - Math.pow((t - 0.12) / 0.88, 1.8);
      const sc = Math.max(0.001, s.scale * pop);

      this.dummy.position.copy(s.pos);
      this.dummy.rotation.copy(s.rot);
      this.dummy.scale.set(sc, sc * 1.5, sc);
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (needsMatrixUpdate) {
      this.shardMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age < 0) continue;
      if (sw.age >= sw.maxAge) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const p = sw.age / sw.maxAge;
      const eased = 1.0 - Math.pow(1.0 - p, 3.0);
      sw.mesh.scale.setScalar(0.2 + eased * sw.maxScale);
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1.0 - p) * 0.9;
    }

    // 3. Update cursor sparkle trail
    for (let i = 0; i < this.trailCount; i++) {
      const i3 = i * 3;
      this.trailAges[i] += dt;
      if (this.trailAges[i] > 0.72) {
        this.trailPositions[i3 + 1] = -999;
      } else {
        this.trailPositions[i3] += this.trailVels[i3] * dt;
        this.trailPositions[i3 + 1] += this.trailVels[i3 + 1] * dt;
        this.trailPositions[i3 + 2] += this.trailVels[i3 + 2] * dt;
        const fade = Math.max(0, 1.0 - this.trailAges[i] / 0.72);
        this.trailColors[i3] *= 0.96 + fade * 0.03;
        this.trailColors[i3 + 1] *= 0.96 + fade * 0.03;
        this.trailColors[i3 + 2] *= 0.96 + fade * 0.03;
      }
    }
    (this.trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.trailGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}
