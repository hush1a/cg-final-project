'use strict';

// ============================================================================
// world.js: the pizzeria "Mozzarella Moon" (rooms, props, doors, lights, CCTV cameras).
//
// Coordinates are metres, y up. The dining hall is north (negative z), the security office
// is south (positive z, the player sits at about z = 4.6). The player looks north at the
// start; the west door is at x = -3 and the east door at x = +3.
//
//   z -14 +---------+------------------+
//         | kitchen |   dining hall    |   stage on the north wall
//   z  -2 +---------+--+------------+--+
//                     |W hall|    |E hall|
//   z   2             |      +----+      |
//                     |      |office|    |
//   z   7             +------+------+----+
// ============================================================================

const WALL_H = 3.2;
const WALL_T = 0.2;
const DOOR_H = 2.4;
const DOOR_Z0 = 3.8, DOOR_Z1 = 5.4;   // both office doors span this z range
// Office windows beside each door: z range and sill/top heights
const WIN_Z0 = 2.3, WIN_Z1 = 3.5, WIN_Y0 = 0.95, WIN_Y1 = 2.05;

function buildWorld(gl, P, M) {
  const root = new Node('world');
  const world = {
    root,
    shutters: {},      // roll-up door shutters
    doorLamps: {},     // door / light indicator materials
    doorLightFixtures: {}, // emissive hallway fixtures of the door lights
    hallLampMats: {},  // ceiling lamp materials of the two hallways (they flicker)
    lampMats: [],      // emissive ceiling lamp materials (dimmed on power out)
    animated: [],      // joints with idle animation (fan)
    screenNode: null,
  };

  // A box with world-space UVs (tile = metres per texture repeat), centred at c.
  function staticBox(parent, name, c, size, mat, tile) {
    const node = new Node(name);
    node.mesh = new GFX.Mesh(gl, MESH.boxData(size[0], size[1], size[2], { tile, origin: c }));
    node.mat = mat;
    mat4.translate(node.local, node.local, c);
    parent.add(node);
    return node;
  }

  // Walls are split into boxes around their openings. A gap is [start, end, bottom, top]:
  // bottom defaults to 0 (a doorway), bottom > 0 leaves a sill below (a window).
  function wallSegments(gaps, from, to, piece) {
    let cur = from;
    for (const [g0, g1, bottom = 0, top = DOOR_H] of gaps || []) {
      if (g0 > cur) piece(cur, g0, 0, WALL_H);
      if (bottom > 0) piece(g0, g1, 0, bottom);   // below a window
      piece(g0, g1, top, WALL_H);                 // lintel above the opening
      cur = g1;
    }
    if (to > cur) piece(cur, to, 0, WALL_H);
  }
  function wallX(x, z0, z1, gaps, mat) {            // wall running along z at x
    wallSegments(gaps, z0, z1, (a, b, y0, y1) =>
      staticBox(root, 'wall', [x, (y0 + y1) / 2, (a + b) / 2], [WALL_T, y1 - y0, b - a], mat, 3.2));
  }
  function wallZ(z, x0, x1, gaps, mat) {            // wall running along x at z
    wallSegments(gaps, x0, x1, (a, b, y0, y1) =>
      staticBox(root, 'wall', [(a + b) / 2, (y0 + y1) / 2, z], [b - a, y1 - y0, WALL_T], mat, 3.2));
  }
  function room(x0, x1, z0, z1, floorMat, floorTile) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    staticBox(root, 'floor', [cx, -0.1, cz], [x1 - x0, 0.2, z1 - z0], floorMat, floorTile);
    staticBox(root, 'ceiling', [cx, WALL_H + 0.1, cz], [x1 - x0, 0.2, z1 - z0], M.ceiling, 1.2);
  }

  // ---- Rooms (floors + ceilings) ---------------------------------------------
  room(-8, 8, -14, -2, M.floorDining, 2.4);      // dining hall
  room(-16, -8, -14, -2, M.floorKitchen, 3.2);   // kitchen
  room(-6, -3, -2, 7, M.floorHall, 2.4);         // west hallway
  room(3, 6, -2, 7, M.floorHall, 2.4);           // east hallway
  room(-3, 3, 2, 7, M.floorOffice, 2.4);         // office

  // ---- Walls ------------------------------------------------------------------
  wallZ(-14, -8, 8, null, M.wallDining);
  wallZ(-2, -8, 8, [[-6, -3], [3, 6]], M.wallDining);
  wallX(-8, -14, -2, [[-10, -8]], M.wallDining);        // doorway to the kitchen
  wallX(8, -14, -2, null, M.wallDining);
  wallZ(-14, -16, -8, null, M.wallKitchen);
  wallZ(-2, -16, -8, null, M.wallKitchen);
  wallX(-16, -14, -2, null, M.wallKitchen);
  wallX(-6, -2, 7, null, M.wallHall);
  wallX(6, -2, 7, null, M.wallHall);
  wallZ(7, -6, 6, null, M.wallHall);
  const officeGaps = [[WIN_Z0, WIN_Z1, WIN_Y0, WIN_Y1], [DOOR_Z0, DOOR_Z1]];   // window, then door
  wallX(-3, -2, 2, null, M.wallOffice);         // west hall, beside the storage block
  wallX(-3, 2, 7, officeGaps, M.wallOffice);    // west office wall (split at z = 2 for light zones)
  wallX(3, -2, 2, null, M.wallOffice);
  wallX(3, 2, 7, officeGaps, M.wallOffice);     // east office wall
  wallZ(2, -3, 3, null, M.wallOffice);

  // ---- Ceiling lamps (visual fixtures; the real lights are in main.js) -----------
  const lampPositions = [[0, 3.2, 3.4], [-4.5, 3.2, -8], [4.5, 3.2, -8], [-12, 3.2, -8], [-4.5, 3.2, -0.5], [4.5, 3.2, -0.5]];
  for (const [x, y, z] of lampPositions) {
    const lampMat = M.makeEmissive([1.0, 0.85, 0.55], 0.9);
    world.lampMats.push(lampMat);
    if (z === -0.5) world.hallLampMats[x < 0 ? 'west' : 'east'] = lampMat;
    addPart(root, 'lamp', P.cyl, lampMat, [x, y - 0.03, z], [0.22, 0.06, 0.22]);
  }

  // ---- Office --------------------------------------------------------------------
  staticBox(root, 'desk', [0, 0.4, 2.65], [2.4, 0.8, 1.1], M.wood, 1.0);
  staticBox(root, 'monitorBody', [0, 1.17, 2.55], [0.95, 0.72, 0.5], M.darkSteel, 1.0);
  // The monitor screen shows the CCTV feed rendered to a texture (see main.js).
  const screen = addPart(root, 'monitorScreen', P.quad, { shader: 'screen' }, [0, 1.2, 2.805], [0.76, 0.54, 1]);
  screen.isScreen = true;
  world.screenNode = screen;
  addPart(root, 'pizzaBox', P.box, M.pizzaBox, [-0.9, 0.85, 2.95], [0.46, 0.09, 0.46], [0, 0.3, 0]);
  // desk lamp
  addPart(root, 'lampBase', P.cyl, M.darkSteel, [-0.7, 0.82, 2.45], [0.1, 0.04, 0.1]);
  addPart(root, 'lampArm', P.cyl, M.darkSteel, [-0.7, 1.05, 2.45], [0.015, 0.5, 0.015]);
  addPart(root, 'lampHead', P.sph, M.makeEmissive([1, 0.8, 0.5], 0.8), [-0.7, 1.33, 2.55], [0.09, 0.07, 0.09]);

  // Desk fan: a small hierarchy (stand -> sweeping neck -> spinning blades), HW1/HW2 style.
  const fan = new Node('fan');
  mat4.translate(fan.local, fan.local, [0.9, 0.8, 2.9]);
  root.add(fan);
  addPart(fan, 'fanBase', P.cyl, M.darkSteel, [0, 0.02, 0], [0.13, 0.04, 0.13]);
  addPart(fan, 'fanStand', P.cyl, M.steel, [0, 0.18, 0], [0.025, 0.32, 0.025]);
  const fanYaw = new Joint('fanYaw', { label: 'Fan sweep', axis: 'y', pos: [0, 0.34, 0], min: -3, max: 3 });
  fan.add(fanYaw);
  fanYaw.anim = (t) => 0.7 * Math.sin(t * 0.8);
  addPart(fanYaw, 'fanMotor', P.cyl, M.darkSteel, [0, 0, 0], [0.06, 0.14, 0.06], [Math.PI / 2, 0, 0]);
  const blades = new Joint('fanBlades', { label: 'Fan blades', axis: 'z', pos: [0, 0, 0.1], min: -1e9, max: 1e9 });
  fanYaw.add(blades);
  blades.anim = (t) => t * 14;
  addPart(blades, 'hub', P.sph, M.steel, [0, 0, 0], [0.035, 0.035, 0.035]);
  for (let k = 0; k < 4; k++) {
    const arm = new Node('bladeArm');
    mat4.rotateZ(arm.local, arm.local, (k * Math.PI) / 2);
    blades.add(arm);
    addPart(arm, 'blade', P.box, M.plasticBlue, [0, 0.1, 0], [0.06, 0.18, 0.008]);
  }
  world.animated.push(fanYaw, blades);

  // Door shutters (roll up by scaling their height toward the top edge) and wall panels.
  for (const side of ['west', 'east']) {
    const sx = side === 'west' ? -1 : 1;
    const shutterMesh = new GFX.Mesh(gl, MESH.boxData(0.12, DOOR_H + 0.05, DOOR_Z1 - DOOR_Z0 + 0.04, { tile: 0.6, origin: [sx * 3, 1.2, 4.6] }));
    const shutter = new Node('shutter-' + side);
    shutter.mesh = shutterMesh;
    shutter.mat = M.shutter;
    root.add(shutter);
    world.shutters[side] = shutter;

    // Switch panel on the office wall on the other side of the door: a DOOR button (green/red)
    // and a LIGHT button (yellow). Both can be clicked with the mouse (see picking in main.js).
    const px = sx * 2.86, pz = 6.1;
    addPart(root, 'panel', P.box, M.darkSteel, [px, 1.3, pz], [0.06, 0.46, 0.26]);
    const doorLamp = M.makeEmissive([0.1, 1, 0.2], 1);
    const lightLamp = M.makeEmissive([1, 0.85, 0.2], 0.1);
    const doorBtn = addPart(root, 'doorButton', P.box, doorLamp, [px - sx * 0.04, 1.42, pz], [0.05, 0.13, 0.16]);
    const lightBtn = addPart(root, 'lightButton', P.box, lightLamp, [px - sx * 0.04, 1.18, pz], [0.05, 0.13, 0.16]);
    doorBtn.pick = { type: 'door', side, label: side + ' door button' };
    lightBtn.pick = { type: 'light', side, label: side + ' light button' };
    world.doorLamps[side] = { door: doorLamp, light: lightLamp };

    // The door light hangs from the hallway ceiling just outside the office wall and points down
    // into the hallway, so it lights both the doorway and the window. The fixture glows while on.
    const fixture = M.makeEmissive([1, 0.97, 0.85], 0);
    addPart(root, 'doorLightFixture', P.cyl, fixture, [sx * 3.3, 3.17, 3.75], [0.16, 0.06, 0.16]);
    world.doorLightFixtures[side] = fixture;

    // Window beside the door: a frame (4 bars + cross) and a pane of glass (alpha blended).
    const fx = sx * 3, zc = (WIN_Z0 + WIN_Z1) / 2, yc = (WIN_Y0 + WIN_Y1) / 2;
    const zw = WIN_Z1 - WIN_Z0, yh = WIN_Y1 - WIN_Y0;
    addPart(root, 'winTop', P.box, M.darkSteel, [fx, WIN_Y1 + 0.03, zc], [0.26, 0.06, zw + 0.12]);
    addPart(root, 'winSill', P.box, M.darkSteel, [fx, WIN_Y0 - 0.03, zc], [0.34, 0.06, zw + 0.16]);
    addPart(root, 'winSideA', P.box, M.darkSteel, [fx, yc, WIN_Z0 - 0.03], [0.26, yh, 0.06]);
    addPart(root, 'winSideB', P.box, M.darkSteel, [fx, yc, WIN_Z1 + 0.03], [0.26, yh, 0.06]);
    addPart(root, 'winMullionV', P.box, M.darkSteel, [fx, yc, zc], [0.05, yh, 0.035]);
    addPart(root, 'winMullionH', P.box, M.darkSteel, [fx, yc, zc], [0.05, 0.035, zw]);
    addPart(root, 'glass', P.quad, M.glass, [fx, yc, zc], [zw, yh, 1], [0, -sx * Math.PI / 2, 0]);
  }

  // ---- Hallways: posters ------------------------------------------------------------
  const poster = (mat, x, z, facing) => addPart(root, 'poster', P.quad, mat, [x, 1.7, z], [0.9, 1.26, 1], [0, facing, 0]);
  poster(M.posterA, -5.89, 1.0, Math.PI / 2);
  poster(M.posterB, -5.89, 5.0, Math.PI / 2);
  poster(M.posterB, 5.89, 1.0, -Math.PI / 2);
  poster(M.posterA, 5.89, 5.0, -Math.PI / 2);

  // ---- Dining hall ----------------------------------------------------------------------
  staticBox(root, 'stage', [0, 0.2, -12.5], [7, 0.4, 3], M.stage, 1.2);
  staticBox(root, 'curtain', [0, 1.7, -13.8], [7, 3.0, 0.2], M.curtain, 1.0);
  addPart(root, 'banner', P.quad, M.banner, [0, 2.75, -13.68], [4.6, 1.15, 1]);
  for (const [x, z] of [[-5.5, -11.5], [5.5, -11.5], [-1.8, -6.8], [6.2, -6.0]]) {
    addPart(root, 'tableTop', P.cyl, M.cloth, [x, 0.75, z], [0.85, 0.07, 0.85]);
    addPart(root, 'tableLeg', P.cyl, M.darkSteel, [x, 0.37, z], [0.07, 0.74, 0.07]);
    addPart(root, 'tableFoot', P.cyl, M.darkSteel, [x, 0.03, z], [0.35, 0.06, 0.35]);
    addPart(root, 'pizza', P.cyl, M.pizza, [x, 0.8, z], [0.32, 0.03, 0.32]);
  }

  // ---- Kitchen -----------------------------------------------------------------------------
  staticBox(root, 'counter', [-12, 0.45, -13.35], [6, 0.9, 0.7], M.steel, 1.0);
  staticBox(root, 'prepTable', [-11.5, 0.45, -11.5], [3, 0.9, 1.2], M.steel, 1.0);
  staticBox(root, 'oven', [-15.3, 0.9, -6], [1.2, 1.8, 1.6], M.darkSteel, 1.0);
  addPart(root, 'ovenWindow', P.quad, M.makeEmissive([1, 0.45, 0.1], 0.9), [-14.69, 0.95, -6], [0.9, 0.6, 1], [0, Math.PI / 2, 0]);
  addPart(root, 'hood', P.frustum, M.steel, [-15.3, 2.7, -6], [0.9, 0.9, 0.9]);

  // ---- CCTV cameras (name, eye position, look-at target) ----------------------------------
  // Office zone test (used for light zones, see the shader).
  world.inOffice = (p) => p[0] > -3.2 && p[0] < 3.2 && p[2] > 1.85 && p[2] < 7.15;

  world.cameras = [
    { name: 'CAM 1  STAGE', eye: [0, 2.9, -2.4], target: [0, 0.9, -12] },
    { name: 'CAM 2  DINING HALL', eye: [7.6, 2.9, -13.4], target: [-1, 0.5, -6] },
    { name: 'CAM 3  KITCHEN', eye: [-8.4, 2.9, -2.4], target: [-13, 0.6, -9.5] },
    { name: 'CAM 4  WEST HALL', eye: [-4.5, 2.9, 6.7], target: [-4.5, 1.0, -1.5] },
    { name: 'CAM 5  EAST HALL', eye: [4.5, 2.9, 6.7], target: [4.5, 1.0, -1.5] },
  ];
  return world;
}
