// ZIP sederhana: menulis tanpa kompresi, membaca store + deflate.
const CRC = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** files: [{name, data: Blob|string}] → Blob */
export async function writeZip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const data = new Uint8Array(await new Blob([f.data]).arrayBuffer());
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true); // nama UTF-8
    head.setUint16(12, 0x21, true); // 1980-01-01
    head.setUint32(14, crc32(data), true);
    head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    new Uint8Array(c.buffer).set(new Uint8Array(head.buffer, 4, 26), 6);
    c.setUint32(42, offset, true);
    central.push(c.buffer, name);
    parts.push(head.buffer, name, data);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

/** Blob → [{name, blob()}] */
export async function readZip(blob) {
  const buf = await blob.arrayBuffer(), v = new DataView(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Berkas ZIP/CBZ rusak atau tidak dikenali.');
  const count = v.getUint16(e + 10, true), out = [];
  let p = v.getUint32(e + 16, true);
  for (let i = 0; i < count && v.getUint32(p, true) === 0x02014b50; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    out.push({
      name,
      async blob() {
        const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
        const raw = new Blob([new Uint8Array(buf, start, size)]);
        if (method === 0) return raw;
        if (method !== 8) throw new Error('Kompresi ZIP ini tidak didukung.');
        return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      },
    });
  }
  return out;
}
