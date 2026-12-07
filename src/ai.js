import { W, GROUND_Y, CEILING_Y, TUNE, PADS, SOLIDS } from './config.js';
import { MUZZLE, LAUNCHER } from './objects/Chopper.js';

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ));

const inSolid = ( x, y ) => SOLIDS.some(( r ) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h );

// free run from the hitbox edge along one axis, probed at both corners of that edge
function room( me, ux, uy ) {
  const { halfWidth: hw, halfHeight: hh } = me.hit.body;
  for ( let d = 0; d < 240; d += 6 ) {
    const isHit = ux
      ? inSolid( me.x + ux * ( hw + d ), me.y - hh + 2 ) || inSolid( me.x + ux * ( hw + d ), me.y + hh - 2 )
      : inSolid( me.x - hw + 2, me.y + uy * ( hh + d )) || inSolid( me.x + hw - 2, me.y + uy * ( hh + d ));
    if ( isHit ) {
      return d;
    }
  }

  return 240;
}

// fastest approach that still brakes to a harmless bump within d px
const safeSpeed = ( d ) => Math.sqrt( 40 * 40 + 1.4 * TUNE.thrust * d );

// stick value that closes the speed gap dv in about a quarter second
function steer( dv, gravity ) {
  const a = dv * 4 - gravity;
  return clamp( a / ( a < 0 ? TUNE.thrust + gravity : TUNE.thrust ), -1, 1 );
}

export class Bot {
  constructor( scene, me, foe ) {
    this.s = scene;
    this.me = me;
    this.foe = foe;
    this.out = { x: 0, y: 0, gun: false, rocket: false };
    this.tx = me.x;
    this.ty = me.y - 160;
    this.goal = 'fight';
    this.thinkT = 0;
    this.range = 340;
    this.weave = 45;
    this.weaveT = 0;
    this.gunT = 0;
    this.dodgeT = 0;
    this.dodgeDir = 0;
    this.rocketWas = false;
  }

  think( dt ) {
    const { me, foe, out, s } = this;
    out.gun = false;
    out.rocket = false;

    if ( !me.alive ) {
      out.x = 0;
      out.y = 0;
      return out;
    }

    this.thinkT -= dt;
    this.dodgeT -= dt;
    this.weaveT -= dt;
    this.gunT -= dt;
    if ( this.thinkT <= 0 ) {
      this.thinkT = 0.15 + Math.random() * 0.12;
      this.decide();
      this.checkThreats();
    }

    const miss = this.incoming();
    if ( miss !== null ) {
      // step off the bullet's path, away from where it passes
      this.dodgeDir = miss > 0 ? -1 : 1;
      if ( me.y > GROUND_Y - 120 ) this.dodgeDir = -1;
      if ( me.y < CEILING_Y + 80 ) this.dodgeDir = 1;
      this.dodgeT = 0.2;
    }

    const dx = foe.x - me.x;
    const facingFoe = Math.sign( dx ) === me.facing;
    let x = clamp(( this.tx - me.x ) / 250, -1, 1 );
    let y = clamp(( this.ty - me.y ) / 150, -1, 1 );
    const creep = this.goal === 'fight' && foe.alive && Math.abs( this.tx - me.x ) < 140;
    if ( creep ) {
      x = facingFoe ? clamp(( this.tx - me.x ) / 200, -0.25, 0.25 ) : Math.sign( dx ) * 0.45;

    } else if ( Math.abs( this.tx - me.x ) < 20 ) {
      x = 0;
    }

    // obstacle ahead, checked at skid level too: slow down and climb
    // near the pad its low edge would read as a wall
    if ( x && !( this.goal === 'fuel' && Math.abs( this.tx - me.x ) < 160 )) {
      const ahead = me.x + Math.sign( x ) * 95;
      if ( !s.lineClear( me.x, me.y + 20, ahead, me.y + 20 )
        || !s.lineClear( me.x, me.y - 12, ahead, me.y - 12 )
      ) {
        y = -1;
        x *= 0.3;
      }
    }

    if ( this.dodgeT > 0 ) y = this.dodgeDir;
    let vx = x * TUNE.maxV;
    let vy = y * TUNE.maxV;
    // never head for a solid faster than it can brake to a harmless bump
    if ( vx ) vx = Math.sign( vx ) * Math.min( Math.abs( vx ), safeSpeed( room( me, Math.sign( vx ), 0 )));
    if ( vy ) vy = Math.sign( vy ) * Math.min( Math.abs( vy ), safeSpeed( room( me, 0, Math.sign( vy ))));
    // x and y are the wanted speed, the controls also have to cancel the drift
    out.x = steer( vx - me.vx, 0 );
    // input weaker than 0.3 does not turn the chopper: a slow one brakes gently and keeps facing the foe,
    // a fast one brakes hard even if that turns it
    if ( creep && facingFoe && Math.abs( me.vx ) < 120 ) out.x = clamp( out.x, -0.29, 0.29 );
    out.y = steer( vy - me.vy, TUNE.gravity );

    if ( foe.alive && facingFoe && s.state === 'fight' && s.lineClear( me.x, me.y, foe.x, foe.y )) {
      const dist = Math.abs( dx );
      const t = dist / TUNE.gun.speed;
      const gunY = me.localToWorld( MUZZLE.x, MUZZLE.y ).y + me.vy * t;
      // bullets keep my vertical speed, the foe changes course often, so lead by half a second at most
      if ( dist < 800 && this.gunT <= 0 && Math.abs( gunY - foe.y - foe.vy * Math.min( t, 0.5 )) < 60 ) {
        // one shot per press: about eight presses a second, part of a burst goes wide on purpose
        out.gun = true;
        this.gunT = 0.1 + Math.random() * 0.05;
      }

      // a rocket flies along the tilted nose
      const rocketY = me.localToWorld( LAUNCHER.x, LAUNCHER.y ).y + Math.tan( me.view.rotation ) * dx;
      if ( me.rockets > 0
        && dist > 160 && dist < 650
        && Math.abs( rocketY - foe.y - foe.vy * dist / 600 ) < 18
        && Math.random() < dt * 1.5
      ) {
        out.rocket = !this.rocketWas;
      }
    }

    this.rocketWas = out.rocket;
    return out;
  }

  decide() {
    const { me, foe, s } = this;
    if ( me.fuel < 0.3 || ( this.goal === 'fuel' && me.fuel < 1 )) {
      const free = PADS.filter(( p ) => !( foe.alive && foe.x > p.x - 40 && foe.x < p.x + p.w + 40 && foe.y > p.y - 80 ));
      const pad = ( free.length ? free : PADS ).reduce(( a, b ) => Math.abs( a.x + a.w / 2 - me.x ) < Math.abs( b.x + b.w / 2 - me.x ) ? a : b );
      this.goal = 'fuel';
      this.tx = pad.x + pad.w / 2;
      // come in from above, descend only once over the pad
      this.ty = Math.abs( me.x - this.tx ) < pad.w / 2 - 30 ? pad.y : pad.y - 120;
      return;
    }

    const crate = this.wantedCrate();
    if ( crate ) {
      this.goal = 'crate';
      this.tx = crate.x;
      this.ty = crate.y - 8;
      return;
    }

    this.goal = 'fight';
    if ( !foe.alive ) {
      this.tx = me.x;
      this.ty = 300;
      return;
    }

    if ( Math.random() < 0.1 ) this.range = 260 + Math.random() * 180;
    const side = Math.sign( me.x - foe.x ) || 1;
    let tx = foe.x + side * this.range;
    if ( tx < 70 || tx > W - 70 ) tx = foe.x - side * this.range;
    // weave across the foe's line: a burst fired on the move fans out and is hard to dodge
    if ( this.weaveT <= 0 ) {
      this.weave = -this.weave;
      this.weaveT = 0.3 + Math.random() * 0.2;
    }

    let ty = foe.y - MUZZLE.y + this.weave;
    if ( !s.lineClear( me.x, me.y, foe.x, foe.y )) ty = Math.min( ty, 330 );
    this.tx = clamp( tx, 60, W - 60 );
    this.ty = clamp( ty, CEILING_Y + 40, GROUND_Y - 24 );
  }

  wantedCrate() {
    const me = this.me;
    let best = null;
    let bestD = 700;
    for ( const c of this.s.crates.getChildren()) {
      if ( !c.active ) {
        continue;
      }

      const want = ( c.kind === 'repair' && me.hp < 65 ) || ( c.kind === 'rockets' && me.rockets < 2 );
      if ( !want ) {
        continue;
      }

      const d = Math.hypot( c.x - me.x, c.y - me.y );
      if ( d < bestD ) {
        bestD = d;
        best = c;
      }
    }

    return best;
  }

  checkThreats() {
    const { me } = this;
    for ( const r of this.s.rockets.getChildren()) {
      if ( !r.active || r.owner === me ) {
        continue;
      }

      const toMe = me.x - r.x;
      if ( Math.sign( toMe ) !== Math.sign( r.dir.x ) || Math.abs( toMe ) > 420 ) {
        continue;
      }

      const yAt = r.y + ( r.dir.y / r.dir.x ) * toMe;
      if ( Math.abs( yAt - me.y ) < 48 && Math.random() < 0.75 ) {
        this.dodgeDir = me.y > GROUND_Y - 140 ? -1 : yAt > me.y ? -1 : 1;
        this.dodgeT = 0.45;
      }
    }
  }

  // where the first foe bullet that would hit me passes relative to my center, or null
  incoming() {
    const { me, s } = this;
    for ( const blt of s.bullets.getChildren()) {
      // a human-like reaction time before a shot is noticed
      if ( !blt.active || blt.owner === me || TUNE.gun.life - blt.life < 0.15 ) {
        continue;
      }

      const t = ( me.x - blt.x ) / blt.body.velocity.x;
      if ( t < 0 || t > 1 ) {
        continue;
      }

      const miss = blt.y + blt.body.velocity.y * t - me.y - me.vy * t;
      if ( Math.abs( miss ) < 28 ) {
        return miss;
      }
    }

    return null;
  }
}
