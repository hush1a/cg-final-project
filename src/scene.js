'use strict';

// ============================================================================
// scene.js: scene graph (parent-child transforms), joints and materials.
//
// Every Node has a local matrix and a world matrix:  world = parentWorld * local.
// This is the HW1 robot-arm idea (clone the parent matrix, then translate/rotate for the
// child) turned into a reusable structure, so a joint rotating moves everything below it.
// ============================================================================

class Node {
  constructor(name) {
    this.name = name;
    this.local = mat4.create();
    this.world = mat4.create();
    this.parent = null;
    this.children = [];
    this.mesh = null;       // GFX.Mesh to draw (optional)
    this.mat = null;        // material (see materials below)
    this.visible = true;
    this.isScreen = false;  // true for the monitor showing the CCTV feed (skipped in the CCTV pass)
  }

  add(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  // Recompute world matrices for this subtree.
  update(parentWorld) {
    if (this.onUpdate) this.onUpdate();
    mat4.multiply(this.world, parentWorld, this.local);
    for (const child of this.children) child.update(this.world);
  }
}

const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

// A joint rotates its children around one axis at a fixed pivot.
//   local = Translate(pos) * Rotate(axis, rest + angle + animation)
// `angle` is what the keyboard changes; `animation` is an optional function of time
// (idle motion, walking) that is added on top.
class Joint extends Node {
  constructor(name, opts) {
    super(name);
    this.label = opts.label || name;
    this.axis = AXES[opts.axis];
    this.pos = opts.pos;
    this.min = opts.min;
    this.max = opts.max;
    this.rest = opts.rest || 0;
    this.angle = 0;
    this.anim = null;
    this.animOffset = 0;
  }

  // Total rotation (radians) currently applied, clamped to the joint limits.
  get total() {
    return Math.min(this.max, Math.max(this.min, this.rest + this.angle + this.animOffset));
  }

  onUpdate() {
    mat4.fromTranslation(this.local, this.pos);
    mat4.rotate(this.local, this.local, this.total, this.axis);
  }
}

// ---- Materials -------------------------------------------------------------
// color  : diffuse colour (multiplied with the texture)
// ks     : specular colour (strong for metal, weak for cloth/paint)
// shin   : Phong shininess exponent (higher = smaller, sharper highlight)
// emissive: light the object gives off by itself
function makeMaterials(T) {
  const m = (tex, color, ks, shin, emissive) => ({
    tex: tex || null,
    color: color || [1, 1, 1],
    ks: ks || [0, 0, 0],
    shin: shin || 16,
    emissive: emissive || [0, 0, 0],
    uv: [1, 1],
    alpha: 1,
  });
  return {
    floorDining: m(T.floorDining, [1, 1, 1], [0.35, 0.33, 0.3], 60),   // waxed tiles: glossy
    floorHall: m(T.floorHall, [1, 1, 1], [0.25, 0.25, 0.25], 40),
    floorOffice: m(T.floorOffice, [1, 1, 1], [0.15, 0.15, 0.15], 30),
    floorKitchen: m(T.floorKitchen, [1, 1, 1], [0.3, 0.3, 0.3], 50),
    wallDining: m(T.wallDining, [1, 1, 1], [0.06, 0.06, 0.06], 8),     // paint: nearly matte
    wallKitchen: m(T.wallKitchen, [1, 1, 1], [0.35, 0.35, 0.35], 60),  // glazed tile: shinier
    wallHall: m(T.wallHall, [1, 1, 1], [0.05, 0.05, 0.05], 8),
    wallOffice: m(T.wallOffice, [1, 1, 1], [0.05, 0.05, 0.05], 8),
    ceiling: m(T.ceiling, [1, 1, 1], [0, 0, 0], 4),
    wood: m(T.wood, [1, 1, 1], [0.25, 0.2, 0.15], 18),
    stage: m(T.stageWood, [1, 1, 1], [0.3, 0.25, 0.2], 24),
    cloth: m(T.cloth, [1, 1, 1], [0.04, 0.04, 0.04], 4),
    steel: m(T.steel, [1, 1, 1], [0.95, 0.95, 1.0], 90),               // metal: strong, tight highlight
    darkSteel: m(T.darkSteel, [0.8, 0.8, 0.85], [0.7, 0.7, 0.75], 60),
    shutter: m(T.shutter, [1, 1, 1], [0.45, 0.45, 0.5], 40),
    curtain: m(T.curtain, [1, 1, 1], [0.03, 0.03, 0.03], 4),
    pizza: m(T.pizza, [1, 1, 1], [0.15, 0.12, 0.08], 12),
    pizzaBox: m(T.pizzaBox, [1, 1, 1], [0.05, 0.05, 0.05], 6),
    posterA: m(T.posterA, [1, 1, 1], [0.1, 0.1, 0.1], 20),
    posterB: m(T.posterB, [1, 1, 1], [0.1, 0.1, 0.1], 20),
    banner: m(T.banner, [1, 1, 1], [0.1, 0.1, 0.1], 20, [0.12, 0.1, 0.05]),
    // untextured plastics and cloth (kd only)
    red: m(null, [0.78, 0.12, 0.1], [0.7, 0.5, 0.5], 40),
    plasticBlue: m(null, [0.15, 0.3, 0.75], [0.7, 0.7, 0.8], 50),
    white: m(null, [0.95, 0.94, 0.9], [0.06, 0.06, 0.06], 6),
    apron: m(null, [0.92, 0.9, 0.84], [0.03, 0.03, 0.03], 4),
    dark: m(null, [0.08, 0.08, 0.09], [0.4, 0.4, 0.4], 30),
    dough: m(null, [0.9, 0.8, 0.6], [0.05, 0.05, 0.05], 6),
    pink: m(null, [0.9, 0.35, 0.58], [0.9, 0.8, 0.85], 70),            // glossy painted plastic
    purple: m(null, [0.5, 0.25, 0.75], [0.85, 0.8, 0.9], 70),
    yellow: m(null, [0.95, 0.78, 0.2], [0.8, 0.75, 0.5], 60),
    skin: m(null, [0.95, 0.72, 0.6], [0.6, 0.5, 0.5], 50),
    // Glass: drawn last with alpha blending (output merger, Ch.10). Mostly transparent, very shiny.
    glass: Object.assign(m(null, [0.55, 0.72, 0.8], [1, 1, 1], 140), { alpha: 0.16, transparent: true }),
    makeEmissive: (color, strength) => m(null, [0.1, 0.1, 0.1], [0, 0, 0], 4, color.map((c) => c * strength)),
  };
}

// Shared unit primitives. Robot parts are these meshes scaled by their node's matrix.
function makePrimitives(gl) {
  return {
    box: new GFX.Mesh(gl, MESH.boxData(1, 1, 1)),
    cyl: new GFX.Mesh(gl, MESH.cylinderData(1, 1, 1, 28)),                    // radius 1, height 1
    cone: new GFX.Mesh(gl, MESH.cylinderData(0.0, 1, 1, 28)),
    frustum: new GFX.Mesh(gl, MESH.cylinderData(0.42, 1, 1, 28)),             // skirt-like
    sph: new GFX.Mesh(gl, MESH.sphereData(20, 28)),                            // radius 1
    quad: new GFX.Mesh(gl, MESH.quadData()),
  };
}

// Add a visible part to `parent`: local = Translate(pos) * Rotate(rot) * Scale(size).
function addPart(parent, name, mesh, mat, pos, size, rot) {
  const node = new Node(name);
  node.mesh = mesh;
  node.mat = mat;
  mat4.translate(node.local, node.local, pos);
  if (rot) {
    if (rot[1]) mat4.rotateY(node.local, node.local, rot[1]);
    if (rot[0]) mat4.rotateX(node.local, node.local, rot[0]);
    if (rot[2]) mat4.rotateZ(node.local, node.local, rot[2]);
  }
  mat4.scale(node.local, node.local, size);
  parent.add(node);
  return node;
}
