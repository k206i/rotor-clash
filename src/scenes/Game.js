import Phaser from 'phaser';
import { W, H, ZOOM, GROUND_Y, CEILING_Y, SOLIDS, FIXED, PLAYERS, TUNE, KEYS } from '../config.js';
import { Chopper, MUZZLE, LAUNCHER } from '../objects/Chopper.js';
import { Terrain } from '../objects/Terrain.js';
import { Trees } from '../objects/Trees.js';
import { playerInput, onKey, pollPads, isTauntHeld } from '../input.js';
import { sfx, VOICES, makePhrase } from '../sfx.js';
import { Bot } from '../ai.js';
import { addBackdrop, text } from './common.js';
import { Taunts, pickVoice } from './taunt.js';
import { net, round2 } from '../net.js';

const pick = ( a, b, test ) => ( test( a ) ? [ a, b ] : [ b, a ]);
const isBullet = ( o ) => o.isBullet;
const isRocket = ( o ) => o.isRocket;
const isCrate = ( o ) => o.isCrate;
const isZone = ( o ) => !!o.owner && !o.isBullet && !o.isRocket;
// the online guest's chopper flies and shoots in the guest's browser
const IDLE = { x: 0, y: 0, gun: false, rocket: false };

export class GameScene extends Phaser.Scene {
  constructor() {
    super( 'Game' );
  }

  init( data ) {
    this.mode = data.mode || 'pvp';
    this.winsNeeded = data.wins || 3;
    this.isOnline = this.mode === 'host' || this.mode === 'guest';
    // the chopper this keyboard flies when only one player is here
    this.me = this.mode === 'guest' ? 1 : 0;
  }

  create() {
    this.cameras.main.setOrigin( 0 ).setZoom( ZOOM );
    this.state = 'countdown';
    this.score = [ 0, 0 ];
    this.round = 0;
    this.endTimer = null;
    this.burns = [];
    this.pausedAt = 0;
    this.crateId = 0;
    // even ids for the host's shots, odd for the online guest's
    this.shotId = this.mode === 'guest' ? -1 : 0;
    this.escAt = -Infinity;

    this.terrain = new Terrain( this );
    this.trees = new Trees( this );
    this.updateClouds = addBackdrop( this, false );
    this.physics.world.setBounds( 0, CEILING_Y, W, H - CEILING_Y );
    this.solids = FIXED.map(( s ) => {
      const z = this.add.zone( s.x + s.w / 2, s.y + s.h / 2, s.w, s.h );
      this.physics.add.existing( z, true );
      z.kind = s.kind;
      return z;
    });
    this.makeFx();

    this.bullets = this.physics.add.group({ allowGravity: false });
    this.rockets = this.physics.add.group({ allowGravity: false });
    this.crates = this.physics.add.group({ allowGravity: false });

    this.choppers = PLAYERS.map(( def ) => new Chopper( this, def ));
    if ( this.mode === 'bot' ) {
      this.choppers[ 1 ].name = 'Компьютер';
      this.bot = new Bot( this, this.choppers[ 1 ], this.choppers[ 0 ]);

    } else {
      this.bot = null;
    }

    this.taunts = new Taunts( this, this.choppers, { lift: 60, scale: 0.8 });
    // "случайный" picks one voice per player for the whole match
    this.voices = [ 0, 1 ].map(( i ) => pickVoice( this.registry.get( `tauntVoice${ this.mode === 'pvp' ? i : 0 }` )));

    const zones = this.choppers.map(( c ) => c.hit );
    this.physics.add.collider( zones, this.solids );
    this.physics.add.collider( zones, this.terrain.zones );
    // the online guest gets the ram from the host as a shove
    this.mode !== 'guest' && this.physics.add.collider( zones[ 0 ], zones[ 1 ], () => this.onRam(), () => this.choppers.every(( c ) => c.alive ));
    this.physics.add.overlap( this.bullets, zones, ( a, b ) => {
      const [ blt, z ] = pick( a, b, isBullet );
      this.onBulletHit( blt, z.owner );
    }, ( a, b ) => {
      const [ blt, z ] = pick( a, b, isBullet );
      // the online guest judges its own shots, it sees the target they hit
      return blt.active && blt.owner !== z.owner && z.owner.alive && !blt.owner.isRemote;
    });
    this.physics.add.overlap( this.bullets, this.solids, ( a, b ) => this.onBulletWall( pick( a, b, isBullet )[ 0 ]));
    this.physics.add.overlap( this.rockets, zones, ( a, b ) => {
      const [ r, z ] = pick( a, b, isRocket );
      this.explodeRocket( r, z.owner );
    }, ( a, b ) => {
      const [ r, z ] = pick( a, b, isRocket );
      return r.active && r.owner !== z.owner && z.owner.alive && !r.owner.isRemote;
    });
    this.physics.add.overlap( this.rockets, this.solids, ( a, b ) => this.explodeRocket( pick( a, b, isRocket )[ 0 ], null ));
    this.physics.add.collider( this.crates, this.solids );
    this.physics.add.collider( this.crates, this.terrain.zones );
    this.physics.add.overlap( zones, this.crates, ( a, b ) => {
      const [ c, z ] = pick( a, b, isCrate );
      this.pickCrate( z.owner, c );
    }, ( a, b ) => {
      const [ c, z ] = pick( a, b, isCrate );
      return c.active && isZone( z ) && z.owner.alive;
    });

    this.makeHud();
    this.offKey = onKey(( code, e ) => this.onKey( code, e ));
    // pause when the window loses focus so nobody dies without control
    this.onBlur = () => {
      if ( !this.isOnline && this.scene.isActive() && this.state !== 'matchEnd' ) this.onKey( 'Escape', { repeat: false });
    };
    window.addEventListener( 'blur', this.onBlur );
    this.events.once( 'shutdown', () => this.cleanup());
    this.events.on( 'pause', () => {
      this.choppers.forEach(( c ) => c.rotorSound.set( 0, c.pan ));
      this.banner.setVisible( false );
    });
    this.events.on( 'resume', () => this.banner.setVisible( true ));
    this.isOnline && this.setupNet();
    this.mode !== 'guest' && this.startRound();
  }

  cleanup() {
    this.offKey?.();
    this.unwrapEffects?.();
    this.unwrapEffects = null;
    if ( this.isOnline ) {
      net.onData = null;
      net.onClose = null;
    }

    window.removeEventListener( 'blur', this.onBlur );
    this.choppers.forEach(( c ) => c.rotorSound.stop());
    this.events.off( 'pause' );
    this.events.off( 'resume' );
  }

  makeFx() {
    const P = ( key, cfg, depth ) => this.add.particles( 0, 0, key, { emitting: false, ...cfg }).setDepth( depth );
    this.fx = {
      smoke: P( 'puff', {
        lifespan: { min: 700, max: 1300 }, speed: { min: 10, max: 50 }, angle: { min: 240, max: 300 },
        scale: { start: 0.45, end: 1.6 }, alpha: { start: 0.55, end: 0 },
        tint: [ 0x2f2f36, 0x4a4a52, 0x62606a ], rotate: { min: 0, max: 360 },
      }, 7 ),
      dust: P( 'puff', {
        lifespan: { min: 500, max: 900 }, speed: { min: 30, max: 120 }, angle: { min: 190, max: 350 },
        scale: { start: 0.35, end: 1.2 }, alpha: { start: 0.6, end: 0 }, gravityY: 60,
        tint: [ 0xd9a46c, 0xc58b55, 0xe8c08f ],
      }, 7 ),
      trail: P( 'puff', {
        lifespan: 650, speed: { min: 4, max: 24 }, scale: { start: 0.22, end: 0.9 },
        alpha: { start: 0.5, end: 0 }, tint: 0xe6e1d8,
      }, 8 ),
      burn: P( 'puff', {
        lifespan: { min: 180, max: 380 }, speed: { min: 10, max: 60 }, angle: { min: 240, max: 300 },
        scale: { start: 0.55, end: 0.1 }, alpha: { start: 1, end: 0 },
        color: [ 0xfff3b0, 0xffb347, 0xff5a1f, 0x7a1d0a ], blendMode: 'ADD',
      }, 12 ),
      fire: P( 'puff', {
        lifespan: { min: 250, max: 600 }, speed: { min: 40, max: 260 },
        scale: { start: 1.0, end: 0.15 }, alpha: { start: 1, end: 0 },
        color: [ 0xfff3b0, 0xffb347, 0xff5a1f, 0x7a1d0a ], blendMode: 'ADD',
      }, 12 ),
      sparks: P( 'spark', {
        lifespan: { min: 140, max: 340 }, speed: { min: 120, max: 380 },
        scale: { start: 0.9, end: 0 }, gravityY: 600, blendMode: 'ADD', tint: [ 0xfff0a0, 0xffc060, 0xffffff ],
      }, 12 ),
      debris: P( 'chunk', {
        lifespan: { min: 700, max: 1300 }, speed: { min: 120, max: 340 }, angle: { min: 200, max: 340 },
        gravityY: 900, rotate: { start: 0, end: 720 }, scale: { min: 0.8, max: 1.6 },
      }, 11 ),
      // bits of the terrain, each in the colour of its cell, they bounce off the ground
      chips: P( 'chip', {
        lifespan: { min: 900, max: 1600 }, speed: { min: 40, max: 200 }, angle: { min: 200, max: 340 },
        gravityY: 700, bounds: { x: 0, y: 0, w: W, h: GROUND_Y }, bounce: 0.3,
        tint: { onEmit: () => this.chipColor },
      }, 11 ),
    };
  }

  boom( x, y, size = 1 ) {
    const n = ( k ) => Math.max( 1, Math.round( k * size ));
    this.fx.fire.explode( n( 24 ), x, y );
    this.fx.smoke.explode( n( 12 ), x, y );
    this.fx.sparks.explode( n( 18 ), x, y );
    this.fx.debris.explode( n( 7 ), x, y );
    const flash = this.add.image( x, y, 'flash' ).setBlendMode( 'ADD' ).setDepth( 13 ).setScale( 0.3 * size );
    this.tweens.add({ targets: flash, scale: 1.6 * size, alpha: 0, duration: 280, ease: 'Quad.out', onComplete: () => flash.destroy() });
    const ring = this.add.circle( x, y, 12, 0xffffff, 0 ).setStrokeStyle( 3, 0xffe2a8, 0.9 ).setDepth( 13 );
    this.tweens.add({ targets: ring, scale: 5 * size, alpha: 0, duration: 380, ease: 'Cubic.out', onComplete: () => ring.destroy() });
    this.cameras.main.shake( 140 + 120 * size, 0.004 * size );
    sfx.explosion(( x / W ) * 1.6 - 0.8, size );
  }

  dust( x, y, count ) {
    this.fx.dust.explode( count, x, y );
  }

  // the online guest shows its own bump at once, the host judges the damage
  onImpact( c, crash ) {
    if ( this.mode === 'guest' ) {
      c.bumpFx( crash );
      net.send({ t: 'impact', crash });
      return;
    }

    c.bump( crash );
  }

  // an effect: the online guest has shown its own bump already
  bumped( id, crash ) {
    if ( this.mode !== 'guest' || id !== this.me ) {
      this.choppers[ id ].bumpFx( crash );
    }
  }

  // an effect: a blast or a ram pushes a chopper, the online guest pushes its own one itself
  shove( id, vx, vy ) {
    const c = this.choppers[ id ];
    const isMine = this.mode === 'guest' ? id === this.me : !c.isRemote;
    if ( isMine ) {
      c.hit.body.velocity.x += vx;
      c.hit.body.velocity.y += vy;
    }
  }

  addBurnSpot( x, y ) {
    this.burns.push({ x, y, t: 4, k: 0 });
  }

  // an effect: the guest replays it and gets the same hole
  digTerrain( x, y, r ) {
    this.emitChips( this.terrain.dig( x, y, r ));
  }

  // an effect: a falling piece lands and is part of the map again
  settleTerrain( id ) {
    const spot = this.terrain.settle( id );
    if ( !spot ) {
      return;
    }

    this.dust( spot.x, spot.y, Math.min( 12, 2 + Math.round( spot.size / 80 )));
    sfx.thud(( spot.x / W ) * 1.6 - 0.8, Math.min( 1, 0.3 + spot.size / 1500 ));
    this.emitChips( spot.chips );
  }

  emitChips( list ) {
    for ( const c of list ) {
      if ( Math.random() < 0.5 ) {
        this.chipColor = c.color;
        this.fx.chips.emitParticleAt( c.x, c.y, 1 );
      }
    }
  }

  // an effect: the map is whole again for a new round
  restoreTerrain() {
    this.terrain.reset();
    this.trees.reset();
  }

  // an effect: a hit or a bump fells a tree, only the host lands it
  fellTree( i, dir ) {
    this.trees.fell( i, dir, () => this.mode !== 'guest' && this.treeLanded( i ));
  }

  // an effect: a felled tree hits the ground
  treeLanded( i ) {
    const t = this.trees.list[ i ];
    const x = t.x + Math.sign( t.img.angle ) * t.img.displayHeight * 0.6;
    this.dust( x, GROUND_Y, 6 );
    sfx.thud(( x / W ) * 1.6 - 0.8, 0.5 );
  }

  fireBullet( c ) {
    const p = c.localToWorld( MUZZLE.x, MUZZLE.y );
    // straight ahead, keeping only the chopper's vertical speed
    this.fire( 'bullet', [ c.id, p.x, p.y, c.facing * TUNE.gun.speed, c.vy ]);
  }

  fireRocket( c ) {
    const p = c.localToWorld( LAUNCHER.x, LAUNCHER.y );
    const a = c.forwardAngle();
    this.fire( 'rocket', [ c.id, p.x, p.y, a, TUNE.rocket.speed0 + Math.max( 0, c.vx * Math.cos( a ) + c.vy * Math.sin( a )) ]);
  }

  // the online guest shows its own shot at once and reports it, the host makes the real one
  fire( kind, args ) {
    this.shotId += 2;
    const shot = [ this.shotId, ...args.map( round2 ) ];
    this.mode === 'guest' && net.send({ t: 'fire', kind, shot });
    kind === 'bullet' ? this.spawnBullet( ...shot ) : this.spawnRocket( ...shot );
  }

  // an effect: a real bullet on the host, on the guest a copy that only flies
  spawnBullet( id, ownerId, x, y, vx, vy ) {
    // the guest's own shot coming back from the host
    if ( this.copies?.has( id )) {
      return;
    }

    const owner = this.choppers[ ownerId ];
    sfx.gun( owner.pan );
    if ( this.mode === 'guest' ) {
      const img = this.add.image( x, y, 'bullet' ).setFlipX( vx < 0 ).setDepth( 11 ).setBlendMode( 'ADD' );
      this.copies.set( id, { img, owner: ownerId, x, y, vx, vy, life: TUNE.gun.life });
      return;
    }

    const blt = this.bullets.get( x, y, 'bullet' );
    if ( !blt ) {
      return;
    }

    blt.isBullet = true;
    blt.enableBody( true, x, y, true, true );
    blt.body.setAllowGravity( false );
    blt.body.setSize( 8, 4 );
    blt.setFlipX( vx < 0 ).setDepth( 11 ).setBlendMode( 'ADD' );
    blt.body.setVelocity( vx, vy );
    blt.id = id;
    blt.owner = owner;
    blt.life = TUNE.gun.life;
    blt.lastX = x;
    blt.lastY = y;
    owner.stats.shots++;
  }

  // an effect: a real rocket on the host, on the guest a copy that only flies
  spawnRocket( id, ownerId, x, y, angle, speed ) {
    if ( this.copies?.has( id )) {
      return;
    }

    const owner = this.choppers[ ownerId ];
    const dir = { x: Math.cos( angle ), y: Math.sin( angle ) };
    this.fx.smoke.explode( 4, x, y );
    sfx.rocket( owner.pan );
    if ( this.mode === 'guest' ) {
      const img = this.add.image( x, y, 'rocket' ).setRotation( angle ).setDepth( 11 );
      this.copies.set( id, { img, owner: ownerId, x, y, dir, speed, life: 3 });
      return;
    }

    const r = this.rockets.get( x, y, 'rocket' );
    if ( !r ) {
      return;
    }

    r.isRocket = true;
    r.enableBody( true, x, y, true, true );
    r.body.setAllowGravity( false );
    r.body.setSize( 10, 8 );
    r.setRotation( angle ).setDepth( 11 );
    r.dir = dir;
    r.speed = speed;
    r.body.setVelocity( dir.x * speed, dir.y * speed );
    r.id = id;
    r.owner = owner;
    r.life = 3;
    r.lastX = x;
    r.lastY = y;
    owner.stats.rockets++;
  }

  // an effect: a bullet or rocket is gone, the guest drops its copy
  endShot( id ) {
    this.copies?.get( id )?.img.destroy();
    this.copies?.delete( id );
  }

  // an effect: where a shot hits, the online guest has shown its own hits on the opponent already
  shotHit( id, x, y, isRocket ) {
    if ( this.copies?.get( id )?.isHit ) {
      return;
    }

    if ( isRocket ) {
      this.boom( x, y, 0.75 );

    } else {
      this.fx.sparks.explode( 6, x, y );
      sfx.hit(( x / W ) * 1.6 - 0.8 );
    }
  }

  // guest: copies fly by the host's rules and vanish against the map or a chopper,
  // the guest's own shots hit the opponent here, a shot the host never answers is dropped a second after its life
  updateCopies( dt ) {
    const R = TUNE.rocket;
    for ( const [ id, s ] of this.copies ) {
      s.life -= dt;
      if ( s.life < -1 ) {
        this.endShot( id );
        continue;
      }

      if ( !s.img.visible ) {
        continue;
      }

      if ( s.dir ) {
        s.speed = Math.min( R.speedMax, s.speed + R.accel * dt );
        s.vx = s.dir.x * s.speed;
        s.vy = s.dir.y * s.speed;
        this.rocketTrail( s.x, s.y, s.dir.x, s.dir.y );
      }

      const x = s.x + s.vx * dt;
      const y = s.y + s.vy * dt;
      const isGone = s.life <= 0
        || !!this.terrain.hitAlong( s.x, s.y, x, y )
        || this.trees.hitAlong( s.x, s.y, x, y ) >= 0
        || FIXED.some(( r ) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h );
      const target = isGone ? null : this.choppers.find(( c ) => c.id !== s.owner && c.alive && c.hit.getBounds().contains( x, y ));
      if ( target && s.owner === this.me ) {
        this.shotHit( id, x, y, !!s.dir );
        s.isHit = true;
        net.send({ t: 'hit', id });
      }

      s.x = x;
      s.y = y;
      s.img.setPosition( x, y ).setVisible( !isGone && !target );
    }
  }

  killBullet( blt ) {
    blt.disableBody( true, true );
    this.endShot( blt.id );
  }

  onBulletHit( blt, target ) {
    if ( !blt.active ) {
      return;
    }

    // before killBullet: the guest still has the copy and knows if it showed the hit
    this.shotHit( blt.id, blt.x, blt.y, false );
    this.killBullet( blt );
    target.damage( TUNE.gun.damage, blt.owner );
    blt.owner.stats.hits++;
  }

  onBulletWall( blt ) {
    if ( !blt.active ) {
      return;
    }

    this.fx.sparks.explode( 4, blt.x, blt.y );
    this.fx.dust.explode( 2, blt.x, blt.y );
    this.killBullet( blt );
  }

  explodeRocket( r, direct ) {
    if ( !r.active ) {
      return;
    }

    const { x, y, owner } = r;
    r.disableBody( true, true );
    this.shotHit( r.id, x, y, true );
    this.endShot( r.id );
    const R = TUNE.rocket;
    let hit = false;
    if ( direct ) {
      direct.damage( R.damage, owner );
      hit = true;
    }

    for ( const c of this.choppers ) {
      if ( !c.alive ) {
        continue;
      }

      const d = Phaser.Math.Distance.Between( x, y, c.x, c.y );
      if ( d > R.splash ) {
        continue;
      }

      const k = 1 - d / R.splash;
      const ang = Math.atan2( c.y - y, c.x - x );
      this.shove( c.id, Math.cos( ang ) * 340 * k, Math.sin( ang ) * 340 * k );
      if ( c === direct ) {
        continue;
      }

      const self = c === owner;
      c.damage( R.splashDamage * k * ( self ? R.selfFactor : 1 ), self ? null : owner );
      if ( !self && k > 0.3 ) hit = true;
    }

    if ( hit ) owner.stats.rocketHits++;
    this.digTerrain( x, y, TUNE.rock.rocket );
    this.digTerrain( x + r.dir.x * TUNE.rock.pierce, y + r.dir.y * TUNE.rock.pierce, TUNE.rock.rocket );
    this.trees.near( x, y, R.splash * 0.6 ).forEach(( i ) => this.fellTree( i, Math.sign( this.trees.list[ i ].x - x ) || 1 ));
  }

  onRam() {
    const [ a, b ] = this.choppers;
    if ( a.ramCd > 0 || b.ramCd > 0 ) {
      return;
    }

    a.ramCd = b.ramCd = 0.6;
    a.damage( TUNE.ramDamage, b );
    b.damage( TUNE.ramDamage, a );
    const dir = Math.sign( b.x - a.x ) || 1;
    // apart at 220 whatever the speed before
    this.shove( a.id, -dir * 220 - a.vx, 0 );
    this.shove( b.id, dir * 220 - b.vx, 0 );
    this.fx.sparks.explode( 14, ( a.x + b.x ) / 2, ( a.y + b.y ) / 2 );
    sfx.thud( 0, 1 );
    this.cameras.main.shake( 160, 0.006 );
  }

  lineClear( x1, y1, x2, y2 ) {
    const steps = Math.ceil( Math.hypot( x2 - x1, y2 - y1 ) / 14 );
    for ( let i = 1; i < steps; i++ ) {
      const x = x1 + (( x2 - x1 ) * i ) / steps;
      const y = y1 + (( y2 - y1 ) * i ) / steps;
      for ( const s of SOLIDS ) {
        if ( x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h ) {
          return false;
        }
      }
    }

    return true;
  }

  spawnCrate() {
    const C = TUNE.crate;
    if ( this.crates.countActive( true ) >= C.maxOnField ) {
      return;
    }

    const hurt = this.choppers.some(( c ) => c.hp < 50 );
    const kind = Math.random() < ( hurt ? 0.65 : 0.5 ) ? 'repair' : 'rockets';
    let x;
    do x = Phaser.Math.Between( 200, W - 200 ); while ( x > 550 && x < 730 );
    const c = this.crates.create( x, -30, `crate-${ kind }` );
    c.id = ++this.crateId;
    c.isCrate = true;
    c.kind = kind;
    c.landed = false;
    c.life = C.life;
    c.sway = Math.random() * 6;
    c.setScale( 1 / ZOOM ).setDepth( 6 );
    c.body.setAllowGravity( false );
    c.body.setVelocity( 0, C.fallSpeed );
    c.chute = this.add.image( x, -40, 'chute' ).setOrigin( 0.5, 1 ).setScale( 1 / ZOOM ).setDepth( 6 );
  }

  removeCrate( c ) {
    if ( c.chute ) {
      const ch = c.chute;
      c.chute = null;
      this.tweens.add({ targets: ch, alpha: 0, y: ch.y + 18, angle: 50, duration: 500, onComplete: () => ch.destroy() });
    }

    c.destroy();
  }

  pickCrate( chopper, c ) {
    if ( !c.active ) {
      return;
    }

    const C = TUNE.crate;
    let label;
    if ( c.kind === 'repair' ) {
      chopper.hp = Math.min( TUNE.hp, chopper.hp + C.repair );
      label = `+${ C.repair } брони`;

    } else {
      chopper.rockets = Math.min( TUNE.rocket.max, chopper.rockets + C.rockets );
      label = `+${ C.rockets } ракеты`;
    }

    sfx.pickup( chopper.pan );
    this.floatText( c.x, c.y - 24, label, chopper.def.css );
    this.removeCrate( c );
  }

  updateCrates( dt ) {
    for ( const c of [ ...this.crates.getChildren() ]) {
      if ( !c.active ) {
        continue;
      }

      if ( !c.landed ) {
        c.sway += dt;
        c.body.velocity.x = Math.sin( c.sway * 1.6 ) * 22;
        c.body.velocity.y = TUNE.crate.fallSpeed;
        c.chute?.setPosition( c.x, c.y - 10 ).setRotation( Math.sin( c.sway * 1.6 ) * 0.12 );
        if ( c.body.blocked.down ) {
          c.landed = true;
          c.body.setVelocity( 0, 0 );
          this.dust( c.x, c.y + 12, 3 );
          this.dropChute( c );
        }

      } else {
        c.body.velocity.x = 0;
        c.life -= dt;
        if ( c.life < 3 ) c.setAlpha( Math.sin( c.life * 18 ) > 0 ? 1 : 0.35 );
        if ( c.life <= 0 ) this.removeCrate( c );
      }
    }
  }

  startRound() {
    this.round++;
    this.state = 'countdown';
    this.endTimer = null;
    this.crateT = TUNE.crate.first;
    this.bullets.getChildren().forEach(( b ) => b.disableBody( true, true ));
    this.rockets.getChildren().forEach(( r ) => r.disableBody( true, true ));
    [ ...this.crates.getChildren() ].forEach(( c ) => this.removeCrate( c ));
    this.choppers.forEach(( c ) => c.reset());
    this.restoreTerrain();
    this.showRound();

    const steps = [ '3', '2', '1', 'В БОЙ!' ];
    steps.forEach(( s, i ) => {
      this.time.delayedCall( 250 + i * 650, () => {
        const last = i === steps.length - 1;
        sfx.beep( last );
        this.flashBanner( s, last ? '#ffe08a' : '#fff4e6', last ? 84 : 110 );
        if ( last ) this.state = 'fight';
      });
    });
  }

  onChopperDown() {
    if ( this.state !== 'fight' || this.endTimer ) {
      return;
    }

    this.endTimer = this.time.delayedCall( 1300, () => this.endRound());
  }

  endRound() {
    const alive = this.choppers.filter(( c ) => c.alive );
    this.choppers.forEach(( c ) => { c.invulnerable = true; });
    this.state = 'roundEnd';
    let winner = null;
    if ( alive.length === 1 ) {
      winner = alive[ 0 ];
      this.score[ winner.id ]++;
    }

    this.showScore();
    if ( winner && this.score[ winner.id ] >= this.winsNeeded ) {
      this.time.delayedCall( 1400, () => this.showMatchEnd( winner ));
      this.flashBanner( `${ winner.name } побеждает`, winner.def.css, 64, 1300 );
      return;
    }

    if ( winner ) {
      this.flashBanner( `Раунд за: ${ winner.name }`, winner.def.css, 56, 1900 );

    } else {
      this.flashBanner( 'Ничья', '#fff4e6', 64, 1900 );
    }

    this.time.delayedCall( 2400, () => this.startRound());
  }

  showMatchEnd( winner ) {
    this.state = 'matchEnd';
    this.mode === 'host' && net.send({ t: 'end', winner: winner.id, stats: this.choppers.map(( c ) => c.stats ) });
    const g = this.add.graphics().setDepth( 200 );
    g.fillStyle( 0x0c0e18, 0.72 );
    g.fillRect( 0, 0, W, H );
    g.fillStyle( 0x161a2b, 0.96 );
    g.fillRoundedRect( W / 2 - 330, 150, 660, 420, 18 );
    g.lineStyle( 3, winner.def.color, 1 );
    g.strokeRoundedRect( W / 2 - 330, 150, 660, 420, 18 );
    text( this, W / 2, 196, 'ПОБЕДА', 64, { title: true, color: winner.def.css, origin: [ 0.5, 0.5 ], depth: 201 });
    text( this, W / 2, 252, `${ winner.name } · счёт ${ this.score[ 0 ] } : ${ this.score[ 1 ] }`, 24, { origin: [ 0.5, 0.5 ], depth: 201 });

    const rows = [
      [ '', ...this.choppers.map(( c ) => c.name ) ],
      [ 'Точность пулемёта', ...this.choppers.map(( c ) => ( c.stats.shots ? `${ Math.round(( 100 * c.stats.hits ) / c.stats.shots ) }%` : '—' )) ],
      [ 'Ракеты: попало / пущено', ...this.choppers.map(( c ) => `${ c.stats.rocketHits } / ${ c.stats.rockets }` ) ],
      [ 'Нанесено урона', ...this.choppers.map(( c ) => `${ Math.round( c.stats.damage ) }` ) ],
    ];
    rows.forEach(( row, i ) => {
      const y = 310 + i * 44;
      text( this, W / 2 - 290, y, row[ 0 ], 20, { origin: [ 0, 0.5 ], depth: 201, color: '#c9c4d6' });
      row.slice( 1 ).forEach(( v, j ) => {
        const color = i === 0 ? this.choppers[ j ].def.css : '#fff4e6';
        text( this, W / 2 + 120 + j * 150, y, v, i === 0 ? 20 : 22, { origin: [ 0.5, 0.5 ], depth: 201, color, bold: true });
      });
    });

    const hint = text( this, W / 2, 530, 'Enter — реванш     Esc — в меню', 22, { origin: [ 0.5, 0.5 ], depth: 201, color: '#ffe08a', bold: true });
    this.tweens.add({ targets: hint, alpha: 0.45, duration: 700, yoyo: true, repeat: -1 });
  }

  onKey( code, e ) {
    if ( e.repeat ) {
      return;
    }

    if ( code === 'KeyM' ) {
      this.toast( sfx.toggleMute() ? 'Звук выключен' : 'Звук включён' );
      return;
    }

    if ( !this.scene.isActive()) {
      return;
    }

    if ( this.state === 'matchEnd' ) {
      if ([ 'Enter', 'Space', 'PadA', 'PadStart' ].includes( code )) {
        this.rematch();

      } else if ([ 'Escape', 'PadB' ].includes( code )) {
        this.leave();
      }

      return;
    }

    const who = KEYS.findIndex(( k ) => k.taunt.includes( code ));
    if ( who >= 0 ) {
      this.requestTaunt( this.mode === 'pvp' ? who : this.me );
      return;
    }

    if ([ 'Escape', 'KeyP', 'PadStart' ].includes( code )) {
      // a match on two screens can't pause, a second press leaves it
      if ( this.isOnline ) {
        if ( this.time.now - this.escAt < 2000 ) {
          this.leave();
          return;
        }

        this.escAt = this.time.now;
        this.toast( 'Нажмите Esc ещё раз, чтобы выйти в меню' );
        return;
      }

      if ( performance.now() - ( this.registry.get( 'resumedAt' ) || 0 ) < 150 ) {
        return;
      }

      this.scene.launch( 'Pause' );
      this.scene.pause();
    }
  }

  isMine( i ) {
    return this.mode === 'pvp' || i === this.me;
  }

  // the guest only asks, the host picks the phrase, so both screens hear the same one
  requestTaunt( i, anger = 0, voice = this.voices[ i ]) {
    if ( this.taunts.isBusy( i ) || this.state === 'matchEnd' ) {
      return;
    }

    if ( this.mode === 'guest' ) {
      net.send({ t: 'taunt', voice, anger });
      return;
    }

    this.sayTaunt( i, voice, makePhrase( VOICES[ voice ]), anger );
  }

  // an effect: the guest replays it with the same arguments
  sayTaunt( i, voice, phrase, anger ) {
    const duration = this.taunts.say( i, voice, phrase, anger );
    if ( !this.isMine( i )) {
      return;
    }

    // a held key keeps the taunts coming, a second apart and angrier up to the third one
    const isHeld = () => ( this.mode === 'pvp' ? isTauntHeld( i ) : isTauntHeld( 0 ) || isTauntHeld( 1 ));
    this.time.delayedCall(( duration + 1 ) * 1000, () => isHeld() && this.requestTaunt( i, Math.min( anger + 1, 2 )));
  }

  makeHud() {
    this.hud = this.add.graphics().setDepth( 100 );
    this.nameText = this.choppers.map(( c, i ) => text( this, i ? W - 26 : 26, 14, c.name, 22, {
      title: true, color: c.def.css, origin: [ i ? 1 : 0, 0 ], depth: 101, strokeThickness: 4,
    }));
    this.warnText = this.choppers.map(( c, i ) => text( this, i ? W - 26 : 26, 70, 'ТОПЛИВО', 13, {
      bold: true, color: '#ff8a6a', origin: [ i ? 1 : 0, 0 ], depth: 101,
    }).setVisible( false ));
    this.scoreText = text( this, W / 2, 34, '0 : 0', 44, { title: true, origin: [ 0.5, 0.5 ], depth: 101 });
    this.roundText = text( this, W / 2, 68, '', 15, { origin: [ 0.5, 0.5 ], depth: 101, color: '#ffe7c9' });
    this.banner = text( this, W / 2, H / 2 - 40, '', 96, { title: true, origin: [ 0.5, 0.5 ], depth: 150, strokeThickness: 8 }).setAlpha( 0 );
    this.toastText = text( this, W / 2, H - 28, '', 18, { origin: [ 0.5, 0.5 ], depth: 150, bold: true }).setAlpha( 0 );
  }

  drawHud() {
    const g = this.hud;
    g.clear();
    const BW = 300;
    this.choppers.forEach(( c, i ) => {
      const right = i === 1;
      const x0 = right ? W - 26 - BW : 26;

      // armor
      g.fillStyle( 0x0d0f1a, 0.6 );
      g.fillRoundedRect( x0 - 3, 41, BW + 6, 20, 6 );
      const k = Math.max( 0, c.hp / TUNE.hp );
      const col = k > 0.5 ? c.def.color : k > 0.25 ? 0xffc23d : 0xff4a3a;
      const fw = Math.round( BW * k );
      g.fillStyle( col, 1 );
      if ( fw > 0 ) g.fillRoundedRect( right ? x0 + BW - fw : x0, 44, fw, 14, 4 );
      g.fillStyle( 0x0d0f1a, 0.55 );
      for ( let s = 1; s < 10; s++ ) g.fillRect( x0 + ( BW * s ) / 10 - 1, 44, 2, 14 );

      // fuel
      const hx = right ? x0 + BW - 150 : x0;
      g.fillStyle( 0x0d0f1a, 0.6 );
      g.fillRoundedRect( hx, 66, 150, 7, 3 );
      const low = c.fuel < 0.25;
      const blink = low && Math.floor( this.time.now / 120 ) % 2;
      g.fillStyle( low ? ( blink ? 0xff3a2a : 0xff8a6a ) : 0xffe2a8, 1 );
      const hw = Math.round( 150 * c.fuel );
      if ( hw > 0 ) g.fillRoundedRect( right ? hx + 150 - hw : hx, 66, hw, 7, 3 );

      // rockets
      for ( let r = 0; r < TUNE.rocket.max; r++ ) {
        const rx = right ? x0 + BW - 150 - 14 - ( r + 1 ) * 30 : x0 + 150 + 14 + r * 30;
        const has = r < c.rockets;
        const charging = r === c.rockets && c.rockets < TUNE.rocket.regenCap;
        g.fillStyle( has ? 0xfff4e6 : 0x0d0f1a, has ? 1 : 0.5 );
        g.fillRoundedRect( rx, 65, 24, 9, 3 );
        if ( has ) {
          g.fillStyle( 0xe8453c, 1 );
          g.fillTriangle( rx + 24, 65, rx + 30, 69.5, rx + 24, 74 );

        } else if ( charging ) {
          g.fillStyle( 0xfff4e6, 0.5 );
          g.fillRoundedRect( rx, 65, Math.max( 2, 24 * ( c.regenT / TUNE.rocket.regen )), 9, 3 );
        }
      }

      this.warnText[ i ].setVisible( low ).setY( 80 );
    });
  }

  flashBanner( str, color, size = 96, hold = 420 ) {
    const b = this.banner;
    this.tweens.killTweensOf( b );
    b.setText( str ).setColor( color ).setFontSize( size ).setScale( 1.4 ).setAlpha( 0 );
    this.tweens.add({ targets: b, scale: 1, alpha: 1, duration: 180, ease: 'Back.out' });
    this.tweens.add({ targets: b, alpha: 0, delay: 180 + hold, duration: 260 });
  }

  floatText( x, y, str, color ) {
    const t = text( this, x, y, str, 20, { bold: true, color, origin: [ 0.5, 0.5 ], depth: 120 });
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, duration: 1100, ease: 'Cubic.out', onComplete: () => t.destroy() });
  }

  toast( str ) {
    const t = this.toastText;
    this.tweens.killTweensOf( t );
    t.setText( str ).setAlpha( 1 );
    this.tweens.add({ targets: t, alpha: 0, delay: 1100, duration: 400 });
  }

  update( time, delta ) {
    pollPads( time );
    const dt = Math.min( delta / 1000, 1 / 20 );
    let inA = playerInput( 0 );
    // one player at this keyboard: either key set flies
    if ( this.mode !== 'pvp' ) {
      const alt = playerInput( 1 );
      inA = { x: inA.x || alt.x, y: inA.y || alt.y, gun: inA.gun || alt.gun, rocket: inA.rocket || alt.rocket };
    }

    if ( this.mode === 'guest' ) {
      // the host's craters reach the map here as effects, the own chopper bumps into it
      this.terrain.update();
      this.updateGuest( dt, inA, time );
      this.updateScenery( dt );
      return;
    }

    const locked = this.state !== 'fight';
    const [ a, b ] = this.choppers;
    let inB;
    if ( this.bot ) {
      inB = this.bot.think( dt );

    } else {
      inB = this.mode === 'host' ? IDLE : playerInput( 1 );
    }

    a.update( dt, inA, locked );
    b.update( dt, inB, locked );
    for ( const c of this.choppers ) {
      const tree = c.alive ? this.trees.touching( c.hit.getBounds()) : -1;
      tree >= 0 && this.fellTree( tree, Math.sign( this.trees.list[ tree ].x - c.x ) || 1 );
    }

    for ( const blt of this.bullets.getChildren()) {
      if ( !blt.active ) {
        continue;
      }

      blt.life -= dt;
      if ( blt.life <= 0 || blt.x < -30 || blt.x > W + 30 || blt.y < -30 || blt.y > H + 30 ) {
        this.killBullet( blt );
        continue;
      }

      const hit = this.terrain.hitAlong( blt.lastX, blt.lastY, blt.x, blt.y );
      const tree = hit ? -1 : this.trees.hitAlong( blt.lastX, blt.lastY, blt.x, blt.y );
      blt.lastX = blt.x;
      blt.lastY = blt.y;
      if ( hit ) {
        this.onBulletWall( blt );
        this.digTerrain( hit.x, hit.y, TUNE.rock.bullet );

      } else if ( tree >= 0 ) {
        this.fellTree( tree, Math.sign( blt.body.velocity.x ) || 1 );
        this.onBulletWall( blt );
      }
    }

    const R = TUNE.rocket;
    for ( const r of this.rockets.getChildren()) {
      if ( !r.active ) {
        continue;
      }

      r.life -= dt;
      r.speed = Math.min( R.speedMax, r.speed + R.accel * dt );
      r.body.setVelocity( r.dir.x * r.speed, r.dir.y * r.speed );
      this.rocketTrail( r.x, r.y, r.dir.x, r.dir.y );
      const hit = this.terrain.hitAlong( r.lastX, r.lastY, r.x, r.y );
      const isTree = !hit && this.trees.hitAlong( r.lastX, r.lastY, r.x, r.y ) >= 0;
      r.lastX = r.x;
      r.lastY = r.y;
      if ( hit ) {
        r.setPosition( hit.x, hit.y );
        this.explodeRocket( r, null );

      } else if ( isTree || r.y > H ) {
        this.explodeRocket( r, null );

      } else if ( r.life <= 0 || r.x < -60 || r.x > W + 60 || r.y < -60 ) {
        r.disableBody( true, true );
        this.endShot( r.id );
      }
    }

    this.terrain.landed().forEach(( id ) => this.settleTerrain( id ));
    this.terrain.update();
    this.updateCrates( dt );
    if ( this.state === 'fight' ) {
      this.crateT -= dt;
      if ( this.crateT <= 0 ) {
        this.spawnCrate();
        const [ lo, hi ] = TUNE.crate.every;
        this.crateT = lo + Math.random() * ( hi - lo );
      }
    }

    this.updateScenery( dt );
    this.mode === 'host' && this.sendSnapshot( time );
  }

  rocketTrail( x, y, dx, dy ) {
    this.fx.trail.emitParticleAt( x - dx * 14, y - dy * 14, 1 );
    this.fx.burn.emitParticleAt( x - dx * 12, y - dy * 12, 1 );
  }

  updateScenery( dt ) {
    for ( const s of this.burns ) {
      s.t -= dt;
      s.k -= dt;
      if ( s.k <= 0 ) {
        s.k = 0.06;
        this.fx.smoke.emitParticleAt( s.x + ( Math.random() - 0.5 ) * 24, s.y, 1 );
        if ( s.t > 1.5 ) this.fx.burn.emitParticleAt( s.x + ( Math.random() - 0.5 ) * 20, s.y, 1 );
      }
    }

    this.burns = this.burns.filter(( s ) => s.t > 0 );
    this.terrain.fall( dt );
    this.updateClouds( dt );
    this.taunts.update();
    this.drawHud();
  }

  showScore() {
    this.scoreText.setText( `${ this.score[ 0 ] } : ${ this.score[ 1 ] }` );
    this.tweens.add({ targets: this.scoreText, scale: 1.35, duration: 160, yoyo: true });
  }

  showRound() {
    this.roundText.setText( `Раунд ${ this.round } · до ${ this.winsNeeded } побед` );
  }

  dropChute( c ) {
    const ch = c.chute;
    c.chute = null;
    this.tweens.add({ targets: ch, alpha: 0, x: ch.x + 30, y: ch.y + 12, angle: 70, duration: 700, onComplete: () => ch.destroy() });
  }

  // online: the guest flies its own chopper and reports the flight and the shots,
  // the host simulates and judges the rest and the guest draws what it reports
  setupNet() {
    this.toast( this.mode === 'host' ? 'Ваш вертолёт оранжевый, слева' : 'Ваш вертолёт мятный, справа' );
    net.onData = ( m ) => this.onNet( m );
    net.onClose = () => this.onNetClosed();
    this.sentAt = 0;
    if ( this.mode === 'host' ) {
      this.outbox = [];
      this.choppers[ 1 ].isRemote = true;
      this.unwrapEffects = this.recordEffects();

    } else {
      this.snap = null;
      // id: the guest's copy of a bullet or rocket
      this.copies = new Map();
      this.guestCrates = new Map();
    }

    // a debug line: ping, route and for the guest the snapshots a second
    this.linkText = text( this, W - 10, H - 8, '', 13, { origin: [ 1, 1 ], depth: 101, color: '#d8d0e4' });
    this.snapCount = 0;
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.showLink() });
  }

  // [ key, object, methods ]: effects the guest replays with the same arguments
  effectTargets() {
    return [
      [ 'scene', this, [ 'boom', 'flashBanner', 'floatText', 'addBurnSpot', 'showScore', 'sayTaunt', 'digTerrain', 'settleTerrain', 'restoreTerrain', 'fellTree', 'treeLanded', 'shove', 'spawnBullet', 'spawnRocket', 'endShot', 'bumped', 'shotHit' ]],
      [ 'camera', this.cameras.main, [ 'shake' ]],
      [ 'sfx', sfx, [ 'gun', 'hit', 'rocket', 'thud', 'explosion', 'pickup', 'beep' ]],
      ...Object.entries( this.fx ).map(([ key, emitter ]) => [ key, emitter, [ 'explode' ]]),
    ];
  }

  // host: each effect call is also queued for the guest, returns the undo function
  recordEffects() {
    const undo = [];
    let isNested = false;
    for ( const [ key, obj, names ] of this.effectTargets()) {
      for ( const name of names ) {
        const isOwn = Object.hasOwn( obj, name );
        const fn = obj[ name ];
        obj[ name ] = ( ...args ) => {
          // an effect made of other effects is sent once
          if ( isNested ) {
            return fn.apply( obj, args );
          }

          this.outbox.push([ key, name, ...args ]);
          isNested = true;
          try {
            return fn.apply( obj, args );

          } finally {
            isNested = false;
          }
        };
        undo.push(() => {
          if ( isOwn ) {
            obj[ name ] = fn;

          } else {
            delete obj[ name ];
          }
        });
      }
    }

    return () => undo.forEach(( u ) => u());
  }

  onNet( m ) {
    const guest = this.choppers[ 1 ];
    if ( m.t === 'fire' ) {
      this.onGuestShot( m );

    } else if ( m.t === 'fly' ) {
      // a report from the last round would pull the chopper off its start
      const isValid = m.round === this.round && Array.isArray( m.motion ) && m.motion.length === 13 && m.motion.every( Number.isFinite );
      isValid && guest.alive && guest.setMotion( m.motion );

    } else if ( m.t === 'hit' ) {
      this.onGuestHit( m.id );

    } else if ( m.t === 'impact' ) {
      Number.isFinite( m.crash ) && guest.alive && guest.bump( Math.min( Math.max( m.crash, 0 ), TUNE.maxV ));

    } else if ( m.t === 'taunt' ) {
      // it comes from the other browser, so the voice and anger are checked
      Number.isInteger( m.voice ) && VOICES[ m.voice ] && this.requestTaunt( 1, Math.min( 2, Math.max( 0, m.anger | 0 )), m.voice );

    } else if ( m.t === 'snap' ) {
      this.snap = m;
      this.snapCount++;
      if ( m.round !== this.round ) {
        this.round = m.round;
        this.showRound();
        this.choppers[ this.me ].reset();
        [ ...this.copies.keys() ].forEach(( id ) => this.endShot( id ));
      }

    } else if ( m.t === 'fx' ) {
      // the score first: showScore among the effects reads it
      this.score = m.score;
      const targets = Object.fromEntries( this.effectTargets().map(([ key, obj ]) => [ key, obj ]));
      for ( const [ key, name, ...args ] of m.effects ) targets[ key ][ name ]( ...args );

    } else if ( m.t === 'end' ) {
      m.stats.forEach(( st, i ) => { this.choppers[ i ].stats = st; });
      this.showMatchEnd( this.choppers[ m.winner ]);

    } else if ( m.t === 'rematch' ) {
      this.state === 'matchEnd' && this.rematch();

    } else if ( m.t === 'restart' ) {
      this.scene.restart({ mode: this.mode, wins: this.winsNeeded });
    }
  }

  // host: the guest has already shown its shot, a refused one is called off so its copy vanishes
  onGuestShot({ kind, shot }) {
    const guest = this.choppers[ 1 ];
    const isValid = ( kind === 'bullet' || kind === 'rocket' )
      && Array.isArray( shot ) && shot.length === 6 && shot.every( Number.isFinite )
      && shot[ 0 ] % 2 === 1 && shot[ 1 ] === guest.id;
    if ( !isValid ) {
      return;
    }

    const isRocket = kind === 'rocket';
    if ( !guest.alive || this.state !== 'fight' || ( isRocket && guest.rockets <= 0 )) {
      this.endShot( shot[ 0 ]);
      return;
    }

    if ( isRocket ) {
      guest.rockets--;
      this.spawnRocket( ...shot );

    } else {
      guest.muzzleT = 0.045;
      this.spawnBullet( ...shot );
    }
  }

  // host: the guest saw its shot hit the host chopper, it takes the hit where the shot is now
  onGuestHit( id ) {
    const target = this.choppers[ 0 ];
    const shot = [ ...this.bullets.getChildren(), ...this.rockets.getChildren() ].find(( o ) => o.active && o.id === id && o.owner.isRemote );
    // far from the target: a stale or false report
    if ( !shot || !target.alive || Phaser.Math.Distance.Between( shot.x, shot.y, target.x, target.y ) > 150 ) {
      return;
    }

    shot.isBullet ? this.onBulletHit( shot, target ) : this.explodeRocket( shot, target );
  }

  async showLink() {
    const info = await net.linkInfo();
    // the scene may be gone by the time the stats arrive
    if ( !info || !this.linkText.active ) {
      return;
    }

    const snaps = this.mode === 'guest' ? ` · снимки ${ this.snapCount }/с` : '';
    this.snapCount = 0;
    this.linkText.setText( `пинг ${ info.ping } мс · ${ info.isRelay ? 'через сервер' : 'напрямую' }${ snaps }` );
  }

  onNetClosed() {
    net.close();
    this.state = 'gone';
    this.flashBanner( 'Соперник отключился', '#ff8a6a', 56, 1500 );
    this.time.delayedCall( 2200, () => this.scene.start( 'Menu' ));
  }

  // the host starts the rematch for both
  rematch() {
    if ( this.mode === 'guest' ) {
      net.send({ t: 'rematch' });
      return;
    }

    this.mode === 'host' && net.send({ t: 'restart' });
    this.scene.restart({ mode: this.mode, wins: this.winsNeeded });
  }

  leave() {
    this.isOnline && net.close();
    this.scene.start( 'Menu' );
  }

  sendSnapshot( time ) {
    // about 70 a second at most, also on fast monitors
    if ( time - this.sentAt < 12 ) {
      return;
    }

    this.sentAt = time;
    // effects must all arrive, the score goes with them as showScore reads it
    if ( this.outbox.length ) {
      net.send({ t: 'fx', effects: this.outbox, score: this.score });
      this.outbox = [];
    }

    // a slow link gets fewer but fresh states
    if ( net.isBusy()) {
      return;
    }

    const list = ( group, fn ) => group.getChildren().filter(( o ) => o.active ).map( fn );
    net.sendState({
      t: 'snap',
      choppers: this.choppers.map(( c ) => c.netState()),
      crates: list( this.crates, ( o ) => [ o.id, round2( o.x ), round2( o.y ), o.kind, round2( o.alpha ), o.chute ? round2( o.chute.rotation ) : null ]),
      round: this.round,
      isLocked: this.state !== 'fight',
    });
  }

  updateGuest( dt, inp, time ) {
    const m = this.snap;
    if ( !m ) {
      return;
    }

    // a wreck falls on the host, so a dead chopper is drawn from the snapshot like the other one
    this.choppers.forEach(( c, i ) => {
      const s = m.choppers[ i ];
      if ( i === this.me && s.alive ) {
        c.tick( dt );
        c.applyStatus( s );
        c.fly( dt, inp, m.isLocked );
        c.arm( dt, inp, m.isLocked );

      } else {
        c.mirror( s, dt );
      }
    });

    const mine = this.choppers[ this.me ];
    if ( mine.alive && time - this.sentAt >= 12 && !net.isBusy()) {
      this.sentAt = time;
      net.sendState({ t: 'fly', round: this.round, motion: mine.motion() });
    }

    this.updateCopies( dt );
    this.syncCrates( m.crates );
  }

  // guest: crates keep the host's id, so each parachute drops or fades with its own crate
  syncCrates( list ) {
    const seen = new Set();
    for ( const [ id, x, y, kind, alpha, chuteRot ] of list ) {
      seen.add( id );
      let c = this.guestCrates.get( id );
      if ( !c ) {
        c = this.add.image( x, y, `crate-${ kind }` ).setScale( 1 / ZOOM ).setDepth( 6 );
        c.chute = chuteRot === null ? null : this.add.image( x, y - 10, 'chute' ).setOrigin( 0.5, 1 ).setScale( 1 / ZOOM ).setDepth( 6 );
        this.guestCrates.set( id, c );
      }

      c.setPosition( x, y ).setAlpha( alpha );
      if ( chuteRot !== null ) {
        c.chute?.setPosition( x, y - 10 ).setRotation( chuteRot );

      } else if ( c.chute ) {
        this.dropChute( c );
      }
    }

    for ( const [ id, c ] of this.guestCrates ) {
      if ( !seen.has( id )) {
        this.removeCrate( c );
        this.guestCrates.delete( id );
      }
    }
  }
}
