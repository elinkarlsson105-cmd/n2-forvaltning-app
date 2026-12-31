// Lägger filer i en zip utan att komprimera dem. Foton och PDF:er är redan komprimerade.
const TABELL = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABELL[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const falt = (...par) => {
  const v = new DataView(new ArrayBuffer(par.reduce((s, [langd]) => s + langd, 0)));
  let p = 0;
  par.forEach(([langd, varde]) => {
    if (langd === 2) v.setUint16(p, varde, true);
    else v.setUint32(p, varde, true);
    p += langd;
  });
  return new Uint8Array(v.buffer);
};

const MAX = 0xffffffff; // zip-formatets gräns, 4 GB

// filer: [{ namn, data }] där data är text eller en Blob.
export async function skapaZip(filer, nu = new Date()) {
  const tid = (nu.getHours() << 11) | (nu.getMinutes() << 5) | (nu.getSeconds() >> 1);
  const dag = ((nu.getFullYear() - 1980) << 9) | ((nu.getMonth() + 1) << 5) | nu.getDate();
  const delar = [];
  const register = [];
  let plats = 0;
  for (const { namn, data } of filer) {
    const blob = data instanceof Blob ? data : new Blob([data]);
    const n = new TextEncoder().encode(namn);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    // 0x0800 = filnamnet är UTF-8, så att å, ä och ö blir rätt.
    const lika = [[2, 20], [2, 0x0800], [2, 0], [2, tid], [2, dag], [4, crc], [4, blob.size], [4, blob.size], [2, n.length], [2, 0]];
    delar.push(falt([4, 0x04034b50], ...lika), n, blob);
    register.push(falt([4, 0x02014b50], [2, 20], ...lika, [2, 0], [2, 0], [2, 0], [4, 0], [4, plats]), n);
    plats += 30 + n.length + blob.size;
    if (plats > MAX || register.length / 2 > 65535) throw new Error("Backupen är för stor för en zip-fil");
  }
  const langd = register.reduce((s, x) => s + x.length, 0);
  const slut = falt([4, 0x06054b50], [2, 0], [2, 0], [2, filer.length], [2, filer.length], [4, langd], [4, plats], [2, 0]);
  return new Blob([...delar, ...register, slut], { type: "application/zip" });
}
