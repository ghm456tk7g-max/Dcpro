/* ===================================================================
   20 · DIENST: Verbindung zu ScoutIQ.exe und Ablage auf der Festplatte
   =================================================================== */
const SCHLUESSEL = (document.querySelector('meta[name=scoutiq]') || {}).content || '';
let dienstWeg = false;
/* Kurz Luft holen. Ohne Wartezeit läuft das über einen Nachrichtenkanal: Zeitgeber bremst der Browser stark, sobald das Fenster hinter dem Spiel liegt */
const kanal = new MessageChannel(), kanalWarte = []; kanal.port1.onmessage = () => { const f = kanalWarte.shift(); if (f) f(); };
const warteMs = ms => new Promise(r => { if (ms > 0) setTimeout(r, ms); else { kanalWarte.push(r); kanal.port2.postMessage(0); } });

async function dienst(art, was, koerper) {
  let r;
  try { r = await fetch('/api/' + was, { method: art, headers: { 'X-ScoutIQ': SCHLUESSEL }, body: koerper }); }
  catch (e) { meldeDienst(true); throw Object.assign(new Error('ScoutIQ läuft nicht mehr.'), { hinweis: 'Schließe dieses Fenster und starte ScoutIQ neu. Deine Daten bleiben erhalten.' }); }
  meldeDienst(false);
  if (r.ok) return r;
  let j = {}; try { j = await r.json(); } catch (e) { /* keine Angabe */ }
  throw Object.assign(new Error(j.fehler || 'Fehler ' + r.status), { hinweis: j.hinweis, code: r.status });
}
const dienstJson = async (art, was, x) => (await dienst(art, was, x === undefined ? undefined : JSON.stringify(x))).json();
function meldeDienst(weg) { if (weg !== dienstWeg) { dienstWeg = weg; if (typeof zeichneHinweise === 'function' && App.bereit) zeichneHinweise(); } }
setInterval(() => dienst('POST', 'leben').catch(() => {}), 3e4);

/* Dieselbe Schnittstelle wie der Browser-Speicher im Transferbüro. Alles außer „programm“ gehört zum aktiven Spielstand. */
const Speicher = (() => {
  const schlange = new Map(), gesperrt = new Set(), kopien = []; let defekt = false, vorne = '';
  const voll = k => k === 'programm' ? k : (vorne + String(k).replace(/[^a-z0-9_-]/gi, '-')).toLowerCase();
  async function hol(k) { const r = await dienst('GET', 'ablage/' + k); return r.status === 204 ? undefined : r; }
  /* Je Datei wird nacheinander geschrieben. Kommt mehrmals etwas, zählt nur das Neueste */
  function reihe(k, inhalt) {
    let s = schlange.get(k); if (s) { if (s.wartet) { s.inhalt = inhalt; return s.naechstes; } s.wartet = true; s.inhalt = inhalt; s.naechstes = s.jetzt.then(() => { schlange.delete(k); return reihe(k, s.inhalt); }); return s.naechstes; }
    s = { wartet: false, inhalt }; s.jetzt = dienst('PUT', 'ablage/' + k, inhalt()).then(() => true, e => { console.warn(e); defekt = true; if (App.bereit) zeichneHinweise(); return false; }).then(ok => { if (!s.wartet) schlange.delete(k); if (ok && defekt) { defekt = false; if (App.bereit) zeichneHinweise(); } return ok; });
    schlange.set(k, s); return s.jetzt;
  }
  return {
    get defekt() { return defekt; },
    get offen() { return schlange.size; },
    waehle(id) { vorne = id ? id + '-' : ''; },
    /* Was sich nicht lesen lässt, wird auch nicht überschrieben. So geht nie ein Handelsbuch verloren */
    async lies(k) { const n = voll(k); try { const r = await hol(n); gesperrt.delete(n); if (!r) return undefined; const t = r.headers.get('X-Kopie'); if (t) kopien.push(k + ' vom ' + datumText(t)); return await r.json(); } catch (e) { console.warn(e); if (!dienstWeg) gesperrt.add(n); return undefined; } },
    schreib(k, w) { const n = voll(k); return gesperrt.has(n) ? Promise.resolve(false) : reihe(n, () => JSON.stringify(w)); },
    get gesperrt() { return [...gesperrt]; }, kopien, gibFrei(k) { gesperrt.delete(voll(k)); },
    async liesRoh(k) { const r = await hol(voll(k)); return r ? r.arrayBuffer() : null; },
    async schreibRoh(k, b) { await dienst('PUT', 'ablage/' + voll(k), b); },
    async loesche(k) { try { await dienst('DELETE', 'ablage/' + voll(k)); } catch (e) { console.warn(e); } },
    async liste() { return dienstJson('GET', 'ablage'); },
    async loescheDatei(name) { await dienst('DELETE', 'ablage/' + name); }
  };
})();
addEventListener('beforeunload', e => { if (Speicher.offen) e.preventDefault(); });
