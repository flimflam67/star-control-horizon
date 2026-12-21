// High-detail procedural offscreen ship hull + normal + emissive texture generators
// for Spathi, Yehat, Chmmr, Pkunk, Orz, Mycon, Ilwrath, Melnorme, Sa-Matra Citadel, and Fighter.
// Generates weathered metallic/organic 512px textures with Sobel tangent-space normal maps
// so every unit blends seamlessly inside the WebGL2 dynamic lighting pipeline.

function makeCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function addHullNoise(ctx, size, strength = 12, desat = 0.28) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 20) continue;
    const n = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const v = (n - 0.5) * strength * 2;
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = Math.max(0, Math.min(255, d[i] * (1 - desat) + lum * desat + v));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] * (1 - desat) + lum * desat + v));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] * (1 - desat) + lum * desat + v));
  }
  ctx.putImageData(img, 0, 0);
}

function computeNormalMap(diffuseCanvas, strength = 4.0) {
  const s = diffuseCanvas.width;
  const sctx = diffuseCanvas.getContext('2d');
  const src = sctx.getImageData(0, 0, s, s).data;
  const outCanvas = makeCanvas(s);
  const octx = outCanvas.getContext('2d');
  const out = octx.createImageData(s, s);
  const od = out.data;

  const h = new Float32Array(s * s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = (y * s + x) * 4;
      const a = src[idx + 3] / 255;
      const lum = (0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]) / 255;
      h[y * s + x] = a * (0.45 + lum * 0.55);
    }
  }

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = (y * s + x) * 4;
      if (src[idx + 3] < 8) {
        od[idx] = 128; od[idx + 1] = 128; od[idx + 2] = 255; od[idx + 3] = 255;
        continue;
      }
      const x0 = Math.max(0, x - 2), x1 = Math.min(s - 1, x + 2);
      const y0 = Math.max(0, y - 2), y1 = Math.min(s - 1, y + 2);
      const dx = (h[y * s + x1] - h[y * s + x0]) * strength;
      const dy = (h[y1 * s + x] - h[y0 * s + x]) * strength;
      let nx = -dx, ny = dy, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      od[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      od[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      od[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      od[idx + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return outCanvas;
}

function drawRivets(ctx, pts, color = 'rgba(220,220,210,0.42)') {
  ctx.fillStyle = color;
  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function generateSpathiTextures() {
  const s = 512;
  const c = makeCanvas(s);
  const ctx = c.getContext('2d');
  const em = makeCanvas(s);
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s / 2, s / 2);

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const ng = ctx.createLinearGradient(24, 90, 96, 200);
    ng.addColorStop(0, '#5a4e40'); ng.addColorStop(0.5, '#3b332b'); ng.addColorStop(1, '#25201a');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.moveTo(26, 70); ctx.lineTo(86, 98); ctx.lineTo(96, 178); ctx.lineTo(44, 184); ctx.lineTo(24, 150);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#181410'; ctx.lineWidth = 3; ctx.stroke();

    const bz = ctx.createLinearGradient(38, 174, 88, 222);
    bz.addColorStop(0, '#6a6258'); bz.addColorStop(0.6, '#2a2622'); bz.addColorStop(1, '#4b443b');
    ctx.fillStyle = bz;
    ctx.beginPath();
    ctx.moveTo(46, 174); ctx.lineTo(84, 174); ctx.lineTo(92, 214); ctx.lineTo(38, 214);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    const sg = ctx.createRadialGradient(92, 16, 4, 88, 28, 52);
    sg.addColorStop(0, '#b99357'); sg.addColorStop(0.65, '#6a5233'); sg.addColorStop(1, '#2a2016');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.ellipse(84, 24, 42, 68, -0.18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1a1510'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#332d27'; ctx.strokeStyle = '#14110e'; ctx.lineWidth = 3;
  ctx.fillRect(-28, 118, 56, 86); ctx.strokeRect(-28, 118, 56, 86);
  ctx.fillStyle = '#15100c'; ctx.beginPath(); ctx.arc(0, 190, 18, 0, Math.PI * 2); ctx.fill();

  const bg = ctx.createRadialGradient(-22, -45, 22, 0, 10, 195);
  bg.addColorStop(0, '#c89e5a'); bg.addColorStop(0.45, '#8a6b3e'); bg.addColorStop(0.82, '#473726'); bg.addColorStop(1, '#231b13');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(0, -214); ctx.bezierCurveTo(22, -165, 92, -88, 102, 22);
  ctx.bezierCurveTo(106, 98, 72, 152, 0, 166); ctx.bezierCurveTo(-72, 152, -106, 98, -102, 22);
  ctx.bezierCurveTo(-92, -88, -22, -165, 0, -214);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1a140e'; ctx.lineWidth = 4; ctx.stroke();

  ctx.strokeStyle = '#241b12'; ctx.lineWidth = 4;
  for (const ry of [-110, -52, 6, 64, 116]) {
    const rw = ry === -110 ? 44 : ry === -52 ? 78 : ry === 6 ? 96 : ry === 64 ? 86 : 62;
    ctx.beginPath(); ctx.moveTo(-rw, ry + 14); ctx.quadraticCurveTo(0, ry - 18, rw, ry + 14); ctx.stroke();
  }
  ctx.fillStyle = '#5c4d3c';
  ctx.beginPath(); ctx.moveTo(0, -214); ctx.lineTo(14, -138); ctx.lineTo(22, 128); ctx.lineTo(-22, 128); ctx.lineTo(-14, -138); ctx.closePath();
  ctx.fill(); ctx.stroke();

  const cg = ctx.createLinearGradient(0, -110, 0, -54);
  cg.addColorStop(0, '#88d4c8'); cg.addColorStop(0.45, '#2b585c'); cg.addColorStop(1, '#12242a');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(0, -82, 22, 34, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#756858'; ctx.fillRect(-10, -226, 5, 28); ctx.fillRect(5, -226, 5, 28);
  drawRivets(ctx, [[-46, -24], [46, -24], [-68, 34], [68, 34], [-58, 92], [58, 92]]);
  ctx.restore();
  addHullNoise(ctx, s, 12, 0.28);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(255,175,65,0.85)'; ectx.fillRect(-18, 180, 36, 12);
  ectx.fillStyle = 'rgba(110,220,205,0.75)'; ectx.beginPath(); ectx.ellipse(0, -86, 10, 14, 0, 0, Math.PI * 2); ectx.fill();
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.0), emissive: em };
}

export function generateYehatTextures() {
  const s = 512;
  const c = makeCanvas(s);
  const ctx = c.getContext('2d');
  const em = makeCanvas(s);
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);

  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    const wg = ctx.createLinearGradient(10, -170, 210, 110);
    wg.addColorStop(0, '#5d6670'); wg.addColorStop(0.5, '#3b4249'); wg.addColorStop(1, '#20242a');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(20, -40); ctx.lineTo(138, -168); ctx.lineTo(206, -98); ctx.lineTo(188, -60);
    ctx.lineTo(164, -84); ctx.lineTo(148, -14); ctx.lineTo(176, 40); ctx.lineTo(118, 66);
    ctx.lineTo(74, 126); ctx.lineTo(24, 142); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#121518'; ctx.lineWidth = 4; ctx.stroke();

    ctx.fillStyle = '#8e2d2d';
    ctx.beginPath(); ctx.moveTo(48, -56); ctx.lineTo(136, -150); ctx.lineTo(154, -132); ctx.lineTo(70, -40); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#181c20'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const y = -32 + i * 32;
      ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(156 - i * 18, y + 36); ctx.stroke();
    }
    const cg = ctx.createLinearGradient(126, -210, 146, -20);
    cg.addColorStop(0, '#9098a0'); cg.addColorStop(0.5, '#484f56'); cg.addColorStop(1, '#22262b');
    ctx.fillStyle = cg; ctx.fillRect(126, -206, 16, 152); ctx.strokeRect(126, -206, 16, 152);
    ctx.fillStyle = '#1d1f22'; ctx.fillRect(129, -222, 10, 18);
    ctx.fillStyle = '#32373d'; ctx.fillRect(36, 134, 24, 34); ctx.strokeRect(36, 134, 24, 34);
    ctx.restore();
  }

  const fg = ctx.createLinearGradient(-45, -180, 45, 160);
  fg.addColorStop(0, '#727c86'); fg.addColorStop(0.45, '#474f57'); fg.addColorStop(1, '#262b30');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -192); ctx.lineTo(28, -96); ctx.lineTo(44, 22); ctx.lineTo(36, 154);
  ctx.lineTo(0, 178); ctx.lineTo(-36, 154); ctx.lineTo(-44, 22); ctx.lineTo(-28, -96);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#992e2e';
  ctx.beginPath(); ctx.moveTo(0, -110); ctx.lineTo(22, -40); ctx.lineTo(14, 102); ctx.lineTo(0, 128); ctx.lineTo(-14, 102); ctx.lineTo(-22, -40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d98a38'; ctx.fillRect(-6, -108, 12, 8);
  ctx.fillStyle = '#383d42'; ctx.fillRect(-16, 152, 32, 36); ctx.strokeRect(-16, 152, 32, 36);
  drawRivets(ctx, [[-26, -34], [26, -34], [-30, 44], [30, 44], [-108, -110], [108, -110]]);
  ctx.restore();
  addHullNoise(ctx, s, 12, 0.28);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(255,165,55,0.9)'; ectx.fillRect(-6, -108, 12, 8);
  ectx.fillStyle = 'rgba(240,70,58,0.8)'; ectx.fillRect(-138, -214, 6, 6); ectx.fillRect(132, -214, 6, 6);
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.2), emissive: em };
}

export function generateChmmrTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);

  // Outer platinum diamond armor wings
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    const wg = ctx.createLinearGradient(0, -140, 175, 130);
    wg.addColorStop(0, '#96c2dc'); wg.addColorStop(0.5, '#586d84'); wg.addColorStop(1, '#26303d');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(22, -162); ctx.lineTo(148, -42); ctx.lineTo(176, 48); ctx.lineTo(94, 152); ctx.lineTo(24, 146);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#141a24'; ctx.lineWidth = 4; ctx.stroke();

    // Brushed titanium ribs
    ctx.strokeStyle = '#c8d8e8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(32, -110); ctx.lineTo(142, -10); ctx.lineTo(86, 128); ctx.stroke();
    ctx.restore();
  }
  // Core crystalline spire
  const cg = ctx.createRadialGradient(0, 0, 14, 0, 0, 175);
  cg.addColorStop(0, '#e6f8ff'); cg.addColorStop(0.35, '#72c2e8'); cg.addColorStop(0.8, '#364a62'); cg.addColorStop(1, '#18202c');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(0, -220); ctx.lineTo(48, -80); ctx.lineTo(62, 110); ctx.lineTo(0, 195); ctx.lineTo(-62, 110); ctx.lineTo(-48, -80);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#121820'; ctx.lineWidth = 4; ctx.stroke();
  // Focus beam lens ring
  ctx.fillStyle = '#0e1d2b'; ctx.beginPath(); ctx.arc(0, -18, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b4e8ff'; ctx.beginPath(); ctx.arc(0, -18, 17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHullNoise(ctx, s, 9, 0.22);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(130,224,255,0.95)'; ectx.beginPath(); ectx.arc(0, -18, 18, 0, Math.PI * 2); ectx.fill();
  ectx.fillStyle = 'rgba(204,172,255,0.85)'; ectx.fillRect(-10, -214, 20, 48);
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.4), emissive: em };
}

export function generatePkunkTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    const wg = ctx.createLinearGradient(0, -130, 175, 110);
    wg.addColorStop(0, '#85a68e'); wg.addColorStop(0.5, '#46614e'); wg.addColorStop(1, '#1f2b22');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(14, -148); ctx.lineTo(182, -26); ctx.lineTo(144, 62); ctx.lineTo(68, 118); ctx.lineTo(16, 128);
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#121814'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#a48d55'; ctx.fillRect(42, -32, 92, 12);
    ctx.restore();
  }
  ctx.fillStyle = '#5c7a66';
  ctx.beginPath(); ctx.moveTo(0, -206); ctx.lineTo(34, -40); ctx.lineTo(28, 152); ctx.lineTo(0, 172); ctx.lineTo(-28, 152); ctx.lineTo(-34, -40); ctx.closePath();
  ctx.fill(); ctx.strokeStyle = '#121814'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#6af0aa'; ctx.beginPath(); ctx.arc(0, -78, 12, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHullNoise(ctx, s, 11, 0.30);
  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(110,255,175,0.9)'; ectx.beginPath(); ectx.arc(0, -78, 12, 0, Math.PI * 2); ectx.fill();
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 3.8), emissive: em };
}

export function generateOrzTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);

  // Heavy industrial ram prongs & hull
  const bg = ctx.createLinearGradient(-120, -180, 120, 180);
  bg.addColorStop(0, '#8d6442'); bg.addColorStop(0.5, '#594230'); bg.addColorStop(1, '#2a2018');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-74, -188); ctx.lineTo(-36, -158); ctx.lineTo(36, -158); ctx.lineTo(74, -188);
  ctx.lineTo(118, -58); ctx.lineTo(126, 98); ctx.lineTo(78, 178); ctx.lineTo(-78, 178);
  ctx.lineTo(-126, 98); ctx.lineTo(-118, -58); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#18120c'; ctx.lineWidth = 4; ctx.stroke();

  // Hazard steel stripes
  ctx.fillStyle = '#b8682c';
  ctx.fillRect(-98, -28, 34, 98); ctx.fillRect(64, -28, 34, 98);
  // Central turret housing ring
  ctx.fillStyle = '#36322d'; ctx.beginPath(); ctx.arc(0, -10, 56, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c8a078'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#7c766d'; ctx.fillRect(-10, -96, 20, 74);
  drawRivets(ctx, [[-82, 120], [82, 120], [-86, -100], [86, -100]]);
  ctx.restore();
  addHullNoise(ctx, s, 12, 0.25);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(255,155,68,0.85)'; ectx.beginPath(); ectx.arc(0, -10, 12, 0, Math.PI * 2); ectx.fill();
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.4), emissive: em };
}

export function generateMyconTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);

  // Bulbous fungal armored shell
  const bg = ctx.createRadialGradient(-24, -42, 18, 0, 0, 198);
  bg.addColorStop(0, '#9e4c44'); bg.addColorStop(0.55, '#592926'); bg.addColorStop(1, '#221110');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(0, -198); ctx.bezierCurveTo(148, -158, 178, 48, 102, 166);
  ctx.lineTo(0, 184); ctx.lineTo(-102, 166); ctx.bezierCurveTo(-178, 48, -148, -158, 0, -198);
  ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#180c0a'; ctx.lineWidth = 4; ctx.stroke();

  // Organic ribbed vents & spore core
  ctx.strokeStyle = '#ff6a34'; ctx.lineWidth = 6;
  for (const ang of [-0.65, -0.32, 0.32, 0.65]) {
    ctx.beginPath();
    ctx.moveTo(Math.sin(ang) * 40, -105);
    ctx.quadraticCurveTo(Math.sin(ang) * 125, 10, Math.sin(ang) * 65, 118);
    ctx.stroke();
  }
  ctx.fillStyle = '#ff8a42'; ctx.beginPath(); ctx.arc(0, -12, 30, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHullNoise(ctx, s, 14, 0.25);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(255,112,48,0.9)'; ectx.beginPath(); ectx.arc(0, -12, 26, 0, Math.PI * 2); ectx.fill();
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.5), emissive: em };
}

export function generateIlwrathTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    ctx.fillStyle = '#2d2424'; ctx.strokeStyle = '#0e0b0b'; ctx.lineWidth = 4;
    // Arachnid spiked wings
    ctx.beginPath();
    ctx.moveTo(18, -110); ctx.lineTo(132, -172); ctx.lineTo(94, -56); ctx.lineTo(186, -8);
    ctx.lineTo(126, 54); ctx.lineTo(154, 134); ctx.lineTo(68, 128); ctx.lineTo(24, 168);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#822c26'; ctx.fillRect(44, -68, 36, 12);
    ctx.restore();
  }
  const bg = ctx.createRadialGradient(0, -24, 14, 0, 20, 128);
  bg.addColorStop(0, '#5a3a3a'); bg.addColorStop(0.65, '#2b1e1e'); bg.addColorStop(1, '#120c0c');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(0, -182); ctx.lineTo(52, -24); ctx.lineTo(44, 152); ctx.lineTo(0, 186); ctx.lineTo(-44, 152); ctx.lineTo(-52, -24); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff4834'; ctx.beginPath(); ctx.arc(0, -118, 11, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHullNoise(ctx, s, 10, 0.25);
  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(255,68,46,0.92)'; ectx.beginPath(); ectx.arc(0, -118, 11, 0, Math.PI * 2); ectx.fill();
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.2), emissive: em };
}

export function generateMelnormeTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);

  // Sleek brass-titanium merchant saucer + twin aft nacelles
  ctx.fillStyle = '#3c3630'; ctx.strokeStyle = '#181410'; ctx.lineWidth = 4;
  ctx.fillRect(-78, 86, 42, 92); ctx.strokeRect(-78, 86, 42, 92);
  ctx.fillRect(36, 86, 42, 92); ctx.strokeRect(36, 86, 42, 92);

  const dg = ctx.createRadialGradient(-30, -35, 18, 0, 0, 168);
  dg.addColorStop(0, '#d8b46e'); dg.addColorStop(0.45, '#8a6f42'); dg.addColorStop(0.85, '#3b3326'); dg.addColorStop(1, '#1e1912');
  ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, -12, 152, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Concentric cargo seam rings
  ctx.strokeStyle = 'rgba(24,18,12,0.75)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, -12, 108, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -12, 62, 0, Math.PI * 2); ctx.stroke();
  // Forward disruptor prow bar
  ctx.fillStyle = '#5c5244'; ctx.fillRect(-16, -206, 32, 74); ctx.strokeRect(-16, -206, 32, 74);
  ctx.fillStyle = '#62d4ff'; ctx.beginPath(); ctx.arc(0, -12, 24, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHullNoise(ctx, s, 10, 0.25);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(98,212,255,0.9)'; ectx.beginPath(); ectx.arc(0, -12, 24, 0, Math.PI * 2); ectx.fill();
  ectx.fillStyle = 'rgba(255,204,90,0.85)'; ectx.fillRect(-10, -202, 20, 16);
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.2), emissive: em };
}

export function generateSaMatraTextures() {
  const s = 512; const c = makeCanvas(s); const ctx = c.getContext('2d');
  const em = makeCanvas(s); const ectx = em.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, s, s);
  ctx.save(); ctx.translate(s / 2, s / 2);

  // Outer Precursor armored monolith spokes
  for (let i = 0; i < 8; i++) {
    ctx.save(); ctx.rotate((i / 8) * Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#3a3432' : '#282424';
    ctx.strokeStyle = '#120e0e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-24, -220); ctx.lineTo(24, -220); ctx.lineTo(42, -96); ctx.lineTo(-42, -96); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e0673a'; ctx.fillRect(-8, -202, 16, 46);
    ctx.restore();
  }
  const og = ctx.createRadialGradient(0, 0, 20, 0, 0, 168);
  og.addColorStop(0, '#4f4644'); og.addColorStop(0.55, '#2b2525'); og.addColorStop(1, '#121012');
  ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, 164, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff9852'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#0f0a0a'; ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff5428'; ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  addHullNoise(ctx, s, 14, 0.25);

  ectx.save(); ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(255,102,44,0.95)'; ectx.beginPath(); ectx.arc(0, 0, 46, 0, Math.PI * 2); ectx.fill();
  for (let i = 0; i < 8; i++) {
    ectx.save(); ectx.rotate((i / 8) * Math.PI * 2);
    ectx.fillStyle = 'rgba(255,130,55,0.85)'; ectx.fillRect(-8, -202, 16, 46);
    ectx.restore();
  }
  ectx.restore();
  return { diffuse: c, normal: computeNormalMap(c, 4.8), emissive: em };
}

export function generateFighterTexture() {
  const s = 128;
  const c = makeCanvas(s);
  const ctx = c.getContext('2d');
  ctx.save(); ctx.translate(s / 2, s / 2);
  const g = ctx.createLinearGradient(0, -48, 0, 42);
  g.addColorStop(0, '#6b8572'); g.addColorStop(0.6, '#39493e'); g.addColorStop(1, '#1d2620');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -48); ctx.lineTo(14, -8); ctx.lineTo(44, 24); ctx.lineTo(24, 38);
  ctx.lineTo(8, 22); ctx.lineTo(0, 32); ctx.lineTo(-8, 22); ctx.lineTo(-24, 38);
  ctx.lineTo(-44, 24); ctx.lineTo(-14, -8); ctx.closePath();
  ctx.fill(); ctx.strokeStyle = '#111812'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#5ee8c0'; ctx.beginPath(); ctx.arc(0, -10, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return c;
}
