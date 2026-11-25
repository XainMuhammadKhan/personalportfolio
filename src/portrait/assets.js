const assets = {
  dots: 'bust.bin',
  photo: 'portrait.webp',
  font: 'anton-latin.woff2',
};

function fromBase64(value) {
  const encoded = value.slice(value.indexOf(',') + 1);
  const raw = atob(encoded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function readBytes(response, onChunk) {
  if (!response.ok) throw new Error('A portrait asset could not be loaded.');
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onChunk(bytes.length);
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.length;
    onChunk(value.length);
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export async function loadAssets(options, signal, report) {
  if (options.embedded) {
    const result = {
      dots: fromBase64(options.embedded.dots),
      photo: fromBase64(options.embedded.photo),
      font: fromBase64(options.fontUrl),
    };
    // In the double-click edition all three payloads have already arrived with the HTML.
    report(100);
    return result;
  }
  const base = options.assetBase ?? '/hero/';
  const manifest = await fetch(base + 'assets.json', { signal })
    .then(response => response.ok ? response.json() : null)
    .catch(error => { if (signal.aborted) throw error; return null; });
  const names = Object.keys(assets);
  const responses = await Promise.all(names.map(key => fetch(base + assets[key], { signal })));
  // Fetch streams return decoded bytes. Content-Length is usable only for unencoded bodies.
  const lengths = responses.map((response, i) => Number(manifest?.[names[i]]) ||
    (!response.headers.get('Content-Encoding') && Number(response.headers.get('Content-Length'))));
  const expected = lengths.every(n => n > 0) ? lengths.reduce((a, b) => a + b, 0) : 0;
  let received = 0;
  const update = bytes => {
    received += bytes;
    if (expected) report(Math.min(99, Math.floor(received * 100 / expected)));
  };
  const values = await Promise.all(responses.map(response => readBytes(response, update)));
  report(100);
  return Object.fromEntries(names.map((key, i) => [key, values[i]]));
}

export function unpackBust(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 32 || view.getUint32(0) !== 0x584b4450 ||
      view.getUint16(4, true) !== 1 || view.getUint16(6, true) !== 12) {
    throw new Error('Unrecognized portrait geometry.');
  }
  const count = view.getUint32(8, true);
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const zScale = view.getFloat32(16, true);
  if (!count || !width || !height || bytes.length !== 32 + count * 12) {
    throw new Error('Incomplete portrait geometry.');
  }
  const pivot = [
    view.getFloat32(20, true) - width / 2,
    height / 2 - view.getFloat32(24, true),
    view.getFloat32(28, true),
  ];
  const positions = new Float32Array(count * 3);
  const normals = new Int8Array(count * 3);
  const styles = new Uint8Array(count * 2);
  for (let i = 0, p = 32; i < count; i++, p += 12) {
    positions[3 * i] = (view.getUint16(p, true) / 65535 - 0.5) * width;
    positions[3 * i + 1] = (0.5 - view.getUint16(p + 2, true) / 65535) * height;
    positions[3 * i + 2] = view.getInt16(p + 4, true) / 32767 * zScale;
    normals.set(bytes.subarray(p + 6, p + 9), i * 3);
    styles.set(bytes.subarray(p + 9, p + 11), i * 2);
  }
  return { width, height, pivot, positions, normals, styles };
}
