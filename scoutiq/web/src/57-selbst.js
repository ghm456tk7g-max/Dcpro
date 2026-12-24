/* ===================================================================
   57 · LÄDT VON SELBST: neue Spieler holen, sobald im Spiel genug Zeit vergangen ist
   Gelesen wird nur, wenn das Spiel gerade steht (zweimal dasselbe Datum) und hier niemand klickt oder tippt.
   Bei Zweifeln, etwa einem anderen Spielstand, passiert nichts: Dann fragt erst der Klick auf „Neu laden“ nach.
   =================================================================== */
const SELBST = [[0, 'Nur wenn ich klicke'], [7, 'Jede Woche im Spiel'], [14, 'Alle zwei Wochen im Spiel'], [30, 'Jeden Monat im Spiel']], SELBST_WARTE = [1, 2, 5, 10];
const SB = App.selbst = { uhr: undefined, seit: 0, sperre: null, fehler: 0, ab: 0, klick: Date.now(), takt: 2e4, ruhe: 3e4, gelesen: 0, wieder: 6e5 };
for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { SB.klick = Date.now(); }, { capture: true, passive: true });
/* Stört das Laden gerade jemanden? Ein offenes Fenster oder Eingabefeld bleibt immer unberührt */
function selbstRuhig(ms) {
  if (document.querySelector('dialog[open], #blatt')) return false; if (document.hidden) return true; const f = document.activeElement; return Date.now() - SB.klick >= ms && !(f && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) && f.type !== 'checkbox');
}
const selbstFrei = () => !!(App.bereit && App.paket && App.K) && !App.laeuft && !App.lernt && !App.laden.an && selbstRuhig(SB.ruhe);
/* Ist ein Stand fällig? Direkt nach dem Start kennt ScoutIQ das Datum im Spiel noch nicht, dann liest es nach, höchstens alle zehn Minuten */
function selbstFaellig(u) { const n = App.P.selbst; if (!(n > 0) || !u.laeuft || !App.paket) return false; if (!u.datum) return Date.now() - SB.gelesen > SB.wieder; return !(SB.sperre && Math.abs(tage(SB.sperre, u.datum)) < n) && tage(App.paket.datum, u.datum) >= n; }
async function selbstPruefen(u) {
  if (u.datum || !u.laeuft) SB.gelesen = 0; const jetzt = Date.now(), gleich = SB.uhr === (u.datum || null); if (!gleich) { SB.uhr = u.datum || null; SB.seit = jetzt; SB.fehler = 0; SB.ab = 0; return false; }
  if (!selbstFaellig(u) || jetzt < SB.ab || jetzt - SB.seit < SB.takt * .7 || !selbstFrei()) return false; const y = scrollY, a = App.ansicht;
  const ok = await ladeAusSpiel('selbst'); if (ok === 'fehler') { SB.ab = Date.now() + 6e4 * SELBST_WARTE[Math.min(SB.fehler++, SELBST_WARTE.length - 1)]; return false; }
  if (App.ansicht === a && !document.hidden) scrollTo(0, y); return ok;
}
/* Darf das Gelesene ohne Nachfrage übernommen werden? */
function selbstNehmen(neu) {
  App.uhr = neu.datum; App.spielLaeuft = true; const t = tage(App.paket.datum, neu.datum); if (!selbstSicher(neu)) { SB.sperre = neu.datum; return false; } SB.sperre = null;
  if (t < App.P.selbst) return false; if (!selbstRuhig(SB.ruhe / 10)) { SB.seit = Date.now(); return false; } return true;
}
/* Gehört der neue Stand sicher zum offenen Spielstand? Derselbe Verein, ein späterer Tag und größtenteils derselbe Kader */
function selbstSicher(neu) {
  const k = karriere(), l = App.kaderAlt[App.kaderAlt.length - 1]; if (!k || !k.datum || !neu.klub || neu.klub.name !== k.verein || neu.datum < k.datum) return false; if (!l || !l.saetze.length || tage(l.datum, neu.datum) > 200) return tage(k.datum, neu.datum) <= 200;
  const da = new Set(); for (let i = 0; i < neu.n; i++) if (neu.mein(i)) da.add(neu.uid(i)); return l.saetze.filter(d => da.has(+d.uid)).length >= .5 * l.saetze.length;
}
const selbstText = () => { const n = App.P.selbst; return !(n > 0) ? 'ScoutIQ lädt nur, wenn du klickst.' : 'ScoutIQ lädt von selbst, sobald im Spiel ' + ({ 7: 'eine Woche', 14: 'zwei Wochen', 30: 'ein Monat' }[n] || n + ' Tage') + ' vergangen ' + (n === 14 ? 'sind' : 'ist') + ' und du hier gerade nichts machst.'; };
/* Beim Aufräumen bleibt der letzte Stand jeder Saison immer erhalten. Sonst fehlte dem Saisonabschluss die Statistik */
function duenneKader(l, staende, max) {
  l = l.slice(); const fest = new Set(saisonGrenzen(l).concat(staende)); while (l.length > max) { let b = -1, klein = Infinity; for (let i = 1; i < l.length - 1; i++) if (!fest.has(l[i].datum)) { const t = tage(l[i - 1].datum, l[i + 1].datum); if (t < klein) { klein = t; b = i; } } l.splice(b < 0 ? 0 : b, 1); } return l;
}
