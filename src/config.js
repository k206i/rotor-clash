export const W = 1280;
export const H = 720;
// the canvas is ZOOM times the world, the cameras zoom in: text and lines stay sharp on Full HD
export const ZOOM = 1.5;
export const GROUND_Y = 664;
export const CEILING_Y = 58;

// rectangles that choppers, bullets and rockets crash into,
// the spire is a STAMP in battle, its rects here only guide the bot
export const SOLIDS = [
  { x: 0, y: GROUND_Y, w: W, h: H - GROUND_Y, kind: 'ground' },
  { x: 40, y: 644, w: 140, h: 20, kind: 'pad' },
  { x: 1100, y: 644, w: 140, h: 20, kind: 'pad' },
  { x: 600, y: 380, w: 80, h: 180, kind: 'spire' },
  { x: 575, y: 560, w: 130, h: 104, kind: 'spire' },
];

export const PADS = SOLIDS.filter(( s ) => s.kind === 'pad' );

// what nothing can break: the terrain rests on it
export const FIXED = SOLIDS.filter(( s ) => s.kind === 'ground' || s.kind === 'pad' );

// breakable parts of the map: a texture with its top left corner at x, y,
// sunk till their bottom outline hides behind the ground, or they seem to float
export const STAMPS = [
  { tex: 'spire', x: 528, y: 410, material: 'rock' },
];

// pines on the ground, x is the trunk: a hit or a chopper fells them till the next round
export const TREES = [
  { tex: 'pine-1', x: 330 }, { tex: 'pine-2', x: 398 },
  { tex: 'pine-2', x: 882 }, { tex: 'pine-1', x: 950 },
];

// the share of a crater a hit digs out of each material, rock is 1
export const MATERIALS = { rock: 1, concrete: 0.6 };

export const SPAWN_Y = 644 - 18 - 1;

export const PLAYERS = [
  {
    id: 0, name: 'Игрок 1', tex: 'heli-0', spawnX: 110, facing: 1,
    color: 0xff7a3d, css: '#ff8a4c', light: '#ffc08a', dark: '#a8401c',
  },
  {
    id: 1, name: 'Игрок 2', tex: 'heli-1', spawnX: 1170, facing: -1,
    color: 0x3fd6a8, css: '#46dcb0', light: '#9ff3d9', dark: '#157a60',
  },
];

// physical key codes (KeyboardEvent.code), independent of the keyboard layout
export const KEYS = [
  {
    up: [ 'KeyW' ], down: [ 'KeyS' ], left: [ 'KeyA' ], right: [ 'KeyD' ],
    gun: [ 'KeyF', 'Space' ], rocket: [ 'KeyG', 'KeyQ' ], taunt: [ 'KeyR' ],
  },
  {
    up: [ 'ArrowUp' ], down: [ 'ArrowDown' ], left: [ 'ArrowLeft' ], right: [ 'ArrowRight' ],
    gun: [ 'KeyK', 'Numpad0', 'Enter' ], rocket: [ 'KeyL', 'Numpad1' ], taunt: [ 'KeyJ' ],
  },
];

export const TUNE = {
  hp: 100,
  maxV: 280,           // speed cap on each axis, px/s
  thrust: 304,         // acceleration from the controls, px/s²
  gravity: 155,        // pull down unless climbing, px/s²
  sink: 45,            // slow settle between rounds
  tilt: 0.26,          // hull tilt at full throttle, rad
  crashSpeed: 140,     // slower impacts are harmless, at maxV they are fatal
  ramDamage: 6,        // chopper-to-chopper ram

  gun: {
    interval: 0.085, speed: 280, damage: 34, life: 6,
  },

  fuel: {
    tank: 120,         // seconds of flight on a full tank
    refill: 0.5,       // seconds to fill up on a pad
  },

  rocket: {
    damage: 100, splash: 85, splashDamage: 22, selfFactor: 0.5,
    speed0: 280, speedMax: 820, accel: 1500,
    cooldown: 0.6, start: 2, max: 4,
    regen: 8,          // seconds per rocket
    regenCap: 2,       // regenerates only up to this count
  },

  crate: {
    first: 7, every: [ 9, 13 ], maxOnField: 2, life: 14, fallSpeed: 70,
    repair: 30, rockets: 2,
  },

  rock: {
    bullet: 7,         // radius of a bullet hole in rock, px
    rocket: 24,        // radius of a rocket crater in rock, px
    pierce: 28,        // a rocket digs a second crater this far ahead along its flight, px
  },
};

export const WINS_OPTIONS = [ 3, 5, 7 ];
