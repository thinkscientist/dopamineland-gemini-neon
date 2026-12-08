import './style.css';
import { DopamineEngine } from './three/DopamineEngine';
import { HUDController } from './ui/HUDController';

const container = document.getElementById('canvas-root');

if (container) {
  let hud: HUDController | null = null;

  const engine = new DopamineEngine(container, {
    onInteraction: (evt, combo, score) => {
      hud?.spawnPopup(evt, combo, score);
    },
    onStatsUpdate: (stats) => {
      hud?.updateStats(stats);
    },
    onRealmChanged: (realmIndex, paletteId) => {
      hud?.updateRealmUI(realmIndex, paletteId);
    },
    onOverdriveStart: () => {
      hud?.showOverdriveBanner();
    },
  });

  hud = new HUDController(engine);
}
