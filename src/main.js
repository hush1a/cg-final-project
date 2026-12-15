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
    'uColor', 'uKs', 'uShininess', 'uEmissive', 'uAmbient', 'uLightPos', 'uLightCol', 'uLightDir', 'uLightCone']);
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
  const phongNodes = [], screenNodes = [];
  (function collect(node) {
    if (node.mesh) (node.mat.shader === 'screen' ? screenNodes : phongNodes).push(node);
    node.children.forEach(collect);
  })(world.root);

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
    // office camera
    yaw: 0,
    // free-fly camera
    ff: { pos: [0, 1.7, 5], yaw: 0, pitch: 0 },
  };
  const keys = new Set();

  // ---- Actions (used by keys and by the on-screen buttons) --------------------------------------
  const currentRobot = () => robots[state.robot];
  const actions = {
    doorW() { if (!state.powerOut) state.doors.west.closed = !state.doors.west.closed; },
    doorE() { if (!state.powerOut) state.doors.east.closed = !state.doors.east.closed; },
    lightW() { if (!state.powerOut) state.lights.west = !state.lights.west; },
    lightE() { if (!state.powerOut) state.lights.east = !state.lights.east; },
    monitor() { if (!state.powerOut) { state.monitor = !state.monitor; state.staticAmt = 0.6; } },
    cam(i) { state.cam = i; state.staticAmt = 1; },
    freefly() { state.freefly = !state.freefly; if (state.freefly) { state.ff.pos = [0, 1.7, 5.5]; state.ff.yaw = state.yaw; state.ff.pitch = 0; } },
    robot() { state.robot = (state.robot + 1) % robots.length; state.joint = 0; },
    jointNext() { state.joint = (state.joint + 1) % currentRobot().joints.length; },
    jointPrev() { const n = currentRobot().joints.length; state.joint = (state.joint + n - 1) % n; },
    move(dir) {
      const r = currentRobot();
      if (r.moving) return;
      const next = Math.min(r.waypoints.length - 1, Math.max(0, r.wp + dir));
      if (next !== r.wp) { r.target = next; r.moving = true; }
    },
    bright() { state.bright = !state.bright; },
    idle() { state.idle = !state.idle; },
    power() { state.power = 100; state.powerOut = false; },
    help() { state.help = !state.help; },
    resetJoints() { for (const r of robots) for (const j of r.joints) j.angle = 0; },
  };

  const keyActions = {
    KeyQ: actions.doorW, KeyE: actions.doorE, KeyZ: actions.lightW, KeyC: actions.lightE,
    Space: actions.monitor, KeyF: actions.freefly, KeyR: actions.robot, KeyT: actions.jointNext, KeyY: actions.jointPrev,
    KeyM: () => actions.move(1), KeyN: () => actions.move(-1), KeyL: actions.bright, KeyI: actions.idle,
    KeyB: actions.power, KeyH: actions.help, KeyX: actions.resetJoints,
    Digit1: () => actions.cam(0), Digit2: () => actions.cam(1), Digit3: () => actions.cam(2),
    Digit4: () => actions.cam(3), Digit5: () => actions.cam(4),
  };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (!e.repeat && keyActions[e.code]) keyActions[e.code]();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // Free-fly mouse look (drag with the left button).
  let dragging = false;
  canvas.addEventListener('mousedown', () => { dragging = true; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!state.freefly || !dragging) return;
    state.ff.yaw += e.movementX * 0.004;
    state.ff.pitch = Math.max(-1.3, Math.min(1.3, state.ff.pitch - e.movementY * 0.004));
  });

  // ---- Lights --------------------------------------------------------------------------------
  const cosDeg = (d) => Math.cos((d * Math.PI) / 180);
  function computeLights() {
    const on = state.powerOut ? 0 : 1;
    const k = state.bright ? 1.7 : 1;
    const point = (pos, col, i) => ({ pos, col: col.map((c) => c * i * k * on), dir: [0, -1, 0], cone: [-2, -2] });
    const spot = (pos, dir, active, i) => ({
      pos, dir, cone: [cosDeg(38), cosDeg(16)],
      col: active && on ? [1.0, 0.98, 0.9].map((c) => c * i * k) : [0, 0, 0],
    });
    return [
      point([-0.3, 2.3, 3.7], [1.0, 0.78, 0.5], 1.7),        // office desk lamp
      point([-4.5, 3.0, -8], [1.0, 0.86, 0.62], 2.3),         // dining hall
      point([4.5, 3.0, -8], [1.0, 0.86, 0.62], 2.3),
      point([-12, 3.0, -8], [0.85, 0.95, 1.0], 2.4),          // kitchen
      point([-4.5, 3.0, 2], [0.7, 0.8, 1.0], 1.4),            // west hall
      point([4.5, 3.0, 2], [0.7, 0.8, 1.0], 1.4),             // east hall
      spot([-2.72, 2.25, 4.6], [-1, -0.2, 0], state.lights.west, 2.0),   // door lights are spotlights
      spot([2.72, 2.25, 4.6], [1, -0.2, 0], state.lights.east, 2.0),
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
      gl.uniform3fv(U.uEmissive, m.emissive);
      node.mesh.draw();
    }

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
        r.phase += dt * r.speed * 3.6;
      }
      if (!r.moving && r.wp === r.waypoints.length - 1) {   // at the office door: turn to face it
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

    // clock and power
    state.clock += dt / CLOCK_SECONDS_PER_HOUR;
    if (!state.powerOut) {
      let drain = 0.2;
      if (state.doors.west.closed) drain += 0.35;
      if (state.doors.east.closed) drain += 0.35;
      if (state.lights.west) drain += 0.3;
      if (state.lights.east) drain += 0.3;
      if (state.monitor) drain += 0.25;
      state.power = Math.max(0, state.power - drain * dt);
      if (state.power <= 0) {      // blackout: doors open, lights and monitor die
        state.powerOut = true;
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
    for (const lm of world.lampMats) {
      if (!lm.base) lm.base = lm.emissive.slice();
      lm.emissive = state.powerOut ? [0.02, 0.02, 0.02] : lm.base.map((c) => c * (state.bright ? 1.4 : 1));
    }

    updateRobots(dt, t);
    for (const j of world.animated) j.animOffset = j.anim(t);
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
    ['Restore power (B)', actions.power], ['Reset joints (X)', actions.resetJoints],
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
    if (params.has('cam')) state.cam = +params.get('cam') - 1;
    if (params.has('monitor')) state.monitor = params.get('monitor') === '1';
    if (params.has('doorW')) state.doors.west.closed = params.get('doorW') === '1';
    if (params.has('doorE')) state.doors.east.closed = params.get('doorE') === '1';
    if (params.has('lightW')) state.lights.west = params.get('lightW') === '1';
    if (params.has('lightE')) state.lights.east = params.get('lightE') === '1';
    if (params.has('bright')) state.bright = params.get('bright') === '1';
    if (params.has('help')) state.help = params.get('help') === '1';
    if (params.has('out')) { state.power = 0; }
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
  window.__sandbox = { state, robots, world, actions };   // handy in the browser console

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
