import { W, SOLIDS } from '../config.js';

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

// returns a function that animates the clouds
export function addBackdrop( scene ) {
  scene.add.image( 0, 0, 'bg' ).setOrigin( 0 ).setDepth( 0 );
  const clouds = [];
  const rows = [[ 110, 0.95 ], [ 190, 0.8 ], [ 260, 0.7 ], [ 150, 0.6 ], [ 300, 0.85 ]];
  rows.forEach(([ y, a ], i ) => {
    const c = scene.add.image( Math.random() * W, y, `cloud${ i % 3 }` )
      .setAlpha( a ).setScale( 0.7 + Math.random() * 0.6 ).setDepth( 1 );
    c.speed = 5 + Math.random() * 10;
    clouds.push( c );
  });

  const spire = SOLIDS.find(( s ) => s.kind === 'spire' );
  scene.add.image( 575, spire.y, 'spire' ).setOrigin( 0 ).setDepth( 5 );
  SOLIDS.filter(( s ) => s.kind === 'bunker' ).forEach(( s ) => {
    scene.add.image( s.x, s.y, 'bunker' ).setOrigin( 0 ).setDepth( 5 );
  });

  return ( dt ) => {
    for ( const c of clouds ) {
      c.x += c.speed * dt;
      if ( c.x - c.displayWidth / 2 > W ) c.x = -c.displayWidth / 2;
    }
  };
}
