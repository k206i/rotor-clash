import Phaser from 'phaser';
import { W, H, ZOOM } from '../config.js';
import { onKey, pollPads } from '../input.js';
import { sfx } from '../sfx.js';
import { text } from './common.js';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super( 'Pause' );
  }

  create() {
    this.cameras.main.setOrigin( 0 ).setZoom( ZOOM );
    const g = this.add.graphics();
    g.fillStyle( 0x0c0e18, 0.66 );
    g.fillRect( 0, 0, W, H );
    text( this, W / 2, H / 2 - 60, 'ПАУЗА', 84, { title: true, origin: [ 0.5, 0.5 ], strokeThickness: 8 });
    text( this, W / 2, H / 2 + 24, 'Esc — продолжить', 26, { origin: [ 0.5, 0.5 ], bold: true, color: '#ffe08a' });
    text( this, W / 2, H / 2 + 64, 'X — выйти в меню   ·   M — звук', 20, { origin: [ 0.5, 0.5 ], color: '#e8e2f0' });

    this.offKey = onKey(( code, e ) => {
      if ( e.repeat ) {
        return;
      }

      if ([ 'Escape', 'KeyP', 'Enter', 'PadStart', 'PadA' ].includes( code )) {
        this.resumeGame();

      } else if ([ 'KeyX', 'PadB' ].includes( code )) {
        this.scene.stop( 'Game' );
        this.scene.start( 'Menu' );

      } else if ( code === 'KeyM' ) {
        sfx.toggleMute();
      }
    });
    this.events.once( 'shutdown', () => this.offKey());
  }

  resumeGame() {
    this.registry.set( 'resumedAt', performance.now());
    this.scene.resume( 'Game' );
    this.scene.stop();
  }

  update( time ) {
    pollPads( time );
  }
}
