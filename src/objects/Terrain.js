import { W, H, STAMPS, MATERIALS } from '../config.js';

const CELL = 2;
const BLOCK = 8;
const PER = BLOCK / CELL;
const CRUMB = 4;   // bits this small, cut off from the rest, fall out
const TILE_W = 256;
const TILE_H = 240;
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
        const tex = scene.textures.exists( key ) ? scene.textures.get( key ) : scene.textures.createCanvas( key, TILE_W, TILE_H );
        scene.add.image( x, y, key ).setOrigin( 0 ).setDepth( 5 );
        this.tiles.push({ x, y, tex });
      }
    }

    this.full = new Uint8Array( this.cols * this.rows );
    this.colors = new Uint32Array( this.full.length );
    this.soft = new Float32Array( this.full.length );
    STAMPS.forEach(( s ) => this.stamp( s ));
    this.cells = new Uint8Array( this.full.length );
    this.blocks = new Uint8Array( this.bcols * this.brows );
    // kept as the same array: the colliders read it every frame
    this.zones = [];
    this.reset();
  }

  // the cells under a stamp's visible pixels take its material and colours
  stamp( s ) {
    const source = this.scene.textures.get( s.tex );
    const { width: w, height: h } = source.getSourceImage();
    const data = source.getContext().getImageData( 0, 0, w, h ).data;
    for ( let cy = Math.floor( s.y / CELL ); cy * CELL < s.y + h; cy++ ) {
      for ( let cx = Math.floor( s.x / CELL ); cx * CELL < s.x + w; cx++ ) {
        let alpha = 0;
        let color = 0;
        for ( let k = 0; k < CELL * CELL; k++ ) {
          const px = cx * CELL + ( k % CELL ) - s.x;
          const py = cy * CELL + Math.floor( k / CELL ) - s.y;
          const p = ( py * w + px ) * 4;
          if ( px >= 0 && py >= 0 && px < w && py < h && data[ p + 3 ] > alpha ) {
            alpha = data[ p + 3 ];
            color = ( data[ p ] << 16 ) | ( data[ p + 1 ] << 8 ) | data[ p + 2 ];
          }
        }

        // a cell with any visible pixel is solid, otherwise a thin edge could never be knocked out
        if ( alpha > 0 ) {
          const i = cy * this.cols + cx;
          this.full[ i ] = 1;
          this.colors[ i ] = color;
          this.soft[ i ] = MATERIALS[ s.material ];
        }
      }
    }
  }

  // the whole map again, for a new round
  reset() {
    for ( const t of this.tiles ) {
      const ctx = t.tex.getContext();
      ctx.clearRect( 0, 0, TILE_W, TILE_H );
      STAMPS.forEach(( s ) => ctx.drawImage( this.scene.textures.get( s.tex ).getSourceImage(), s.x - t.x, s.y - t.y ));
      t.tex.refresh();
    }

    this.cells.set( this.full );
    for ( let i = 0; i < this.blocks.length; i++ ) this.blocks[ i ] = this.isBlockSolid( i % this.bcols, Math.floor( i / this.bcols ));
    this.rebuild();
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

  // knocks out the cells of a crater, returns them as { x, y, color } for the debris
  dig( x, y, r ) {
    const gone = craterCells( x, y, r, this.soft, this.cols, this.rows ).filter(( i ) => this.cells[ i ]);
    if ( !gone.length ) {
      return [];
    }

    gone.forEach(( i ) => { this.cells[ i ] = 0; });
    // the ragged edge leaves specks hanging in the air: they fall out with the crater
    for ( const i of gone.slice()) {
      for ( const j of this.around( i )) {
        const bit = this.cells[ j ] && this.island( j );
        bit && bit.forEach(( k ) => { this.cells[ k ] = 0; gone.push( k ); });
      }
    }

    const touched = new Set();
    const out = gone.map(( i ) => {
      const px = ( i % this.cols ) * CELL;
      const py = Math.floor( i / this.cols ) * CELL;
      const t = this.tiles[ Math.floor( py / TILE_H ) * ( W / TILE_W ) + Math.floor( px / TILE_W )];
      t.tex.getContext().clearRect( px - t.x, py - t.y, CELL, CELL );
      touched.add( t );
      return { x: px + CELL / 2, y: py + CELL / 2, color: this.colors[ i ] };
    });
    touched.forEach(( t ) => t.tex.refresh());

    // a crumb can lie a few cells past the crater
    const reach = r * 1.2 * MAX_SOFT + CRUMB * CELL;
    const bx0 = Math.max( 0, Math.floor(( x - reach ) / BLOCK ));
    const bx1 = Math.min( this.bcols - 1, Math.floor(( x + reach ) / BLOCK ));
    const by0 = Math.max( 0, Math.floor(( y - reach ) / BLOCK ));
    const by1 = Math.min( this.brows - 1, Math.floor(( y + reach ) / BLOCK ));
    for ( let by = by0; by <= by1; by++ ) {
      for ( let bx = bx0; bx <= bx1; bx++ ) {
        const i = by * this.bcols + bx;
        const isSolid = this.isBlockSolid( bx, by );
        if ( isSolid !== this.blocks[ i ]) {
          this.blocks[ i ] = isSolid;
          this.isDirty = true;
        }
      }
    }

    return out;
  }

  // the 4 cells sharing a side with cell i
  around( i ) {
    const cx = i % this.cols;
    return [ i - this.cols, i + this.cols, cx > 0 ? i - 1 : -1, cx < this.cols - 1 ? i + 1 : -1 ];
  }

  // the cells joined to cell i by their sides, or null once there are more than CRUMB of them
  island( start ) {
    const bit = [ start ];
    for ( let k = 0; k < bit.length; k++ ) {
      for ( const j of this.around( bit[ k ])) {
        if ( !this.cells[ j ] || bit.includes( j )) {
          continue;
        }

        if ( bit.length === CRUMB ) {
          return null;
        }

        bit.push( j );
      }
    }

    return bit;
  }

  // called between physics steps, never from inside a collision callback
  update() {
    this.isDirty && this.rebuild();
  }

  rebuild() {
    this.isDirty = false;
    this.zones.forEach(( z ) => z.destroy());
    this.zones.length = 0;
    for ( const r of mergeBlocks( this.blocks, this.bcols, this.brows )) {
      const z = this.scene.add.zone(( r.x + r.w / 2 ) * BLOCK, ( r.y + r.h / 2 ) * BLOCK, r.w * BLOCK, r.h * BLOCK );
      this.scene.physics.add.existing( z, true );
      this.zones.push( z );
    }
  }
}
