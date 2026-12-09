import Phaser from 'phaser';
import { W } from '../config.js';
import { sfx, VOICES, enraged } from '../sfx.js';
import { text } from './common.js';

const GRAWLIX = '#@!%&$*?';
// the bubble reddens as the taunts get angrier
const BUBBLE_COLORS = [ 0xfff4e6, 0xffc2ad, 0xff8a70 ];

// the voice index picked in the menu, a random one for "случайный"
export const pickVoice = ( picked ) => ( VOICES[ picked ] ? picked : Phaser.Math.Between( 0, VOICES.length - 1 ));

// speech bubbles with mumbled swearing over the two choppers
export class Taunts {
  // anchors: one object with x and y per player, lift: how high above it the bubble hangs
  constructor( scene, anchors, { lift, scale = 1 }) {
    this.scene = scene;
    this.anchors = anchors;
    this.lift = lift;
    this.scale = scale;
    this.bubbles = [ null, null ];
  }

  isBusy( i ) {
    return !!this.bubbles[ i ];
  }

  // plays the phrase in the voice with that index and shows the bubble, returns the phrase length in seconds
  say( i, voice, phrase, anger ) {
    const { scene, scale } = this;
    const pan = ( this.anchors[ i ].x / W ) * 1.6 - 0.8;
    const duration = sfx.taunt( phrase, enraged( VOICES[ voice ], anger ), pan );
    const swear = phrase.map(( word ) => word.map(() => Phaser.Utils.Array.GetRandom([ ...GRAWLIX ])).join( '' )).join( ' ' );
    const line = text( scene, 0, 0, `${ swear }!`, 26, { title: true, color: '#1c1d2b', origin: [ 0.5, 0.5 ], strokeThickness: 0, shadow: false });
    const w = line.width + 36;
    const h = 46;
    // the bubble sits outward of its chopper, the tail points back at it
    const tailX = i ? -30 : 30;
    const g = scene.add.graphics();
    g.fillStyle( BUBBLE_COLORS[ anger ], 1 );
    g.lineStyle( 3, 0x1c1d2b, 1 );
    g.fillRoundedRect( -w / 2, -h / 2, w, h, 16 );
    g.strokeRoundedRect( -w / 2, -h / 2, w, h, 16 );
    g.fillTriangle( tailX - 10, h / 2 - 2, tailX + 10, h / 2 - 2, tailX, h / 2 + 18 );
    g.lineBetween( tailX - 10, h / 2, tailX, h / 2 + 18 );
    g.lineBetween( tailX + 10, h / 2, tailX, h / 2 + 18 );

    const box = scene.add.container( 0, 0, [ g, line ]).setDepth( 45 ).setScale( scale * 0.3 );
    this.bubbles[ i ] = { box, tailX, halfW: ( w / 2 + 4 ) * scale, halfH: ( h / 2 + 4 ) * scale };
    this.update();
    scene.tweens.add({ targets: box, scale, duration: 180, ease: 'Back.out' });
    scene.time.delayedCall( duration * 1000, () => scene.tweens.add({
      targets: box, alpha: 0, scale: scale * 0.8, duration: 200, delay: 500,
      onComplete: () => {
        box.destroy();
        this.bubbles[ i ] = null;
      },
    }));
    return duration;
  }

  // keeps each bubble over its chopper and inside the screen
  update() {
    this.bubbles.forEach(( b, i ) => {
      if ( !b ) {
        return;
      }

      const a = this.anchors[ i ];
      b.box.setPosition(
        Phaser.Math.Clamp( a.x - b.tailX * this.scale, b.halfW, W - b.halfW ),
        Math.max( b.halfH, a.y - this.lift ),
      );
    });
  }
}
