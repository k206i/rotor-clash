let ctx = null;
let master = null;
let noise = null;
let muted = false;

try {
  muted = localStorage.getItem( 'rotor-clash-muted' ) === '1';
} catch { /* storage unavailable, keep the default */ }

function init() {
  if ( ctx ) {
    return true;
  }

  const AC = window.AudioContext || window.webkitAudioContext;
  if ( !AC ) {
    return false;
  }

  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.6;
  const comp = ctx.createDynamicsCompressor();
  master.connect( comp ).connect( ctx.destination );
  noise = ctx.createBuffer( 1, ctx.sampleRate, ctx.sampleRate );
  const d = noise.getChannelData( 0 );
  for ( let i = 0; i < d.length; i++ ) d[ i ] = Math.random() * 2 - 1;
  return true;
}

// browsers allow audio only after a user gesture
function unlock() {
  if ( !init()) {
    return;
  }

  if ( ctx.state === 'suspended' ) ctx.resume().catch(() => {});
}
window.addEventListener( 'keydown', unlock );
window.addEventListener( 'pointerdown', unlock );

const ready = () => ctx && ctx.state === 'running';

function out( pan = 0 ) {
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max( -1, Math.min( 1, pan ));
  p.connect( master );
  return p;
}

function env( gain, t0, a, peak, dur ) {
  gain.gain.setValueAtTime( 0.0001, t0 );
  gain.gain.exponentialRampToValueAtTime( peak, t0 + a );
  gain.gain.exponentialRampToValueAtTime( 0.0001, t0 + dur );
}

function noiseBurst({ pan = 0, dur = 0.1, peak = 0.3, type = 'bandpass', f0 = 1800, f1 = f0, q = 1, attack = 0.004 }) {
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime( f0, t );
  f.frequency.exponentialRampToValueAtTime( Math.max( 30, f1 ), t + dur );
  const g = ctx.createGain();
  env( g, t, attack, peak, dur );
  src.connect( f ).connect( g ).connect( out( pan ));
  src.start( t, Math.random() * 0.5 );
  src.stop( t + dur + 0.05 );
}

function tone({ pan = 0, type = 'sine', f0 = 440, f1 = f0, dur = 0.15, peak = 0.2, delay = 0, attack = 0.005 }) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime( f0, t );
  o.frequency.exponentialRampToValueAtTime( Math.max( 20, f1 ), t + dur );
  const g = ctx.createGain();
  env( g, t, attack, peak, dur );
  o.connect( g ).connect( out( pan ));
  o.start( t );
  o.stop( t + dur + 0.05 );
}

export const sfx = {
  get muted() { return muted; },

  toggleMute() {
    muted = !muted;
    try { localStorage.setItem( 'rotor-clash-muted', muted ? '1' : '0' ); } catch { /* ignore */ }
    if ( master ) master.gain.setTargetAtTime( muted ? 0 : 0.6, ctx.currentTime, 0.02 );
    return muted;
  },

  gun( pan ) {
    if ( !ready()) {
      return;
    }

    noiseBurst({ pan, dur: 0.07, peak: 0.22, f0: 2400, f1: 900, q: 0.8 });
    tone({ pan, type: 'square', f0: 180, f1: 70, dur: 0.05, peak: 0.06 });
  },

  rocket( pan ) {
    if ( !ready()) {
      return;
    }

    noiseBurst({ pan, dur: 0.5, peak: 0.25, type: 'bandpass', f0: 600, f1: 2600, q: 1.5, attack: 0.02 });
    tone({ pan, type: 'sawtooth', f0: 260, f1: 90, dur: 0.35, peak: 0.05 });
  },

  hit( pan ) {
    if ( !ready()) {
      return;
    }

    tone({ pan, type: 'triangle', f0: 1300 + Math.random() * 300, f1: 600, dur: 0.06, peak: 0.08 });
  },

  thud( pan, k = 1 ) {
    if ( !ready()) {
      return;
    }

    noiseBurst({ pan, dur: 0.18, peak: 0.3 * k, type: 'lowpass', f0: 700, f1: 120 });
    tone({ pan, type: 'sine', f0: 120, f1: 45, dur: 0.2, peak: 0.25 * k });
  },

  explosion( pan, size = 1 ) {
    if ( !ready()) {
      return;
    }

    const dur = 0.7 + size * 0.5;
    noiseBurst({ pan, dur, peak: Math.min( 1, 0.55 * size ), type: 'lowpass', f0: 1400, f1: 70, q: 0.7, attack: 0.006 });
    tone({ pan, type: 'sine', f0: 95, f1: 32, dur: dur * 0.8, peak: Math.min( 0.9, 0.5 * size ) });
  },

  pickup( pan ) {
    if ( !ready()) {
      return;
    }

    tone({ pan, f0: 660, dur: 0.1, peak: 0.16 });
    tone({ pan, f0: 990, dur: 0.16, peak: 0.16, delay: 0.08 });
    tone({ pan, f0: 1320, dur: 0.22, peak: 0.12, delay: 0.16 });
  },

  beep( high = false ) {
    if ( !ready()) {
      return;
    }

    tone({ type: 'square', f0: high ? 880 : 440, dur: high ? 0.35 : 0.14, peak: 0.08 });
  },

  click() {
    if ( !ready()) {
      return;
    }

    tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.05, peak: 0.08 });
  },

  // endless rotor chop: noise modulated by a low-frequency oscillator
  rotor() {
    if ( !init()) {
      return { set() {}, stop() {} };
    }

    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const amp = ctx.createGain();
    amp.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 15;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect( depth ).connect( amp.gain );
    const vol = ctx.createGain();
    vol.gain.value = 0;
    const pan = ctx.createStereoPanner();
    src.connect( lp ).connect( amp ).connect( vol ).connect( pan ).connect( master );
    src.start();
    lfo.start();
    return {
      set( level, p, rate = 1 ) {
        const t = ctx.currentTime;
        vol.gain.setTargetAtTime( level * 0.16, t, 0.08 );
        pan.pan.setTargetAtTime( Math.max( -1, Math.min( 1, p )), t, 0.05 );
        lfo.frequency.setTargetAtTime( 15 * rate, t, 0.1 );
      },
      stop() {
        try {
          vol.gain.setTargetAtTime( 0, ctx.currentTime, 0.05 );
          src.stop( ctx.currentTime + 0.3 );
          lfo.stop( ctx.currentTime + 0.3 );
        } catch { /* already stopped */ }
      },
    };
  },
};
