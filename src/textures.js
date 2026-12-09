import { H, ZOOM, PLAYERS } from './config.js';

const OUTLINE = '#1c1d2b';

function rng( seed ) {
  return () => {
    seed |= 0; seed = ( seed + 0x6d2b79f5 ) | 0;
    let t = Math.imul( seed ^ ( seed >>> 15 ), 1 | seed );
    t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t )) ^ t;
    return (( t ^ ( t >>> 14 )) >>> 0 ) / 4294967296;
  };
}

function make( scene, key, w, h, draw ) {
  if ( scene.textures.exists( key )) {
    return;
  }

  const tex = scene.textures.createCanvas( key, w, h );
  const ctx = tex.getContext();
  draw( ctx, w, h );
  tex.refresh();
}

function radial( ctx, x, y, r, stops ) {
  const g = ctx.createRadialGradient( x, y, 0, x, y, r );
  stops.forEach(([ o, c ]) => g.addColorStop( o, c ));
  return g;
}

// faces right, 104×48, center at 52,24
function drawHeli( ctx, p ) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // skids
  ctx.strokeStyle = '#2a2b38';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo( 50, 36 ); ctx.lineTo( 47, 44 );
  ctx.moveTo( 77, 36 ); ctx.lineTo( 79, 44 );
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo( 38, 44 ); ctx.lineTo( 86, 44 );
  ctx.quadraticCurveTo( 92, 44, 94, 39 );
  ctx.stroke();

  // tail boom
  ctx.fillStyle = p.dark;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo( 12, 16 ); ctx.lineTo( 56, 14 ); ctx.lineTo( 56, 28 ); ctx.lineTo( 14, 22 );
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // boom stripe
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo( 30, 15.2 ); ctx.lineTo( 35, 15 ); ctx.lineTo( 35, 24.6 ); ctx.lineTo( 30, 23.8 );
  ctx.closePath(); ctx.fill();

  // fin
  ctx.fillStyle = p.css;
  ctx.beginPath();
  ctx.moveTo( 4, 3 ); ctx.lineTo( 13, 4 ); ctx.lineTo( 20, 18 ); ctx.lineTo( 10, 22 ); ctx.lineTo( 6, 14 );
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // stabilizer
  ctx.fillStyle = p.dark;
  ctx.beginPath();
  ctx.moveTo( 20, 21 ); ctx.lineTo( 33, 21.5 ); ctx.lineTo( 32, 25 ); ctx.lineTo( 22, 25 );
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // fuselage
  const body = ctx.createLinearGradient( 0, 10, 0, 38 );
  body.addColorStop( 0, p.light );
  body.addColorStop( 0.45, p.css );
  body.addColorStop( 1, p.dark );
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo( 44, 24 );
  ctx.bezierCurveTo( 44, 15, 52, 11, 64, 11 );
  ctx.lineTo( 76, 11 );
  ctx.bezierCurveTo( 90, 11, 99, 22, 97, 29 );
  ctx.bezierCurveTo( 96, 35, 90, 37, 82, 37 );
  ctx.lineTo( 54, 37 );
  ctx.bezierCurveTo( 47, 37, 44, 32, 44, 24 );
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // cockpit
  const glass = ctx.createLinearGradient( 70, 12, 92, 30 );
  glass.addColorStop( 0, '#e4fbff' );
  glass.addColorStop( 0.5, '#7cc6e6' );
  glass.addColorStop( 1, '#2a5b7d' );
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo( 71, 13 );
  ctx.bezierCurveTo( 84, 12, 94, 19, 95.5, 27 );
  ctx.lineTo( 79, 27 );
  ctx.quadraticCurveTo( 73, 22, 71, 13 );
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(28,29,43,0.7)';
  ctx.beginPath(); ctx.moveTo( 83, 13.5 ); ctx.lineTo( 85, 27 ); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo( 76, 15 ); ctx.quadraticCurveTo( 84, 15, 88, 19 ); ctx.stroke();

  // side window and emblem
  ctx.fillStyle = '#2a4f6a';
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect( 55, 17, 11, 7, 2 ); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath(); ctx.arc( 61, 30, 3.6, 0, Math.PI * 2 ); ctx.fill();
  ctx.fillStyle = OUTLINE;
  ctx.beginPath(); ctx.arc( 61, 30, 1.6, 0, Math.PI * 2 ); ctx.fill();

  // engine and mast
  ctx.fillStyle = '#4a4c5c'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect( 52, 6, 22, 7, 3 ); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#23242f';
  ctx.fillRect( 49, 8, 4, 4 );
  ctx.fillRect( 61, 0, 3, 7 );

  // rocket pylon and nose gun
  ctx.fillStyle = '#3b3d4a';
  ctx.beginPath(); ctx.roundRect( 56, 31, 17, 5, 2 ); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8453c';
  ctx.fillRect( 72, 32, 3, 3 );
  ctx.fillStyle = '#2b2c36';
  ctx.beginPath(); ctx.roundRect( 83, 33, 11, 4, 1.5 ); ctx.fill();
  ctx.fillRect( 93, 34, 8, 2 );
}

function drawRotorDisc( ctx, w, h ) {
  ctx.fillStyle = radial( ctx, w / 2, h / 2, w / 2, [[ 0, 'rgba(40,42,56,0.38)' ], [ 0.85, 'rgba(40,42,56,0.16)' ], [ 1, 'rgba(40,42,56,0)' ]]);
  ctx.save(); ctx.translate( w / 2, h / 2 ); ctx.scale( 1, h / w );
  ctx.beginPath(); ctx.arc( 0, 0, w / 2, 0, Math.PI * 2 ); ctx.fill();
  ctx.restore();
}

function drawBlade( ctx, w, h ) {
  const g = ctx.createLinearGradient( 0, 0, w, 0 );
  g.addColorStop( 0, 'rgba(28,29,43,0)' );
  g.addColorStop( 0.1, 'rgba(28,29,43,0.95)' );
  g.addColorStop( 0.9, 'rgba(28,29,43,0.95)' );
  g.addColorStop( 1, 'rgba(28,29,43,0)' );
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect( 0, 1, w, h - 2, 2 ); ctx.fill();
}

function drawTailRotor( ctx, w ) {
  const c = w / 2;
  ctx.fillStyle = radial( ctx, c, c, c, [[ 0, 'rgba(40,42,56,0.35)' ], [ 1, 'rgba(40,42,56,0)' ]]);
  ctx.beginPath(); ctx.arc( c, c, c, 0, Math.PI * 2 ); ctx.fill();
  ctx.strokeStyle = 'rgba(28,29,43,0.9)';
  ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo( c, 2 ); ctx.lineTo( c, w - 2 ); ctx.stroke();
  ctx.fillStyle = '#2a2b38';
  ctx.beginPath(); ctx.arc( c, c, 2.2, 0, Math.PI * 2 ); ctx.fill();
}

// the sky top down, stops as shares of the screen height
function drawSky( ctx, w, h ) {
  const g = ctx.createLinearGradient( 0, 0, 0, h );
  [[ 0, '#002b80' ], [ 0.43, '#0064e2' ], [ 0.56, '#0779f8' ], [ 0.65, '#1d88fb' ], [ 0.74, '#519dfa' ],
    [ 0.81, '#96b3f8' ], [ 0.85, '#b5bef6' ], [ 0.89, '#e4cdee' ]].forEach(([ t, c ]) => g.addColorStop( t, c ));
  ctx.fillStyle = g;
  ctx.fillRect( 0, 0, w, h );
}

// the setting sun in canvas px: a pale disc in a warm glow
function drawSun( ctx, w ) {
  const c = w / 2;
  ctx.fillStyle = radial( ctx, c, c, c, [[ 0.24, 'rgba(255,205,150,0.9)' ], [ 0.4, 'rgba(255,190,170,0.5)' ], [ 0.65, 'rgba(255,190,205,0.2)' ], [ 1, 'rgba(255,190,220,0)' ]]);
  ctx.fillRect( 0, 0, w, w );
  ctx.fillStyle = '#fdf9c4';
  ctx.beginPath(); ctx.arc( c, c, 48, 0, Math.PI * 2 ); ctx.fill();
}

// central rock: 80×180 column on a 130×104 base
function drawSpire( ctx, w, h ) {
  const r = rng( 21 );
  const rock = ( x, y, ww, hh, round ) => {
    const g = ctx.createLinearGradient( x, 0, x + ww, 0 );
    g.addColorStop( 0, '#6a2f27' );
    g.addColorStop( 0.55, '#a5553b' );
    g.addColorStop( 1, '#de9064' );
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect( x, y, ww, hh, round );
    ctx.fill();
  };
  rock( 25, 0, 80, 190, [ 16, 22, 0, 0 ]);
  rock( 0, 180, 130, 104, [ 26, 30, 0, 0 ]);

  // rock layers
  ctx.strokeStyle = 'rgba(70,25,18,0.45)';
  ctx.lineWidth = 2;
  for ( let y = 18; y < h; y += 15 + r() * 10 ) {
    const inBase = y > 186;
    const x0 = inBase ? 4 : 27, x1 = inBase ? 126 : 103;
    ctx.beginPath();
    ctx.moveTo( x0, y );
    for ( let x = x0; x <= x1; x += 12 ) ctx.lineTo( x, y + ( r() - 0.5 ) * 4 );
    ctx.stroke();
  }

  // lit edge and cracks
  ctx.fillStyle = 'rgba(255,214,160,0.45)';
  ctx.fillRect( 99, 14, 4, 166 );
  ctx.fillRect( 124, 196, 4, 88 );
  ctx.fillStyle = 'rgba(255,220,170,0.5)';
  ctx.fillRect( 40, 2, 52, 3 );
  ctx.fillRect( 18, 182, 94, 3 );
  ctx.strokeStyle = 'rgba(50,18,14,0.6)';
  ctx.lineWidth = 1.5;
  for ( let i = 0; i < 7; i++ ) {
    let x = 30 + r() * 70, y = r() * h;
    ctx.beginPath(); ctx.moveTo( x, y );
    for ( let k = 0; k < 4; k++ ) { x += ( r() - 0.5 ) * 10; y += 6 + r() * 8; ctx.lineTo( x, y ); }
    ctx.stroke();
  }

  // scree at the base
  for ( let i = 0; i < 9; i++ ) {
    ctx.fillStyle = r() < 0.5 ? '#8c4630' : '#b4643f';
    ctx.beginPath(); ctx.ellipse( 6 + r() * 118, h - 4 - r() * 6, 5 + r() * 6, 4 + r() * 3, 0, 0, Math.PI * 2 ); ctx.fill();
  }
}

function drawBunker( ctx, w, h ) {
  const g = ctx.createLinearGradient( 0, 0, 0, h );
  g.addColorStop( 0, '#a9a49a' );
  g.addColorStop( 1, '#6b675f' );
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect( 0, 12, w, h - 12, [ 6, 6, 0, 0 ]); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect( 4, 13, w - 8, 2 );
  ctx.fillStyle = '#1a1c24';
  ctx.beginPath(); ctx.roundRect( 18, 26, w - 36, 9, 3 ); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for ( let x = 30; x < w; x += 36 ) ctx.fillRect( x, 40, 2, h - 40 );

  // sandbags
  for ( let row = 0; row < 2; row++ ) {
    const y = row === 0 ? 10 : 5;
    for ( let x = 4 + row * 8; x < w - 12; x += 16 ) {
      ctx.fillStyle = row ? '#c7ab7b' : '#b59768';
      ctx.beginPath(); ctx.ellipse( x + 7, y, 8, 4.5, 0, 0, Math.PI * 2 ); ctx.fill();
      ctx.strokeStyle = 'rgba(70,50,30,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
}

function drawCrate( ctx, w, h, kind ) {
  ctx.fillStyle = '#7a6440';
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect( 1, 1, w - 2, h - 2, 3 ); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,25,10,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo( 2, h / 2 ); ctx.lineTo( w - 2, h / 2 ); ctx.stroke();
  ctx.fillStyle = kind === 'repair' ? '#f4f1e8' : '#3d4a2a';
  ctx.beginPath(); ctx.roundRect( 7, 5, w - 14, h - 10, 2 ); ctx.fill();
  if ( kind === 'repair' ) {
    ctx.fillStyle = '#e23b3b';
    ctx.fillRect( w / 2 - 2.5, 7, 5, h - 14 );
    ctx.fillRect( w / 2 - 7, h / 2 - 2.5, 14, 5 );

  } else {
    ctx.fillStyle = '#f2c230';
    ctx.beginPath();
    ctx.moveTo( w / 2 + 8, h / 2 ); ctx.lineTo( w / 2 + 3, h / 2 - 3 ); ctx.lineTo( w / 2 - 7, h / 2 - 3 );
    ctx.lineTo( w / 2 - 9, h / 2 - 6 ); ctx.lineTo( w / 2 - 9, h / 2 + 6 ); ctx.lineTo( w / 2 - 7, h / 2 + 3 );
    ctx.lineTo( w / 2 + 3, h / 2 + 3 );
    ctx.closePath(); ctx.fill();
  }
}

function drawChute( ctx, w, h ) {
  ctx.strokeStyle = 'rgba(40,40,50,0.7)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for ( const x of [ 4, w / 2 - 8, w / 2 + 8, w - 4 ]) { ctx.moveTo( x, 14 ); ctx.lineTo( w / 2, h ); }
  ctx.stroke();
  const segs = 5;
  for ( let i = 0; i < segs; i++ ) {
    ctx.fillStyle = i % 2 ? '#f4f1e8' : '#ef6a3a';
    ctx.beginPath();
    ctx.moveTo( w / 2, 16 );
    ctx.ellipse( w / 2, 16, w / 2 - 1, 14, 0, Math.PI + ( i / segs ) * Math.PI, Math.PI + (( i + 1 ) / segs ) * Math.PI );
    ctx.closePath(); ctx.fill();
  }

  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse( w / 2, 16, w / 2 - 1, 14, 0, Math.PI, Math.PI * 2 ); ctx.closePath(); ctx.stroke();
}

export function makeTextures( scene ) {
  PLAYERS.forEach(( p ) => make( scene, p.tex, 104, 48, ( ctx ) => drawHeli( ctx, p )));
  make( scene, 'rotordisc', 150, 10, drawRotorDisc );
  make( scene, 'blade', 132, 5, drawBlade );
  make( scene, 'tailrotor', 24, 24, ( ctx, w ) => drawTailRotor( ctx, w ));
  make( scene, 'sky', 1, H * ZOOM, drawSky );
  make( scene, 'sun', 400, 400, drawSun );
  make( scene, 'spire', 130, 284, drawSpire );
  make( scene, 'bunker', 140, 64, drawBunker );
  make( scene, 'crate-repair', 30, 26, ( ctx, w, h ) => drawCrate( ctx, w, h, 'repair' ));
  make( scene, 'crate-rockets', 30, 26, ( ctx, w, h ) => drawCrate( ctx, w, h, 'rockets' ));
  make( scene, 'chute', 56, 40, drawChute );
  make( scene, 'chip', 2, 2, ( ctx ) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect( 0, 0, 2, 2 );
  });

  make( scene, 'bullet', 18, 4, ( ctx, w, h ) => {
    const g = ctx.createLinearGradient( 0, 0, w, 0 );
    g.addColorStop( 0, 'rgba(255,200,80,0)' );
    g.addColorStop( 0.7, 'rgba(255,230,140,0.9)' );
    g.addColorStop( 1, '#fffbe8' );
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect( 0, 0.5, w, h - 1, 1.5 ); ctx.fill();
  });
  make( scene, 'rocket', 26, 9, ( ctx ) => {
    ctx.fillStyle = '#2a2b38';
    ctx.beginPath(); ctx.moveTo( 1, 0 ); ctx.lineTo( 8, 3 ); ctx.lineTo( 8, 6 ); ctx.lineTo( 1, 9 ); ctx.fill();
    ctx.fillStyle = '#e9e6dd';
    ctx.fillRect( 4, 2.5, 15, 4 );
    ctx.fillStyle = '#e8453c';
    ctx.beginPath(); ctx.moveTo( 19, 2.5 ); ctx.lineTo( 26, 4.5 ); ctx.lineTo( 19, 6.5 ); ctx.fill();
  });
  make( scene, 'puff', 32, 32, ( ctx, w ) => {
    ctx.fillStyle = radial( ctx, w / 2, w / 2, w / 2, [[ 0, 'rgba(255,255,255,1)' ], [ 0.5, 'rgba(255,255,255,0.6)' ], [ 1, 'rgba(255,255,255,0)' ]]);
    ctx.fillRect( 0, 0, w, w );
  });
  make( scene, 'spark', 8, 8, ( ctx, w ) => {
    ctx.fillStyle = radial( ctx, w / 2, w / 2, w / 2, [[ 0, '#ffffff' ], [ 0.4, 'rgba(255,240,180,0.9)' ], [ 1, 'rgba(255,200,100,0)' ]]);
    ctx.fillRect( 0, 0, w, w );
  });
  make( scene, 'flash', 96, 96, ( ctx, w ) => {
    ctx.fillStyle = radial( ctx, w / 2, w / 2, w / 2, [[ 0, 'rgba(255,255,240,1)' ], [ 0.3, 'rgba(255,220,140,0.8)' ], [ 1, 'rgba(255,140,60,0)' ]]);
    ctx.fillRect( 0, 0, w, w );
  });
  make( scene, 'muzzle', 20, 14, ( ctx, w, h ) => {
    ctx.fillStyle = radial( ctx, 4, h / 2, w, [[ 0, '#fffbe8' ], [ 0.4, 'rgba(255,210,100,0.9)' ], [ 1, 'rgba(255,150,50,0)' ]]);
    ctx.beginPath();
    ctx.moveTo( 0, h / 2 - 3 ); ctx.lineTo( w, h / 2 ); ctx.lineTo( 0, h / 2 + 3 );
    ctx.moveTo( 2, h / 2 ); ctx.lineTo( w * 0.6, 0 ); ctx.lineTo( 6, h / 2 ); ctx.lineTo( w * 0.6, h );
    ctx.fill();
  });
  make( scene, 'chunk', 7, 6, ( ctx ) => {
    ctx.fillStyle = '#2f2f38';
    ctx.beginPath(); ctx.moveTo( 0, 2 ); ctx.lineTo( 4, 0 ); ctx.lineTo( 7, 3 ); ctx.lineTo( 3, 6 ); ctx.fill();
  });
}
