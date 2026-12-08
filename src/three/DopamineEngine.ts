import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  AudioMetrics,
  InteractionEvent,
  PALETTES,
  PaletteId,
  REALMS,
  RealmId,
  SensorySettings,
} from '../types';
import { SoundEngine } from '../audio/SoundEngine';
import { createGlowSpriteTexture, createNeonStudioEnvMap, createStarSpriteTexture } from './ProceduralEnv';
import { createSkyDomeMaterial, DopaminePostShader } from './Shaders';
import { BurstSystem } from './BurstSystem';
import { BaseRealm, RealmContext } from './realms/BaseRealm';
import { ChromaticNectarRealm } from './realms/ChromaticNectarRealm';
import { NeonCandyRealm } from './realms/NeonCandyRealm';
import { HyperdrivePrismRealm } from './realms/HyperdrivePrismRealm';
import { SynesthesiaGardenRealm } from './realms/SynesthesiaGardenRealm';
import { OrbitalSymphonyRealm } from './realms/OrbitalSymphonyRealm';

export interface EngineCallbacks {
  onInteraction: (evt: InteractionEvent, combo: number, score: number) => void;
  onStatsUpdate: (stats: {
    dopamine: number;
    overdrive: number;
    combo: number;
    score: number;
    audio: AudioMetrics;
  }) => void;
  onRealmChanged: (realmIndex: number, paletteId: PaletteId) => void;
  onOverdriveStart: () => void;
}

export class DopamineEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private postPass: ShaderPass;
  private raycaster = new THREE.Raycaster();

  public readonly sound = new SoundEngine();
  private bursts: BurstSystem;
  private skyMat: THREE.ShaderMaterial;
  private lights: {
    key: THREE.PointLight;
    fill: THREE.PointLight;
    rim: THREE.PointLight;
    ambient: THREE.AmbientLight;
  };

  private realms: BaseRealm[] = [];
  private activeRealmIndex = 0;
  private currentPaletteId: PaletteId = 'neonCandy';

  public settings: SensorySettings = {
    bloomStrength: 0.58,
    speed: 1.0,
    chromaticAmount: 0.0024,
    intensity: 1.0,
    autoPilot: false,
    muted: false,
    palette: 'neonCandy',
  };

  // Interactive pointer & tactile states
  private pointerNdc = new THREE.Vector2(0, 0);
  private smoothPointerNdc = new THREE.Vector2(0, 0);
  private pointerWorld = new THREE.Vector3(0, 0, 0);
  private pointerSpeed = 0;
  private isHolding = false;
  private holdDuration = 0;
  private charge = 0;

  // Juice, combo & Euphoria Overdrive states
  private dopamine = 18; // 0..100
  private overdriveTimer = 0;
  private overdriveSmooth = 0;
  private combo = 0;
  private comboTimer = 0;
  private score = 0;
  private cameraKick = 0;
  private pulseAmount = 0;
  private transitionWarp = 0;
  private lastTrailEmit = 0;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private rafId = 0;
  private callbacks: EngineCallbacks;
  private started = false;
  private pointerPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#120526', 0.018);

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 200);
    this.camera.position.set(0, 0, 10.5);

    // 3. Procedural Neon Studio Reflections + Sprite Textures
    this.scene.environment = createNeonStudioEnvMap(this.renderer);
    const glowTexture = createGlowSpriteTexture(128);
    const starTexture = createStarSpriteTexture(128);

    // 4. Swirling Nebula Sky Dome
    const initialPalette = PALETTES[this.currentPaletteId];
    this.skyMat = createSkyDomeMaterial(
      new THREE.Color(initialPalette.bgDark),
      new THREE.Color(initialPalette.bgMid),
      new THREE.Color(initialPalette.primary),
      new THREE.Color(initialPalette.secondary)
    );
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 24), this.skyMat);
    this.scene.add(skyDome);

    // 5. Dynamic Tri-Color Neon Lighting Rig
    const ambient = new THREE.AmbientLight('#ffffff', 0.45);
    const key = new THREE.PointLight(initialPalette.primary, 18, 42, 1.5);
    key.position.set(6, 6, 7);
    const fill = new THREE.PointLight(initialPalette.secondary, 16, 42, 1.5);
    fill.position.set(-7, -3, 6);
    const rim = new THREE.PointLight(initialPalette.accent, 14, 42, 1.5);
    rim.position.set(0, 8, -5);
    this.scene.add(ambient, key, fill, rim);
    this.lights = { key, fill, rim, ambient };

    // 6. Burst & Cursor Trail System
    this.bursts = new BurstSystem(starTexture);
    this.scene.add(this.bursts.group);

    // 7. Post-Processing Pipeline (Render -> UnrealBloom -> DopaminePostShader)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.settings.bloomStrength,
      0.48,
      0.62
    );
    this.composer.addPass(this.bloomPass);

    this.postPass = new ShaderPass(DopaminePostShader);
    this.composer.addPass(this.postPass);

    // 8. Build the 5 Interactive Sensory Realms
    const realmCtx: RealmContext = {
      camera: this.camera,
      raycaster: this.raycaster,
      sound: this.sound,
      bursts: this.bursts,
      glowTexture,
      starTexture,
      emitInteraction: (evt) => this.handleRealmInteraction(evt),
      addCameraKick: (amt) => {
        this.cameraKick = Math.min(1.0, this.cameraKick + amt);
      },
      addPulse: (amt) => {
        this.pulseAmount = Math.min(1.4, this.pulseAmount + amt);
      },
    };

    this.realms = [
      new ChromaticNectarRealm(realmCtx),
      new NeonCandyRealm(realmCtx),
      new HyperdrivePrismRealm(realmCtx),
      new SynesthesiaGardenRealm(realmCtx),
      new OrbitalSymphonyRealm(realmCtx),
    ];

    this.realms.forEach((r) => this.scene.add(r.group));
    this.realms[0].onEnter(initialPalette);
    this.applyPalette(this.currentPaletteId);

    this.bindEvents();
    this.animate();
  }

  public async enterExperience(): Promise<void> {
    this.started = true;
    await this.sound.init();
    this.pulseAmount = 1.0;
    this.cameraKick = 0.35;
    this.bursts.spawnBurst(new THREE.Vector3(0, 0, 1.5), 75, 1.45, this.camera);
  }

  public getActiveRealmIndex(): number {
    return this.activeRealmIndex;
  }

  public switchRealm(indexOrId: number | RealmId): void {
    const nextIdx =
      typeof indexOrId === 'number'
        ? ((indexOrId % this.realms.length) + this.realms.length) % this.realms.length
        : REALMS.findIndex((r) => r.id === indexOrId);

    if (nextIdx < 0 || nextIdx === this.activeRealmIndex) return;

    this.realms[this.activeRealmIndex].onExit();
    this.activeRealmIndex = nextIdx;

    const meta = REALMS[nextIdx];
    this.currentPaletteId = meta.defaultPalette;
    this.settings.palette = meta.defaultPalette;
    const palette = PALETTES[this.currentPaletteId];

    this.realms[nextIdx].onEnter(palette);
    this.applyPalette(this.currentPaletteId);
    this.sound.setRealm(nextIdx);

    // Juicy dimensional warp transition punch!
    this.transitionWarp = 1.0;
    this.pulseAmount = 1.1;
    this.cameraKick = 0.42;
    this.bursts.spawnBurst(new THREE.Vector3(0, 0, 1), 58, 1.3, this.camera);

    this.callbacks.onRealmChanged(nextIdx, this.currentPaletteId);
  }

  public applyPalette(paletteId: PaletteId): void {
    this.currentPaletteId = paletteId;
    this.settings.palette = paletteId;
    const p = PALETTES[paletteId];

    const cPrimary = new THREE.Color(p.primary);
    const cSecondary = new THREE.Color(p.secondary);
    const cAccent = new THREE.Color(p.accent);

    this.skyMat.uniforms.uBgDark.value.set(p.bgDark);
    this.skyMat.uniforms.uBgMid.value.set(p.bgMid);
    this.skyMat.uniforms.uPrimary.value.copy(cPrimary);
    this.skyMat.uniforms.uSecondary.value.copy(cSecondary);
    (this.scene.fog as THREE.FogExp2).color.set(p.fog);

    this.lights.key.color.copy(cPrimary);
    this.lights.fill.color.copy(cSecondary);
    this.lights.rim.color.copy(cAccent);

    this.bursts.setPalette(cPrimary, cSecondary, cAccent);
    this.realms[this.activeRealmIndex].applyPalette(p);
  }

  public randomizePalette(): PaletteId {
    const keys = Object.keys(PALETTES) as PaletteId[];
    const others = keys.filter((k) => k !== this.currentPaletteId);
    const next = others[Math.floor(Math.random() * others.length)];
    this.applyPalette(next);
    this.pulseAmount = 0.7;
    this.sound.playPop(this.combo + 1, 3);
    return next;
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.sound.setMuted(muted);
  }

  public triggerOverdrive(): void {
    this.overdriveTimer = 8.5;
    this.dopamine = 100;
    this.pulseAmount = 1.35;
    this.cameraKick = 0.55;
    this.sound.playOverdrive();

    // Triple rainbow burst eruption!
    this.bursts.spawnBurst(new THREE.Vector3(0, 0, 1.5), 90, 1.7, this.camera);
    this.bursts.spawnBurst(new THREE.Vector3(-3.2, 1.4, 0), 45, 1.2, this.camera);
    this.bursts.spawnBurst(new THREE.Vector3(3.2, -1.2, 0), 45, 1.2, this.camera);

    this.callbacks.onOverdriveStart();
  }

  public triggerSpaceBurst(): void {
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    this.realms[this.activeRealmIndex].onClick(this.smoothPointerNdc, cx, cy, this.combo + 1);
  }

  public setSpaceHold(holding: boolean): void {
    if (holding) {
      this.isHolding = true;
    } else if (this.isHolding) {
      if (this.charge > 0.35) {
        this.releaseSupercharge(window.innerWidth * 0.5, window.innerHeight * 0.5);
      }
      this.isHolding = false;
      this.holdDuration = 0;
    }
  }

  private handleRealmInteraction(evt: InteractionEvent): void {
    this.combo += 1;
    this.comboTimer = 3.4;

    const multiplier = Math.min(10, 1 + Math.floor(this.combo / 3));
    const totalPoints = evt.points * multiplier * (this.overdriveTimer > 0 ? 2 : 1);
    this.score += totalPoints;

    if (this.overdriveTimer <= 0) {
      this.dopamine = Math.min(100, this.dopamine + 11 + Math.min(8, this.combo * 0.7));
      if (this.dopamine >= 100) {
        this.triggerOverdrive();
      }
    }

    this.callbacks.onInteraction(
      { ...evt, points: totalPoints },
      this.combo,
      this.score
    );
  }

  private releaseSupercharge(screenX: number, screenY: number): void {
    const power = 1.25 + this.charge * 1.1;
    this.bursts.spawnBurst(this.pointerWorld.clone(), Math.floor(75 + this.charge * 60), power, this.camera);
    this.sound.playOverdrive();
    this.cameraKick = 0.55;
    this.pulseAmount = 1.3;
    this.handleRealmInteraction({
      type: 'burst',
      label: 'SUPERNOVA RELEASE!',
      points: 260,
      screenX,
      screenY,
      color: '#ffd166',
    });
    this.charge = 0;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    window.addEventListener('resize', this.onResize);

    window.addEventListener('pointermove', (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      const dx = nx - this.pointerNdc.x;
      const dy = ny - this.pointerNdc.y;
      const dist = Math.hypot(dx, dy);
      this.pointerSpeed = Math.min(1.5, this.pointerSpeed * 0.6 + dist * 16);
      this.pointerNdc.set(nx, ny);

      // Update 3D world pointer & emit sparkle trail
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      this.raycaster.ray.intersectPlane(this.pointerPlane, this.pointerWorld);

      const now = performance.now();
      if (dist > 0.008 && now - this.lastTrailEmit > 22) {
        this.lastTrailEmit = now;
        this.bursts.emitTrailSpark(this.pointerWorld, this.overdriveSmooth);
        if (this.started && this.pointerSpeed > 0.25) {
          this.sound.playShimmer(nx, ny, this.pointerSpeed);
        }
      }
    });

    dom.addEventListener('pointerdown', (e) => {
      if (!this.started) return;
      if (e.button !== 0) return;

      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      this.pointerNdc.set(nx, ny);
      this.isHolding = true;
      this.holdDuration = 0;

      this.realms[this.activeRealmIndex].onClick(this.pointerNdc, e.clientX, e.clientY, this.combo + 1);
    });

    window.addEventListener('pointerup', (e) => {
      if (this.isHolding && this.charge > 0.42) {
        this.releaseSupercharge(e.clientX, e.clientY);
      }
      this.isHolding = false;
      this.holdDuration = 0;
    });
  }

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
  };

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);

    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    this.elapsed += dt;

    // 1. Update Charge, Overdrive & Combo Decay
    if (this.isHolding) {
      this.holdDuration += dt;
      if (this.holdDuration > 0.18) {
        this.charge = Math.min(1.0, this.charge + dt * 0.72);
      }
    } else {
      this.charge = Math.max(0, this.charge - dt * 3.5);
    }

    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
      this.dopamine = (this.overdriveTimer / 8.5) * 100;
      // Continuous celebratory micro-sparkles during Overdrive
      if (Math.random() < dt * 8) {
        const sparkPos = new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 3
        );
        this.bursts.emitTrailSpark(sparkPos, 1.0);
      }
    } else {
      this.dopamine = Math.max(8, this.dopamine - dt * 1.4);
    }
    this.overdriveSmooth = THREE.MathUtils.lerp(
      this.overdriveSmooth,
      this.overdriveTimer > 0 ? 1.0 : 0.0,
      dt * 3.5
    );

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    this.pointerSpeed *= Math.pow(0.08, dt);
    this.cameraKick *= Math.pow(0.015, dt);
    this.pulseAmount *= Math.pow(0.04, dt);
    this.transitionWarp *= Math.pow(0.03, dt);

    this.smoothPointerNdc.lerp(this.pointerNdc, dt * 7);

    // 2. Audio Analysis & Synth Modulation
    this.sound.updateModulation(this.elapsed, this.overdriveSmooth, this.charge);
    const audio = this.sound.getMetrics(this.elapsed);

    // 3. Camera Motion (Smooth Parallax + Auto-Pilot Cinema + FOV Warp + Spring Shake)
    const activeRealm = this.realms[this.activeRealmIndex];
    const targetCam = activeRealm.getCameraTargetPos(
      this.elapsed,
      this.smoothPointerNdc,
      this.settings.autoPilot
    );
    targetCam.z -= this.transitionWarp * 3.2;

    this.camera.position.lerp(targetCam, dt * 3.8);

    // Tactile camera micro-shake on clicks & supercharge
    const shakeMag = (this.cameraKick * 0.24 + this.charge * 0.07) * this.settings.intensity;
    if (shakeMag > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * shakeMag;
      this.camera.position.y += (Math.random() - 0.5) * shakeMag;
    }

    this.camera.lookAt(0, 0, this.activeRealmIndex === 2 ? -10 : 0);

    // Dynamic FOV stretch during Hyperdrive, Charge, Transition, and Overdrive!
    const targetFov =
      58 +
      this.charge * 15 +
      this.overdriveSmooth * 7 +
      this.transitionWarp * 16 +
      audio.bass * 3.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    // 4. Orbiting Dynamic Neon Lights
    const lt = this.elapsed * 0.75 * this.settings.speed;
    this.lights.key.position.set(Math.cos(lt) * 8, Math.sin(lt * 1.3) * 6, 7);
    this.lights.fill.position.set(-Math.cos(lt * 0.8) * 8, Math.cos(lt * 1.1) * 5, 6);
    this.lights.key.intensity = 17 + audio.bass * 12 + this.overdriveSmooth * 10;
    this.lights.fill.intensity = 15 + audio.mid * 10 + this.overdriveSmooth * 9;

    // 5. Update Sky Dome
    this.skyMat.uniforms.uTime.value = this.elapsed * this.settings.speed;
    this.skyMat.uniforms.uEnergy.value = audio.energy;
    this.skyMat.uniforms.uOverdrive.value = this.overdriveSmooth;

    // 6. Update Active Realm & Bursts
    activeRealm.update({
      dt,
      elapsed: this.elapsed,
      audio,
      pointerNdc: this.smoothPointerNdc,
      pointerWorld: this.pointerWorld,
      pointerSpeed: this.pointerSpeed,
      overdrive: this.overdriveSmooth,
      charge: this.charge,
      speedMult: this.settings.speed,
      palette: PALETTES[this.currentPaletteId],
    });
    this.bursts.update(dt);

    // 7. Dynamic Post-Processing (Bloom + Chromatic Aberration)
    this.bloomPass.strength = Math.min(
      1.35,
      this.settings.bloomStrength *
        (1.0 + audio.bass * 0.16 + this.pulseAmount * 0.22 + this.overdriveSmooth * 0.28 + this.charge * 0.22)
    );

    this.postPass.uniforms.uTime.value = this.elapsed;
    this.postPass.uniforms.uChromatic.value = this.settings.chromaticAmount + this.charge * 0.008;
    this.postPass.uniforms.uOverdrive.value = this.overdriveSmooth;
    this.postPass.uniforms.uPulse.value = this.pulseAmount + this.transitionWarp * 0.9;

    // 8. Render Composer
    this.composer.render();

    // 9. Notify HUD
    this.callbacks.onStatsUpdate({
      dopamine: this.dopamine,
      overdrive: this.overdriveSmooth,
      combo: this.combo,
      score: this.score,
      audio,
    });
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
