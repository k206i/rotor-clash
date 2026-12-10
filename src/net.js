// online link: the PeerJS server only introduces the two browsers, game data then goes directly between them
const PREFIX = 'rotor-clash-';
// unsent bytes above this mean the link is slower than the game
const BUSY_BYTES = 8000;

// two decimals are plenty on screen and cut the traffic
export const round2 = ( v ) => Math.round( v * 100 ) / 100;

let peer = null;
let conn = null;
// game states only: a lost one is not resent and order is not kept, the next one replaces it anyway
let fast = null;
let sentN = 0;
let shownN = 0;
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

// a state that arrives after a newer one is dropped
function receive( msg ) {
  if ( msg.t === 'snap' ) {
    if ( msg.n <= shownN ) {
      return;
    }

    shownN = msg.n;
  }

  net.onData?.( msg );
}

function attach( c, onOpen ) {
  c.on( 'open', () => {
    conn = c;
    // both browsers open it with the same id: no handshake of its own, and PeerJS does not take it over
    fast = c.peerConnection.createDataChannel( 'snap', { negotiated: true, id: 42, ordered: false, maxRetransmits: 0 });
    fast.onmessage = ( e ) => receive( JSON.parse( e.data ));
    sentN = 0;
    shownN = 0;
    // the match needs only the direct link, the room code is free again
    peer?.disconnect();
    onOpen();
  });
  c.on( 'data', receive );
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

  // the latest game state, over the fast channel once it is open
  sendState( msg ) {
    const m = { ...msg, n: ++sentN };
    if ( fast?.readyState === 'open' ) {
      fast.send( JSON.stringify( m ));

    } else {
      net.send( m );
    }
  },

  isBusy() {
    const ch = fast?.readyState === 'open' ? fast : conn?.dataChannel;
    return ( ch?.bufferedAmount ?? 0 ) > BUSY_BYTES;
  },

  // ping in ms and whether the link goes through a relay server, null until the link is up
  async linkInfo() {
    const pc = conn?.peerConnection;
    if ( !pc ) {
      return null;
    }

    const stats = await pc.getStats();
    const all = [ ...stats.values() ];
    const id = all.find(( s ) => s.type === 'transport' )?.selectedCandidatePairId;
    // Firefox marks the pair itself instead
    const pair = stats.get( id ) ?? all.find(( s ) => s.type === 'candidate-pair' && s.selected );
    if ( !pair ) {
      return null;
    }

    const isRelay = [ pair.localCandidateId, pair.remoteCandidateId ].some(( c ) => stats.get( c )?.candidateType === 'relay' );
    const rtt = pair.currentRoundTripTime;
    return { ping: rtt == null ? '?' : Math.round( rtt * 1000 ), isRelay };
  },

  close() {
    session++;
    const p = peer;
    peer = null;
    conn = null;
    fast = null;
    p?.destroy();
  },
};

// tell the opponent right away instead of letting the link time out
window.addEventListener( 'pagehide', () => net.close());
