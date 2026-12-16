'use strict';

// ============================================================================
// robots.js: the two animatronics, built only from boxes, cylinders and spheres.
//
//   Rollo  - stocky steel chef robot (rolling pin + dough). Hierarchy:
//            root > pelvis > waist > neck > head ... ; waist > shoulder > elbow > wrist > hand
//   Pepper - stage singer on a spinning base with a spring neck and a microphone.
//
// Every joint is a `Joint` (see scene.js): rotating a joint moves everything below it, exactly
// like the shoulder/elbow/wrist chain of the HW1 robot arm. Joint rotation signs: with the
// robot facing +z, a NEGATIVE rotation about x swings a hanging arm forward/up.
// ============================================================================

function makeRobotBase(name, scale) {
  const root = new Node(name);
  return {
    name,
    root,
    scale,
    joints: [],
    eyeMat: null,
    pos: [0, 0, 0],
    yaw: 0,
    waypoints: [],
    wp: 0,          // index of the waypoint the robot stands on
    target: 0,      // index it is walking to
    moving: false,
    walk: 0,        // 0..1 blend of the walking pose
    phase: 0,       // walking cycle phase
    idle: 0,        // 0..1 blend of idle gestures
    speed: 2.0,
  };
}

function buildRollo(P, M) {
  const r = makeRobotBase('Rollo', 0.78);
  const J = (parent, name, label, axis, pos, lim, rest) => {
    const j = new Joint(name, { label, axis, pos, min: lim[0], max: lim[1], rest: rest || 0 });
    parent.add(j);
    r.joints.push(j);
    return j;
  };
  const pelvis = new Node('pelvis');
  mat4.translate(pelvis.local, pelvis.local, [0, 1.0, 0]);
  r.root.add(pelvis);
  addPart(pelvis, 'pelvis', P.box, M.darkSteel, [0, 0, 0], [0.7, 0.22, 0.45]);

  // --- upper body -------------------------------------------------------------
  const waist = J(pelvis, 'waist', 'Waist (turn)', 'y', [0, 0.1, 0], [-0.8, 0.8]);
  addPart(waist, 'torso', P.box, M.steel, [0, 0.5, 0], [0.85, 0.95, 0.5]);
  addPart(waist, 'apron', P.box, M.apron, [0, 0.45, 0.26], [0.6, 0.7, 0.03]);
  addPart(waist, 'belt', P.box, M.red, [0, 0.07, 0], [0.9, 0.12, 0.55]);
  addPart(waist, 'buttonA', P.sph, M.red, [0, 0.72, 0.29], [0.04, 0.04, 0.04]);

  const neck = J(waist, 'neck', 'Neck (turn)', 'y', [0, 0.97, 0], [-1.1, 1.1]);
  addPart(neck, 'head', P.box, M.steel, [0, 0.3, 0], [0.55, 0.5, 0.5]);
  r.eyeMat = M.makeEmissive([1.0, 0.25, 0.1], 0.9);
  for (const sx of [-1, 1]) addPart(neck, 'eye', P.sph, r.eyeMat, [sx * 0.13, 0.36, 0.25], [0.06, 0.06, 0.06]);
  addPart(neck, 'mustache', P.box, M.dark, [0, 0.2, 0.26], [0.3, 0.07, 0.03]);
  addPart(neck, 'hatBand', P.cyl, M.white, [0, 0.58, 0], [0.27, 0.1, 0.27]);
  addPart(neck, 'hatPuff', P.cyl, M.white, [0, 0.78, 0], [0.33, 0.3, 0.33]);
  addPart(neck, 'hatTop', P.sph, M.white, [0, 0.92, 0], [0.32, 0.17, 0.32]);

  const arm = (side, tag, shoulderRest, elbowRest) => {
    const sh = J(waist, 'sh' + tag, tag + ' shoulder', 'x', [side * 0.58, 0.85, 0], [-2.9, 1.1], shoulderRest);
    addPart(sh, 'shBall', P.sph, M.red, [0, 0, 0], [0.17, 0.17, 0.17]);
    addPart(sh, 'upper', P.box, M.steel, [0, -0.28, 0], [0.22, 0.55, 0.22]);
    const el = J(sh, 'el' + tag, tag + ' elbow', 'x', [0, -0.56, 0], [-2.5, 0.1], elbowRest);
    addPart(el, 'elBall', P.sph, M.red, [0, 0, 0], [0.13, 0.13, 0.13]);
    addPart(el, 'fore', P.box, M.steel, [0, -0.25, 0], [0.2, 0.5, 0.2]);
    const wr = J(el, 'wr' + tag, tag + ' wrist (roll)', 'y', [0, -0.5, 0], [-1.7, 1.7]);
    addPart(wr, 'hand', P.box, M.red, [0, -0.08, 0], [0.22, 0.16, 0.22]);
    return { sh, el, wr };
  };
  // Robot's right arm = world -x when it faces +z, but we simply call them A (rolling pin) / B (dough).
  const A = arm(-1, 'Pin arm', -0.9, -1.2);
  addPart(A.wr, 'rollingPin', P.cyl, M.wood, [0, -0.2, 0], [0.07, 0.8, 0.07], [0, 0, Math.PI / 2]);
  const B = arm(1, 'Dough arm', -1.5, -0.2);
  const dough = J(B.wr, 'dough', 'Dough spin', 'z', [0, -0.12, 0.0], [-1e9, 1e9]);
  addPart(dough, 'doughDisc', P.cyl, M.dough, [0, 0, 0.12], [0.26, 0.04, 0.26], [Math.PI / 2, 0, 0]);
  r.joints.splice(r.joints.indexOf(dough), 1);   // not keyboard-controlled, only animated

  // --- legs -------------------------------------------------------------------------
  const leg = (side, tag) => {
    const hip = J(pelvis, 'hip' + tag, tag + ' hip', 'x', [side * 0.22, -0.05, 0], [-1.3, 1.3]);
    addPart(hip, 'thigh', P.box, M.steel, [0, -0.23, 0], [0.25, 0.46, 0.25]);
    const knee = J(hip, 'knee' + tag, tag + ' knee', 'x', [0, -0.46, 0], [0, 1.8]);
    addPart(knee, 'kneeBall', P.sph, M.red, [0, 0, 0], [0.13, 0.13, 0.13]);
    addPart(knee, 'shin', P.box, M.steel, [0, -0.2, 0], [0.22, 0.4, 0.22]);
    addPart(knee, 'foot', P.box, M.red, [0, -0.43, 0.07], [0.26, 0.12, 0.42]);
    return { hip, knee };
  };
  const LA = leg(-1, 'L'), LB = leg(1, 'R');

  // --- animation: walking cycle blended with idle gestures --------------------------------------
  const w = () => r.walk;
  const idle = () => r.idle * (1 - r.walk);
  const s = () => Math.sin(r.phase);
  LA.hip.anim = () => 0.75 * w() * s();
  LB.hip.anim = () => -0.75 * w() * s();
  LA.knee.anim = () => w() * 0.6 * (0.5 + 0.5 * Math.sin(r.phase + 1.6));
  LB.knee.anim = () => w() * 0.6 * (0.5 - 0.5 * Math.sin(r.phase + 1.6));
  A.sh.anim = (t) => -0.45 * w() * s() + idle() * 0.35 * Math.sin(t * 2.0);                 // rolling the dough
  A.el.anim = (t) => idle() * 0.4 * Math.sin(t * 4.0);
  B.sh.anim = (t) => 0.45 * w() * s() + idle() * 0.18 * Math.sin(t * 3.0);                  // tossing the dough
  B.el.anim = (t) => idle() * 0.35 * Math.sin(t * 3.0 + 1.0);
  neck.anim = (t) => idle() * 0.25 * Math.sin(t * 0.7);
  dough.anim = (t) => t * 4.0;
  r.animated = [dough];
  return r;
}

function buildPepper(P, M) {
  const r = makeRobotBase('Pepper', 0.82);
  const J = (parent, name, label, axis, pos, lim, rest) => {
    const j = new Joint(name, { label, axis, pos, min: lim[0], max: lim[1], rest: rest || 0 });
    parent.add(j);
    r.joints.push(j);
    return j;
  };
  addPart(r.root, 'pedestal', P.cyl, M.darkSteel, [0, 0.07, 0], [0.62, 0.14, 0.62]);
  const spin = J(r.root, 'spin', 'Base (spin)', 'y', [0, 0.14, 0], [-3.2, 3.2]);
  addPart(spin, 'skirt', P.frustum, M.pink, [0, 0.4, 0], [0.62, 0.8, 0.62]);        // wide at the bottom
  addPart(spin, 'belt', P.cyl, M.yellow, [0, 0.82, 0], [0.27, 0.06, 0.27]);
  addPart(spin, 'torso', P.cyl, M.purple, [0, 1.02, 0], [0.26, 0.4, 0.26]);
  addPart(spin, 'collar', P.cyl, M.yellow, [0, 1.24, 0], [0.18, 0.04, 0.18]);

  // spring neck: tilts as one piece, the head turns on top of it
  const tilt = J(spin, 'tilt', 'Neck (tilt)', 'x', [0, 1.26, 0], [-0.7, 0.7]);
  for (let i = 0; i < 5; i++) addPart(tilt, 'spring', P.cyl, M.steel, [0, 0.04 + i * 0.055, 0], [0.085, 0.03, 0.085]);
  const turn = J(tilt, 'turn', 'Head (turn)', 'y', [0, 0.3, 0], [-1.3, 1.3]);
  addPart(turn, 'head', P.sph, M.skin, [0, 0.2, 0], [0.32, 0.32, 0.32]);
  r.eyeMat = M.makeEmissive([0.2, 0.8, 1.0], 0.9);
  for (const sx of [-1, 1]) {
    addPart(turn, 'eye', P.sph, r.eyeMat, [sx * 0.12, 0.28, 0.28], [0.055, 0.055, 0.055]);
    addPart(turn, 'bun', P.sph, M.yellow, [sx * 0.27, 0.42, -0.02], [0.12, 0.12, 0.12]);
    addPart(turn, 'cheek', P.sph, M.pink, [sx * 0.2, 0.15, 0.25], [0.05, 0.035, 0.03]);
  }
  addPart(turn, 'nose', P.sph, M.red, [0, 0.2, 0.32], [0.045, 0.045, 0.045]);
  addPart(turn, 'mouth', P.box, M.dark, [0, 0.07, 0.29], [0.2, 0.04, 0.03]);
  const jaw = J(turn, 'jaw', 'Jaw (open)', 'x', [0, 0.06, 0.26], [0, 0.7]);
  addPart(jaw, 'chin', P.box, M.red, [0, -0.025, 0.02], [0.2, 0.05, 0.07]);

  const arm = (side, tag, shoulderRest, elbowRest) => {
    const sh = J(spin, 'sh' + tag, tag + ' shoulder', 'x', [side * 0.32, 1.12, 0], [-2.9, 1.1], shoulderRest);
    addPart(sh, 'shBall', P.sph, M.purple, [0, 0, 0], [0.09, 0.09, 0.09]);
    addPart(sh, 'upper', P.cyl, M.purple, [0, -0.2, 0], [0.055, 0.4, 0.055]);
    const el = J(sh, 'el' + tag, tag + ' elbow', 'x', [0, -0.4, 0], [-2.5, 0.1], elbowRest);
    addPart(el, 'elBall', P.sph, M.yellow, [0, 0, 0], [0.065, 0.065, 0.065]);
    addPart(el, 'fore', P.cyl, M.skin, [0, -0.18, 0], [0.045, 0.36, 0.045]);
    addPart(el, 'hand', P.sph, M.skin, [0, -0.39, 0], [0.07, 0.07, 0.07]);
    return { sh, el };
  };
  const A = arm(-1, 'Mic arm', -1.5, -1.4);
  addPart(A.el, 'micHandle', P.cyl, M.darkSteel, [0, -0.46, 0], [0.02, 0.16, 0.02]);
  addPart(A.el, 'micHead', P.sph, M.steel, [0, -0.56, 0], [0.055, 0.055, 0.055]);
  const B = arm(1, 'Free arm', -0.35, -0.5);

  // animation: sway while singing, glide with a bob while "walking" (she rolls on her base)
  const w = () => r.walk;
  const idle = () => r.idle * (1 - r.walk);
  spin.anim = (t) => idle() * 0.25 * Math.sin(t * 0.5) + w() * 0.18 * Math.sin(r.phase);
  tilt.anim = (t) => idle() * 0.1 * Math.sin(t * 1.7) + w() * 0.08 * Math.sin(r.phase * 2);
  turn.anim = (t) => idle() * 0.4 * Math.sin(t * 0.9);
  jaw.anim = (t) => idle() * 0.3 * (0.5 + 0.5 * Math.sin(t * 7.0));                           // singing
  B.sh.anim = (t) => idle() * 0.35 * Math.sin(t * 1.3) + w() * 0.2 * Math.sin(r.phase);
  B.el.anim = (t) => idle() * 0.25 * Math.sin(t * 1.3 + 1.0);
  r.animated = [];
  return r;
}

// Waypoints are positions [x, y, z] (y > 0 on the stage). Straight segments between
// neighbours stay inside rooms and doorways.
function setWaypoints(rollo, pepper) {
  // The last two waypoints are the office window and the office door.
  rollo.waypoints = [
    [-12.5, 0, -8], [-9, 0, -9], [-6, 0, -8], [-4.5, 0, -3.5], [-4.5, 0, 1], [-4.0, 0, 2.9], [-4.5, 0, 4.6],
  ];
  pepper.waypoints = [
    [0, 0.4, -12.3], [0, 0, -9.5], [3.5, 0, -6], [4.5, 0, -3.5], [4.5, 0, 1], [4.0, 0, 2.9], [4.5, 0, 4.6],
  ];
  // At the window and the door the robots turn to face the office.
  rollo.finalYaw = Math.PI / 2;      // west hall: the office is to the east (+x)
  pepper.finalYaw = -Math.PI / 2;    // east hall: the office is to the west (-x)
  rollo.faceOfficeFrom = pepper.faceOfficeFrom = 5;
  for (const r of [rollo, pepper]) {
    r.pos = r.waypoints[0].slice();
    r.yaw = 0;
  }
}
