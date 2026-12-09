import { W, H, ZOOM, STAMPS, MATERIALS, FIXED } from '../config.js';

const CELL = 2;
const DOT = CELL * ZOOM;   // a cell in canvas px: tiles and pieces hold the art at full resolution
const BLOCK = 8;
const PER = BLOCK / CELL;
const CRUMB = 4;   // bits this small, cut off from the rest, fall out
const TILE_W = 256;
const TILE_H = 240;
const FALL = 900;   // px/s², pull on a piece that lost its footing
const MAX_SOFT = Math.max( ...Object.values( MATERIALS ));

// integer noise per cell: a crater comes out the same on both screens of an online match
export function ragged( cx, cy ) {
  let h = ( Math.imul( cx, 374761393 ) + Math.imul( cy, 668265263 )) | 0;
  h = Math.imul( h ^ ( h >>> 13 ), 1274126177 );
  return (( h ^ ( h >>> 16 )) >>> 0 ) / 4294967296;
}

// cell indices inside a ragged circle around a point, shrunk by each cell's material
export function craterCells( x, y, r, soft, cols, rows ) {
  const out = [];
  const reach = r * 1.2 * MAX_SOFT;
  const c0 = Math.max( 0, Math.floor(( x - reach ) / CELL ));
  const c1 = Math.min( cols - 1, Math.floor(( x + reach ) / CELL ));
  const r0 = Math.max( 0, Math.floor(( y - reach ) / CELL ));
  const r1 = Math.min( rows - 1, Math.floor(( y + reach ) / CELL ));
  for ( let cy = r0; cy <= r1; cy++ ) {
    for ( let cx = c0; cx <= c1; cx++ ) {
      const i = cy * cols + cx;
      const dx = cx * CELL + CELL / 2 - x;
      const dy = cy * CELL + CELL / 2 - y;
      const edge = r * ( 0.7 + 0.5 * ragged( cx, cy )) * soft[ i ];
      if ( dx * dx + dy * dy < edge * edge ) out.push( i );
    }
  }

  return out;
}

// solid blocks merged into rectangles: runs along each row, then equal runs stacked,
// so a whole wall is one body and a chopper doesn't catch on the seams
export function mergeBlocks( solid, cols, rows ) {
  const rects = [];
  let open = new Map();
  for ( let y = 0; y < rows; y++ ) {
    const next = new Map();
    let x = 0;
    while ( x < cols ) {
      if ( !solid[ y * cols + x ]) {
        x++;
        continue;
      }

      const x0 = x;
      while ( x + 1 < cols && solid[ y * cols + x + 1 ]) x++;
      const key = x0 * 1000 + x;
      let r = open.get( key );
      if ( r ) {
        r.h++;

      } else {
        r = { x: x0, y, w: x - x0 + 1, h: 1 };
        rects.push( r );
      }

      next.set( key, r );
      x++;
    }

    open = next;
  }

  return rects;
}

// the breakable map in battle: 2×2 px cells that bullets and rockets knock out,
// choppers and crates bump into 8×8 px blocks that still hold at least half of their cells
export class Terrain {
  constructor( scene ) {
    this.scene = scene;
    this.cols = W / CELL;
    this.rows = H / CELL;
    this.bcols = W / BLOCK;
    this.brows = H / BLOCK;
    // the map is cut into tiles: a hit re-uploads only the ones it touched
    this.tiles = [];
    for ( let y = 0; y < H; y += TILE_H ) {
      for ( let x = 0; x < W; x += TILE_W ) {
        const key = `terrain-${ this.tiles.length }`;
        const tex = scene.textures.exists( key ) ? scene.textures.get( key ) : scene.textures.createCanvas( key, TILE_W * ZOOM, TILE_H * ZOOM );
        // between the mountains and the ground
        scene.add.image( x, y, key ).setOrigin( 0 ).setScale( 1 / ZOOM ).setDepth( 2.5 );
        this.tiles.push({ x, y, tex });
      }
    }

    const n = this.cols * this.rows;
    // the ground and pads, and the cells right against them: the map stands on these
    this.fixed = new Uint8Array( n );
    for ( const s of FIXED ) {
      for ( let cy = Math.floor( s.y / CELL ); cy * CELL < s.y + s.h && cy < this.rows; cy++ ) {
        for ( let cx = Math.floor( s.x / CELL ); cx * CELL < s.x + s.w && cx < this.cols; cx++ ) this.fixed[ cy * this.cols + cx ] = 1;
      }
    }

    this.full = new Uint8Array( n );
    this.fullColors = new Uint32Array( n );
    this.fullSoft = new Float32Array( n );
    STAMPS.forEach(( s ) => this.stamp( s ));

    this.props = [];
    for ( let i = 0; i < n; i++ ) {
      !this.fixed[ i ] && this.around( i ).some(( j ) => this.fixed[ j ]) && this.props.push( i );
    }

    // cells, colours and materials move with fallen pieces, the full ones above stay as the map was
    this.cells = new Uint8Array( n );
    this.colors = new Uint32Array( n );
    this.soft = new Float32Array( n );
    // where each falling piece will land (its id + 1), so the next one lands on top, not inside
    this.booked = new Int32Array( n );
    this.seen = new Uint8Array( n );
    this.pieces = [];
    this.blocks = new Uint8Array( this.bcols * this.brows );
    // kept as the same array: the colliders read it every frame
    this.zones = [];
    this.reset();
  }

  // the cells under a stamp's visible pixels take its material and colours,
  // the art is in canvas px: each cell reads its DOT×DOT square
  stamp( s ) {
    const img = this.scene.textures.get( s.tex ).getSourceImage();
    const { width: w, height: h } = img;
    const ctx = Object.assign( document.createElement( 'canvas' ), { width: w, height: h }).getContext( '2d' );
    ctx.drawImage( img, 0, 0 );
    const data = ctx.getImageData( 0, 0, w, h ).data;
    const ox = s.x * ZOOM;
    const oy = s.y * ZOOM;
    for ( let cy = Math.floor( oy / DOT ); cy * DOT < oy + h; cy++ ) {
      for ( let cx = Math.floor( ox / DOT ); cx * DOT < ox + w; cx++ ) {
        let alpha = 0;
        let color = 0;
        for ( let k = 0; k < DOT * DOT; k++ ) {
          const px = cx * DOT + ( k % DOT ) - ox;
          const py = cy * DOT + Math.floor( k / DOT ) - oy;
          const p = ( py * w + px ) * 4;
          if ( px >= 0 && py >= 0 && px < w && py < h && data[ p + 3 ] > alpha ) {
            alpha = data[ p + 3 ];
            color = ( data[ p ] << 16 ) | ( data[ p + 1 ] << 8 ) | data[ p + 2 ];
          }
        }

        // a cell with any visible pixel is solid, otherwise a thin edge could never be knocked out
        const i = cy * this.cols + cx;
        if ( alpha > 0 && !this.fixed[ i ]) {
          this.full[ i ] = 1;
          this.fullColors[ i ] = color;
          this.fullSoft[ i ] = MATERIALS[ s.material ];
        }
      }
    }
  }

  // the whole map again, for a new round
  reset() {
    this.pieces.forEach(( p ) => this.forget( p ));
    this.pieces = [];
    this.pieceId = 0;
    for ( const t of this.tiles ) {
      const ctx = t.tex.getContext();
      ctx.clearRect( 0, 0, TILE_W * ZOOM, TILE_H * ZOOM );
      STAMPS.forEach(( s ) => ctx.drawImage( this.scene.textures.get( s.tex ).getSourceImage(), ( s.x - t.x ) * ZOOM, ( s.y - t.y ) * ZOOM ));
      // a stamp may sit into the ground or a pad, that part is not the map and must not stay drawn
      FIXED.forEach(( f ) => ctx.clearRect(( f.x - t.x ) * ZOOM, ( f.y - t.y ) * ZOOM, f.w * ZOOM, f.h * ZOOM ));
      t.tex.refresh();
    }

    this.cells.set( this.full );
    this.colors.set( this.fullColors );
    this.soft.set( this.fullSoft );
    this.booked.fill( 0 );
    this.isDirty = true;
    this.update();
  }

  isBlockSolid( bx, by ) {
    let n = 0;
    for ( let cy = by * PER; cy < ( by + 1 ) * PER; cy++ ) {
      for ( let cx = bx * PER; cx < ( bx + 1 ) * PER; cx++ ) n += this.cells[ cy * this.cols + cx ];
    }

    return n >= PER * PER / 2 ? 1 : 0;
  }

  isSolid( x, y ) {
    const cx = Math.floor( x / CELL );
    const cy = Math.floor( y / CELL );
    return cx >= 0 && cy >= 0 && cx < this.cols && cy < this.rows && this.cells[ cy * this.cols + cx ] === 1;
  }

  // the first solid point on the way from (x0, y0) to (x1, y1): fast rockets would skip thin walls otherwise
  hitAlong( x0, y0, x1, y1 ) {
    const steps = Math.max( 1, Math.ceil( Math.hypot( x1 - x0, y1 - y0 ) / CELL ));
    for ( let i = 1; i <= steps; i++ ) {
      const x = x0 + (( x1 - x0 ) * i ) / steps;
      const y = y0 + (( y1 - y0 ) * i ) / steps;
      if ( this.isSolid( x, y )) {
        return { x, y };
      }
    }

    return null;
  }

  // knocks out the cells of a crater, returns them and the crumbs it cut off as { x, y, color } for the debris
  dig( x, y, r ) {
    const gone = craterCells( x, y, r, this.soft, this.cols, this.rows ).filter(( i ) => this.cells[ i ]);
    if ( !gone.length ) {
      return [];
    }

    const chips = this.erase( gone );
    return chips.concat( this.loosen( gone ));
  }

  // takes cells off the grid and the tiles, returns them as { x, y, color } for the debris
  erase( list ) {
    const touched = new Set();
    const out = list.map(( i ) => {
      this.cells[ i ] = 0;
      const px = ( i % this.cols ) * CELL;
      const py = Math.floor( i / this.cols ) * CELL;
      const t = this.tileAt( px, py );
      t.tex.getContext().clearRect(( px - t.x ) * ZOOM, ( py - t.y ) * ZOOM, DOT, DOT );
      touched.add( t );
      return { x: px + CELL / 2, y: py + CELL / 2, color: this.colors[ i ] };
    });
    touched.forEach(( t ) => t.tex.refresh());
    this.isDirty = true;
    return out;
  }

  tileAt( px, py ) {
    return this.tiles[ Math.floor( py / TILE_H ) * ( W / TILE_W ) + Math.floor( px / TILE_W )];
  }

  // after the cells in `near` changed: what can't reach the ground or a pad any more falls,
  // crumbs come back as { x, y, color } for the debris
  loosen( near ) {
    const seen = this.seen.fill( 0 );
    const stack = this.props.filter(( i ) => this.cells[ i ]);
    stack.forEach(( i ) => { seen[ i ] = 1; });
    while ( stack.length ) {
      for ( const j of this.around( stack.pop())) {
        if ( this.cells[ j ] && !seen[ j ]) {
          seen[ j ] = 1;
          stack.push( j );
        }
      }
    }

    // a loose piece touches a changed cell: its way to the ground went through it
    const loose = [];
    for ( const i of near ) {
      for ( const s of [ i, ...this.around( i ) ]) {
        if ( !this.cells[ s ] || seen[ s ]) {
          continue;
        }

        const piece = [ s ];
        seen[ s ] = 1;
        for ( let k = 0; k < piece.length; k++ ) {
          for ( const j of this.around( piece[ k ])) {
            if ( this.cells[ j ] && !seen[ j ]) {
              seen[ j ] = 1;
              piece.push( j );
            }
          }
        }

        loose.push({ piece, bottom: Math.max( ...piece ) });
      }
    }

    // the lowest piece goes first, the ones above it land on top
    loose.sort(( a, b ) => b.bottom - a.bottom );
    return loose.flatMap(({ piece }) => ( piece.length > CRUMB ? this.drop( piece ) : this.erase( piece )));
  }

  // cuts a piece out of the map into a picture that falls until it meets something
  drop( piece ) {
    const xs = piece.map(( i ) => i % this.cols );
    const ys = piece.map(( i ) => Math.floor( i / this.cols ));
    const c0 = Math.min( ...xs );
    const r0 = Math.min( ...ys );
    const key = `piece-${ this.pieceId }`;
    // left over when a battle was quit while it fell
    this.scene.textures.exists( key ) && this.scene.textures.remove( key );
    const tex = this.scene.textures.createCanvas( key, ( Math.max( ...xs ) - c0 + 1 ) * DOT, ( Math.max( ...ys ) - r0 + 1 ) * DOT );
    const ctx = tex.getContext();
    for ( const i of piece ) {
      const px = ( i % this.cols ) * CELL;
      const py = Math.floor( i / this.cols ) * CELL;
      const t = this.tileAt( px, py );
      ctx.drawImage( t.tex.getSourceImage(), ( px - t.x ) * ZOOM, ( py - t.y ) * ZOOM, DOT, DOT, ( px - c0 * CELL ) * ZOOM, ( py - r0 * CELL ) * ZOOM, DOT, DOT );
    }

    tex.refresh();
    this.erase( piece );
    let rows = 0;
    while ( piece.every(( i ) => this.isFree( i + ( rows + 1 ) * this.cols ))) rows++;
    piece.forEach(( i ) => { this.booked[ i + rows * this.cols ] = this.pieceId + 1; });
    this.pieces.push({
      id: this.pieceId++,
      tex,
      cells: piece,
      colors: piece.map(( i ) => this.colors[ i ]),
      soft: piece.map(( i ) => this.soft[ i ]),
      rows,
      top: r0 * CELL,
      fallen: 0,
      vy: 0,
      image: this.scene.add.image( c0 * CELL, r0 * CELL, key ).setOrigin( 0 ).setScale( 1 / ZOOM ).setDepth( 2.5 ),
    });
    return [];
  }

  isFree( i ) {
    return i < this.cells.length && !this.cells[ i ] && !this.fixed[ i ] && !this.booked[ i ];
  }

  // pieces in the air move on each screen by themselves, only the host lands them
  fall( dt ) {
    for ( const p of this.pieces ) {
      p.vy += FALL * dt;
      p.fallen = Math.min( p.rows * CELL, p.fallen + p.vy * dt );
      p.image.y = p.top + p.fallen;
    }
  }

  // ids of the pieces that reached their spot and don't wait for another piece to land under them
  landed() {
    return this.pieces.filter(( p ) => p.fallen === p.rows * CELL && p.cells.every(( i ) => {
      const below = this.booked[ i + ( p.rows + 1 ) * this.cols ];
      return !below || below === p.id + 1;
    })).map(( p ) => p.id );
  }

  // a landed piece is part of the map again: it can be shot, it holds choppers, it can fall again
  settle( id ) {
    const p = this.pieces.find(( q ) => q.id === id );
    if ( !p ) {
      return null;
    }

    this.pieces.splice( this.pieces.indexOf( p ), 1 );
    const cells = p.cells.map(( i, k ) => {
      const j = i + p.rows * this.cols;
      this.cells[ j ] = 1;
      this.colors[ j ] = p.colors[ k ];
      this.soft[ j ] = p.soft[ k ];
      this.booked[ j ] = 0;
      return j;
    });

    const img = p.tex.getSourceImage();
    const x = p.image.x;
    const y = p.top + p.rows * CELL;
    const w = img.width / ZOOM;
    const h = img.height / ZOOM;
    for ( const t of this.tiles ) {
      if ( x < t.x + TILE_W && x + w > t.x && y < t.y + TILE_H && y + h > t.y ) {
        t.tex.getContext().drawImage( img, ( x - t.x ) * ZOOM, ( y - t.y ) * ZOOM );
        t.tex.refresh();
      }
    }

    this.forget( p );
    this.isDirty = true;
    return { x: x + w / 2, y: y + h, size: cells.length, chips: this.loosen( cells ) };
  }

  forget( p ) {
    p.image.destroy();
    this.scene.textures.remove( p.tex.key );
  }

  // the 4 cells sharing a side with cell i
  around( i ) {
    const cx = i % this.cols;
    return [ i - this.cols, i + this.cols, cx > 0 ? i - 1 : -1, cx < this.cols - 1 ? i + 1 : -1 ];
  }

  // called between physics steps, never from inside a collision callback
  update() {
    if ( !this.isDirty ) {
      return;
    }

    this.isDirty = false;
    let isChanged = false;
    for ( let i = 0; i < this.blocks.length; i++ ) {
      const isSolid = this.isBlockSolid( i % this.bcols, Math.floor( i / this.bcols ));
      if ( isSolid !== this.blocks[ i ]) {
        this.blocks[ i ] = isSolid;
        isChanged = true;
      }
    }

    isChanged && this.rebuild();
  }

  rebuild() {
    this.zones.forEach(( z ) => z.destroy());
    this.zones.length = 0;
    for ( const r of mergeBlocks( this.blocks, this.bcols, this.brows )) {
      const z = this.scene.add.zone(( r.x + r.w / 2 ) * BLOCK, ( r.y + r.h / 2 ) * BLOCK, r.w * BLOCK, r.h * BLOCK );
      this.scene.physics.add.existing( z, true );
      this.zones.push( z );
    }
  }
}
