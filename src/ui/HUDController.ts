import {
  AudioMetrics,
  InteractionEvent,
  PALETTES,
  PaletteId,
  REALMS,
} from '../types';
import { DopamineEngine } from '../three/DopamineEngine';

/**
 * Tactile Glassmorphic HUD Controller for Dopamine Land:
 * - Atmospheric "Enter Dopamine Land" launch overlay (over live shimmering 3D backdrop)
 * - Floating top bar with iridescent wordmark, live audio visualizer canvas, score, overdrive boost, sound toggle & Sensory Tuner
 * - Floating bottom dock with the 5 interactive Realms + realm hint banner
 * - Juicy floating combo / burst text popups + Overdrive banner + luminous custom cursor halo
 */
export class HUDController {
  private engine: DopamineEngine;
  private uiHidden = false;
  private tunerOpen = false;

  // DOM References
  private entryOverlay: HTMLElement;
  private hudRoot: HTMLElement;
  private realmDock: HTMLElement;
  private realmTitleEl: HTMLElement;
  private realmHintEl: HTMLElement;
  private dopamineFillEl: HTMLElement;
  private dopaminePctEl: HTMLElement;
  private scoreEl: HTMLElement;
  private comboBadgeEl: HTMLElement;
  private comboCountEl: HTMLElement;
  private overdriveBannerEl: HTMLElement;
  private popupLayerEl: HTMLElement;
  private eqCanvas: HTMLCanvasElement;
  private eqCtx: CanvasRenderingContext2D;
  private muteBtn: HTMLButtonElement;
  private autoPilotBtn: HTMLButtonElement;
  private tunerBtn: HTMLButtonElement;
  private tunerDrawer: HTMLElement;
  private paletteGrid: HTMLElement;
  private boostBtn: HTMLButtonElement;
  private cursorHalo: HTMLElement;

  private realmButtons: HTMLButtonElement[] = [];
  private paletteButtons: Map<PaletteId, HTMLButtonElement> = new Map();
  private cursorX = window.innerWidth / 2;
  private cursorY = window.innerHeight / 2;
  private smoothCursorX = window.innerWidth / 2;
  private smoothCursorY = window.innerHeight / 2;

  constructor(engine: DopamineEngine) {
    this.engine = engine;

    this.entryOverlay = document.getElementById('entry-overlay')!;
    this.hudRoot = document.getElementById('hud-root')!;
    this.realmDock = document.getElementById('realm-dock')!;
    this.realmTitleEl = document.getElementById('realm-title')!;
    this.realmHintEl = document.getElementById('realm-hint')!;
    this.dopamineFillEl = document.getElementById('dopamine-fill')!;
    this.dopaminePctEl = document.getElementById('dopamine-pct')!;
    this.scoreEl = document.getElementById('score-value')!;
    this.comboBadgeEl = document.getElementById('combo-badge')!;
    this.comboCountEl = document.getElementById('combo-count')!;
    this.overdriveBannerEl = document.getElementById('overdrive-banner')!;
    this.popupLayerEl = document.getElementById('popup-layer')!;
    this.eqCanvas = document.getElementById('eq-canvas') as HTMLCanvasElement;
    this.eqCtx = this.eqCanvas.getContext('2d')!;
    this.muteBtn = document.getElementById('btn-mute') as HTMLButtonElement;
    this.autoPilotBtn = document.getElementById('btn-autopilot') as HTMLButtonElement;
    this.tunerBtn = document.getElementById('btn-tuner') as HTMLButtonElement;
    this.tunerDrawer = document.getElementById('tuner-drawer')!;
    this.paletteGrid = document.getElementById('palette-grid')!;
    this.boostBtn = document.getElementById('btn-boost') as HTMLButtonElement;
    this.cursorHalo = document.getElementById('cursor-halo')!;

    this.buildRealmDock();
    this.buildPaletteSwatches();
    this.bindControls();
    this.updateRealmUI(0, REALMS[0].defaultPalette);
    this.animateCursor();
  }

  private buildRealmDock(): void {
    this.realmDock.innerHTML = '';
    REALMS.forEach((realm, idx) => {
      const btn = document.createElement('button');
      btn.className = 'realm-pill';
      btn.dataset.realm = realm.id;
      btn.innerHTML = `
        <span class="realm-key">${idx + 1}</span>
        <span class="realm-icon">${realm.icon}</span>
        <span class="realm-label">${realm.shortName}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.engine.switchRealm(idx);
      });
      this.realmDock.appendChild(btn);
      this.realmButtons.push(btn);
    });
  }

  private buildPaletteSwatches(): void {
    this.paletteGrid.innerHTML = '';
    (Object.keys(PALETTES) as PaletteId[]).forEach((pid) => {
      const pal = PALETTES[pid];
      const btn = document.createElement('button');
      btn.className = 'palette-chip';
      btn.title = pal.name;
      btn.innerHTML = `
        <span class="swatch-dots">
          <i style="background:${pal.swatch[0]}"></i>
          <i style="background:${pal.swatch[1]}"></i>
          <i style="background:${pal.swatch[2]}"></i>
        </span>
        <span>${pal.name}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.engine.applyPalette(pid);
        this.highlightPalette(pid);
      });
      this.paletteGrid.appendChild(btn);
      this.paletteButtons.set(pid, btn);
    });
  }

  private bindControls(): void {
    // Enter Experience Button
    const enterBtn = document.getElementById('btn-enter')!;
    enterBtn.addEventListener('click', async () => {
      await this.engine.enterExperience();
      this.entryOverlay.classList.add('entered');
      this.hudRoot.classList.add('visible');
      setTimeout(() => {
        this.entryOverlay.style.display = 'none';
      }, 750);
    });

    // Sound Mute Toggle
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !this.engine.settings.muted;
      this.engine.setMuted(next);
      this.updateMuteUI(next);
    });

    // Cinema Auto-Pilot Toggle
    this.autoPilotBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.engine.settings.autoPilot = !this.engine.settings.autoPilot;
      this.autoPilotBtn.classList.toggle('active', this.engine.settings.autoPilot);
    });

    // Instant Overdrive Boost Button
    this.boostBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.engine.triggerOverdrive();
    });

    // Sensory Tuner Drawer Toggle
    this.tunerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.tunerOpen = !this.tunerOpen;
      this.tunerDrawer.classList.toggle('open', this.tunerOpen);
      this.tunerBtn.classList.toggle('active', this.tunerOpen);
    });

    // Hide UI button inside tuner
    document.getElementById('btn-hide-ui')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleUIHidden();
    });

    // Randomize Palette button
    document.getElementById('btn-rand-palette')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const pid = this.engine.randomizePalette();
      this.highlightPalette(pid);
    });

    // Sliders
    const bloomSlider = document.getElementById('slider-bloom') as HTMLInputElement;
    bloomSlider.addEventListener('input', () => {
      this.engine.settings.bloomStrength = parseFloat(bloomSlider.value);
    });

    const speedSlider = document.getElementById('slider-speed') as HTMLInputElement;
    speedSlider.addEventListener('input', () => {
      this.engine.settings.speed = parseFloat(speedSlider.value);
    });

    const chromaSlider = document.getElementById('slider-chroma') as HTMLInputElement;
    chromaSlider.addEventListener('input', () => {
      this.engine.settings.chromaticAmount = parseFloat(chromaSlider.value);
    });

    // Prevent clicks on HUD glass panels from firing 3D canvas bursts
    this.tunerDrawer.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (this.entryOverlay.style.display !== 'none' && !this.entryOverlay.classList.contains('entered')) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          enterBtn.click();
        }
        return;
      }

      if (e.key >= '1' && e.key <= '5') {
        this.engine.switchRealm(parseInt(e.key, 10) - 1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          this.engine.triggerSpaceBurst();
          this.engine.setSpaceHold(true);
        }
      } else if (e.key.toLowerCase() === 'm') {
        const next = !this.engine.settings.muted;
        this.engine.setMuted(next);
        this.updateMuteUI(next);
      } else if (e.key.toLowerCase() === 'h') {
        this.toggleUIHidden();
      } else if (e.key.toLowerCase() === 'r') {
        const pid = this.engine.randomizePalette();
        this.highlightPalette(pid);
      } else if (e.key.toLowerCase() === 'o') {
        this.engine.triggerOverdrive();
      } else if (e.key === 'ArrowRight') {
        this.engine.switchRealm(this.engine.getActiveRealmIndex() + 1);
      } else if (e.key === 'ArrowLeft') {
        this.engine.switchRealm(this.engine.getActiveRealmIndex() - 1);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.engine.setSpaceHold(false);
      }
    });

    // Scroll wheel smoothly cycles realms with debounce
    let lastWheel = 0;
    window.addEventListener(
      'wheel',
      (e) => {
        if (this.tunerOpen) return;
        const now = performance.now();
        if (now - lastWheel < 650 || Math.abs(e.deltaY) < 28) return;
        lastWheel = now;
        const dir = e.deltaY > 0 ? 1 : -1;
        this.engine.switchRealm(this.engine.getActiveRealmIndex() + dir);
      },
      { passive: true }
    );

    // Custom luminous cursor halo tracking
    window.addEventListener('pointermove', (e) => {
      this.cursorX = e.clientX;
      this.cursorY = e.clientY;
    });
    window.addEventListener('pointerdown', () => {
      this.cursorHalo.classList.add('pressed');
    });
    window.addEventListener('pointerup', () => {
      this.cursorHalo.classList.remove('pressed');
    });
  }

  private toggleUIHidden(): void {
    this.uiHidden = !this.uiHidden;
    this.hudRoot.classList.toggle('zen-hidden', this.uiHidden);
  }

  private updateMuteUI(muted: boolean): void {
    this.muteBtn.classList.toggle('muted', muted);
    this.muteBtn.innerHTML = muted
      ? `<span class="icon">🔇</span><span>Muted</span>`
      : `<span class="icon">🔊</span><span>Sound</span>`;
  }

  public updateRealmUI(realmIndex: number, paletteId: PaletteId): void {
    const meta = REALMS[realmIndex];
    this.realmTitleEl.textContent = `${meta.icon} ${meta.name}`;
    this.realmHintEl.textContent = meta.hint;

    this.realmButtons.forEach((btn, i) => {
      btn.classList.toggle('active', i === realmIndex);
    });
    this.highlightPalette(paletteId);
  }

  private highlightPalette(paletteId: PaletteId): void {
    const pal = PALETTES[paletteId];
    document.documentElement.style.setProperty('--accent-1', pal.primary);
    document.documentElement.style.setProperty('--accent-2', pal.secondary);
    document.documentElement.style.setProperty('--accent-3', pal.accent);

    this.paletteButtons.forEach((btn, id) => {
      btn.classList.toggle('active', id === paletteId);
    });
  }

  public spawnPopup(evt: InteractionEvent, combo: number, score: number): void {
    this.scoreEl.textContent = score.toLocaleString();

    if (combo >= 2) {
      this.comboBadgeEl.classList.add('show');
      this.comboCountEl.textContent = `x${combo}`;
      this.comboBadgeEl.classList.remove('bump');
      void this.comboBadgeEl.offsetWidth;
      this.comboBadgeEl.classList.add('bump');
    }

    if (this.uiHidden) return;

    const el = document.createElement('div');
    el.className = 'float-popup';
    el.style.left = `${evt.screenX}px`;
    el.style.top = `${evt.screenY}px`;
    el.style.setProperty('--pop-col', evt.color);
    el.innerHTML = `<span class="pop-label">${evt.label}</span><span class="pop-pts">+${evt.points}</span>`;
    this.popupLayerEl.appendChild(el);

    setTimeout(() => {
      el.remove();
    }, 950);
  }

  public showOverdriveBanner(): void {
    this.overdriveBannerEl.classList.remove('active');
    void this.overdriveBannerEl.offsetWidth;
    this.overdriveBannerEl.classList.add('active');
    setTimeout(() => {
      this.overdriveBannerEl.classList.remove('active');
    }, 2800);
  }

  public updateStats(stats: {
    dopamine: number;
    overdrive: number;
    combo: number;
    score: number;
    audio: AudioMetrics;
  }): void {
    const pct = Math.round(stats.dopamine);
    this.dopamineFillEl.style.width = `${pct}%`;
    this.dopaminePctEl.textContent = stats.overdrive > 0.2 ? 'EUPHORIA!' : `${pct}%`;
    this.hudRoot.classList.toggle('overdrive-active', stats.overdrive > 0.2);

    if (stats.combo < 2) {
      this.comboBadgeEl.classList.remove('show');
    }

    this.drawMiniEQ(stats.audio, stats.overdrive);
  }

  private drawMiniEQ(audio: AudioMetrics, overdrive: number): void {
    const w = this.eqCanvas.width;
    const h = this.eqCanvas.height;
    const ctx = this.eqCtx;
    ctx.clearRect(0, 0, w, h);

    const bars = 16;
    const gap = 2.5;
    const barW = (w - gap * (bars - 1)) / bars;
    const pal = PALETTES[this.engine.settings.palette];

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, pal.primary);
    grad.addColorStop(0.5, pal.secondary);
    grad.addColorStop(1, pal.accent);
    ctx.fillStyle = grad;

    for (let i = 0; i < bars; i++) {
      const bin = audio.bins[i * 2] || 0;
      const norm = Math.min(1, (bin / 255) * (1.05 + overdrive * 0.45));
      const bh = Math.max(3, norm * h);
      const x = i * (barW + gap);
      const y = (h - bh) * 0.5;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, bh, 2);
      ctx.fill();
    }
  }

  private animateCursor = (): void => {
    this.smoothCursorX += (this.cursorX - this.smoothCursorX) * 0.22;
    this.smoothCursorY += (this.cursorY - this.smoothCursorY) * 0.22;
    this.cursorHalo.style.transform = `translate3d(${this.smoothCursorX}px, ${this.smoothCursorY}px, 0)`;
    requestAnimationFrame(this.animateCursor);
  };
}
