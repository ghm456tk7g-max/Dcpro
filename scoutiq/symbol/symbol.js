/* Macht aus symbol.svg das Programmsymbol scoutiq.ico. Danach (nur bei Änderungen nötig, braucht LLVM):
   llvm-rc /FO scoutiq.res scoutiq.rc && llvm-cvtres /MACHINE:X64 /OUT:../symbol_windows_amd64.syso scoutiq.res */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'symbol.svg'), 'utf8'), b = await chromium.launch(), s = await b.newPage(), teile = [];
  for (const g of [16, 24, 32, 48, 64, 256]) {
    const { png, rgba } = await s.evaluate(async ([svg, g]) => { const i = new Image(); i.src = 'data:image/svg+xml;base64,' + btoa(svg.replace('<svg ', '<svg width="' + g + '" height="' + g + '" ')); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = g; const x = c.getContext('2d'); x.drawImage(i, 0, 0, g, g); return { png: c.toDataURL('image/png').split(',')[1], rgba: Array.from(x.getImageData(0, 0, g, g).data) }; }, [svg, g]);
    if (g === 256) { teile.push([g, Buffer.from(png, 'base64')]); continue; }
    /* Kleine Größen als unkomprimiertes Bild, das versteht jedes Windows */
    const maske = Math.ceil(g / 32) * 4 * g, k = Buffer.alloc(40 + 4 * g * g + maske); k.writeUInt32LE(40, 0); k.writeInt32LE(g, 4); k.writeInt32LE(2 * g, 8); k.writeUInt16LE(1, 12); k.writeUInt16LE(32, 14); k.writeUInt32LE(4 * g * g + maske, 20);
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { const q = 4 * (y * g + x), z = 40 + 4 * ((g - 1 - y) * g + x); k[z] = rgba[q + 2]; k[z + 1] = rgba[q + 1]; k[z + 2] = rgba[q]; k[z + 3] = rgba[q + 3]; }
    teile.push([g, k]);
  }
  await b.close(); const kopf = Buffer.alloc(6 + 16 * teile.length); kopf.writeUInt16LE(1, 2); kopf.writeUInt16LE(teile.length, 4); let o = kopf.length;
  teile.forEach(([g, d], i) => { const p = 6 + 16 * i; kopf[p] = kopf[p + 1] = g % 256; kopf.writeUInt16LE(1, p + 4); kopf.writeUInt16LE(32, p + 6); kopf.writeUInt32LE(d.length, p + 8); kopf.writeUInt32LE(o, p + 12); o += d.length; });
  fs.writeFileSync(path.join(__dirname, 'scoutiq.ico'), Buffer.concat([kopf, ...teile.map(t => t[1])]));
})();
