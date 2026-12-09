import Phaser from 'phaser';
import { GROUND_Y, ZOOM, TREES } from '../config.js';

// the share of the picture's width that a shot has to cross: the canopy is a cone
const BODY = 0.7;
// the trunk sits a little into the grass, like the bushes
const ROOT_Y = GROUND_Y + 4 / ZOOM;

// pines that stand until a hit or a chopper fells them, they lie where they fell till the next round
export class Trees {
  constructor( scene ) {
    this.scene = scene;
    this.list = TREES.map(( t ) => {
      // behind the ground, which hides the foot of the trunk and the crown of a fallen tree
      const img = scene.add.image( t.x, ROOT_Y, t.tex ).setScale( 1 / ZOOM ).setDepth( 2.5 );
      // the trunk on a whole canvas pixel, so a standing tree stays sharp
      img.setOrigin( Math.round( img.width / 2 ) / img.width, 1 );
      return { img, x: t.x, isDown: false };
    });
  }

  reset() {
    for ( const t of this.list ) {
      this.scene.tweens.killTweensOf( t.img );
      t.img.setAngle( 0 );
      t.isDown = false;
    }
  }

  // the part of a standing tree that a shot or a chopper hits
  box( t ) {
    const w = t.img.displayWidth * BODY;
    return new Phaser.Geom.Rectangle( t.x - w / 2, ROOT_Y - t.img.displayHeight, w, t.img.displayHeight );
  }

  // index of a standing tree on the way from (x0, y0) to (x1, y1), -1 if none
  hitAlong( x0, y0, x1, y1 ) {
    const line = new Phaser.Geom.Line( x0, y0, x1, y1 );
    return this.list.findIndex(( t ) => !t.isDown && Phaser.Geom.Intersects.LineToRectangle( line, this.box( t )));
  }

  // index of a standing tree the rectangle overlaps, -1 if none
  touching( rect ) {
    return this.list.findIndex(( t ) => !t.isDown && Phaser.Geom.Intersects.RectangleToRectangle( rect, this.box( t )));
  }

  // indices of the standing trees closer than r to a point
  near( x, y, r ) {
    return this.list.flatMap(( t, i ) => {
      const b = this.box( t );
      const dx = x - Phaser.Math.Clamp( x, b.left, b.right );
      const dy = y - Phaser.Math.Clamp( y, b.top, b.bottom );
      return !t.isDown && dx * dx + dy * dy < r * r ? [ i ] : [];
    });
  }

  // falls about the foot of the trunk towards dir (-1 left, 1 right), the crown sinks behind the ground
  fell( i, dir, onLand ) {
    const t = this.list[ i ];
    t.isDown = true;
    this.scene.tweens.add({
      targets: t.img,
      angle: 70 * dir,
      duration: 700,
      ease: 'Bounce.out',
      onComplete: onLand,
    });
  }
}
