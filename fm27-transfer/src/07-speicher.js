/* ===================================================================
   07 · SPEICHER: Browser-Datenbank (IndexedDB) und Sicherungsdatei
   =================================================================== */
const Speicher = (() => {
  let db = null, defekt = false;
  function oeffne() {
    return new Promise((ok, nein) => {
      if (!window.indexedDB) return nein(new Error('IndexedDB fehlt'));
      const r = indexedDB.open('fm27-transfer', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('daten');
      r.onsuccess = () => { db = r.result; ok(db); };
      r.onerror = () => nein(r.error); r.onblocked = () => nein(new Error('blockiert'));
    });
  }
  const tx = (art, tu) => new Promise((ok, nein) => { const t = db.transaction('daten', art), s = t.objectStore('daten'); const r = tu(s); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => nein(t.error); });
  return {
    get defekt() { return defekt; },
    async start() { try { await oeffne(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { defekt = true; } },
    async lies(k) { if (!db) return undefined; try { return await tx('readonly', s => s.get(k)); } catch (e) { return undefined; } },
    async schluessel() { if (!db) return []; return tx('readonly', s => s.getAllKeys()); },
    async schreib(k, w) { if (!db) return false; try { await tx('readwrite', s => s.put(w, k)); return true; } catch (e) { defekt = true; return false; } },
    /* für Dinge, die nicht jeder Browser speichern kann: Misserfolg ist hier kein Defekt */
    async versuch(k, w) { if (!db) return false; try { await tx('readwrite', s => s.put(w, k)); return true; } catch (e) { return false; } },
    async loesche(k) { if (!db) return; await tx('readwrite', s => s.delete(k)); },
    async leere() { if (!db) return; await tx('readwrite', s => s.clear()); }
  };
})();
