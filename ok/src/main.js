// Dice Vault: Royal Run — Main Bootstrap
// Wires Yandex Games SDK v2, Web Audio Engine, ParticleSystem, GameEngine, and GameUI.

import * as sdk from './sdk.js';
import { audio } from './audio.js';
import { GameEngine } from './engine.js';
import { ParticleSystem } from './particles.js';
import { GameUI } from './ui.js';

async function bootstrap() {
  // Yandex Games compliance: block accidental right-click / long-press context menu
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  const fxCanvas = document.getElementById('fx-canvas');
  const particles = new ParticleSystem(fxCanvas);

  const engine = new GameEngine({ sdk, audio });
  const ui = new GameUI({ engine, particles, audio });

  // Pause/resume particle loop cleanly when tab blurs or ads open
  sdk.onVisibilityChange((paused) => {
    if (paused) {
      particles.pause();
    } else {
      particles.resume();
    }
  });

  // Subscribe UI to engine state and gameplay events
  engine.onEvent((evt) => ui.handleEvent(evt));
  engine.subscribe((state) => ui.render(state));

  // Initial render before async SDK/cloud hydration finishes so screen is never blank
  ui.render(engine.getState());

  try {
    await engine.init();
  } catch (err) {
    console.error('[Main] Engine init error:', err);
    sdk.loadingReady();
  }

  // Expose debug handle on window for automated QA verification
  if (typeof window !== 'undefined') {
    window.__DICE_VAULT__ = { engine, ui, sdk, audio, particles };
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
