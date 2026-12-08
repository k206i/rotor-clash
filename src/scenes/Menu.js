import Phaser from 'phaser';
import { W, PLAYERS, WINS_OPTIONS, KEYS } from '../config.js';
import { makeChopperView } from '../objects/Chopper.js';
import { onKey, pollPads, padCount } from '../input.js';
import { sfx, VOICES, makePhrase } from '../sfx.js';
import { addBackdrop, text, FONT_UI } from './common.js';

const MODES = [
  { id: 'pvp', label: 'Два игрока' },
  { id: 'bot', label: 'Против компьютера' },
  { id: 'online', label: 'Игра по сети' },
];
const GRAWLIX = '#@!%&$*?';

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
    this.makeVoicePicker();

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
    g.fillRoundedRect( 190, 400, 900, 214, 16 );
    g.lineStyle( 1, 0xffffff, 0.12 );
    g.strokeRoundedRect( 190, 400, 900, 214, 16 );
    g.lineStyle( 1, 0xffffff, 0.1 );
    g.lineBetween( W / 2, 418, W / 2, 560 );

    const cols = [
      { p: PLAYERS[ 0 ], x: 230, fly: [ 'W', 'A', 'S', 'D' ], gun: 'F', rocket: 'G', taunt: 'R', alt: 'запасные: Пробел и Q' },
      { p: PLAYERS[ 1 ], x: 680, fly: [ '↑', '←', '↓', '→' ], gun: 'K', rocket: 'L', taunt: 'J', alt: 'запасные: Num0 / Enter и Num1' },
    ];
    this.p2Title = null;
    cols.forEach(( c, i ) => {
      const title = text( this, c.x, 420, c.p.name, 22, { title: true, color: c.p.css, depth: 40, strokeThickness: 0 });
      if ( i === 1 ) this.p2Title = title;
      let x = c.x;
      c.fly.forEach(( k ) => { x += this.keycap( g, x, 462, k ) + 6; });
      x = text( this, x + 8, 479, 'полёт', 19, { origin: [ 0, 0.5 ], depth: 40, color: '#e8e2f0' }).getRightCenter().x + 26;
      x += this.keycap( g, x, 462, c.taunt ) + 10;
      text( this, x, 479, 'насмешка', 19, { origin: [ 0, 0.5 ], depth: 40, color: '#e8e2f0' });
      x = c.x;
      x += this.keycap( g, x, 508, c.gun ) + 10;
      x = text( this, x, 525, 'пулемёт', 19, { origin: [ 0, 0.5 ], depth: 40, color: '#e8e2f0' }).getRightCenter().x + 26;
      x += this.keycap( g, x, 508, c.rocket ) + 10;
      text( this, x, 525, 'ракета', 19, { origin: [ 0, 0.5 ], depth: 40, color: '#e8e2f0' });
      text( this, c.x, 552, c.alt, 15, { origin: [ 0, 0.5 ], depth: 40, color: '#a9a2b8' });
    });
    this.tip = text( this, W / 2, 590, '', 16, { origin: [ 0.5, 0.5 ], depth: 40, color: '#ffd9b0' });
  }

  keycap( g, x, y, label ) {
    const w = 36;
    g.fillStyle( 0x07080e, 0.9 );
    g.fillRoundedRect( x, y + 3, w, 34, 7 );
    g.fillStyle( 0xf3ede2, 1 );
    g.fillRoundedRect( x, y, w, 32, 7 );
    g.fillStyle( 0xffffff, 1 );
    g.fillRoundedRect( x + 3, y + 2, w - 6, 22, 5 );
    this.add.text( x + w / 2, y + 14, label, {
      fontFamily: FONT_UI, fontSize: '19px', fontStyle: '700', color: '#1c1d2b',
    }).setOrigin( 0.5 ).setDepth( 40 ).setResolution( 2 );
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
    this.p2Title.setText( mode === 'bot' ? 'Компьютер' : PLAYERS[ 1 ].name );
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
  makeVoicePicker() {
    const select = document.createElement( 'select' );
    select.style.cssText = 'position: fixed; top: 10px; left: 10px; z-index: 10; padding: 4px 8px; '
      + 'font: 600 14px "Exo 2", sans-serif; color: #fff4e6; background: #161a2b; border: 1px solid #ffd27a; border-radius: 6px;';
    select.add( new Option( 'Голос: случайный', -1 ));
    VOICES.forEach(( v, i ) => select.add( new Option( `Голос: ${ v.name }`, i )));
    select.value = this.registry.get( 'tauntVoice' ) ?? -1;
    select.addEventListener( 'change', () => {
      this.registry.set( 'tauntVoice', Number( select.value ));
      // give the keys back to the menu
      select.blur();
    });
    document.body.append( select );
    this.events.once( 'shutdown', () => select.remove());
  }

  // prototype: the voice name is shown to pick the voices worth keeping
  taunt( i ) {
    if ( this.bubbles[ i ]) {
      return;
    }

    const voice = VOICES[ this.registry.get( 'tauntVoice' )] || Phaser.Utils.Array.GetRandom( VOICES );
    const phrase = makePhrase( voice );
    const duration = sfx.taunt( phrase, voice, i ? 0.6 : -0.6 );
    const swear = phrase.map(( word ) => word.map(() => Phaser.Utils.Array.GetRandom([ ...GRAWLIX ])).join( '' )).join( ' ' );
    const line = text( this, 0, -9, `${ swear }!`, 26, { title: true, color: '#1c1d2b', origin: [ 0.5, 0.5 ], strokeThickness: 0, shadow: false });
    const label = text( this, 0, 17, `голос: ${ voice.name }`, 13, { bold: true, color: '#6b6478', origin: [ 0.5, 0.5 ], shadow: false });
    const w = Math.max( line.width, label.width ) + 36;
    const h = 62;
    // the bubble sits outward of its chopper, the tail points back at it
    const tailX = i ? -30 : 30;
    const g = this.add.graphics();
    g.fillStyle( 0xfff4e6, 1 );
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
    this.time.delayedCall(( duration + 0.5 ) * 1000, () => this.tweens.add({
      targets: bubble, alpha: 0, scale: 0.8, duration: 200,
      onComplete: () => {
        bubble.destroy();
        this.bubbles[ i ] = null;
      },
    }));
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
