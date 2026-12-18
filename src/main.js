'use strict';

// ============================================================================
// main.js: sandbox logic, input, cameras, lights, render loop and the on-screen controls.
// ============================================================================

(function () {
  const canvas = document.getElementById('glCanvas');
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) {
    document.body.insertAdjacentHTML('beforeend', '<p style="color:#fff;padding:2em">WebGL 2 is not available in this browser.</p>');
    return;
  }

  // ---- Programs ----------------------------------------------------------------------
  const phong = GFX.program(gl, SHADERS.phongVS, SHADERS.phongFS);
  const U = GFX.locations(gl, phong, ['uModel', 'uView', 'uProj', 'uNormalMat', 'uUVScale', 'uCamPos', 'uTex', 'uUseTex',
    'uColor', 'uKs', 'uShininess', 'uEmissive', 'uAlpha', 'uAmbient', 'uLightPos', 'uLightCol', 'uLightDir', 'uLightCone', 'uLightZone', 'uZone']);
  const screenProg = GFX.program(gl, SHADERS.screenVS, SHADERS.screenFS);
  const SU = GFX.locations(gl, screenProg, ['uModel', 'uView', 'uProj', 'uFullscreen', 'uFullScale', 'uFeed', 'uTime', 'uStatic', 'uBrightness']);

  // ---- Resources and scene ----------------------------------------------------------------
  const T = TEX.build(gl);
  const M = makeMaterials(T);
  const P = makePrimitives(gl);
  const world = buildWorld(gl, P, M);
  const rollo = buildRollo(P, M);
  const pepper = buildPepper(P, M);
  setWaypoints(rollo, pepper);
  const robots = [rollo, pepper];
  const eyeColors = { Rollo: [1.0, 0.25, 0.1], Pepper: [0.2, 0.8, 1.0] };
  for (const r of robots) world.root.add(r.root);

  // Draw lists (the scene structure never changes after start-up).
  const phongNodes = [], screenNodes = [], glassNodes = [];
  (function collect(node) {
    if (node.mesh) {
      if (node.mat.shader === 'screen') screenNodes.push(node);
      else if (node.mat.transparent) glassNodes.push(node);
      else phongNodes.push(node);
    }
    node.children.forEach(collect);
  })(world.root);

  // Light zones: everything whose bounding-box centre lies in the office is zone 1, the rest 2.
  // The robots never enter the office, so this is computed once.
  world.root.update(mat4.create());
  for (const node of phongNodes.concat(glassNodes)) {
    const b = node.mesh.bounds;
    const centre = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    node.zone = world.inOffice(vec3.transformMat4(centre, centre, node.world)) ? 1 : 2;
  }

  const feed = GFX.renderTarget(gl, 512, 384);   // CCTV picture, rendered to a texture
  const feedProj = mat4.perspective(mat4.create(), (68 * Math.PI) / 180, 4 / 3, 0.1, 80);

  // ---- State ------------------------------------------------------------------------------
  const CLOCK_SECONDS_PER_HOUR = 20;
  const state = {
    power: 100,
    powerOut: false,
    clock: 0,                       // hours since 12 AM
    doors: { west: { closed: false, open: 1 }, east: { closed: false, open: 1 } },
    lights: { west: false, east: false },
    monitor: false,                 // full-screen CCTV view
    cam: 0,
    staticAmt: 0,
    freefly: false,
    bright: false,
    idle: true,
    robot: 0,
    joint: 0,
    help: true,
    intro: true,                    // title card is up: the clock and power wait, the first input only starts
    flicker: { west: 1, east: 1 },  // hallway light flicker factor (1 = steady)
    muted: false,
    // office camera
    yaw: 0,
    // free-fly camera
    ff: { pos: [0, 1.7, 5], yaw: 0, pitch: 0 },
  };
  const keys = new Set();

  // ---- Sound helpers: where the "ears" are ------------------------------------------------------
  function listener() {
    return state.freefly ? { pos: state.ff.pos, yaw: state.ff.yaw } : { pos: OFFICE_EYE, yaw: state.yaw };
  }
  // Stereo pan (-1 left .. 1 right) of a world point, from the listener's right vector (cos yaw, 0, sin yaw).
  function panFor(p) {
    const L = listener();
    const dx = p[0] - L.pos[0], dz = p[2] - L.pos[2];
    const dist = Math.max(1, Math.hypot(dx, dz));
    return Math.max(-1, Math.min(1, ((dx * Math.cos(L.yaw) + dz * Math.sin(L.yaw)) / dist) * 0.9));
  }
  // Footsteps are muffled when a wall or a closed door is in the way (office view only).
  function stepMuffled(r) {
    if (state.freefly) return false;
    const inHall = Math.abs(r.pos[0]) > 3 && r.pos[2] > -2;
    return !inHall || state.doors[r.pos[0] < 0 ? 'west' : 'east'].closed;
  }
  const DOOR_WEST = [-3, 1.5, 4.6], DOOR_EAST = [3, 1.5, 4.6];

  // ---- Actions (used by keys and by the on-screen buttons) --------------------------------------
  const currentRobot = () => robots[state.robot];
  const actions = {
    doorW() { if (state.powerOut) return; state.doors.west.closed = !state.doors.west.closed; SFX.door(state.doors.west.closed, panFor(DOOR_WEST)); },
    doorE() { if (state.powerOut) return; state.doors.east.closed = !state.doors.east.closed; SFX.door(state.doors.east.closed, panFor(DOOR_EAST)); },
    lightW() { if (state.powerOut) return; state.lights.west = !state.lights.west; SFX.light(state.lights.west, panFor(DOOR_WEST)); },
    lightE() { if (state.powerOut) return; state.lights.east = !state.lights.east; SFX.light(state.lights.east, panFor(DOOR_EAST)); },
    monitor() { if (!state.powerOut) { state.monitor = !state.monitor; state.staticAmt = 0.6; SFX.monitor(state.monitor); } },
    cam(i) { state.cam = i; state.staticAmt = 1; SFX.camSwitch(); },
    freefly() { state.freefly = !state.freefly; if (state.freefly) { state.ff.pos = [0, 1.7, 5.5]; state.ff.yaw = state.yaw; state.ff.pitch = 0; } },
    robot() { state.robot = (state.robot + 1) % robots.length; state.joint = 0; SFX.pick(); },
    jointNext() { state.joint = (state.joint + 1) % currentRobot().joints.length; SFX.pick(); },
    jointPrev() { const n = currentRobot().joints.length; state.joint = (state.joint + n - 1) % n; SFX.pick(); },
    move(dir) {
      const r = currentRobot();
      if (r.moving) return;
      const next = Math.min(r.waypoints.length - 1, Math.max(0, r.wp + dir));
      if (next !== r.wp) { r.target = next; r.moving = true; }
    },
    bright() { state.bright = !state.bright; },
    idle() { state.idle = !state.idle; },
    power() { state.power = 100; state.powerOut = false; SFX.powerUp(); },
    mute() { state.muted = SFX.toggleMute(); },
    help() { state.help = !state.help; },
    resetJoints() { for (const r of robots) for (const j of r.joints) j.angle = 0; },
  };

  const keyActions = {
    KeyQ: actions.doorW, KeyE: actions.doorE, KeyZ: actions.lightW, KeyC: actions.lightE,
    Space: actions.monitor, KeyF: actions.freefly, KeyR: actions.robot, KeyT: actions.jointNext, KeyY: actions.jointPrev,
    KeyM: () => actions.move(1), KeyN: () => actions.move(-1), KeyL: actions.bright, KeyI: actions.idle,
    KeyB: actions.power, KeyH: actions.help, KeyX: actions.resetJoints, KeyK: actions.mute,
    Digit1: () => actions.cam(0), Digit2: () => actions.cam(1), Digit3: () => actions.cam(2),
    Digit4: () => actions.cam(3), Digit5: () => actions.cam(4),
  };

  // Browsers only allow sound after a user gesture: the first key press or click starts the audio.
  for (const ev of ['keydown', 'mousedown', 'touchstart']) window.addEventListener(ev, () => SFX.unlock(), { passive: true });

  // Title card: the first key press or click only closes it.
  function closeIntro() {
    state.intro = false;
    document.body.classList.remove('intro');
  }
  for (const ev of ['mousedown', 'touchstart']) window.addEventListener(ev, () => { if (state.intro) closeIntro(); }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.intro) { closeIntro(); e.preventDefault(); return; }
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (!e.repeat && keyActions[e.code]) keyActions[e.code]();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // ---- Mouse: free-fly look (drag) and picking (click) ----------------------------------------
  // Mouse picking (Ch.12): a click casts a ray from the camera through the mouse position.
  // The ray's two end points (on the near and far planes) are moved into each object's local
  // space with the inverse of its world matrix and tested against the mesh's bounding box
  // (slab test). The nearest hit wins, so a wall in front of a button blocks the click.
  // Glass is not tested, so you can click a robot through the window.
  for (const r of robots) {
    (function tag(node, joint) {
      if (node instanceof Joint && r.joints.includes(node)) joint = node;
      if (node.mesh) node.pick = { type: 'robot', robot: r, joint, label: r.name + ' \u203A ' + (joint ? joint.label : 'body') };
      node.children.forEach((c) => tag(c, joint));
    })(r.root, null);
  }
  world.screenNode.pick = { type: 'monitor', label: 'Desk monitor (full-screen CCTV)' };
  const pickTargets = phongNodes.concat(screenNodes);

  const lastView = mat4.create(), lastProj = mat4.create();   // main camera of the last frame
  const invVP = mat4.create(), invWorld = mat4.create();

  function rayBox(o, d, b) {   // segment o + t d, t in [0, 1], against an axis-aligned box
    let tmin = 0, tmax = 1;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-12) {
        if (o[k] < b.min[k] || o[k] > b.max[k]) return null;
        continue;
      }
      let t1 = (b.min[k] - o[k]) / d[k], t2 = (b.max[k] - o[k]) / d[k];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
    return tmin;
  }

  // Returns the nearest node under the mouse (or null).
  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = 1 - ((clientY - rect.top) / rect.height) * 2;
    mat4.multiply(invVP, lastProj, lastView);
    mat4.invert(invVP, invVP);
    const near = vec3.transformMat4(vec3.create(), [x, y, -1], invVP);   // NDC -> world (divides by w)
    const far = vec3.transformMat4(vec3.create(), [x, y, 1], invVP);
    let best = null, bestT = Infinity;
    const o = vec3.create(), f = vec3.create(), d = vec3.create();
    for (const node of pickTargets) {
      if (!node.visible) continue;
      mat4.invert(invWorld, node.world);
      vec3.transformMat4(o, near, invWorld);
      vec3.transformMat4(f, far, invWorld);
      vec3.subtract(d, f, o);
      const t = rayBox(o, d, node.mesh.bounds);   // affine maps keep t, so t is comparable between objects
      if (t !== null && t < bestT) { bestT = t; best = node; }
    }
    return best;
  }

  function click(clientX, clientY) {
    if (state.monitor) { actions.monitor(); return; }      // clicking the full-screen feed puts it down
    const node = pickAt(clientX, clientY);
    const p = node && node.pick;
    if (!p) return;
    if (p.type === 'door') (p.side === 'west' ? actions.doorW : actions.doorE)();
    else if (p.type === 'light') (p.side === 'west' ? actions.lightW : actions.lightE)();
    else if (p.type === 'monitor') actions.monitor();
    else if (p.type === 'robot') {
      state.robot = robots.indexOf(p.robot);
      state.joint = Math.max(0, p.robot.joints.indexOf(p.joint));
      SFX.pick();
    }
  }

  let mouse = null;   // last mouse position over the canvas
  let down = null;    // mouse button state for drag vs click
  let hover = null;   // pick info under the mouse
  canvas.addEventListener('mousedown', (e) => { down = { moved: 0, intro: state.intro }; e.preventDefault(); });
  window.addEventListener('mouseup', (e) => {
    if (down && !down.intro && down.moved < 6 && e.target === canvas) click(e.clientX, e.clientY);
    down = null;
  });
  window.addEventListener('mousemove', (e) => {
    mouse = e.target === canvas ? { x: e.clientX, y: e.clientY } : null;
    if (!down) return;
    down.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (state.freefly) {
      state.ff.yaw += e.movementX * 0.004;
      state.ff.pitch = Math.max(-1.3, Math.min(1.3, state.ff.pitch - e.movementY * 0.004));
    }
  });
  canvas.addEventListener('mouseleave', () => { mouse = null; });

  function updateHover() {
    const node = mouse && !state.monitor ? pickAt(mouse.x, mouse.y) : null;
    hover = node && node.pick ? node.pick : null;
    hover = hover ? Object.assign({ node }, hover) : null;
    canvas.style.cursor = hover ? 'pointer' : (state.freefly ? 'grab' : 'default');
  }
  function isHovered(node) {
    if (!hover) return false;
    if (hover.type === 'robot') return !!node.pick && node.pick.robot === hover.robot && node.pick.joint === hover.joint;
    return node === hover.node;
  }

  // ---- Lights --------------------------------------------------------------------------------
  const cosDeg = (d) => Math.cos((d * Math.PI) / 180);

  // Hallway lights flicker more and more as the power drops below 50 %.
  function hash1(x) { const v = Math.sin(x * 127.1) * 43758.5453; return v - Math.floor(v); }
  function hallFlicker(t, seed) {
    if (state.powerOut) return 0;
    const amount = Math.min(1, Math.max(0, (50 - state.power) / 50));   // 0 above 50 %, 1 at 0 %
    if (amount === 0) return 1;
    const slot = Math.floor(t * 14);                         // a new random decision 14 times a second
    if (hash1(slot + seed) < amount * 0.45) return 0.05;     // the tube cuts out for a moment
    const buzz = 0.5 + 0.5 * Math.sin(t * 60 + seed);
    return 1 - amount * (0.35 + 0.25 * buzz);                // otherwise it dims and buzzes
  }

  function computeLights() {
    const on = state.powerOut ? 0 : 1;
    const k = state.bright ? 1.7 : 1;
    const point = (pos, col, i, zone) => ({ pos, col: col.map((c) => c * i * k * on), dir: [0, -1, 0], cone: [-2, -2], zone: zone || 0 });
    // Door lights: spotlights in the hallway ceiling right outside the office wall, aimed down and
    // away from the office, wide enough to light both the doorway and the window. (There are no
    // shadows, so aiming away from the office keeps the light from leaking through the wall.)
    const spot = (pos, dir, active, i) => ({
      pos, dir, cone: [cosDeg(45), cosDeg(25)],
      col: active && on ? [1.0, 0.98, 0.9].map((c) => c * i * k) : [0, 0, 0],
      zone: 0,
    });
    return [
      point([-0.3, 2.3, 3.7], [1.0, 0.78, 0.5], 1.7, 1),     // office desk lamp (office zone only)
      point([-4.5, 3.0, -8], [1.0, 0.86, 0.62], 2.3),         // dining hall
      point([4.5, 3.0, -8], [1.0, 0.86, 0.62], 2.3),
      point([-12, 3.0, -8], [0.85, 0.95, 1.0], 2.4),          // kitchen
      point([-4.5, 3.0, -0.5], [0.7, 0.8, 1.0], 0.7 * state.flicker.west),  // west hall (dim, flickers)
      point([4.5, 3.0, -0.5], [0.7, 0.8, 1.0], 0.7 * state.flicker.east),   // east hall
      spot([-3.3, 3.0, 3.75], [-0.5, -1, 0], state.lights.west, 2.6),       // west door light
      spot([3.3, 3.0, 3.75], [0.5, -1, 0], state.lights.east, 2.6),         // east door light
    ];
  }

  // ---- Cameras -------------------------------------------------------------------------------
  const OFFICE_EYE = [0, 1.45, 4.6];
  function mainView(out) {
    if (state.freefly) {
      const f = state.ff;
      const dir = [Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), -Math.cos(f.yaw) * Math.cos(f.pitch)];
      const target = [f.pos[0] + dir[0], f.pos[1] + dir[1], f.pos[2] + dir[2]];
      mat4.lookAt(out, f.pos, target, [0, 1, 0]);
      return f.pos;
    }
    const pitch = -0.06;
    const dir = [Math.sin(state.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(state.yaw) * Math.cos(pitch)];
    const target = [OFFICE_EYE[0] + dir[0], OFFICE_EYE[1] + dir[1], OFFICE_EYE[2] + dir[2]];
    mat4.lookAt(out, OFFICE_EYE, target, [0, 1, 0]);
    return OFFICE_EYE;
  }

  // ---- Rendering --------------------------------------------------------------------------------
  const normalMat = mat3.create();
  let lastTexture = null;
  function bindTexture(tex) {
    if (tex !== lastTexture) { gl.bindTexture(gl.TEXTURE_2D, tex); lastTexture = tex; }
  }

  function renderScene(view, proj, eye, lights, ambient, time, inFeed) {
    gl.useProgram(phong);
    gl.uniformMatrix4fv(U.uView, false, view);
    gl.uniformMatrix4fv(U.uProj, false, proj);
    gl.uniform3fv(U.uCamPos, eye);
    gl.uniform3fv(U.uAmbient, ambient);
    gl.uniform1i(U.uTex, 0);
    gl.uniform3fv(U.uLightPos, new Float32Array(lights.flatMap((l) => l.pos)));
    gl.uniform3fv(U.uLightCol, new Float32Array(lights.flatMap((l) => l.col)));
    gl.uniform3fv(U.uLightDir, new Float32Array(lights.flatMap((l) => l.dir)));
    gl.uniform2fv(U.uLightCone, new Float32Array(lights.flatMap((l) => l.cone)));
    gl.uniform1iv(U.uLightZone, new Int32Array(lights.map((l) => l.zone)));
    gl.activeTexture(gl.TEXTURE0);
    lastTexture = null;

    for (const node of phongNodes) {
      if (!node.visible) continue;
      const m = node.mat;
      gl.uniformMatrix4fv(U.uModel, false, node.world);
      mat3.normalFromMat4(normalMat, node.world);
      gl.uniformMatrix3fv(U.uNormalMat, false, normalMat);
      gl.uniform2fv(U.uUVScale, m.uv);
      gl.uniform1i(U.uUseTex, m.tex ? 1 : 0);
      if (m.tex) bindTexture(m.tex);
      gl.uniform3fv(U.uColor, m.color);
      gl.uniform3fv(U.uKs, m.ks);
      gl.uniform1f(U.uShininess, m.shin);
      gl.uniform3fv(U.uEmissive, !inFeed && isHovered(node) ? m.emissive.map((c) => c + 0.22) : m.emissive);
      gl.uniform1f(U.uAlpha, 1);
      gl.uniform1i(U.uZone, node.zone);
      node.mesh.draw();
    }

    // Glass (Ch.10 output merger): after all opaque objects, sorted far to near, with alpha
    // blending  result = src * a + dst * (1 - a)  and without writing depth, so things behind
    // the glass stay visible and glass never hides other glass.
    const sorted = glassNodes.filter((n) => n.visible)
      .map((n) => ({ n, d: vec3.squaredDistance(eye, mat4.getTranslation(vec3.create(), n.world)) }))
      .sort((a, b) => b.d - a.d);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);   // a pane is seen from both sides
    for (const { n } of sorted) {
      const m = n.mat;
      gl.uniformMatrix4fv(U.uModel, false, n.world);
      mat3.normalFromMat4(normalMat, n.world);
      gl.uniformMatrix3fv(U.uNormalMat, false, normalMat);
      gl.uniform1i(U.uUseTex, 0);
      gl.uniform3fv(U.uColor, m.color);
      gl.uniform3fv(U.uKs, m.ks);
      gl.uniform1f(U.uShininess, m.shin);
      gl.uniform3fv(U.uEmissive, m.emissive);
      gl.uniform1f(U.uAlpha, m.alpha);
      gl.uniform1i(U.uZone, n.zone);
      n.mesh.draw();
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    if (!inFeed) {   // the desk monitor shows the feed, so it is skipped while rendering the feed itself
      gl.useProgram(screenProg);
      gl.uniformMatrix4fv(SU.uView, false, view);
      gl.uniformMatrix4fv(SU.uProj, false, proj);
      gl.uniform1i(SU.uFullscreen, 0);
      gl.uniform1i(SU.uFeed, 0);
      gl.uniform1f(SU.uTime, time);
      gl.uniform1f(SU.uStatic, Math.max(state.staticAmt, 0.04));
      gl.uniform1f(SU.uBrightness, state.powerOut ? 0 : 1.15);
      bindTexture(feed.texture);
      for (const node of screenNodes) {
        gl.uniformMatrix4fv(SU.uModel, false, node.world);
        node.mesh.draw();
      }
    }
  }

  function drawFullscreenFeed(time) {
    const aspect = canvas.width / canvas.height;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(screenProg);
    gl.uniform1i(SU.uFullscreen, 1);
    gl.uniform2f(SU.uFullScale, Math.min(1, 4 / 3 / aspect), Math.min(1, aspect / (4 / 3)));
    gl.uniform1i(SU.uFeed, 0);
    gl.uniform1f(SU.uTime, time);
    gl.uniform1f(SU.uStatic, state.staticAmt);
    gl.uniform1f(SU.uBrightness, 1.25);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, feed.texture);
    P.quad.draw();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  // ---- Simulation --------------------------------------------------------------------------------
  const view = mat4.create(), proj = mat4.create(), feedView = mat4.create();
  const identity = mat4.create();

  function angleDelta(a, b) {   // shortest signed difference b - a
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function updateRobots(dt, t) {
    for (const r of robots) {
      if (r.moving) {
        const tg = r.waypoints[r.target];
        const dx = tg[0] - r.pos[0], dz = tg[2] - r.pos[2];
        const dist = Math.hypot(dx, dz);
        const step = r.speed * dt;
        r.yaw += angleDelta(r.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
        if (dist <= step) {
          r.pos = tg.slice();
          r.wp = r.target;
          r.moving = false;
        } else {
          const f = step / dist;
          r.pos[1] += (tg[1] - r.pos[1]) * f;
          r.pos[0] += dx * f;
          r.pos[2] += dz * f;
        }
        const stepBefore = Math.floor(r.phase / Math.PI);
        r.phase += dt * r.speed * 3.6;
        if (Math.floor(r.phase / Math.PI) !== stepBefore) {     // a foot comes down
          const L = listener();
          const dist = Math.hypot(r.pos[0] - L.pos[0], r.pos[2] - L.pos[2]);
          SFX.step(r.name === 'Pepper' ? 'roll' : 'step', dist, panFor(r.pos), stepMuffled(r));
        }
      }
      if (!r.moving && r.wp >= r.faceOfficeFrom) {   // at the office window or door: face the office
        r.yaw += angleDelta(r.yaw, r.finalYaw) * Math.min(1, dt * 4);
      }
      r.walk += ((r.moving ? 1 : 0) - r.walk) * Math.min(1, dt * 6);
      r.idle += ((state.idle ? 1 : 0) - r.idle) * Math.min(1, dt * 3);

      mat4.identity(r.root.local);
      mat4.translate(r.root.local, r.root.local, r.pos);
      mat4.rotateY(r.root.local, r.root.local, r.yaw);
      mat4.scale(r.root.local, r.root.local, [r.scale, r.scale, r.scale]);

      for (const j of r.joints) j.animOffset = j.anim ? j.anim(t) : 0;
      for (const j of r.animated) j.animOffset = j.anim ? j.anim(t) : 0;

      // glowing eyes; they burn steady when the power is out
      const base = eyeColors[r.name];
      const pulse = state.powerOut ? 1.5 : 0.65 + 0.35 * Math.sin(t * 2 + r.name.length);
      r.eyeMat.emissive = base.map((c) => c * pulse);
    }
  }

  function update(dt, t) {
    // joint control for the selected robot (ArrowLeft / ArrowRight)
    const joint = currentRobot().joints[state.joint];
    const jd = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    if (jd) joint.angle += jd * 1.6 * dt;
    joint.angle = Math.min(joint.max - joint.rest, Math.max(joint.min - joint.rest, joint.angle));

    // camera control
    const turn = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    if (state.freefly) {
      const f = state.ff, sp = (keys.has('ShiftLeft') ? 9 : 4) * dt;
      const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      f.pos[0] += (Math.sin(f.yaw) * fwd + Math.cos(f.yaw) * turn) * sp;
      f.pos[2] += (-Math.cos(f.yaw) * fwd + Math.sin(f.yaw) * turn) * sp;
    } else {
      state.yaw = Math.max(-1.75, Math.min(1.75, state.yaw + turn * 1.6 * dt));
    }

    // clock and power (both wait while the title card is up)
    if (!state.intro) state.clock += dt / CLOCK_SECONDS_PER_HOUR;
    if (!state.powerOut && !state.intro) {
      let drain = 0.2;
      if (state.doors.west.closed) drain += 0.35;
      if (state.doors.east.closed) drain += 0.35;
      if (state.lights.west) drain += 0.3;
      if (state.lights.east) drain += 0.3;
      if (state.monitor) drain += 0.25;
      state.power = Math.max(0, state.power - drain * dt);
      if (state.power <= 0) {      // blackout: doors open, lights and monitor die
        state.powerOut = true;
        SFX.powerDown();
        state.doors.west.closed = state.doors.east.closed = false;
        state.lights.west = state.lights.east = false;
        state.monitor = false;
      }
    }
    state.staticAmt = Math.max(0, state.staticAmt - dt * 2.5);

    // doors roll up/down
    for (const side of ['west', 'east']) {
      const d = state.doors[side];
      const target = d.closed ? 0 : 1;
      d.open += Math.sign(target - d.open) * Math.min(Math.abs(target - d.open), dt * 3.5);
      const sx = side === 'west' ? -1 : 1;
      const sh = world.shutters[side];
      const s = Math.max(0.001, 1 - d.open);
      sh.visible = s > 0.02;
      mat4.identity(sh.local);
      mat4.translate(sh.local, sh.local, [sx * 3, 2.45, 4.6]);
      mat4.scale(sh.local, sh.local, [1, s, 1]);
      mat4.translate(sh.local, sh.local, [0, -1.225, 0]);
    }

    // indicator lamps and ceiling lamps
    for (const side of ['west', 'east']) {
      const l = world.doorLamps[side];
      l.door.emissive = state.doors[side].closed ? [0.9, 0.05, 0.05] : (state.powerOut ? [0, 0, 0] : [0.1, 0.9, 0.2]);
      l.light.emissive = state.lights[side] ? [0.95, 0.85, 0.2] : [0.08, 0.07, 0.02];
    }
    state.flicker.west = hallFlicker(t, 1.7);
    state.flicker.east = hallFlicker(t, 9.3);
    for (const lm of world.lampMats) {
      if (!lm.base) lm.base = lm.emissive.slice();
      let k = state.bright ? 1.4 : 1;
      if (lm === world.hallLampMats.west) k *= state.flicker.west;
      if (lm === world.hallLampMats.east) k *= state.flicker.east;
      lm.emissive = state.powerOut ? [0.02, 0.02, 0.02] : lm.base.map((c) => c * k);
    }
    for (const side of ['west', 'east']) {
      world.doorLightFixtures[side].emissive = state.lights[side] ? [1.2, 1.15, 1.0] : [0.03, 0.03, 0.03];
    }

    updateRobots(dt, t);
    for (const j of world.animated) j.animOffset = j.anim(t);

    SFX.update({
      powerOut: state.powerOut, power: state.power,
      doorLights: (state.lights.west ? 1 : 0) + (state.lights.east ? 1 : 0),
      flicker: Math.min(state.flicker.west, state.flicker.east),
      joint: jd !== 0,
    });
  }

  function frame(time, dt) {
    const t = time / 1000;
    update(dt, t);
    world.root.update(identity);

    const lights = computeLights();
    const ambient = state.powerOut ? [0.012, 0.012, 0.018] : (state.bright ? [0.55, 0.55, 0.55] : [0.07, 0.065, 0.08]);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // 1) CCTV pass: render the selected camera into the feed texture
    gl.bindFramebuffer(gl.FRAMEBUFFER, feed.framebuffer);
    gl.viewport(0, 0, feed.width, feed.height);
    gl.clearColor(0.02, 0.02, 0.03, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cam = world.cameras[state.cam];
    mat4.lookAt(feedView, cam.eye, cam.target, [0, 1, 0]);
    // the CCTV camera sees the rooms a little brighter (night-vision look)
    renderScene(feedView, feedProj, cam.eye, lights, state.powerOut ? [0, 0, 0] : [0.16, 0.16, 0.16], t, true);

    // 2) Main pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = mainView(view);
    mat4.perspective(proj, (state.freefly ? 65 : 72) * Math.PI / 180, canvas.width / canvas.height, 0.05, 100);
    mat4.copy(lastView, view);
    mat4.copy(lastProj, proj);
    updateHover();
    renderScene(view, proj, eye, lights, ambient, t, false);
    if (state.monitor) drawFullscreenFeed(t);
    updateHud();
  }

  // ---- HUD and controls -------------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  function hourLabel() {
    const h = Math.floor(state.clock) % 6;
    return h === 0 ? '12 AM' : h + ' AM';
  }
  function updateHud() {
    const r = currentRobot();
    const j = r.joints[state.joint];
    $('clock').textContent = hourLabel();
    $('powerText').textContent = state.powerOut ? 'POWER OUT' : 'Power: ' + Math.ceil(state.power) + '%';
    $('powerBar').style.width = state.power + '%';
    $('powerBar').style.background = state.power < 25 ? '#d33' : '#7c4';
    const usage = 1 + (state.doors.west.closed ? 1 : 0) + (state.doors.east.closed ? 1 : 0) + (state.lights.west ? 1 : 0) + (state.lights.east ? 1 : 0) + (state.monitor ? 1 : 0);
    $('usage').textContent = 'Usage: ' + '▮'.repeat(usage);
    $('camName').textContent = (state.monitor ? '● REC  ' : 'Desk monitor: ') + world.cameras[state.cam].name;
    $('jointInfo').textContent = r.name + ' › ' + j.label + ': ' + Math.round((j.total * 180) / Math.PI) + '°' + (r.moving ? '  (walking)' : '');
    $('hover').textContent = hover ? 'Click: ' + hover.label : '';
    $('mode').textContent = state.freefly ? 'Free-fly camera (WASD + drag)' : 'Office view (A/D turn head)';
    $('help').style.display = state.help ? 'block' : 'none';
    $('blackout').style.opacity = state.powerOut ? 1 : 0;
    for (const b of document.querySelectorAll('#panel button[data-flag]')) {
      const [grp, key] = b.dataset.flag.split('.');
      const v = grp === 'doors' ? state.doors[key].closed : grp === 'lights' ? state.lights[key] : state[key];
      b.classList.toggle('on', !!v);
    }
  }

  const buttons = [
    ['Door W (Q)', actions.doorW, 'doors.west'], ['Door E (E)', actions.doorE, 'doors.east'],
    ['Light W (Z)', actions.lightW, 'lights.west'], ['Light E (C)', actions.lightE, 'lights.east'],
    ['Monitor (Space)', actions.monitor, 'monitor'],
    ['Cam 1', () => actions.cam(0)], ['Cam 2', () => actions.cam(1)], ['Cam 3', () => actions.cam(2)],
    ['Cam 4', () => actions.cam(3)], ['Cam 5', () => actions.cam(4)],
    ['Robot (R)', actions.robot], ['Joint ◀ (Y)', actions.jointPrev], ['Joint ▶ (T)', actions.jointNext],
    ['Walk ▶ (M)', () => actions.move(1)], ['Walk ◀ (N)', () => actions.move(-1)],
    ['Free-fly (F)', actions.freefly, 'freefly'], ['Bright (L)', actions.bright, 'bright'], ['Idle (I)', actions.idle, 'idle'],
    ['Restore power (B)', actions.power], ['Reset joints (X)', actions.resetJoints], ['Mute (K)', actions.mute, 'muted'],
  ];
  for (const [label, fn, flag] of buttons) {
    const b = document.createElement('button');
    b.textContent = label;
    if (flag) b.dataset.flag = flag;
    b.addEventListener('click', (e) => { fn(); b.blur(); e.stopPropagation(); });
    $('panel').appendChild(b);
  }
  // Hold buttons for joint rotation
  for (const [label, key] of [['◀ Rotate joint', 'ArrowLeft'], ['Rotate joint ▶', 'ArrowRight']]) {
    const b = document.createElement('button');
    b.textContent = label;
    const down = (e) => { keys.add(key); e.preventDefault(); };
    const up = () => keys.delete(key);
    b.addEventListener('mousedown', down); b.addEventListener('touchstart', down);
    window.addEventListener('mouseup', up); window.addEventListener('touchend', up);
    $('panel').appendChild(b);
  }

  // ---- Debug start state from the URL hash (used for screenshots/tests) -------------------------------
  // e.g. index.html#cam=3&monitor=1&doorW=1&lightW=1&bright=1&view=ff:-4.5,1.6,6,0,0&walk=Rollo:5&yaw=-90
  function applyHash() {
    const params = new URLSearchParams(location.hash.slice(1));
    state.intro = location.hash.length <= 1;      // a debug hash skips the title card ...
    if (params.has('intro')) state.intro = params.get('intro') === '1';   // ... unless intro=1
    document.body.classList.toggle('intro', state.intro);
    if (params.has('cam')) state.cam = +params.get('cam') - 1;
    if (params.has('monitor')) state.monitor = params.get('monitor') === '1';
    if (params.has('doorW')) state.doors.west.closed = params.get('doorW') === '1';
    if (params.has('doorE')) state.doors.east.closed = params.get('doorE') === '1';
    if (params.has('lightW')) state.lights.west = params.get('lightW') === '1';
    if (params.has('lightE')) state.lights.east = params.get('lightE') === '1';
    if (params.has('bright')) state.bright = params.get('bright') === '1';
    if (params.has('help')) state.help = params.get('help') === '1';
    if (params.has('out')) { state.power = 0; }
    if (params.has('power')) { state.power = +params.get('power'); }
    if (params.has('yaw')) state.yaw = (+params.get('yaw') * Math.PI) / 180;
    if (params.has('view')) {
      const v = params.get('view').replace('ff:', '').split(',').map(Number);
      state.freefly = true;
      state.ff = { pos: [v[0], v[1], v[2]], yaw: (v[3] * Math.PI) / 180, pitch: (v[4] * Math.PI) / 180 };
    }
    if (params.has('walk')) {                     // walk=Rollo:5  -> place robot at waypoint 5
      const [name, idx] = params.get('walk').split(':');
      const r = robots.find((x) => x.name === name);
      r.wp = r.target = +idx; r.pos = r.waypoints[+idx].slice();
      if (+idx === r.waypoints.length - 1) r.yaw = r.finalYaw;
    }
    state.doors.west.open = state.doors.west.closed ? 0 : 1;
    state.doors.east.open = state.doors.east.closed ? 0 : 1;
  }
  applyHash();
  // Screen position (CSS pixels) of a world point in the main view, for tests.
  function screenPos(p) {
    const vp = mat4.multiply(mat4.create(), lastProj, lastView);
    const ndc = vec3.transformMat4(vec3.create(), p, vp);
    const rect = canvas.getBoundingClientRect();
    return [rect.left + (ndc[0] + 1) / 2 * rect.width, rect.top + (1 - ndc[1]) / 2 * rect.height];
  }
  window.__sandbox = { state, robots, world, actions, pickAt, screenPos, SFX };   // handy in the browser console

  // ---- Main loop -----------------------------------------------------------------------------------------
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  let last = performance.now();
  function loop(now) {
    resize();
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));   // never negative (first frame)
    last = now;
    frame(now, dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
