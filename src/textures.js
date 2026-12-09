import { W, H, GROUND_Y, PLAYERS } from './config.js';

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

function mesas( ctx, r, { base, minH, maxH, color, step = [ 70, 180 ], gap = 0.35 }) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo( 0, H );
  ctx.lineTo( 0, base );
  let x = -40;
  while ( x < W + 60 ) {
    const wdt = step[ 0 ] + r() * ( step[ 1 ] - step[ 0 ]);
    if ( r() < gap ) {
      const hh = 8 + r() * 24;
      ctx.lineTo( x + wdt * 0.5, base - hh );
      ctx.lineTo( x + wdt, base );

    } else {
      const top = base - ( minH + r() * ( maxH - minH ));
      const slope = 14 + r() * 22;
      ctx.lineTo( x + slope * 0.4, base - ( base - top ) * 0.55 );
      ctx.lineTo( x + slope, top );
      ctx.lineTo( x + wdt - slope, top + ( r() - 0.5 ) * 6 );
      ctx.lineTo( x + wdt - slope * 0.4, base - ( base - top ) * 0.5 );
      ctx.lineTo( x + wdt, base );
    }

    x += wdt;
  }

  ctx.lineTo( W, H );
  ctx.closePath();
  ctx.fill();
}

function drawBackground( ctx ) {
  const r = rng( 7 );
  const sky = ctx.createLinearGradient( 0, 0, 0, GROUND_Y );
  sky.addColorStop( 0, '#1d3557' );
  sky.addColorStop( 0.38, '#4f7fa8' );
  sky.addColorStop( 0.7, '#e7b98a' );
  sky.addColorStop( 1, '#f6d7a3' );
  ctx.fillStyle = sky;
  ctx.fillRect( 0, 0, W, H );

  // stars up top
  for ( let i = 0; i < 70; i++ ) {
    const y = r() * 200;
    ctx.fillStyle = `rgba(255,255,255,${ ( 0.5 - y / 400 ) * r() })`;
    ctx.fillRect( r() * W, y, 1.5, 1.5 );
  }

  // sun
  ctx.fillStyle = radial( ctx, 930, 500, 300, [[ 0, 'rgba(255,226,160,0.75)' ], [ 0.3, 'rgba(255,200,130,0.3)' ], [ 1, 'rgba(255,190,120,0)' ]]);
  ctx.fillRect( 0, 0, W, H );
  ctx.fillStyle = '#ffe9b5';
  ctx.beginPath(); ctx.arc( 930, 500, 48, 0, Math.PI * 2 ); ctx.fill();

  mesas( ctx, r, { base: 600, minH: 70, maxH: 170, color: 'rgba(196,130,140,0.55)', step: [ 120, 260 ] });
  mesas( ctx, r, { base: 630, minH: 40, maxH: 120, color: '#a05e66', step: [ 90, 220 ], gap: 0.45 });
  // horizon haze
  const haze = ctx.createLinearGradient( 0, 540, 0, 650 );
  haze.addColorStop( 0, 'rgba(246,215,163,0)' );
  haze.addColorStop( 1, 'rgba(246,215,163,0.35)' );
  ctx.fillStyle = haze; ctx.fillRect( 0, 540, W, 120 );
  mesas( ctx, r, { base: GROUND_Y + 4, minH: 10, maxH: 46, color: '#6f3a47', step: [ 60, 140 ], gap: 0.6 });

  // ground
  const g = ctx.createLinearGradient( 0, GROUND_Y, 0, H );
  g.addColorStop( 0, '#d9955a' );
  g.addColorStop( 0.18, '#b8703f' );
  g.addColorStop( 1, '#7a4127' );
  ctx.fillStyle = g;
  ctx.fillRect( 0, GROUND_Y, W, H - GROUND_Y );
  ctx.fillStyle = '#efb377';
  ctx.fillRect( 0, GROUND_Y, W, 3 );
  ctx.strokeStyle = 'rgba(90,40,25,0.35)';
  ctx.lineWidth = 2;
  for ( let i = 0; i < 4; i++ ) {
    const y = GROUND_Y + 14 + i * 11;
    ctx.beginPath();
    ctx.moveTo( 0, y );
    for ( let x = 0; x <= W; x += 40 ) ctx.lineTo( x, y + Math.sin( x * 0.02 + i ) * 2.5 );
    ctx.stroke();
  }

  for ( let i = 0; i < 90; i++ ) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(80,38,22,0.5)' : 'rgba(255,210,160,0.35)';
    const s = 2 + r() * 4;
    ctx.beginPath(); ctx.ellipse( r() * W, GROUND_Y + 8 + r() * 48, s, s * 0.6, 0, 0, Math.PI * 2 ); ctx.fill();
  }

  // bushes
  for ( let i = 0; i < 26; i++ ) {
    const x = r() * W;
    if (( x > 30 && x < 190 ) || ( x > 1090 && x < 1250 )) {
      continue;
    }

    ctx.fillStyle = r() < 0.5 ? '#5d5b2c' : '#77733a';
    for ( let k = 0; k < 5; k++ ) {
      ctx.beginPath();
      ctx.ellipse( x + ( k - 2 ) * 4, GROUND_Y - 2 - r() * 3, 4, 6 + r() * 3, ( k - 2 ) * 0.3, 0, Math.PI * 2 );
      ctx.fill();
    }
  }

  drawPad( ctx, 40, 654 );
  drawPad( ctx, 1100, 654 );
  drawWindsock( ctx, 206, 1 );
  drawWindsock( ctx, 1074, -1 );
}

function drawPad( ctx, x, y ) {
  ctx.fillStyle = '#9b958c';
  ctx.fillRect( x, y, 140, 10 );
  ctx.fillStyle = '#c9c2b6';
  ctx.fillRect( x, y, 140, 2 );
  ctx.save();
  ctx.beginPath(); ctx.rect( x, y + 3, 140, 6 ); ctx.clip();
  for ( let i = -2; i < 24; i++ ) {
    ctx.fillStyle = i % 2 ? '#242530' : '#f2c230';
    ctx.beginPath();
    ctx.moveTo( x + i * 7, y + 9 ); ctx.lineTo( x + i * 7 + 7, y + 9 );
    ctx.lineTo( x + i * 7 + 13, y + 3 ); ctx.lineTo( x + i * 7 + 6, y + 3 );
    ctx.fill();
  }

  ctx.restore();
  ctx.fillStyle = '#ff5b4a';
  ctx.beginPath(); ctx.arc( x + 4, y - 2, 3, 0, Math.PI * 2 ); ctx.fill();
  ctx.fillStyle = '#62f08a';
  ctx.beginPath(); ctx.arc( x + 136, y - 2, 3, 0, Math.PI * 2 ); ctx.fill();
}

function drawWindsock( ctx, x, dir ) {
  ctx.strokeStyle = '#3a3b46'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo( x, GROUND_Y ); ctx.lineTo( x, GROUND_Y - 62 ); ctx.stroke();
  for ( let i = 0; i < 4; i++ ) {
    ctx.fillStyle = i % 2 ? '#f4f1e8' : '#f26b3a';
    const x0 = x + dir * ( i * 9 ), x1 = x + dir * (( i + 1 ) * 9 );
    const h0 = 9 - i * 1.4, h1 = 9 - ( i + 1 ) * 1.4;
    ctx.beginPath();
    ctx.moveTo( x0, GROUND_Y - 60 - h0 / 2 + i * 1.5 );
    ctx.lineTo( x1, GROUND_Y - 60 - h1 / 2 + ( i + 1 ) * 1.5 );
    ctx.lineTo( x1, GROUND_Y - 60 + h1 / 2 + ( i + 1 ) * 1.5 );
    ctx.lineTo( x0, GROUND_Y - 60 + h0 / 2 + i * 1.5 );
    ctx.fill();
  }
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

// flat-bottomed cumulus: a union of circles lit from above by the sunset
function drawCloud( ctx, w, h, seed ) {
  const r = rng( seed );
  const base = h - 8;
  const n = 5 + Math.floor( r() * 3 );
  const blobs = [];
  for ( let i = 0; i < n; i++ ) {
    const t = ( i + 0.5 ) / n;
    const rr = 14 + ( 1 - Math.abs( t - 0.5 ) * 1.6 ) * ( 16 + r() * 14 );
    blobs.push({ x: 26 + t * ( w - 52 ), y: base - rr * 0.6, r: rr });
  }

  const shape = ( dx = 0, dy = 0, k = 1 ) => {
    ctx.beginPath();
    blobs.forEach(( b ) => {
      ctx.moveTo( b.x + dx + b.r * k, b.y + dy );
      ctx.arc( b.x + dx, b.y + dy, b.r * k, 0, Math.PI * 2 );
    });
    ctx.rect( blobs[ 0 ].x, base - 18, blobs[ n - 1 ].x - blobs[ 0 ].x, 18 );
  };
  ctx.save();
  ctx.beginPath(); ctx.rect( 0, 0, w, base ); ctx.clip();
  const g = ctx.createLinearGradient( 0, base - 70, 0, base );
  g.addColorStop( 0, '#fff3e4' );
  g.addColorStop( 0.6, '#f9d6bd' );
  g.addColorStop( 1, '#e7a99a' );
  ctx.fillStyle = g;
  shape(); ctx.fill();
  // light caps on top
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  shape( -3, -5, 0.72 ); ctx.fill();
  ctx.restore();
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
  make( scene, 'bg', W, H, drawBackground );
  make( scene, 'spire', 130, 284, drawSpire );
  make( scene, 'bunker', 140, 64, drawBunker );
  [ 0, 1, 2 ].forEach(( i ) => make( scene, `cloud${ i }`, 260, 90, ( ctx, w, h ) => drawCloud( ctx, w, h, 100 + i * 17 )));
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
