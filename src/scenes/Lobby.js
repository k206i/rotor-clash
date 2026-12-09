import Phaser from 'phaser';
import { W, H, ZOOM, WINS_OPTIONS } from '../config.js';
import { onKey, pollPads } from '../input.js';
import { sfx } from '../sfx.js';
import { net } from '../net.js';
import { addBackdrop, text } from './common.js';

const CODE_LEN = 4;
const NO_SERVER = 'Нет связи с сервером PeerJS. Проверьте интернет';
const ERRORS = {
  'peer-unavailable': 'Игра с таким кодом не найдена',
  'browser-incompatible': 'Этот браузер не умеет играть по сети',
  network: NO_SERVER,
  'server-error': NO_SERVER,
  'socket-error': NO_SERVER,
  'socket-closed': NO_SERVER,
};
const OPTIONS = [ 'Создать игру', 'Подключиться' ];
const HINTS = {
  choose: 'Enter: выбрать   ·   Esc: в меню',
  hosting: 'Esc: отмена',
  entering: 'Enter: подключиться   ·   Esc: назад',
  joining: 'Esc: отмена',
};

export class LobbyScene extends Phaser.Scene {
  constructor() {
    super( 'Lobby' );
  }

  create() {
    this.cameras.main.setOrigin( 0 ).setZoom( ZOOM );
    this.wins = WINS_OPTIONS[ this.registry.get( 'winsIdx' ) ?? 0 ];
    this.pick = 0;
    this.code = '';
    this.updateClouds = addBackdrop( this );
    const shade = this.add.graphics().setDepth( 20 );
    shade.fillStyle( 0x0c0e18, 0.55 );
    shade.fillRect( 0, 0, W, H );

    text( this, W / 2, 110, 'ИГРА ПО СЕТИ', 72, { title: true, origin: [ 0.5, 0.5 ], depth: 40, strokeThickness: 8 });
    this.buttons = OPTIONS.map(( label, i ) => {
      const y = 250 + i * 66;
      const g = this.add.graphics().setDepth( 39 );
      const t = text( this, W / 2, y, label, 26, { title: true, origin: [ 0.5, 0.5 ], depth: 40, strokeThickness: 0, shadow: false });
      const zone = this.add.zone( W / 2, y, 400, 54 ).setInteractive({ useHandCursor: true }).setDepth( 41 );
      zone.on( 'pointerover', () => this.step === 'choose' && this.choose( i ));
      zone.on( 'pointerdown', () => this.step === 'choose' && this.confirm());
      return { g, t, zone, y };
    });
    this.big = text( this, W / 2, 300, '', 96, { title: true, origin: [ 0.5, 0.5 ], depth: 40, color: '#ffe08a', strokeThickness: 8 });
    this.status = text( this, W / 2, 430, '', 22, { origin: [ 0.5, 0.5 ], depth: 40, align: 'center', wrap: 900, bold: true });
    this.hint = text( this, W / 2, 652, '', 20, { origin: [ 0.5, 0.5 ], depth: 40, color: '#d8d0e4' });

    net.onError = ( type ) => this.onError( type );
    net.onClose = () => this.fail( 'Хозяин закрыл игру' );
    net.onData = ( m ) => {
      if ( m.t === 'start' ) this.scene.start( 'Game', { mode: 'guest', wins: m.wins });
    };
    this.offKey = onKey(( code, e ) => this.onKey( code, e ));
    this.events.once( 'shutdown', () => {
      this.offKey();
      net.onError = null;
      net.onClose = null;
      net.onData = null;
    });
    this.intro = `Матч до ${ this.wins } побед. Создавший игру летает на оранжевом вертолёте, подключившийся на мятном.`;
    this.show( 'choose', this.intro );
  }

  show( step, status, isError = false ) {
    this.step = step;
    const isChoosing = step === 'choose';
    this.buttons.forEach(( b, i ) => {
      const isOn = i === this.pick;
      b.g.clear();
      b.g.setVisible( isChoosing );
      b.t.setVisible( isChoosing ).setColor( isOn ? '#1c1d2b' : '#fff4e6' );
      if ( isOn ) {
        b.g.fillStyle( 0xffd27a, 1 );
        b.g.fillRoundedRect( W / 2 - 200, b.y - 27, 400, 54, 12 );
        b.g.fillStyle( 0xffffff, 0.35 );
        b.g.fillRoundedRect( W / 2 - 196, b.y - 24, 392, 20, 9 );

      } else {
        b.g.fillStyle( 0x0c0e18, 0.55 );
        b.g.fillRoundedRect( W / 2 - 200, b.y - 27, 400, 54, 12 );
        b.g.lineStyle( 2, 0xffffff, 0.25 );
        b.g.strokeRoundedRect( W / 2 - 200, b.y - 27, 400, 54, 12 );
      }
    });

    const isHostReady = step === 'hosting' && this.isReady;
    this.big.setText( isChoosing || ( step === 'hosting' && !isHostReady )
      ? ''
      : this.code.padEnd( CODE_LEN, '_' ).split( '' ).join( ' ' ));
    this.status.setPosition( W / 2, isChoosing ? 430 : 410 ).setText( status ).setColor( isError ? '#ff8a6a' : '#fff4e6' );
    this.hint.setText( HINTS[ step ]);
  }

  choose( i ) {
    if ( i !== this.pick ) {
      this.pick = i;
      sfx.click();
      this.show( 'choose', this.intro );
    }
  }

  confirm() {
    sfx.beep( true );
    if ( this.pick === 0 ) {
      this.host();

    } else {
      this.code = '';
      this.show( 'entering', 'Введите код, который назвал соперник' );
    }
  }

  host() {
    this.code = String( Phaser.Math.Between( 1000, 9999 ));
    this.isReady = false;
    this.show( 'hosting', 'Создаём игру…' );
    net.host( this.code, () => {
      this.isReady = true;
      this.show( 'hosting', 'Назовите этот код сопернику и ждите подключения' );
    }, () => {
      net.send({ t: 'start', wins: this.wins });
      this.scene.start( 'Game', { mode: 'host', wins: this.wins });
    });
  }

  join() {
    this.show( 'joining', 'Подключаемся…' );
    net.join( this.code, () => this.show( 'joining', 'Соединились, ждём хозяина…' ));
    this.joinTimer = this.time.delayedCall( 15000, () => this.fail( 'Не удалось соединиться. Возможно, сеть одного из игроков не пускает прямое соединение' ));
  }

  fail( msg ) {
    // a late error after a cancel changes nothing
    if ( this.step !== 'hosting' && this.step !== 'joining' ) {
      return;
    }

    net.close();
    this.joinTimer?.remove();
    this.show( this.step === 'hosting' ? 'choose' : 'entering', msg, true );
  }

  onError( type ) {
    // someone else already holds this room code
    if ( type === 'unavailable-id' && this.step === 'hosting' ) {
      net.close();
      this.host();
      return;
    }

    this.fail( ERRORS[ type ] || 'Ошибка соединения' );
  }

  onKey( code, e ) {
    if ( e.repeat ) {
      return;
    }

    const isBack = [ 'Escape', 'PadB' ].includes( code );
    const isOk = [ 'Enter', 'NumpadEnter', 'Space', 'PadA', 'PadStart' ].includes( code );
    if ( this.step === 'choose' ) {
      if ( isBack ) {
        this.scene.start( 'Menu' );

      } else if ([ 'ArrowUp', 'KeyW', 'PadUp', 'ArrowDown', 'KeyS', 'PadDown' ].includes( code )) {
        this.choose( 1 - this.pick );

      } else if ( isOk ) {
        this.confirm();
      }

      return;
    }

    if ( isBack ) {
      net.close();
      this.joinTimer?.remove();
      this.show( 'choose', this.intro );
      return;
    }

    if ( this.step !== 'entering' ) {
      return;
    }

    const digit = code.match( /^(?:Digit|Numpad)(\d)$/ )?.[ 1 ];
    if ( digit && this.code.length < CODE_LEN ) {
      this.code += digit;

    } else if ( code === 'Backspace' ) {
      this.code = this.code.slice( 0, -1 );

    } else if ( isOk && this.code.length === CODE_LEN ) {
      this.join();
      return;
    }

    this.show( 'entering', 'Введите код, который назвал соперник' );
  }

  update( time, delta ) {
    pollPads( time );
    this.updateClouds( delta / 1000 );
  }
}
