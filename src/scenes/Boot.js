import Phaser from 'phaser';
import { makeTextures } from '../textures.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super( 'Boot' );
  }

  async create() {
    makeTextures( this );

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
