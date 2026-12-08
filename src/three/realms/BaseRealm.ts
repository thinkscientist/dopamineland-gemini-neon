import * as THREE from 'three';
import { AudioMetrics, InteractionEvent, PaletteConfig, RealmId } from '../../types';
import { SoundEngine } from '../../audio/SoundEngine';
import { BurstSystem } from '../BurstSystem';

export interface RealmContext {
  camera: THREE.PerspectiveCamera;
  raycaster: THREE.Raycaster;
  sound: SoundEngine;
  bursts: BurstSystem;
  glowTexture: THREE.Texture;
  starTexture: THREE.Texture;
  emitInteraction: (evt: InteractionEvent) => void;
  addCameraKick: (amount: number) => void;
  addPulse: (amount: number) => void;
}

export interface RealmUpdateState {
  dt: number;
  elapsed: number;
  audio: AudioMetrics;
  pointerNdc: THREE.Vector2;
  pointerWorld: THREE.Vector3;
  pointerSpeed: number;
  overdrive: number;
  charge: number;
  speedMult: number;
  palette: PaletteConfig;
}

export abstract class BaseRealm {
  public readonly id: RealmId;
  public readonly group = new THREE.Group();
  protected readonly ctx: RealmContext;

  constructor(id: RealmId, ctx: RealmContext) {
    this.id = id;
    this.ctx = ctx;
    this.group.visible = false;
  }

  public abstract applyPalette(palette: PaletteConfig): void;
  public abstract update(state: RealmUpdateState): void;
  public abstract onClick(pointerNdc: THREE.Vector2, screenX: number, screenY: number, combo: number): void;

  public onEnter(palette: PaletteConfig): void {
    this.group.visible = true;
    this.applyPalette(palette);
  }

  public onExit(): void {
    this.group.visible = false;
  }

  public getCameraTargetPos(elapsed: number, pointerNdc: THREE.Vector2, autoPilot: boolean): THREE.Vector3 {
    const px = autoPilot ? Math.sin(elapsed * 0.42) * 2.4 : pointerNdc.x * 2.2;
    const py = autoPilot ? Math.cos(elapsed * 0.31) * 1.3 : pointerNdc.y * 1.4;
    return new THREE.Vector3(px, py, 10.5);
  }
}
