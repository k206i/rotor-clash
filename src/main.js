import '@fontsource/russo-one/400.css';
import '@fontsource/exo-2/500.css';
import '@fontsource/exo-2/700.css';
import Phaser from 'phaser';
import { W, H, ZOOM } from './config.js';
import { BootScene } from './scenes/Boot.js';
import { MenuScene } from './scenes/Menu.js';
import { GameScene } from './scenes/Game.js';
import { PauseScene } from './scenes/Pause.js';
import { LobbyScene } from './scenes/Lobby.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  // one texture per batch: on software rendering (SwiftShader) Phaser 4 multi-texture batches lose sprite pieces
  render: { maxTextures: 1 },
  parent: 'game',
  width: W * ZOOM,
  height: H * ZOOM,
  backgroundColor: '#10131f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  dom: { createContainer: true },
  // physics steps with the frame, smooth on 144 Hz monitors
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, fixedStep: false, debug: false } },
  input: { keyboard: false, gamepad: false },
  scene: [ BootScene, MenuScene, LobbyScene, GameScene, PauseScene ],
});

// debug access from the browser console
window.__game = game;

// in a sandboxed iframe the keyboard works only while the page has focus
window.addEventListener( 'pointerdown', () => window.focus());
