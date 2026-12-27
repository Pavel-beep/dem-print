/**
 * Minimal GLB 2.0 writer for indexed triangle meshes with POSITION / NORMAL / optional TEXCOORD_0.
 * parts: [{ name, geometry, material }], materials: [{ name, color: '#hex', roughness, metallic }]
 */
export function writeGLB(parts, materials) {
  const encoder = new TextEncoder();
  const chunks = [];
  let byteOffset = 0;
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];

  const pushView = (typedArray, target) => {
    const bytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); byteOffset += pad; }
    const view = { buffer: 0, byteOffset, byteLength: bytes.byteLength };
    if (target) view.target = target;
    bufferViews.push(view);
    chunks.push(bytes);
    byteOffset += bytes.byteLength;
    return bufferViews.length - 1;
  };
  const pushAccessor = (view, componentType, count, type, extra = {}) => {
    accessors.push({ bufferView: view, componentType, count, type, ...extra });
    return accessors.length - 1;
  };

  for (const part of parts) {
    const geo = part.geometry;
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal') || (geo.computeVertexNormals(), geo.getAttribute('normal'));
    const uv = geo.getAttribute('uv');
    const idx = geo.getIndex();
    const triCount = idx ? idx.count : pos.count;
    const positions = new Float32Array(pos.count * 3);
    const normals = new Float32Array(pos.count * 3);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
      normals[i * 3] = nor.getX(i); normals[i * 3 + 1] = nor.getY(i); normals[i * 3 + 2] = nor.getZ(i);
      if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
    }
    const attributes = {};
    attributes.POSITION = pushAccessor(pushView(positions, 34962), 5126, pos.count, 'VEC3', { min, max });
    attributes.NORMAL = pushAccessor(pushView(normals, 34962), 5126, pos.count, 'VEC3');
    if (uv) {
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { uvs[i * 2] = uv.getX(i); uvs[i * 2 + 1] = uv.getY(i); }
      attributes.TEXCOORD_0 = pushAccessor(pushView(uvs, 34962), 5126, pos.count, 'VEC2');
    }
    const indexArray = pos.count <= 65535 ? new Uint16Array(triCount) : new Uint32Array(triCount);
    for (let i = 0; i < triCount; i++) indexArray[i] = idx ? idx.getX(i) : i;
    const indexAccessor = pushAccessor(pushView(indexArray, 34963), pos.count <= 65535 ? 5123 : 5125, triCount, 'SCALAR');
    const matIndex = materials.findIndex((m) => m.name === part.material);
    meshes.push({ name: part.name, primitives: [{ attributes, indices: indexAccessor, material: matIndex >= 0 ? matIndex : 0, mode: 4 }] });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
  }

  const totalPad = (4 - (byteOffset % 4)) % 4;
  if (totalPad) { chunks.push(new Uint8Array(totalPad)); byteOffset += totalPad; }

  // convert sRGB hex to linear RGB for glTF baseColorFactor
  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const hexToLinear = (hex) => {
    const n = parseInt(hex.replace('#', ''), 16);
    return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255), 1];
  };

  const gltf = {
    asset: { version: '2.0', generator: 'DEM print asset pipeline' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials: materials.map((m) => ({
      name: m.name,
      pbrMetallicRoughness: {
        baseColorFactor: hexToLinear(m.color || '#858e96'),
        metallicFactor: m.metallic ?? 0,
        roughnessFactor: m.roughness ?? 0.5,
      },
      doubleSided: m.doubleSided ?? false,
    })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: byteOffset }],
  };
  let jsonBytes = encoder.encode(JSON.stringify(gltf));
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  if (jsonPad) {
    const padded = new Uint8Array(jsonBytes.byteLength + jsonPad);
    padded.set(jsonBytes); padded.fill(0x20, jsonBytes.byteLength);
    jsonBytes = padded;
  }
  const binLength = byteOffset;
  const totalLength = 12 + 8 + jsonBytes.byteLength + 8 + binLength;
  const out = new Uint8Array(totalLength);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); // glTF
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLength, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true); // JSON
  out.set(jsonBytes, 20);
  let off = 20 + jsonBytes.byteLength;
  dv.setUint32(off, binLength, true);
  dv.setUint32(off + 4, 0x004e4942, true); // BIN
  off += 8;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return Buffer.from(out.buffer);
}

/** Binary STL from indexed geometry (triangles with computed face normals). */
export function writeSTL(geometry) {
  const pos = geometry.getAttribute('position');
  const idx = geometry.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const buf = Buffer.alloc(84 + triCount * 50);
  buf.write('DEM print example model — STL binary', 0, 'utf8');
  buf.writeUInt32LE(triCount, 80);
  const get = (i) => idx ? idx.getX(i) : i;
  let off = 84;
  for (let t = 0; t < triCount; t++) {
    const ia = get(t * 3), ib = get(t * 3 + 1), ic = get(t * 3 + 2);
    const ax = pos.getX(ia), ay = pos.getY(ia), az = pos.getZ(ia);
    const bx = pos.getX(ib), by = pos.getY(ib), bz = pos.getZ(ib);
    const cx = pos.getX(ic), cy = pos.getY(ic), cz = pos.getZ(ic);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    buf.writeFloatLE(nx, off); buf.writeFloatLE(ny, off + 4); buf.writeFloatLE(nz, off + 8);
    buf.writeFloatLE(ax, off + 12); buf.writeFloatLE(ay, off + 16); buf.writeFloatLE(az, off + 20);
    buf.writeFloatLE(bx, off + 24); buf.writeFloatLE(by, off + 28); buf.writeFloatLE(bz, off + 32);
    buf.writeFloatLE(cx, off + 36); buf.writeFloatLE(cy, off + 40); buf.writeFloatLE(cz, off + 44);
    buf.writeUInt16LE(0, off + 48);
    off += 50;
  }
  return buf;
}
