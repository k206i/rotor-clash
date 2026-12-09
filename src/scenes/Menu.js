import Phaser from 'phaser';
import { W, PLAYERS, WINS_OPTIONS, KEYS } from '../config.js';
import { makeChopperView } from '../objects/Chopper.js';
import { onKey, pollPads, padCount, isTauntHeld } from '../input.js';
import { sfx, VOICES, makePhrase, enraged } from '../sfx.js';
import { addBackdrop, text, FONT_UI } from './common.js';

const MODES = [
  { id: 'online', label: 'Игра по сети' },
  { id: 'bot', label: 'Против компьютера' },
  { id: 'pvp', label: 'Два игрока' },
];
const GRAWLIX = '#@!%&$*?';
// the bubble reddens as the taunts get angrier
const BUBBLE_COLORS = [ 0xfff4e6, 0xffc2ad, 0xff8a70 ];

export class MenuScene extends Phaser.Scene {
  constructor() {
    super( 'Menu' );
  }

  create() {
    this.modeIdx = this.registry.get( 'modeIdx' ) ?? 0;
    this.winsIdx = this.registry.get( 'winsIdx' ) ?? 0;
    this.updateClouds = addBackdrop( this );

    const shade = this.add.graphics().setDepth( 20 );
    shade.fillGradientStyle( 0x0c0e18, 0x0c0e18, 0x0c0e18, 0x0c0e18, 0.15, 0.15, 0.7, 0.7 );
    shade.fillRect( 0, 0, W, 720 );

    this.views = PLAYERS.map(( p, i ) => {
      const v = makeChopperView( this, p ).setDepth( 30 ).setScale( 1.6 );
      v.scaleX = 1.6 * p.facing;
      v.baseX = i ? 1080 : 200;
      v.baseY = 150;
      v.setPosition( v.baseX, v.baseY ).setRotation( 0.08 * p.facing );
      return v;
    });
    this.bubbles = [ null, null ];

    text( this, W / 2, 104, 'ROTOR CLASH', 92, { title: true, origin: [ 0.5, 0.5 ], depth: 40, strokeThickness: 10 });
    text( this, W / 2, 170, 'дуэль вертолётов на одной клавиатуре', 24, { origin: [ 0.5, 0.5 ], depth: 40, color: '#ffe7c9' });

    this.buttons = MODES.map(( m, i ) => this.makeButton( W / 2, 226 + i * 58, m.label, () => {
      this.modeIdx = i;
      this.start();
    }));

    this.winsText = text( this, W / 2, 384, '', 22, { origin: [ 0.5, 0.5 ], depth: 40, bold: true });
    this.winsText.setInteractive({ useHandCursor: true }).on( 'pointerdown', () => this.changeWins( 1 ));

    this.drawControls();

    this.hint = text( this, W / 2, 652, 'Enter или Пробел — в бой', 24, { origin: [ 0.5, 0.5 ], depth: 40, color: '#ffe08a', bold: true });
    this.tweens.add({ targets: this.hint, alpha: 0.5, duration: 700, yoyo: true, repeat: -1 });
    this.footer = text( this, W / 2, 692, '', 15, { origin: [ 0.5, 0.5 ], depth: 40, color: '#d8d0e4' });

    this.refresh();
    this.offKey = onKey(( code, e ) => this.onKey( code, e ));
    this.events.once( 'shutdown', () => this.offKey());
  }

  makeButton( x, y, label, onClick ) {
    const g = this.add.graphics().setDepth( 39 );
    const t = text( this, x, y, label, 26, { title: true, origin: [ 0.5, 0.5 ], depth: 40, strokeThickness: 0, shadow: false });
    const zone = this.add.zone( x, y, 400, 54 ).setInteractive({ useHandCursor: true }).setDepth( 41 );
    zone.on( 'pointerover', () => {
      const i = this.buttons.findIndex(( b ) => b.zone === zone );
      if ( i !== this.modeIdx ) {
        this.modeIdx = i;
        sfx.click();
        this.refresh();
      }
    });
    zone.on( 'pointerdown', onClick );
    return { g, t, zone, x, y };
  }

  drawControls() {
    const g = this.add.graphics().setDepth( 38 );
    g.fillStyle( 0x0c0e18, 0.62 );
    g.fillRoundedRect( 190, 400, 900, 226, 16 );
    g.lineStyle( 1, 0xffffff, 0.12 );
    g.strokeRoundedRect( 190, 400, 900, 226, 16 );

    const arrows = [ '↑', '←', '↓', '→' ];
    this.solo = this.add.container().setDepth( 40 );
    this.drawKeys( this.solo, { who: 0, title: 'Управление', color: '#fff4e6', x: 450, fly: arrows, gun: 'F', rocket: 'G', taunt: 'R' });

    this.duo = this.add.container().setDepth( 40 );
    this.duo.add( this.add.graphics().lineStyle( 1, 0xffffff, 0.1 ).lineBetween( W / 2, 416, W / 2, 590 ));
    [
      { who: 0, title: PLAYERS[ 0 ].name, color: PLAYERS[ 0 ].css, x: 230, fly: [ 'W', 'A', 'S', 'D' ], gun: 'F', rocket: 'G', taunt: 'R', alt: 'запасные: Пробел и Q' },
      { who: 1, title: PLAYERS[ 1 ].name, color: PLAYERS[ 1 ].css, x: 680, fly: arrows, gun: 'K', rocket: 'L', taunt: 'J', alt: 'запасные: Num0 / Enter и Num1' },
    ].forEach(( c ) => this.drawKeys( this.duo, c ));
    this.tip = text( this, W / 2, 606, '', 16, { origin: [ 0.5, 0.5 ], depth: 40, color: '#ffd9b0' });
  }

  drawKeys( box, c ) {
    const g = this.add.graphics();
    const label = ( x, y, s, size = 19, color = '#e8e2f0' ) => {
      const t = text( this, x, y, s, size, { origin: [ 0, 0.5 ], color });
      box.add( t );
      return t.getRightCenter().x;
    };
    box.add([ g, text( this, c.x, 410, c.title, 22, { title: true, color: c.color, strokeThickness: 0 }) ]);
    let x = c.x;
    c.fly.forEach(( k ) => { x += this.keycap( box, g, x, 448, k ) + 6; });
    label( x + 8, 465, 'полёт' );
    x = c.x + this.keycap( box, g, c.x, 490, c.gun ) + 10;
    x = label( x, 507, 'пулемёт' ) + 26;
    x += this.keycap( box, g, x, 490, c.rocket ) + 10;
    label( x, 507, 'ракета' );
    x = c.x + this.keycap( box, g, c.x, 532, c.taunt ) + 10;
    x = label( x, 549, 'насмешка' ) + 18;
    box.add( this.add.dom( x, 549, this.makeVoicePicker( c.who )).setOrigin( 0, 0.5 ));
    c.alt && label( c.x, 582, c.alt, 15, '#a9a2b8' );
  }

  keycap( box, g, x, y, label ) {
    const w = 36;
    g.fillStyle( 0x07080e, 0.9 );
    g.fillRoundedRect( x, y + 3, w, 34, 7 );
    g.fillStyle( 0xf3ede2, 1 );
    g.fillRoundedRect( x, y, w, 32, 7 );
    g.fillStyle( 0xffffff, 1 );
    g.fillRoundedRect( x + 3, y + 2, w - 6, 22, 5 );
    box.add( this.add.text( x + w / 2, y + 14, label, {
      fontFamily: FONT_UI, fontSize: '19px', fontStyle: '700', color: '#1c1d2b',
    }).setOrigin( 0.5 ).setResolution( 2 ));
    return w;
  }

  refresh() {
    this.buttons.forEach(( b, i ) => {
      const on = i === this.modeIdx;
      b.g.clear();
      if ( on ) {
        b.g.fillStyle( 0xffd27a, 1 );
        b.g.fillRoundedRect( b.x - 200, b.y - 27, 400, 54, 12 );
        b.g.fillStyle( 0xffffff, 0.35 );
        b.g.fillRoundedRect( b.x - 196, b.y - 24, 392, 20, 9 );

      } else {
        b.g.fillStyle( 0x0c0e18, 0.55 );
        b.g.fillRoundedRect( b.x - 200, b.y - 27, 400, 54, 12 );
        b.g.lineStyle( 2, 0xffffff, 0.25 );
        b.g.strokeRoundedRect( b.x - 200, b.y - 27, 400, 54, 12 );
      }

      b.t.setColor( on ? '#1c1d2b' : '#fff4e6' );
    });

    this.winsText.setText( `◀   до ${ WINS_OPTIONS[ this.winsIdx ] } побед   ▶` );
    const mode = MODES[ this.modeIdx ].id;
    const isDuo = mode === 'pvp';
    this.duo.setVisible( isDuo );
    this.solo.setVisible( !isDuo );
    this.tip.setText({
      bot: 'Против компьютера можно играть любым набором клавиш: WASD или стрелками.',
      online: 'Один создаёт игру и называет код, второй подключается. Управление: WASD или стрелки.',
    }[ mode ] || 'Сбивают три пули или одна ракета. Заправка на площадках. Ракеты копятся сами до двух.' );
    const pads = padCount();
    const touchOnly = window.matchMedia?.( '(hover: none) and (pointer: coarse)' ).matches && !pads;
    this.footer.setText( touchOnly
      ? 'Для игры нужна клавиатура или геймпад'
      : `Esc — пауза   ·   M — звук ${ sfx.muted ? 'выкл' : 'вкл' }   ·   `
        + ( pads ? `геймпадов подключено: ${ pads }` : 'геймпады подключаются сами' ));
    this.hint.setText( document.hasFocus() ? 'Enter или Пробел — в бой' : 'Щёлкните по игре, чтобы включить клавиатуру' );
  }

  changeWins( d ) {
    this.winsIdx = ( this.winsIdx + d + WINS_OPTIONS.length ) % WINS_OPTIONS.length;
    sfx.click();
    this.refresh();
  }

  onKey( code, e ) {
    if ( e.repeat && !code.startsWith( 'Arrow' )) {
      return;
    }

    const who = KEYS.findIndex(( k ) => k.taunt.includes( code ));
    if ( who >= 0 ) {
      this.taunt( who );
      return;
    }

    if ([ 'ArrowUp', 'KeyW', 'PadUp' ].includes( code )) {
      this.modeIdx = Math.max( 0, this.modeIdx - 1 );

    } else if ([ 'ArrowDown', 'KeyS', 'PadDown' ].includes( code )) {
      this.modeIdx = Math.min( MODES.length - 1, this.modeIdx + 1 );

    } else if ([ 'ArrowLeft', 'KeyA', 'PadLeft' ].includes( code )) {
      return this.changeWins( -1 );

    } else if ([ 'ArrowRight', 'KeyD', 'PadRight' ].includes( code )) {
      return this.changeWins( 1 );

    } else if ( /^Digit[1-3]$/.test( code )) {
      this.modeIdx = Number( code[ 5 ]) - 1;

    } else if ( code === 'KeyM' ) {
      sfx.toggleMute();

    } else if ([ 'Enter', 'Space', 'KeyF', 'KeyK', 'PadA', 'PadStart', 'NumpadEnter' ].includes( code )) {
      return this.start();

    } else {
      return;
    }

    sfx.click();
    this.refresh();
  }

  start() {
    this.registry.set( 'modeIdx', this.modeIdx );
    this.registry.set( 'winsIdx', this.winsIdx );
    sfx.beep( true );
    const mode = MODES[ this.modeIdx ].id;
    if ( mode === 'online' ) {
      this.scene.start( 'Lobby' );
      return;
    }

    this.scene.start( 'Game', { mode, wins: WINS_OPTIONS[ this.winsIdx ] });
  }

  // temporary: a plain page dropdown to try the taunt voices one by one
  makeVoicePicker( who ) {
    const select = document.createElement( 'select' );
    select.name = `tauntVoice${ who }`;
    select.style.cssText = 'padding: 4px 8px; '
      + 'font: 600 16px "Exo 2", sans-serif; color: #fff4e6; background: #161a2b; border: 1px solid #ffd27a; border-radius: 6px;';
    select.add( new Option( 'Голос: случайный', -1 ));
    VOICES.forEach(( v, i ) => select.add( new Option( `Голос: ${ v.name }`, i )));
    select.value = this.registry.get( select.name ) ?? -1;
    select.addEventListener( 'change', () => {
      this.registry.set( select.name, Number( select.value ));
      // player 1 has a picker in both panels
      document.getElementsByName( select.name ).forEach(( s ) => { s.value = select.value; });
      // give the keys back to the menu
      select.blur();
    });
    return select;
  }

  // prototype: the voice name is shown to pick the voices worth keeping
  taunt( i, anger = 0 ) {
    if ( this.bubbles[ i ]) {
      return;
    }

    const voice = VOICES[ this.registry.get( `tauntVoice${ i }` )] || Phaser.Utils.Array.GetRandom( VOICES );
    const phrase = makePhrase( voice );
    const duration = sfx.taunt( phrase, enraged( voice, anger ), i ? 0.6 : -0.6 );
    const swear = phrase.map(( word ) => word.map(() => Phaser.Utils.Array.GetRandom([ ...GRAWLIX ])).join( '' )).join( ' ' );
    const line = text( this, 0, -9, `${ swear }!`, 26, { title: true, color: '#1c1d2b', origin: [ 0.5, 0.5 ], strokeThickness: 0, shadow: false });
    const label = text( this, 0, 17, `голос: ${ voice.name }`, 13, { bold: true, color: '#6b6478', origin: [ 0.5, 0.5 ], shadow: false });
    const w = Math.max( line.width, label.width ) + 36;
    const h = 62;
    // the bubble sits outward of its chopper, the tail points back at it
    const tailX = i ? -30 : 30;
    const g = this.add.graphics();
    g.fillStyle( BUBBLE_COLORS[ anger ], 1 );
    g.lineStyle( 3, 0x1c1d2b, 1 );
    g.fillRoundedRect( -w / 2, -h / 2, w, h, 16 );
    g.strokeRoundedRect( -w / 2, -h / 2, w, h, 16 );
    g.fillTriangle( tailX - 10, h / 2 - 2, tailX + 10, h / 2 - 2, tailX, h / 2 + 18 );
    g.lineBetween( tailX - 10, h / 2, tailX, h / 2 + 18 );
    g.lineBetween( tailX + 10, h / 2, tailX, h / 2 + 18 );

    const v = this.views[ i ];
    const bubble = this.add.container( v.x - tailX, v.y - 100, [ g, line, label ]).setDepth( 45 ).setScale( 0.3 );
    this.bubbles[ i ] = bubble;
    this.tweens.add({ targets: bubble, scale: 1, duration: 180, ease: 'Back.out' });
    this.time.delayedCall( duration * 1000, () => {
      this.tweens.add({
        targets: bubble, alpha: 0, scale: 0.8, duration: 200, delay: 500,
        onComplete: () => {
          bubble.destroy();
          this.bubbles[ i ] = null;
        },
      });
      // a held key keeps the taunts coming, a second apart and angrier up to the third one
      this.time.delayedCall( 1000, () => isTauntHeld( i ) && this.taunt( i, Math.min( anger + 1, 2 )));
    });
  }

  update( time, delta ) {
    pollPads( time );
    const dt = delta / 1000;
    this.updateClouds( dt );
    this.views.forEach(( v, i ) => {
      v.spin( dt, 1 );
      v.y = v.baseY + Math.sin( time / 600 + i * 2 ) * 8;
      v.x = v.baseX + Math.sin( time / 1300 + i ) * 14;
      this.bubbles[ i ]?.setPosition( v.x + ( i ? 30 : -30 ), v.y - 100 );
    });

    if ( Math.floor( time / 1000 ) !== this.lastPadCheck ) {
      this.lastPadCheck = Math.floor( time / 1000 );
      this.refresh();
    }
  }
}
