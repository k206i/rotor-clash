// online link: the PeerJS server only introduces the two browsers, game data then goes directly between them
const PREFIX = 'rotor-clash-';
// unsent bytes above this mean the link is slower than the game
const BUSY_BYTES = 8000;

// two decimals are plenty on screen and cut the traffic
export const round2 = ( v ) => Math.round( v * 100 ) / 100;

let peer = null;
let conn = null;
let session = 0;

async function makePeer( id ) {
  const mine = ++session;
  const { Peer } = await import( 'peerjs' );
  // cancelled while the library was loading
  if ( mine !== session ) {
    return null;
  }

  peer = id ? new Peer( id ) : new Peer();
  peer.on( 'error', ( e ) => net.onError?.( e.type ));
  return peer;
}

function attach( c, onOpen ) {
  c.on( 'open', () => {
    conn = c;
    // the match needs only the direct link, the room code is free again
    peer?.disconnect();
    onOpen();
  });
  c.on( 'data', ( msg ) => net.onData?.( msg ));
  c.on( 'close', () => {
    if ( conn === c ) {
      conn = null;
      net.onClose?.();
    }
  });
  c.on( 'error', () => c.close());
}

export const net = {
  onData: null,
  onClose: null,
  onError: null,

  async host( code, onReady, onGuest ) {
    const p = await makePeer( PREFIX + code );
    p?.on( 'open', onReady );
    p?.on( 'connection', ( c ) => {
      if ( conn ) {
        c.close();
        return;
      }

      attach( c, onGuest );
    });
  },

  async join( code, onOpen ) {
    const p = await makePeer();
    p?.on( 'open', () => attach( p.connect( PREFIX + code, { reliable: true, serialization: 'json' }), onOpen ));
  },

  send( msg ) {
    conn?.open && conn.send( msg );
  },

  isBusy() {
    return ( conn?.dataChannel?.bufferedAmount ?? 0 ) > BUSY_BYTES;
  },

  close() {
    session++;
    const p = peer;
    peer = null;
    conn = null;
    p?.destroy();
  },
};

// tell the opponent right away instead of letting the link time out
window.addEventListener( 'pagehide', () => net.close());
