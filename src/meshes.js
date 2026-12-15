'use strict';

// ============================================================================
// meshes.js: procedural meshes built from basic shapes (box, cylinder/frustum, sphere, quad).
// Every mesh has positions, normals and UVs. Counter-clockwise triangles face outward.
// The sphere follows HW2 task1 (same vertex formulas and UV convention).
// ============================================================================

const MESH = {};

// ---- Box ------------------------------------------------------------------
// Each face: outward normal n, and tangent axes u, v with u x v = n (so the corner
// order below is counter-clockwise when seen from outside).
const BOX_FACES = [
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
];

// opts.tile: metres per texture repeat (number or [u, v]). When set, UVs come from the
// WORLD position of each vertex (origin + local), so a texture continues seamlessly across
// neighbouring walls and floors. Without tile, every face gets UV 0..1 (used for robot parts).
MESH.boxData = function (w, h, d, opts) {
  opts = opts || {};
  const half = [w / 2, h / 2, d / 2];
  const origin = opts.origin || [0, 0, 0];
  const tile = opts.tile ? (Array.isArray(opts.tile) ? opts.tile : [opts.tile, opts.tile]) : null;
  const positions = [], normals = [], uvs = [], indices = [];

  for (const f of BOX_FACES) {
    const base = positions.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 1, 2].map((k) => f.n[k] * half[k] + su * f.u[k] * half[k] + sv * f.v[k] * half[k]);
      positions.push(p[0], p[1], p[2]);
      normals.push(f.n[0], f.n[1], f.n[2]);
      if (tile) {
        const x = origin[0] + p[0], y = origin[1] + p[1], z = origin[2] + p[2];
        let s, t;
        if (f.n[2] !== 0) { s = x; t = y; }
        else if (f.n[0] !== 0) { s = z; t = y; }
        else { s = x; t = z; }
        uvs.push(s / tile[0], t / tile[1]);
      } else {
        uvs.push((su + 1) / 2, (sv + 1) / 2);
      }
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions, normals, uvs, indices };
};

// ---- Cylinder / frustum (rTop = rBottom gives a cylinder) ------------------
MESH.cylinderData = function (rTop, rBottom, height, segments) {
  const positions = [], normals = [], uvs = [], indices = [];
  const h2 = height / 2;

  // Side wall: two vertices (bottom, top) per angle.
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    // Outward normal of a slanted wall: (height, rBottom - rTop) in the (radius, y) plane.
    const len = Math.hypot(height, rBottom - rTop);
    const nx = (c * height) / len, ny = (rBottom - rTop) / len, nz = (s * height) / len;
    positions.push(rBottom * c, -h2, rBottom * s);
    normals.push(nx, ny, nz);
    uvs.push(i / segments, 0);
    positions.push(rTop * c, h2, rTop * s);
    normals.push(nx, ny, nz);
    uvs.push(i / segments, 1);
  }
  for (let i = 0; i < segments; i++) {
    const b0 = 2 * i, t0 = b0 + 1, b1 = b0 + 2, t1 = b0 + 3;
    indices.push(b0, t1, b1, b0, t0, t1);
  }

  // Caps: a centre vertex plus a ring, with polar UVs.
  const cap = (y, radius, ny) => {
    const centre = positions.length / 3;
    positions.push(0, y, 0); normals.push(0, ny, 0); uvs.push(0.5, 0.5);
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      positions.push(radius * c, y, radius * s);
      normals.push(0, ny, 0);
      uvs.push(0.5 + 0.5 * c, 0.5 + 0.5 * s);
    }
    for (let i = 0; i < segments; i++) {
      if (ny > 0) indices.push(centre, centre + i + 2, centre + i + 1);
      else indices.push(centre, centre + i + 1, centre + i + 2);
    }
  };
  if (rTop > 0) cap(h2, rTop, 1);
  if (rBottom > 0) cap(-h2, rBottom, -1);
  return { positions, normals, uvs, indices };
};

// ---- Sphere (unit radius), same formulas and UV layout as HW2 task1 ----------
MESH.sphereData = function (latitudeBands, longitudeBands) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let lat = 0; lat <= latitudeBands; lat++) {
    const theta = (lat * Math.PI) / latitudeBands;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    for (let lon = 0; lon <= longitudeBands; lon++) {
      const phi = (lon * 2 * Math.PI) / longitudeBands;
      const x = Math.cos(phi) * sinT, y = cosT, z = Math.sin(phi) * sinT;
      positions.push(x, y, z);
      normals.push(x, y, z); // unit sphere: position = normal
      uvs.push(1 - lon / longitudeBands, 1 - lat / latitudeBands);
    }
  }
  for (let lat = 0; lat < latitudeBands; lat++) {
    for (let lon = 0; lon < longitudeBands; lon++) {
      const first = lat * (longitudeBands + 1) + lon;
      const second = first + longitudeBands + 1;
      // HW2 used (first, second, first+1); this order is counter-clockwise seen from outside,
      // which we need because back-face culling is on in this project.
      indices.push(first, first + 1, second);
      indices.push(second, first + 1, second + 1);
    }
  }
  return { positions, normals, uvs, indices };
};

// ---- Quad in the XY plane, facing +Z, size 1x1 --------------------------------
MESH.quadData = function () {
  return {
    positions: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
    normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    indices: [0, 1, 2, 0, 2, 3],
  };
};
