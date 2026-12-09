import { KEYS } from './config.js';

const down = new Set();
const listeners = new Set();
const GAME_CODES = new Set([
  ...KEYS.flatMap(( k ) => Object.values( k ).flat()),
  'Escape', 'Tab', 'Backspace', 'Space', 'Enter',
]);

window.addEventListener( 'keydown', ( e ) => {
  if ( GAME_CODES.has( e.code ) || e.code.startsWith( 'Arrow' )) e.preventDefault();
  down.add( e.code );
  for ( const fn of [ ...listeners ]) fn( e.code, { repeat: e.repeat, key: e.key });
});
window.addEventListener( 'keyup', ( e ) => down.delete( e.code ));
window.addEventListener( 'blur', () => down.clear());

const any = ( codes ) => codes.some(( c ) => down.has( c ));
export const isTauntHeld = ( i ) => any( KEYS[ i ].taunt );
const DEAD = 0.22;

function pads() {
  const list = navigator.getGamepads ? [ ...navigator.getGamepads() ] : [];
  return list.filter(( p ) => p && p.connected );
}

const btn = ( p, i ) => !!p.buttons[ i ] && ( p.buttons[ i ].pressed || p.buttons[ i ].value > 0.35 );

function padState( p ) {
  let x = Math.abs( p.axes[ 0 ] || 0 ) > DEAD ? p.axes[ 0 ] : 0;
  let y = Math.abs( p.axes[ 1 ] || 0 ) > DEAD ? p.axes[ 1 ] : 0;
  if ( btn( p, 14 )) x = -1;
  if ( btn( p, 15 )) x = 1;
  if ( btn( p, 12 )) y = -1;
  if ( btn( p, 13 )) y = 1;

  return {
    x, y,
    gun: btn( p, 0 ) || btn( p, 7 ) || btn( p, 5 ),
    rocket: btn( p, 1 ) || btn( p, 2 ) || btn( p, 6 ) || btn( p, 4 ),
  };
}

// x, y in [-1..1], gun / rocket: whether held
export function playerInput( i ) {
  const k = KEYS[ i ];
  let x = ( any( k.right ) ? 1 : 0 ) - ( any( k.left ) ? 1 : 0 );
  let y = ( any( k.down ) ? 1 : 0 ) - ( any( k.up ) ? 1 : 0 );
  let gun = any( k.gun );
  let rocket = any( k.rocket );

  const p = pads()[ i ];
  if ( p ) {
    const s = padState( p );
    if ( s.x ) x = s.x;
    if ( s.y ) y = s.y;
    gun = gun || s.gun;
    rocket = rocket || s.rocket;
  }

  return { x, y, gun, rocket };
}

export function padCount() {
  return pads().length;
}

// gamepad buttons arrive as Pad* codes, returns an unsubscribe function
export function onKey( fn ) {
  listeners.add( fn );
  return () => listeners.delete( fn );
}

// turns gamepad press edges into onKey events
const prev = new Map();
let lastPoll = -1;
export function pollPads( now ) {
  if ( now === lastPoll ) {
    return;
  }

  lastPoll = now;
  pads().forEach(( p, idx ) => {
    const s = padState( p );
    const cur = {
      PadUp: s.y < -0.6, PadDown: s.y > 0.6, PadLeft: s.x < -0.6, PadRight: s.x > 0.6,
      PadA: btn( p, 0 ), PadB: btn( p, 1 ), PadStart: btn( p, 9 ),
    };
    const before = prev.get( p.index ) || {};
    for ( const code of Object.keys( cur )) {
      if ( cur[ code ] && !before[ code ]) {
        for ( const fn of [ ...listeners ]) fn( code, { repeat: false, pad: idx });
      }
    }

    prev.set( p.index, cur );
  });
}
