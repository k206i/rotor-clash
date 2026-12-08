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

// first three formants of each vowel for an adult voice, Hz
const VOWELS = {
  у: [ 320, 750, 2400 ],
  а: [ 700, 1150, 2500 ],
  о: [ 450, 800, 2500 ],
  ы: [ 330, 1500, 2400 ],
  э: [ 500, 1700, 2500 ],
  и: [ 280, 2200, 2900 ],
};
// iotated vowels slide from "и" into the plain one
const IOTATED = { я: 'а' };
const isVowel = ( ch ) => !!( VOWELS[ ch ] || IOTATED[ ch ]);
// repeats set the odds: mostly "бу" and "ва"
const VOWEL_POOL = 'ууууааааооыэи';
const CONSONANT_POOL = 'бббвввдддммннррг';
const pickFrom = ( s ) => s[ Math.floor( Math.random() * s.length ) ];

// pitch: Hz, size: formant scale (a smaller head sounds higher), tempo: syllable speed,
// mask: muffling cutoff, Hz, drive: distortion, wobble: vibrato depth, isFlat: no intonation,
// less robotic: breath: air mixed into the vowels (about 3 is a whisper), jitter: random pitch drift,
// scoop: each syllable slides up into its pitch and gets its own loudness, soft: 0..1 wider, less ringing vowels,
// range: how far the pitch swings between syllables, 1 is ±10%, extra: the voice's own sounds mixed into the common ones
export const VOICES = [
  {
    name: 'Бас', pitch: 62, size: 0.78, tempo: 0.78, mask: 900, drive: 1.5, wave: 'sawtooth', wobble: 0.015,
    breath: 0.6, jitter: 0.03, scoop: 0.08, soft: 0.8,
  },
  { name: 'Противогаз', pitch: 140, size: 0.95, tempo: 1.05, mask: 650, drive: 5, wave: 'sawtooth', wobble: 0.03 },
  { name: 'Робот', pitch: 130, size: 1, tempo: 1, mask: 1300, drive: 2, wave: 'square', wobble: 0, isFlat: true },
  {
    name: 'Бурундук', pitch: 520, size: 1.5, tempo: 1.6, mask: 3200, drive: 1.1, wave: 'sawtooth', wobble: 0.02,
    breath: 0.2, jitter: 0.03, scoop: 0.12, soft: 0.5,
  },
  {
    name: 'Дед', pitch: 105, size: 0.92, tempo: 0.8, mask: 1100, drive: 2, wave: 'sawtooth', wobble: 0.05,
    breath: 1.2, jitter: 0.05, scoop: 0.08, soft: 0.8, extra: [ 'кх', 'ухх', 'охх' ],
  },
  {
    name: 'Тётка', pitch: 255, size: 1.22, tempo: 1.15, mask: 2800, drive: 1.05, wave: 'sawtooth', wobble: 0.02,
    breath: 0.8, jitter: 0.025, scoop: 0.15, soft: 0.7, range: 2,
  },
  {
    name: 'Хулиган', pitch: 150, size: 1, tempo: 1.3, mask: 1400, drive: 1.8, wave: 'sawtooth', wobble: 0.01,
    breath: 0.4, jitter: 0.05, scoop: 0.25, soft: 0.6,
  },
  {
    name: 'Здоровяк', pitch: 78, size: 0.82, tempo: 0.8, mask: 800, drive: 1.6, wave: 'sawtooth', wobble: 0.015,
    breath: 0.6, jitter: 0.02, scoop: 0.1, soft: 0.7,
  },
  {
    name: 'Анимешка', pitch: 380, size: 1.35, tempo: 1.35, mask: 3400, drive: 1, wave: 'sawtooth', wobble: 0.03,
    breath: 0.5, jitter: 0.02, scoop: 0.2, soft: 0.8, range: 2.5, extra: [ 'ня', 'ми' ],
  },
];

// gibberish words made of syllables like "бу", a word sometimes repeats its first syllable ("вуву"),
// about every third syllable comes from the voice's own sounds if it has any
export function makePhrase( voice ) {
  const syllable = () => ( voice.extra && Math.random() < 0.3
    ? pickFrom( voice.extra )
    : pickFrom( CONSONANT_POOL ) + pickFrom( VOWEL_POOL ));
  const words = [];
  let left = 3 + Math.floor( Math.random() * 5 );
  while ( left > 0 ) {
    const n = Math.min( left, 1 + Math.floor( Math.random() * 3 ));
    const word = [];
    for ( let i = 0; i < n; i++ ) {
      word.push( i === 1 && Math.random() < 0.4 ? word[ 0 ] : syllable());
    }

    words.push( word );
    left -= n;
  }

  return words;
}

function driveCurve( k ) {
  const curve = new Float32Array( 256 );
  for ( let i = 0; i < 256; i++ ) curve[ i ] = Math.tanh( k * ( i / 127.5 - 1 )) / Math.tanh( k );
  return curve;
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

  // mumbles a phrase from makePhrase() through a mask, returns its length in seconds even when silent
  taunt( phrase, voice, pan = 0 ) {
    const syl = 0.15 / voice.tempo;
    const gap = 0.08 / voice.tempo;
    // a syllable with an exhale ("ухх") is drawn out
    const lengthOf = ( s ) => syl * ( s.endsWith( 'х' ) ? 1.6 : 1 );
    const count = phrase.flat().length;
    const total = phrase.flat().reduce(( sum, s ) => sum + lengthOf( s ), 0 ) + ( phrase.length - 1 ) * gap;
    if ( !ready()) {
      return total;
    }

    const t0 = ctx.currentTime + 0.02;
    const end = t0 + total;

    // vocal cords buzz through three vowel formants
    const buzz = ctx.createOscillator();
    buzz.type = voice.wave;
    const amp = ctx.createGain();
    amp.gain.value = 0;
    const formants = [[ 1, 6 ], [ 0.6, 10 ], [ 0.3, 14 ]].map(([ level, q ]) => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q * ( 1 - 0.6 * ( voice.soft || 0 ));
      const g = ctx.createGain();
      g.gain.value = level;
      buzz.connect( f ).connect( g ).connect( amp );
      return f;
    });
    const setFormants = ( hz, t ) => formants.forEach(( f, k ) => f.frequency.setTargetAtTime( hz[ k ] * voice.size, t, 0.02 ));

    // hiss and bursts of the consonants
    const hiss = ctx.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    const hissAmp = ctx.createGain();
    hissAmp.gain.value = 0;
    hiss.connect( hissFilter ).connect( hissAmp );
    if ( voice.breath ) {
      const breath = ctx.createGain();
      breath.gain.value = voice.breath;
      hiss.connect( breath );
      formants.forEach(( f ) => breath.connect( f ));
    }

    // the mask: distortion and a boxy low-pass
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve( voice.drive );
    const mask = ctx.createBiquadFilter();
    mask.type = 'lowpass';
    mask.frequency.value = voice.mask;
    mask.Q.value = 2;
    const vol = ctx.createGain();
    vol.gain.value = 0.5;
    amp.connect( shaper );
    hissAmp.connect( shaper );
    shaper.connect( mask ).connect( vol ).connect( out( pan ));

    if ( voice.wobble ) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5;
      const depth = ctx.createGain();
      depth.gain.value = voice.pitch * voice.wobble;
      lfo.connect( depth ).connect( buzz.frequency );
      lfo.start( t0 );
      lfo.stop( end + 0.3 );
    }

    if ( voice.jitter ) {
      // white noise below 8 Hz is about 65 times quieter than the full band
      const drift = ctx.createBiquadFilter();
      drift.type = 'lowpass';
      drift.frequency.value = 8;
      const depth = ctx.createGain();
      depth.gain.value = voice.pitch * voice.jitter * 65;
      hiss.connect( drift ).connect( depth ).connect( buzz.frequency );
    }

    buzz.frequency.setValueAtTime( voice.pitch, t0 );
    formants.forEach(( f, k ) => f.frequency.setValueAtTime( VOWELS.а[ k ] * voice.size, t0 ));
    // a question goes up at the end, anything else goes down
    const ending = Math.random() < 0.35 ? 1.35 : 0.85;
    const scoop = voice.scoop || 0;
    let t = t0;
    let n = 0;
    for ( const word of phrase ) {
      for ( const s of word ) {
        // optional consonant, optional vowel, "х" at the end for an exhale: "бу", "ня", "ухх", "кх"
        const len = lengthOf( s );
        const cons = isVowel( s[ 0 ]) ? '' : s[ 0 ];
        const vowel = [ ...s ].find( isVowel );
        const v = t + ( cons ? len * 0.3 : 0 );
        const pitch = voice.isFlat
          ? voice.pitch
          : voice.pitch * ( 1.08 - 0.18 * n / count ) * ( 1 + ( Math.random() - 0.5 ) * 0.2 * ( voice.range || 1 )) * ( n === count - 1 ? ending : 1 );
        buzz.frequency.setTargetAtTime( pitch * ( 1 - scoop ), t, scoop ? 0.01 : 0.03 );
        scoop && buzz.frequency.setTargetAtTime( pitch, v, 0.04 );
        const stress = scoop ? 0.7 + Math.random() * 0.3 : 1;

        if ( /[бдгк]/.test( cons )) {
          // closed lips or tongue, then a short burst
          amp.gain.setTargetAtTime( 0, t, 0.005 );
          hissFilter.frequency.setValueAtTime({ б: 700, д: 3200, г: 1600, к: 2200 }[ cons ], v - 0.015 );
          hissAmp.gain.setValueAtTime( 0.35, v - 0.015 );
          hissAmp.gain.setTargetAtTime( 0, v - 0.008, 0.008 );

        } else if ( /[мн]/.test( cons )) {
          amp.gain.setTargetAtTime( 0.3, t, 0.01 );
          setFormants([ 250, cons === 'м' ? 1000 : 1500, 2400 ], t );

        } else if ( cons === 'в' ) {
          amp.gain.setTargetAtTime( 0.4, t, 0.01 );
          setFormants([ 300, 900, 2300 ], t );
          hissFilter.frequency.setValueAtTime( 1800, t );
          hissAmp.gain.setTargetAtTime( 0.08, t, 0.01 );
          hissAmp.gain.setTargetAtTime( 0, v, 0.01 );

        } else if ( cons === 'р' ) {
          // rolled "р"
          const d = ( v - t ) / 3;
          for ( let k = 0; k < 3; k++ ) {
            amp.gain.setTargetAtTime( 0.15, t + k * d, 0.004 );
            amp.gain.setTargetAtTime( 0.8, t + k * d + d / 2, 0.004 );
          }
        }

        if ( IOTATED[ vowel ]) {
          setFormants( VOWELS.и, ( t + v ) / 2 );
          setFormants( VOWELS[ IOTATED[ vowel ]], v + len * 0.2 );

        } else if ( vowel ) {
          setFormants( VOWELS[ vowel ], ( t + v ) / 2 );
        }

        vowel && amp.gain.setTargetAtTime( stress, v, 0.012 );
        if ( s.endsWith( 'х' )) {
          // the voice fades into a hoarse exhale, or there is only the exhale ("кх")
          const h = vowel ? t + len * 0.55 : v;
          amp.gain.setTargetAtTime( 0, h, 0.05 );
          hissFilter.frequency.setValueAtTime( 1300, h );
          hissAmp.gain.setTargetAtTime( 0.14, h, 0.02 );
          hissAmp.gain.setTargetAtTime( 0, t + len * 0.9, 0.05 );
        }

        t += len;
        n++;
      }

      amp.gain.setTargetAtTime( 0, t - 0.02, 0.015 );
      t += gap;
    }

    buzz.start( t0 );
    buzz.stop( end + 0.3 );
    hiss.start( t0 );
    hiss.stop( end + 0.3 );
    return total;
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
