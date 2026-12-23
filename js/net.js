/* Forge & Monster's — transport du coop : PeerJS (WebRTC) + serveur public de mise en relation PeerJS
   ----------------------------------------------------------------------------------------------
   Chargé seulement quand on ouvre le coop : le jeu solo n'en dépend pas et marche hors ligne.
   L'hôte crée un Peer d'identifiant 'fm-' + CODE (4 lettres sans ambiguïté). Les invités s'y connectent
   (canal fiable et ordonné). Messages = JSON en texte ; au-delà de 16 000 caractères ils sont découpés
   (l'instantané d'une grande usine fait quelques dizaines de Ko). L'état fréquent est « jetable » : sauté si
   le tampon d'envoi déborde (le suivant le remplace).
   Identité : chaque appareil a un identifiant stable (profil coop) ; c'est lui qui sert de clé chez l'hôte,
   ce qui permet de retrouver son personnage en revenant, même après une reprise de la sauvegarde.
   Reconnexion : un invité qui perd la liaison réessaie pendant ~30 s (le temps qu'un hôte sur iPhone revienne
   dans le navigateur) ; un invité muet depuis 10 s est considéré parti. */
const CoopNet = (() => {
  const PREFIX = 'fm-', LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ', CHUNK = 16000, TRIES = 10;
  const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js', QRLIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  const OPTS = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
  const N = { code: '', mode: null, ping: 0, onStatus: () => { } };
  let peer = null, conns = {}, hostConn = null, closing = false, timers = [], join = null, lastHost = 0, tries = 0, cid = 1, prof = null;
  const libs = {};
  function script(src) { return libs[src] ||= new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => { delete libs[src]; ko(new Error('lib')); }; document.head.appendChild(s); }); }
  N.load = () => typeof Peer === 'function' ? Promise.resolve() : script(LIB);
  N.loadQR = () => typeof QRCode === 'function' ? Promise.resolve() : script(QRLIB);
  const status = (type, text = '', x = {}) => { try { N.onStatus(Object.assign({ type, text }, x)); } catch (e) { console.error(e); } };
  const every = (ms, f) => timers.push(setInterval(f, ms));
  const clear = () => { timers.forEach(clearInterval); timers = []; };
  N.normCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  N.validCode = s => /^[A-Z]{4}$/.test(s) && [...s].every(c => LETTERS.includes(c));
  const randCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[Math.random() * LETTERS.length | 0]; return s; };
  function errText(e) {
    switch (e && e.type) {
      case 'peer-unavailable': return 'Aucune partie avec ce code. Vérifie les 4 lettres (ou l’hôte a fermé la partie).';
      case 'network': case 'socket-error': case 'socket-closed': case 'server-error': return 'Impossible de joindre le serveur de mise en relation. Vérifie ta connexion Internet et réessaie.';
      case 'browser-incompatible': return 'Ce navigateur ne gère pas le jeu en réseau (WebRTC). Essaie Safari, Chrome ou Firefox à jour.';
      case 'webrtc': return 'La connexion directe entre appareils a échoué. Essayez d’être sur le même Wi-Fi, ou partagez la connexion d’un téléphone.';
      case 'unavailable-id': return 'Ce code est déjà pris.';
      default: return 'Erreur réseau inattendue' + (e && e.type ? ' (' + e.type + ')' : '') + '.';
    }
  }
  /* envoi : texte JSON, découpé si besoin ; drop = message jetable */
  function send(c, m, drop, pre) {
    if (!c || !c.open) return false; const s = pre || JSON.stringify(m);
    try {
      const dc = c.dataChannel; if (drop && dc && dc.bufferedAmount > 262144) return false;
      if (s.length <= CHUNK) { c.send(s); return true; }
      const id = cid++, n = Math.ceil(s.length / CHUNK); for (let i = 0; i < n; i++) c.send(JSON.stringify({ '~': id, i, n, s: s.slice(i * CHUNK, (i + 1) * CHUNK) })); return true;
    } catch (e) { console.warn('envoi', e); return false; }
  }
  function recv(c, raw) {
    let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; } if (!m || typeof m !== 'object') return null;
    if (m['~'] === undefined) return m; const B = c._parts ||= {}; const q = B[m['~']] ||= []; q[m.i] = m.s;
    if (q.filter(x => x !== undefined).length < m.n) return null; delete B[m['~']]; try { return JSON.parse(q.join('')); } catch { return null; }
  }
  /* transport remis à coop.js */
  const T = {
    sendTo(uid, m, drop) { send(conns[uid], m, drop); },
    broadcast(m, drop) { const ks = Object.keys(conns); if (!ks.length) return; const s = JSON.stringify(m); for (const u of ks) send(conns[u], m, drop, s); },
    sendInput(m) { send(hostConn, m); },
    leave() { N.leave(); }
  };
  N.T = T;

  /* ---------------- hôte ---------------- */
  N.host = function (p, onReady, wantCode, _n = 0) {
    N.leave(true); closing = false; prof = p; N.mode = 'host';
    const code = wantCode && N.validCode(wantCode) ? wantCode : randCode(), pr = new Peer(PREFIX + code, OPTS); peer = pr;
    pr.on('open', () => { if (peer !== pr) return; N.code = code; try { sessionStorage.setItem('forge.coop.room', code); } catch { } status('ready', '', { code }); onReady && onReady(code); clear(); every(2000, beat); });
    pr.on('connection', c => accept(c));
    pr.on('disconnected', () => { if (!closing && peer === pr && !pr.destroyed) setTimeout(() => { try { if (!pr.destroyed) pr.reconnect(); } catch { } }, 1500); });
    pr.on('error', e => {
      if (peer !== pr) return;
      if (e.type === 'unavailable-id') { try { pr.destroy(); } catch { } if (wantCode && _n < 5) { setTimeout(() => peer === pr && N.host(p, onReady, wantCode, _n + 1), 2000); return; } if (_n < 12) { N.host(p, onReady, '', _n + 1); return; } }
      if (e.type === 'peer-unavailable') return; status('error', errText(e));
    });
  };
  function accept(c) {
    let uid = null;
    c.on('data', raw => {
      const m = recv(c, raw); if (!m) return; c._seen = Date.now();
      if (m.t === 'hello') {
        const u = String(m.uid || '').slice(0, 40); if (!u) return;
        if (m.v !== COOP_V) { send(c, { t: 'deny', s: 'Versions du jeu différentes : rechargez la page tous les deux.' }); setTimeout(() => c.close(), 400); return; }
        const why = coopJoin(u, { name: m.name, col: m.col }, true);
        if (why) { send(c, { t: 'deny', s: why }); setTimeout(() => { try { c.close(); } catch { } }, 400); return; }
        if (conns[u] && conns[u] !== c) { const o = conns[u]; try { o.close(); } catch { } }
        uid = u; conns[u] = c; send(c, { t: 'welcome', code: N.code }); coopJoin(u, { name: m.name, col: m.col }); return;
      }
      if (!uid || conns[uid] !== c) return;
      if (m.t === 'ping') { send(c, { t: 'pong', ts: m.ts }); return; }
      if (m.t === 'bye') { drop(uid, c); return; }
      coopInput(uid, m);
    });
    c.on('close', () => { if (uid && conns[uid] === c) drop(uid, c); });
    c.on('error', e => console.warn('canal', e));
  }
  function drop(uid, c) { if (conns[uid] !== c) return; delete conns[uid]; try { c.close(); } catch { } coopLeave(uid); }
  function beat() { const t = Date.now(); for (const u in conns) { const c = conns[u]; if (t - (c._seen || t) > 10000) drop(u, c); } }

  /* ---------------- invité ---------------- */
  N.join = function (code, p) {
    N.leave(true); closing = false; prof = p; N.mode = 'guest'; N.code = N.normCode(code); join = { code: N.code }; tries = 0; N.me = false;
    const pr = new Peer(OPTS); peer = pr;
    pr.on('open', () => { if (peer === pr) connect(); });
    pr.on('disconnected', () => { if (!closing && peer === pr && !pr.destroyed) setTimeout(() => { try { if (!pr.destroyed) pr.reconnect(); } catch { } }, 1500); });
    pr.on('error', e => {
      if (peer !== pr) return;
      if (e.type === 'peer-unavailable' && N.me) { retry(); return; }
      if ((e.type === 'network' || e.type === 'socket-closed' || e.type === 'socket-error') && N.me) return;
      status('error', errText(e)); if (!N.me) N.leave(true);
    });
  };
  function connect() {
    if (!peer || closing) return; const c = peer.connect(PREFIX + join.code, { reliable: true, serialization: 'raw' }); hostConn = c; let open = false;
    const to = setTimeout(() => { if (!open && hostConn === c && !closing) { try { c.close(); } catch { } if (N.me) retry(); else { status('error', 'Impossible de joindre l’hôte. Essayez le même Wi-Fi pour tous (certains réseaux mobiles ou publics bloquent la connexion directe), puis réessayez.'); N.leave(true); } } }, 14000);
    c.on('open', () => { open = true; clearTimeout(to); lastHost = Date.now(); send(c, { t: 'hello', v: COOP_V, uid: prof.uid, name: prof.name, col: prof.col }); });
    c.on('data', raw => {
      if (hostConn !== c) return; const m = recv(c, raw); if (!m) return; lastHost = Date.now();
      if (m.t === 'welcome') { const first = !N.me; N.me = true; tries = 0; status('joined', first ? '' : 'Reconnecté.', { code: join.code, rejoin: !first }); if (first) { clear(); every(1500, ping); } ping(); return; }
      if (m.t === 'pong') { N.ping = Math.max(1, Date.now() - m.ts); COOP.ping = N.ping; return; }
      if (m.t === 'deny') { status('error', m.s); N.leave(true); return; }
      if (m.t === 'bye') { lost('L’hôte a quitté la partie.'); return; }
      coopMsg(m);
      if (m.t === 'end') N.leave(true);
    });
    c.on('close', () => { if (hostConn !== c || closing) return; if (N.me) retry(); });
    c.on('error', e => console.warn('canal', e));
  }
  function ping() { if (!hostConn) return; if (N.me && Date.now() - lastHost > 8000) { try { hostConn.close(); } catch { } retry(); return; } send(hostConn, { t: 'ping', ts: Date.now() }); }
  function retry() {
    if (closing) return; if (tries >= TRIES) { lost('Connexion à l’hôte perdue. Si l’hôte relance « Reprendre la partie coop », rejoignez-le avec le nouveau code.'); return; }
    tries++; status('reconnecting', `Connexion perdue, reconnexion (${tries}/${TRIES})…`); const c = hostConn; hostConn = null; try { c && c.close(); } catch { }
    setTimeout(() => { if (closing || !peer) return; if (peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch { } } lastHost = Date.now(); connect(); }, 3000);
  }
  function lost(t) { N.leave(true); status('lost', t); }

  N.leave = function (silent) {
    closing = true; clear();
    if (N.mode === 'host') { for (const u in conns) send(conns[u], { t: 'bye' }); try { sessionStorage.removeItem('forge.coop.room'); } catch { } }
    else if (N.mode === 'guest' && hostConn && !silent) send(hostConn, { t: 'bye' });
    const p = peer, cs = conns, hc = hostConn; peer = null; conns = {}; hostConn = null; N.mode = null; N.ping = 0; N.me = false;
    setTimeout(() => { for (const k in cs) { try { cs[k].close(); } catch { } } try { hc && hc.close(); } catch { } try { p && p.destroy(); } catch { } }, 250);
  };
  N.count = () => Object.keys(conns).length;
  return N;
})();
