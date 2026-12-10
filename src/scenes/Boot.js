import Phaser from 'phaser';
import { makeTextures } from '../textures.js';

const ART = [
  'background', 'ground', 'pad', 'cloud-1', 'cloud-2', 'cloud-3',
  'bush-1', 'bush-2', 'bush-3', 'rock-1', 'rock-2', 'rock-3', 'spire',
  'crate-repair', 'crate-rockets', 'chute', 'pine-1', 'pine-2',
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super( 'Boot' );
  }

  preload() {
    this.load.setPath( 'art/' );
    ART.forEach(( key ) => this.load.image( key ));
    // 12 frames in a row, cut from windsock.gif
    this.load.spritesheet( 'windsock', 'windsock.png', { frameWidth: 107, frameHeight: 95 });
  }

  async create() {
    makeTextures( this );
    this.anims.create({ key: 'windsock', frames: this.anims.generateFrameNumbers( 'windsock' ), frameRate: 10, repeat: -1 });

    // wait for the Cyrillic fonts, otherwise the first labels render in a system font
    const fonts = [
      '400 40px "Russo One"', '500 20px "Exo 2"', '700 20px "Exo 2"',
    ].map(( f ) => document.fonts?.load( f, 'АБВабв ABC 123' ));
    await Promise.race([
      Promise.allSettled( fonts ),
      new Promise(( r ) => setTimeout( r, 2500 )),
    ]);

    document.getElementById( 'loading' )?.remove();
    this.scene.start( 'Menu' );
  }
}
