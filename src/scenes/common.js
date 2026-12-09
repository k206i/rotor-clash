import { W, H, ZOOM, GROUND_Y, PADS, STAMPS } from '../config.js';
import { Trees } from '../objects/Trees.js';

// key and left edge in world px, kept even so the art starts on a whole canvas pixel
const DECOR = [
  [ 'rock-1', 4 ], [ 'bush-2', 232 ], [ 'rock-2', 450 ], [ 'bush-1', 516 ],
  [ 'bush-3', 722 ], [ 'rock-3', 784 ], [ 'bush-1', 998 ], [ 'rock-1', 1250 ],
];

export const FONT_TITLE = '"Russo One", "Arial Black", sans-serif';
export const FONT_UI = '"Exo 2", "Segoe UI", Arial, sans-serif';

export function text( scene, x, y, str, size, opts = {}) {
  const t = scene.add.text( x, y, str, {
    fontFamily: opts.title ? FONT_TITLE : FONT_UI,
    fontSize: `${ size }px`,
    fontStyle: opts.bold ? '700' : opts.title ? '400' : '500',
    color: opts.color || '#fff4e6',
    align: opts.align || 'left',
    stroke: opts.stroke || '#14121f',
    strokeThickness: opts.strokeThickness ?? ( opts.title ? 6 : 0 ),
    shadow: opts.shadow === false ? undefined : {
      offsetX: 0, offsetY: opts.title ? 4 : 2, color: 'rgba(10,8,20,0.55)', blur: opts.title ? 0 : 4, fill: true, stroke: !!opts.title,
    },
    lineSpacing: opts.lineSpacing || 0,
    wordWrap: opts.wrap ? { width: opts.wrap } : undefined,
  });
  t.setResolution( 2 );
  if ( opts.origin ) t.setOrigin( ...opts.origin );
  if ( opts.depth != null ) t.setDepth( opts.depth );
  return t;
}

// the art is drawn in canvas px: shown at 1 / ZOOM it lands on the screen pixel to pixel
function art( scene, key, x, y, depth ) {
  return scene.add.image( x / ZOOM, y / ZOOM, key ).setOrigin( 0 ).setScale( 1 / ZOOM ).setDepth( depth );
}

// returns a function that animates the clouds, isStatic: false when the battle draws the map as breakable terrain
export function addBackdrop( scene, isStatic = true ) {
  const ground = GROUND_Y * ZOOM;
  scene.add.image( 0, 0, 'sky' ).setOrigin( 0 ).setDisplaySize( W, H ).setDepth( 0 );
  art( scene, 'sun', 1609, 860, 0 ).setOrigin( 0.5 );
  // the mountains span the screen width, the ground hides their foot
  const mountains = scene.add.image( 0, H, 'background' ).setOrigin( 0, 1 ).setDepth( 2 );
  mountains.setScale( W / mountains.width );
  // the grass line is 32 px below the top of the ground art, the grass hides the foot of the rock behind
  art( scene, 'ground', 0, ground - 32, 3 );
  // the deck is 15 px below the top of the pad art, the lamps stick up
  PADS.forEach(( p ) => art( scene, 'pad', p.x * ZOOM, p.y * ZOOM - 15, 3 ));
  // the pole stands 21 px from the left edge of the windsock art
  art( scene, 'windsock', 206 * ZOOM - 21, ground + 4, 3 ).setOrigin( 0, 1 );
  art( scene, 'windsock', 1074 * ZOOM - 86, ground + 4, 3 ).setOrigin( 0, 1 ).setFlipX( true );
  DECOR.forEach(([ key, x ]) => art( scene, key, x * ZOOM, ground + 4, 3 ).setOrigin( 0, 1 ));

  const clouds = [];
  const rows = [[ 110, 0.95 ], [ 190, 0.8 ], [ 260, 0.7 ], [ 150, 0.6 ], [ 300, 0.85 ]];
  rows.forEach(([ y, a ], i ) => {
    const c = art( scene, `cloud-${ i % 3 + 1 }`, Math.random() * W * ZOOM, y * ZOOM, 1 ).setOrigin( 0.5 ).setAlpha( a );
    // a light blur, padded so the outline is not clipped at the edges
    c.enableFilters().filters.internal.addBlur( 0, 1, 1, 1 ).setPaddingOverride( null );
    c.speed = 5 + Math.random() * 10;
    clouds.push( c );
  });

  if ( isStatic ) {
    STAMPS.forEach(( s ) => art( scene, s.tex, s.x * ZOOM, s.y * ZOOM, 2.5 ));
    new Trees( scene );
  }

  return ( dt ) => {
    for ( const c of clouds ) {
      c.x += c.speed * dt;
      if ( c.x - c.displayWidth / 2 > W ) c.x = -c.displayWidth / 2;
    }
  };
}
