const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
{
  // Konstante su razlomljeni delovi korena prvih 64 prostih brojeva.
  let n = 2, k = 0;
  const frac = (x: number) => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
  while (k < 64) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) {
      if (k < 8) H0[k] = frac(Math.sqrt(n));
      K[k++] = frac(Math.cbrt(n));
    }
    n++;
  }
}

/** Sinhroni SHA-256 nad UTF-8 zapisom teksta. */
export function sha256(text: string): string {
  const src = new TextEncoder().encode(text);
  const len = (((src.length + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(len);
  buf.set(src);
  buf[src.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(len - 8, Math.floor((src.length * 8) / 2 ** 32));
  view.setUint32(len - 4, (src.length * 8) >>> 0);
  const h = H0.slice();
  const w = new Uint32Array(64);
  const r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < len; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('');
}
