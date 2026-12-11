import Phaser from 'phaser';
import { TUNE, SPAWN_Y, W, CEILING_Y, PADS } from '../config.js';
import { sfx } from '../sfx.js';
import { round2 } from '../net.js';

// sprite points relative to the center, chopper facing right
const ROTOR = { x: 10.5, y: -22 };
const TAIL = { x: -41, y: -11 };
const EXHAUST = { x: -2, y: -14 };
export const MUZZLE = { x: 50, y: 11 };
export const LAUNCHER = { x: 26, y: 10 };

// sent to the online guest, numbers rounded: the host decides the status even for the guest's own chopper
const STATUS = [ 'alive', 'hp', 'rockets', 'regenT' ];
const NET_FIELDS = [ ...STATUS, 'facing', 'fuel', 'rotor' ];

export function makeChopperView( scene, def ) {
  const disc = scene.add.image( ROTOR.x, ROTOR.y, 'rotordisc' );
  const blade = scene.add.image( ROTOR.x, ROTOR.y, 'blade' );
  const tail = scene.add.image( TAIL.x, TAIL.y, 'tailrotor' );
  const hull = scene.add.image( 0, 0, def.tex );
  const muzzle = scene.add.image( MUZZLE.x + 9, MUZZLE.y, 'muzzle' ).setBlendMode( 'ADD' ).setVisible( false );
  const view = scene.add.container( 0, 0, [ tail, hull, muzzle, disc, blade ]);
  view.parts = { disc, blade, tail, hull, muzzle };
  view.rotorPhase = Math.random() * 6;
  view.spin = ( dt, speed = 1 ) => {
    view.rotorPhase += dt * 48 * speed;
    blade.scaleX = Math.cos( view.rotorPhase );
    disc.alpha = Math.min( 1, speed );
    blade.alpha = 0.55 + 0.45 * Math.min( 1, speed );
    tail.rotation += dt * 34 * speed;
  };
  return view;
}

export class Chopper {
  constructor( scene, def ) {
    this.scene = scene;
    this.def = def;
    this.id = def.id;
    this.name = def.name;

    this.hit = scene.add.zone( def.spawnX, SPAWN_Y, 78, 34 );
    scene.physics.add.existing( this.hit );
    const b = this.hit.body;
    b.setCollideWorldBounds( true );
    b.setBounce( 0, 0 );
    b.setAllowGravity( false );
    this.hit.owner = this;
    // host: the online guest's chopper, its browser flies it
    this.isRemote = false;

    this.view = makeChopperView( scene, def ).setDepth( 10 );
    this.rotorSound = sfx.rotor();
    this.stats = { shots: 0, hits: 0, rockets: 0, rocketHits: 0, damage: 0 };
    this.reset();
  }

  get x() { return this.hit.x; }
  get y() { return this.hit.y; }
  get vx() { return this.hit.body.velocity.x; }
  get vy() { return this.hit.body.velocity.y; }
  get pan() { return ( this.hit.x / W ) * 1.6 - 0.8; }

  reset() {
    const d = this.def;
    const b = this.hit.body;
    b.enable = true;
    b.reset( d.spawnX, SPAWN_Y );
    this.hp = TUNE.hp;
    this.rockets = TUNE.rocket.start;
    this.regenT = 0;
    this.fuel = 1;
    this.gunCd = 0;
    this.rocketCd = 0;
    this.ramCd = 0;
    this.flashT = 0;
    this.muzzleT = 0;
    this.smokeT = 0;
    this.facing = d.facing;
    this.sx = d.facing;
    this.alive = true;
    this.wrecked = false;
    this.invulnerable = false;
    this.deathT = 0;
    this.lastVx = 0;
    this.lastVy = 0;
    this.prevGun = false;
    this.prevRocket = false;
    // rotor spin, sound volume, sound rate
    this.rotor = [ 0.85, 0.55, 0.85 ];
    this.t = Math.random() * 10;
    // the hover sway of the view over the body
    this.bob = 0;
    this.reportAge = 0;
    this.view.setVisible( true ).setPosition( d.spawnX, SPAWN_Y ).setRotation( 0 );
    this.view.scaleX = d.facing;
    this.setFlash( false );
  }

  localToWorld( lx, ly ) {
    const r = this.view.rotation;
    const x = lx * this.facing;
    return {
      x: this.view.x + x * Math.cos( r ) - ly * Math.sin( r ),
      y: this.view.y + x * Math.sin( r ) + ly * Math.cos( r ),
    };
  }

  forwardAngle() {
    return this.facing > 0 ? this.view.rotation : this.view.rotation + Math.PI;
  }

  setFlash( on ) {
    if ( on === this.flashing ) {
      return;
    }

    this.flashing = on;
    const hull = this.view.parts.hull;
    if ( on ) {
      hull.setTint( 0xffffff ).setTintMode( Phaser.TintModes.FILL );

    } else {
      hull.clearTint().setTintMode( Phaser.TintModes.MULTIPLY );
    }
  }

  update( dt, inp, locked ) {
    this.tick( dt );
    if ( this.wrecked ) {
      return;
    }

    if ( !this.alive ) {
      this.updateWreck( dt );
      return;
    }

    // host: the online guest flies its chopper itself, here it only follows the reports
    if ( this.isRemote ) {
      // reports lost for long (a bad link or a hidden tab): it hovers instead of drifting away
      this.reportAge += dt;
      this.reportAge > 0.25 && this.hit.body.stop();
      this.view.setPosition( this.hit.x, this.hit.y + this.bob );
      this.spinRotor( dt );

    } else {
      this.fly( dt, inp, locked );
    }

    if ( !this.alive ) {
      return;
    }

    if ( this.fuel <= 0 ) {
      this.die( null );
      return;
    }

    this.arm( dt, inp, locked );
  }

  // the reloads and the flashes
  tick( dt ) {
    this.gunCd -= dt;
    this.rocketCd -= dt;
    this.ramCd -= dt;
    this.flashT -= dt;
    this.muzzleT -= dt;
    this.setFlash( this.flashT > 0 );
  }

  // bumps, thrust, fuel, tilt and rotor, the online guest runs it for its own chopper
  fly( dt, inp, locked ) {
    const b = this.hit.body;
    const T = TUNE;
    this.t += dt;
    this.checkImpacts();
    if ( !this.alive ) {
      return;
    }

    const ix = locked ? 0 : inp.x;
    const iy = locked ? 0 : inp.y;

    if ( locked ) {
      b.velocity.x *= Math.pow( 0.25, dt );
      b.velocity.y += ( T.sink - b.velocity.y ) * Math.min( 1, 4 * dt );

    } else {
      const { Clamp } = Phaser.Math;
      // holding up cancels gravity
      const gravity = T.gravity * ( 1 - Math.max( 0, -iy ));
      b.velocity.x = Clamp( b.velocity.x + ix * T.thrust * dt, -T.maxV, T.maxV );
      b.velocity.y = Clamp( b.velocity.y + ( iy * T.thrust + gravity ) * dt, -T.maxV, T.maxV );
    }

    const grounded = b.blocked.down;
    if ( grounded && iy >= 0 ) b.velocity.x *= Math.pow( 0.002, dt );
    if ( this.y < CEILING_Y + 30 && b.velocity.y < 0 ) b.velocity.y *= Math.pow( 0.05, dt );

    const onPad = grounded && PADS.some(( p ) => this.x > p.x && this.x < p.x + p.w && b.bottom > p.y - 2 );
    // an empty tank kills on the host, the guest only reports it
    if ( !locked ) this.fuel = Phaser.Math.Clamp( this.fuel + dt * ( onPad ? 1 / T.fuel.refill : -1 / T.fuel.tank ), 0, 1 );

    if ( ix > 0.3 ) {
      this.facing = 1;

    } else if ( ix < -0.3 ) {
      this.facing = -1;
    }

    this.sx += ( this.facing - this.sx ) * Math.min( 1, 11 * dt );
    const targetRot = grounded ? 0 : ix * T.tilt;
    this.view.rotation += ( targetRot - this.view.rotation ) * Math.min( 1, 14 * dt );
    this.view.x = this.hit.x;
    this.view.y = this.hit.y + ( grounded ? 0 : Math.sin( this.t * 3.1 ) * 1.6 );
    this.view.scaleX = Math.abs( this.sx ) < 0.04 ? 0.04 * this.facing : this.sx;
    const lift = 0.85 + 0.35 * Math.max( 0, -iy ) + 0.12 * Math.abs( ix );
    this.rotor = [ lift, 0.55 + 0.45 * ( lift - 0.85 ), lift ];
    this.spinRotor( dt );
    this.lastVx = b.velocity.x;
    this.lastVy = b.velocity.y;
  }

  // the guns, the rocket reload and the smoke
  arm( dt, inp, locked ) {
    const T = TUNE;
    const sc = this.scene;
    // the online guest pulls its own triggers and reports the shots to the host
    const canFire = !locked && !this.isRemote && Math.abs( this.sx - this.facing ) < 0.3;
    const gun = !locked && inp.gun;
    if ( gun && !this.prevGun && canFire && this.gunCd <= 0 ) {
      this.gunCd = T.gun.interval;
      sc.fireBullet( this );
      this.muzzleT = 0.045;
    }

    this.prevGun = gun;
    this.showMuzzle( this.muzzleT > 0 );

    const R = T.rocket;
    const rk = !locked && inp.rocket;
    if ( rk && !this.prevRocket && canFire && this.rockets > 0 && this.rocketCd <= 0 ) {
      this.rockets--;
      this.rocketCd = R.cooldown;
      sc.fireRocket( this );
    }

    this.prevRocket = rk;
    if ( this.rockets < R.regenCap && !locked ) {
      this.regenT += dt;
      if ( this.regenT >= R.regen ) {
        this.rockets++;
        this.regenT = 0;
      }

    } else if ( this.rockets >= R.regenCap ) {
      this.regenT = 0;
    }

    this.emitSmoke( dt );
  }

  spinRotor( dt ) {
    const [ spin, volume, rate ] = this.rotor;
    this.view.spin( dt, spin );
    this.rotorSound.set( volume, this.pan, rate );
  }

  showMuzzle( isOn ) {
    const mz = this.view.parts.muzzle;
    mz.setVisible( isOn );
    if ( isOn ) mz.setScale( 0.8 + Math.random() * 0.6, 0.7 + Math.random() * 0.6 );
  }

  emitSmoke( dt ) {
    const fx = this.scene.fx;
    if ( !this.alive ) {
      fx.smoke.emitParticleAt( this.x, this.y - 6, 1 );
      fx.burn.emitParticleAt( this.x + ( Math.random() - 0.5 ) * 20, this.y, 2 );
      return;
    }

    this.smokeT -= dt;
    if ( this.hp < 55 && this.smokeT <= 0 ) {
      const p = this.localToWorld( EXHAUST.x, EXHAUST.y );
      fx.smoke.emitParticleAt( p.x, p.y, 1 );
      if ( this.hp < 28 ) fx.burn.emitParticleAt( p.x, p.y, 1 );
      this.smokeT = this.hp < 28 ? 0.035 : 0.09;
    }
  }

  netState() {
    const v = this.view;
    const s = {
      x: this.x, y: this.y, viewX: v.x, viewY: v.y, rotation: v.rotation, scaleX: v.scaleX,
      isVisible: v.visible, isFlashing: !!this.flashing, isMuzzle: v.parts.muzzle.visible,
    };
    NET_FIELDS.forEach(( k ) => { s[ k ] = this[ k ]; });
    for ( const k in s ) {
      if ( typeof s[ k ] === 'number' ) s[ k ] = round2( s[ k ] );
    }

    s.rotor = this.rotor.map( round2 );
    return s;
  }

  // the flight the online guest reports for its own chopper, numbers rounded
  motion() {
    const v = this.view;
    return [ this.x, this.y, this.vx, this.vy, v.y - this.y, v.rotation, v.scaleX, this.facing, this.sx, this.fuel, ...this.rotor ].map( round2 );
  }

  // host: the guest's chopper is where its browser reports, physics carries it on till the next report
  setMotion([ x, y, vx, vy, bob, rotation, scaleX, facing, sx, fuel, ...rotor ]) {
    this.hit.setPosition( x, y );
    this.hit.body.velocity.set( vx, vy );
    this.view.setRotation( rotation );
    this.view.scaleX = scaleX;
    Object.assign( this, { bob, facing, sx, fuel, rotor, reportAge: 0 });
  }

  // online guest, its own chopper: the flight and the shots are local, the rest comes from the host
  applyStatus( s ) {
    STATUS.forEach(( k ) => { this[ k ] = s[ k ]; });
    this.setFlash( s.isFlashing );
  }

  // online guest: the host simulates, here only the looks are updated
  mirror( s, dt ) {
    NET_FIELDS.forEach(( k ) => { this[ k ] = s[ k ]; });
    // the body stays where the host puts it
    this.hit.body.stop();
    this.hit.setPosition( s.x, s.y );
    this.view.setPosition( s.viewX, s.viewY ).setRotation( s.rotation ).setVisible( s.isVisible );
    this.view.scaleX = s.scaleX;
    this.setFlash( s.isFlashing );
    this.showMuzzle( s.isMuzzle );
    this.spinRotor( dt );
    s.isVisible && this.emitSmoke( dt );
  }

  checkImpacts() {
    const b = this.hit.body;
    const T = TUNE;
    let impact = 0;
    let crash = 0;
    // screen edges block the body without touching it: they bounce, but never hurt
    const hit = ( speed, dir ) => {
      impact = Math.max( impact, speed );
      if ( b.touching[ dir ] ) {
        crash = Math.max( crash, speed );
      }
    };

    if ( b.blocked.down && this.lastVy > T.crashSpeed ) {
      hit( this.lastVy, 'down' );
      b.velocity.y = -this.lastVy * 0.35;

    } else if ( b.blocked.up && this.lastVy < -T.crashSpeed ) {
      hit( -this.lastVy, 'up' );
      b.velocity.y = -this.lastVy * 0.35;
    }

    if ( b.blocked.left && this.lastVx < -T.crashSpeed ) {
      hit( -this.lastVx, 'left' );
      b.velocity.x = -this.lastVx * 0.4;

    } else if ( b.blocked.right && this.lastVx > T.crashSpeed ) {
      hit( this.lastVx, 'right' );
      b.velocity.x = -this.lastVx * 0.4;
    }

    if ( !impact ) {
      return;
    }

    this.lastVx = 0;
    this.lastVy = 0;
    this.scene.onImpact( this, crash );
  }

  // the damage of a bump, crash is the speed into the map or 0 for a screen edge
  bump( crash ) {
    const T = TUNE;
    if ( crash ) {
      // linear: harmless at crashSpeed, fatal at full speed
      this.damage( T.hp * ( crash - T.crashSpeed ) / ( T.maxV - T.crashSpeed ), null, 'crash' );
    }

    this.scene.bumped( this.id, crash );
  }

  // the sound, dust and shake of a bump
  bumpFx( crash ) {
    sfx.thud( this.pan, crash ? 0.9 : 0.35 );
    this.scene.dust( this.x, this.y + 14, crash ? 10 : 4 );
    crash && this.scene.cameras.main.shake( 120, 0.004 );
  }

  damage( amount, from ) {
    if ( !this.alive || this.invulnerable || amount <= 0 ) {
      return;
    }

    const dealt = Math.min( this.hp, amount );
    this.hp -= amount;
    if ( from && from !== this ) from.stats.damage += dealt;
    this.flashT = 0.06;
    if ( this.hp <= 0 ) {
      this.hp = 0;
      this.die( from );
    }
  }

  die( from ) {
    this.alive = false;
    this.deathT = 0;
    this.view.parts.muzzle.setVisible( false );
    this.scene.boom( this.x, this.y, 0.7 );
    this.scene.onChopperDown( this, from );
  }

  updateWreck( dt ) {
    const b = this.hit.body;
    this.deathT += dt;
    b.velocity.y = Math.min( b.velocity.y + 650 * dt, 700 );
    b.velocity.x *= Math.pow( 0.5, dt );
    this.view.rotation += this.facing * dt * ( 3 + this.deathT * 4 );
    this.view.x = this.hit.x;
    this.view.y = this.hit.y;
    this.rotor = [ Math.max( 0, 1 - this.deathT * 0.7 ), Math.max( 0, 0.6 - this.deathT * 0.6 ), Math.max( 0.3, 1 - this.deathT ) ];
    this.spinRotor( dt );
    this.emitSmoke( dt );
    const hitSomething = !b.blocked.none;
    if (( hitSomething && this.deathT > 0.08 ) || this.deathT > 3.5 ) this.wreck();
  }

  wreck() {
    this.wrecked = true;
    this.view.setVisible( false );
    this.hit.body.stop();
    this.hit.body.enable = false;
    this.rotor = [ 0, 0, 1 ];
    this.rotorSound.set( 0, this.pan );
    this.scene.boom( this.x, this.y, 1.5 );
    this.scene.addBurnSpot( this.x, Math.min( this.y + 10, 660 ));
  }

  destroy() {
    this.rotorSound.stop();
    this.view.destroy();
    this.hit.destroy();
  }
}
