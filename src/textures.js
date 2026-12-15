'use strict';

// ============================================================================
// textures.js: the image textures. They are painted on 2D canvases at start-up and then
// uploaded with GFX.texture, so the project needs no image files (and no web server) and
// stays 100% self-made. Swap any entry for an <img>-loaded file later if you prefer.
// ============================================================================

const TEX = {};

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// Add brightness noise to everything drawn so far.
function grain(ctx, w, h, amount, rand) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function checker(size, squares, c1, c2, seed) {
  const [c, ctx] = makeCanvas(size, size);
  const step = size / squares;
  for (let y = 0; y < squares; y++) {
    for (let x = 0; x < squares; x++) {
      ctx.fillStyle = (x + y) % 2 ? c1 : c2;
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= squares; i++) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(size, i * step); ctx.stroke();
  }
  grain(ctx, size, size, 26, seededRandom(seed));
  return c;
}

// Painted wall: upper paint, wooden/dark wainscot in the lower third, rail between.
// One texture covers 3.2 m (the full wall height) so v = 1 is the ceiling.
function paintedWall(upper, lower, rail, seed, stripe) {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = upper; ctx.fillRect(0, 0, S, S);
  if (stripe) {
    ctx.fillStyle = stripe;
    for (let x = 0; x < S; x += 64) ctx.fillRect(x, 0, 32, S * 0.7);
  }
  const railY = S * 0.7;
  ctx.fillStyle = lower; ctx.fillRect(0, railY, S, S - railY);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (let x = 0; x < S; x += 64) ctx.fillRect(x, railY, 3, S - railY);   // panel seams
  ctx.fillStyle = rail; ctx.fillRect(0, railY - 8, S, 16);
  grain(ctx, S, S, 22, seededRandom(seed));
  return c;
}

function kitchenTiles() {
  const S = 512, n = 8, step = S / n;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#d9ddd6'; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#8f948a'; ctx.lineWidth = 4;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(S, i * step); ctx.stroke();
  }
  ctx.fillStyle = '#2d6a8a'; ctx.fillRect(0, S * 0.45, S, step * 0.5);      // blue accent row
  const g = ctx.createLinearGradient(0, S * 0.6, 0, S);                       // grime near the floor
  g.addColorStop(0, 'rgba(60,50,30,0)'); g.addColorStop(1, 'rgba(60,50,30,0.45)');
  ctx.fillStyle = g; ctx.fillRect(0, S * 0.6, S, S * 0.4);
  grain(ctx, S, S, 24, seededRandom(7));
  return c;
}

function brushedSteel(seed, tint) {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = tint; ctx.fillRect(0, 0, S, S);
  const rand = seededRandom(seed);
  for (let i = 0; i < 700; i++) {
    const y = rand() * S, len = 30 + rand() * 120, x = rand() * S;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
  grain(ctx, S, S, 14, rand);
  return c;
}

function wood(base, dark, seed) {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
  const rand = seededRandom(seed);
  for (let i = 0; i < 90; i++) {
    const y = rand() * S;
    ctx.strokeStyle = dark; ctx.globalAlpha = 0.12 + rand() * 0.2; ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= S; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.04 + i) * 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  grain(ctx, S, S, 12, rand);
  return c;
}

function gingham() {
  const S = 256, n = 8, step = S / n;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#f2ecdf'; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(190,30,35,0.55)';
  for (let i = 0; i < n; i += 2) { ctx.fillRect(i * step, 0, step, S); ctx.fillRect(0, i * step, S, step); }
  grain(ctx, S, S, 16, seededRandom(11));
  return c;
}

function shutterRibs() {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  for (let y = 0; y < S; y += 16) {
    const g = ctx.createLinearGradient(0, y, 0, y + 16);
    g.addColorStop(0, '#8d949b'); g.addColorStop(0.5, '#c4cbd1'); g.addColorStop(1, '#5d646b');
    ctx.fillStyle = g; ctx.fillRect(0, y, S, 16);
  }
  grain(ctx, S, S, 14, seededRandom(21));
  return c;
}

function curtain() {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  for (let x = 0; x < S; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, '#5c0f16'); g.addColorStop(0.5, '#a8212b'); g.addColorStop(1, '#4a0b11');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 32, S);
  }
  grain(ctx, S, S, 14, seededRandom(31));
  return c;
}

function ceilingTiles() {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#8c8982'; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#4d4b46'; ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, S, S);
  grain(ctx, S, S, 30, seededRandom(41));
  return c;
}

function pizzaTexture() {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#7a4a22'; ctx.fillRect(0, 0, S, S);
  const disc = (r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(S / 2, S / 2, r, 0, 7); ctx.fill(); };
  disc(S * 0.5, '#c98b3d');      // crust
  disc(S * 0.43, '#c8341f');     // sauce
  disc(S * 0.40, '#f1c24a');     // cheese
  const rand = seededRandom(5);
  for (let i = 0; i < 9; i++) {
    const a = rand() * 6.28, r = rand() * S * 0.3;
    ctx.fillStyle = '#9b1f1a';
    ctx.beginPath(); ctx.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 15, 0, 7); ctx.fill();
  }
  grain(ctx, S, S, 14, rand);
  return c;
}

function pizzaBox() {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#f3efe6'; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#c8341f';
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0 && (i < 1 || j < 1 || i > 6 || j > 6)) ctx.fillRect(i * 32, j * 32, 32, 32);
  ctx.fillStyle = '#c8341f'; ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('PIZZA', S / 2, S / 2 + 18);
  grain(ctx, S, S, 12, seededRandom(51));
  return c;
}

function poster(title, sub, bg, fg, seed) {
  const W = 256, H = 360;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = fg; ctx.lineWidth = 8; ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.fillStyle = fg; ctx.textAlign = 'center';
  ctx.font = 'bold 44px sans-serif'; ctx.fillText(title, W / 2, 90);
  ctx.font = '22px sans-serif'; ctx.fillText(sub, W / 2, 128);
  ctx.beginPath(); ctx.arc(W / 2, 230, 62, 0, 7); ctx.fillStyle = '#e9b44c'; ctx.fill();
  ctx.fillStyle = '#b3261e';
  for (const [x, y] of [[-24, -14], [22, -22], [8, 22], [-30, 26], [30, 18]]) { ctx.beginPath(); ctx.arc(W / 2 + x, 230 + y, 11, 0, 7); ctx.fill(); }
  ctx.fillStyle = fg; ctx.font = 'bold 26px sans-serif'; ctx.fillText('OPEN LATE!', W / 2, 330);
  grain(ctx, W, H, 24, seededRandom(seed));
  return c;
}

function bannerSign() {
  const W = 512, H = 128;
  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = '#1b1b2f'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#ffcc4d'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.fillStyle = '#ffcc4d'; ctx.textAlign = 'center'; ctx.font = 'bold 46px sans-serif';
  ctx.fillText('MOZZARELLA MOON', W / 2, 70);
  ctx.font = '24px sans-serif'; ctx.fillStyle = '#f4f1de'; ctx.fillText('PIZZA  •  FUN  •  MUSIC', W / 2, 108);
  return c;
}

// Build every texture. `gl` is the WebGL 2 context.
TEX.build = function (gl) {
  const up = (canvas, opts) => GFX.texture(gl, canvas, opts);
  return {
    floorDining: up(checker(512, 4, '#efe3c8', '#7c2a2a', 1)),
    floorKitchen: up(checker(512, 4, '#dfe3dc', '#a2a89f', 15)),
    floorHall: up(checker(512, 4, '#3b413b', '#2a2f2a', 2)),
    floorOffice: up(checker(512, 4, '#4c4f52', '#3a3c3f', 3)),
    wallDining: up(paintedWall('#e2d4b2', '#6b3b24', '#c9a64a', 4, '#b8423a')),
    wallKitchen: up(kitchenTiles()),
    wallHall: up(paintedWall('#58705c', '#2d3a2e', '#d1c9a6', 5)),
    wallOffice: up(paintedWall('#6f7476', '#363a3d', '#a39e89', 6)),
    ceiling: up(ceilingTiles()),
    wood: up(wood('#8a5a32', '#4b2d15', 8)),
    stageWood: up(wood('#a8743f', '#5a3a1a', 9)),
    cloth: up(gingham()),
    steel: up(brushedSteel(10, '#aeb4ba')),
    darkSteel: up(brushedSteel(12, '#6c7278')),
    shutter: up(shutterRibs()),
    curtain: up(curtain()),
    pizza: up(pizzaTexture(), { wrap: 'clamp' }),
    pizzaBox: up(pizzaBox()),
    posterA: up(poster('PIZZA', 'Fresh & hot', '#7d1d1d', '#f4e2b8', 13), { wrap: 'clamp' }),
    posterB: up(poster('PARTY', 'Every night', '#1d3d6b', '#ffd86b', 14), { wrap: 'clamp' }),
    banner: up(bannerSign(), { wrap: 'clamp' }),
  };
};
