// Procedural canvas art: sunset coast, layered mesas, and every craft drawn
// from paths — no image assets anywhere.
export const W = 1280, H = 720;

export function skyGradient(ctx, sector) {
  const hues = [
    ['#2a1a4a', '#7a2d5e', '#e2603f', '#f7b267'],
    ['#14224a', '#3d4a8a', '#c65d7b', '#f2a65a'],
    ['#0d2b3a', '#175263', '#3f8f7a', '#e8c872'],
    ['#33153d', '#6e2455', '#d94f4f', '#ffb35c'],
  ];
  const c = hues[(sector - 1) % hues.length];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c[0]); g.addColorStop(0.45, c[1]);
  g.addColorStop(0.78, c[2]); g.addColorStop(1, c[3]);
  return g;
}

export function drawBackdrop(ctx, camX, sector, time) {
  ctx.fillStyle = skyGradient(ctx, sector);
  ctx.fillRect(0, 0, W, H);
  // low sun with halo
  const sunX = W * 0.78, sunY = 468;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,214,140,0.85)');
  halo.addColorStop(0.35, 'rgba(255,160,90,0.35)');
  halo.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#ffd98f';
  ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,200,0.9)';
  ctx.beginPath(); ctx.arc(sunX, sunY, 40, 0, Math.PI * 2); ctx.fill();
  // stars up top
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3 - camX * 0.02) % W + W) % W;
    const sy = (i * 61.7) % 210;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.4 + i));
    ctx.globalAlpha = tw * (1 - sy / 240);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // far mesa silhouettes, two parallax layers
  mesaLayer(ctx, camX * 0.12, 520, 120, 'rgba(74,36,84,0.55)', 7);
  mesaLayer(ctx, camX * 0.3, 580, 150, 'rgba(56,28,66,0.8)', 11);
  // drifting cloud bands
  ctx.fillStyle = 'rgba(255,180,150,0.20)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 337 - camX * 0.18 + time * 4) % (W + 420) + W + 420) % (W + 420) - 210;
    const cy = 90 + (i % 3) * 84;
    cloud(ctx, cx, cy, 150 + (i % 3) * 46);
  }
  // sea glint at the very bottom behind terrain
  ctx.fillStyle = 'rgba(38,80,110,0.55)';
  ctx.fillRect(0, H - 26, W, 26);
  ctx.fillStyle = 'rgba(255,205,140,0.5)';
  for (let i = 0; i < 26; i++) {
    const gx = ((i * 97 - camX * 0.55) % W + W) % W;
    ctx.fillRect(gx, H - 20 + (i % 4) * 5, 22 + (i % 3) * 14, 2);
  }
}

function cloud(ctx, x, y, w) {
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.5, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(x - w * 0.28, y + 5, w * 0.32, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(x + w * 0.3, y + 4, w * 0.3, 10, 0, 0, Math.PI * 2);
  ctx.fill();
}

function mesaLayer(ctx, offset, baseY, amp, color, seedStep) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, H);
  const step = 160;
  const start = Math.floor(offset / step);
  for (let i = -1; i < W / step + 2; i++) {
    const idx = start + i;
    const h = amp * (0.35 + 0.65 * frac(Math.sin(idx * seedStep * 12.9898) * 43758.5453));
    const x = i * step - (offset % step);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + step * 0.55, baseY - h);
    ctx.lineTo(x + step * 0.8, baseY - h * 0.45);
    ctx.lineTo(x + step, baseY - h * 0.45);
  }
  ctx.lineTo(W + 40, H);
  ctx.closePath(); ctx.fill();
}

const frac = (v) => v - Math.floor(v);

// Terrain: filled canyon floor from height samples, strata stripes, rim light.
export function drawTerrain(ctx, samples, camX, ceilSamples) {
  // floor
  ctx.beginPath();
  ctx.moveTo(-20, H + 20);
  for (const s of samples) ctx.lineTo(s.x - camX, s.y);
  ctx.lineTo(W + 20, H + 20);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 380, 0, H);
  g.addColorStop(0, '#8a4a34'); g.addColorStop(0.35, '#6e3626'); g.addColorStop(1, '#3d1e20');
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(255,170,110,0.16)'; ctx.lineWidth = 7;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    for (const s of samples) {
      const y = s.y + 26 + i * 38 + Math.sin((s.x + i * 90) * 0.004) * 6;
      if (s === samples[0]) ctx.moveTo(s.x - camX, y); else ctx.lineTo(s.x - camX, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#ffb37a'; ctx.lineWidth = 3;
  ctx.beginPath();
  samples.forEach((s, i) => { if (i === 0) ctx.moveTo(s.x - camX, s.y); else ctx.lineTo(s.x - camX, s.y); });
  ctx.stroke();
  // ceiling overhangs (only where ceilY > 0)
  ctx.fillStyle = '#4a2438';
  ctx.beginPath();
  let pen = false;
  for (const s of ceilSamples) {
    if (s.y > 4) { if (!pen) { ctx.moveTo(s.x - camX, -20); pen = true; } ctx.lineTo(s.x - camX, s.y); }
    else if (pen) { ctx.lineTo(s.x - camX, -20); pen = false; }
  }
  if (pen) ctx.lineTo(W + 20, -20);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,160,120,0.55)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); pen = false;
  for (const s of ceilSamples) {
    if (s.y > 4) { if (!pen) { ctx.moveTo(s.x - camX, s.y); pen = true; } else ctx.lineTo(s.x - camX, s.y); }
    else pen = false;
  }
  ctx.stroke();
}

export function drawPlayerPlane(ctx, x, y, pitch, time, shield, invuln) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(pitch);
  if (invuln && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // exhaust flame
  const fl = 16 + Math.sin(time * 42) * 6;
  const fg = ctx.createLinearGradient(-34, 0, -34 - fl - 14, 0);
  fg.addColorStop(0, 'rgba(255,230,160,0.95)'); fg.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(-32, -4); ctx.lineTo(-34 - fl - 14, 0); ctx.lineTo(-32, 4); ctx.closePath(); ctx.fill();
  // tail fin
  ctx.fillStyle = '#c73e4e';
  ctx.beginPath(); ctx.moveTo(-26, -2); ctx.lineTo(-38, -20); ctx.lineTo(-24, -20); ctx.lineTo(-14, -4); ctx.closePath(); ctx.fill();
  // fuselage
  const body = ctx.createLinearGradient(0, -12, 0, 12);
  body.addColorStop(0, '#fdf3e3'); body.addColorStop(0.55, '#f2c894'); body.addColorStop(1, '#c97b4a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(42, 0); ctx.quadraticCurveTo(34, -10, 12, -10);
  ctx.lineTo(-24, -7); ctx.quadraticCurveTo(-38, -4, -38, 0);
  ctx.quadraticCurveTo(-38, 5, -22, 8); ctx.lineTo(16, 10);
  ctx.quadraticCurveTo(36, 8, 42, 0); ctx.closePath(); ctx.fill();
  // rescue stripe + cross
  ctx.fillStyle = '#c73e4e'; ctx.fillRect(-14, -8, 9, 17);
  ctx.fillStyle = '#fff'; ctx.fillRect(-12.5, -5, 6, 2.4); ctx.fillRect(-10.7, -6.8, 2.4, 6);
  // wing
  ctx.fillStyle = '#a83246';
  ctx.beginPath(); ctx.moveTo(2, 4); ctx.lineTo(-16, 26); ctx.lineTo(-4, 27); ctx.lineTo(14, 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d94f63';
  ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(-8, -22); ctx.lineTo(2, -23); ctx.lineTo(14, -6); ctx.closePath(); ctx.fill();
  // canopy
  ctx.fillStyle = '#274b63';
  ctx.beginPath(); ctx.ellipse(16, -8, 11, 6, -0.15, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(180,230,255,0.8)';
  ctx.beginPath(); ctx.ellipse(19, -10, 5, 2.6, -0.3, 0, Math.PI * 2); ctx.fill();
  // propeller blur
  ctx.strokeStyle = 'rgba(240,240,255,0.55)'; ctx.lineWidth = 3;
  const pa = time * 55;
  ctx.beginPath();
  ctx.moveTo(44, Math.sin(pa) * 20); ctx.lineTo(44, -Math.sin(pa) * 20);
  ctx.moveTo(44, Math.cos(pa) * 20); ctx.lineTo(44, -Math.cos(pa) * 20);
  ctx.stroke();
  ctx.fillStyle = '#5a3a2a'; ctx.beginPath(); ctx.arc(43, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (shield) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = `rgba(110,220,255,${0.55 + Math.sin(time * 6) * 0.25})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 0, 56, 34, pitch, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function drawEnemyPlane(ctx, x, y, time, kind) {
  ctx.save(); ctx.translate(x, y);
  const wob = Math.sin(time * 3 + x * 0.01) * 0.06;
  ctx.rotate(wob);
  ctx.scale(-1, 1); // nose points left, toward the player
  const hull = kind === 'ace' ? '#3a3f5c' : '#54455e';
  const accent = kind === 'ace' ? '#ffb347' : '#8a7aa8';
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(34, 0); ctx.quadraticCurveTo(24, -9, 2, -9);
  ctx.lineTo(-26, -5); ctx.quadraticCurveTo(-36, -2, -36, 1);
  ctx.quadraticCurveTo(-30, 7, -10, 8); ctx.lineTo(18, 8);
  ctx.quadraticCurveTo(32, 6, 34, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.moveTo(-24, -3); ctx.lineTo(-36, -18); ctx.lineTo(-24, -18); ctx.lineTo(-14, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(-14, 22); ctx.lineTo(-3, 23); ctx.lineTo(12, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1c2438';
  ctx.beginPath(); ctx.ellipse(12, -7, 9, 5, -0.1, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = kind === 'ace' ? '#ffdf6b' : '#c9b8e8';
  ctx.beginPath(); ctx.arc(-6, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(230,230,255,0.5)'; ctx.lineWidth = 2.5;
  const pa = time * 48 + x;
  ctx.beginPath(); ctx.moveTo(36, Math.sin(pa) * 16); ctx.lineTo(36, -Math.sin(pa) * 16); ctx.stroke();
  ctx.restore();
}

export function drawAirship(ctx, x, y, time, flash) {
  ctx.save(); ctx.translate(x, y);
  const bob = Math.sin(time * 0.9) * 6;
  ctx.translate(0, bob);
  // envelope
  const g = ctx.createLinearGradient(0, -78, 0, 78);
  g.addColorStop(0, flash ? '#ffe9c9' : '#7a4a63');
  g.addColorStop(0.5, flash ? '#ffd9a8' : '#5c3550');
  g.addColorStop(1, '#38203a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, 210, 76, 0, 0, Math.PI * 2); ctx.fill();
  // ribs + stripes
  ctx.strokeStyle = 'rgba(255,190,150,0.35)'; ctx.lineWidth = 3;
  for (const rx of [-150, -90, -30, 30, 90, 150]) {
    ctx.beginPath();
    ctx.ellipse(rx, 0, 26, 74 * Math.sqrt(Math.max(0.05, 1 - (rx / 210) ** 2)), 0, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#c73e4e'; ctx.fillRect(-212, -9, 424, 18);
  ctx.fillStyle = '#f7b267';
  ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#38203a';
  ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', 0, 1);
  // tail fins
  ctx.fillStyle = '#4a2a48';
  ctx.beginPath(); ctx.moveTo(178, -18); ctx.lineTo(238, -74); ctx.lineTo(244, -12); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(178, 18); ctx.lineTo(238, 74); ctx.lineTo(244, 12); ctx.closePath(); ctx.fill();
  // gondola + turrets
  ctx.fillStyle = '#2c1c30';
  ctx.beginPath();
  ctx.moveTo(-92, 66); ctx.lineTo(92, 66); ctx.lineTo(70, 102); ctx.lineTo(-70, 102); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98f';
  for (let i = -3; i <= 3; i++) ctx.fillRect(i * 24 - 6, 76, 12, 9);
  for (const tx of [-120, 0, 120]) {
    ctx.fillStyle = '#1e1424';
    ctx.beginPath(); ctx.arc(tx, 62, 17, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(tx - 26, 56, 26, 6);
  }
  // nose cannon
  ctx.fillStyle = '#1e1424'; ctx.fillRect(-252, -4, 46, 8);
  ctx.restore();
}

export function drawTurret(ctx, x, y, angle, flash) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#3d2b33';
  ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-16, -20); ctx.lineTo(16, -20); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = flash ? '#ffe9c9' : '#5c4250';
  ctx.beginPath(); ctx.arc(0, -20, 15, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(0, -22); ctx.rotate(angle);
  ctx.fillStyle = '#241a20'; ctx.fillRect(0, -3.5, 34, 7);
  ctx.fillStyle = '#c73e4e'; ctx.fillRect(28, -4.5, 7, 9);
  ctx.restore();
  ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(0, -24, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawRing(ctx, x, y, r, time, taken) {
  if (taken) return;
  const pulse = 1 + Math.sin(time * 4 + x * 0.02) * 0.05;
  ctx.save(); ctx.translate(x, y); ctx.scale(0.42 * pulse, pulse);
  ctx.strokeStyle = 'rgba(255,190,80,0.35)'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffcf6e'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, r - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // guide chevrons
  ctx.fillStyle = 'rgba(255,220,150,0.9)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * 30, y - 9); ctx.lineTo(x + s * 42, y); ctx.lineTo(x + s * 30, y + 9);
    ctx.lineTo(x + s * 36, y); ctx.closePath(); ctx.fill();
  }
}

export function drawSurvivor(ctx, x, y, time, parachute) {
  ctx.save(); ctx.translate(x, y);
  if (parachute) {
    ctx.fillStyle = '#f2f0e6';
    ctx.beginPath(); ctx.arc(0, -26, 30, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c73e4e';
    ctx.beginPath(); ctx.arc(0, -26, 30, Math.PI * 1.25, Math.PI * 1.75); ctx.lineTo(0, -26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
    for (const sx of [-28, -10, 10, 28]) { ctx.beginPath(); ctx.moveTo(sx, -26); ctx.lineTo(0, 2); ctx.stroke(); }
  }
  const wave = Math.sin(time * 7 + x * 0.05) * 0.5;
  ctx.strokeStyle = '#2c3e50'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(-6, 26); ctx.moveTo(0, 12); ctx.lineTo(7, 26); ctx.stroke();
  ctx.strokeStyle = '#e8873a'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, 13); ctx.stroke();
  ctx.strokeStyle = '#f2c894'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 1); ctx.lineTo(-11, 8);
  ctx.moveTo(0, 1); ctx.lineTo(11, -8 + wave * 8);
  ctx.stroke();
  ctx.fillStyle = '#f2c894'; ctx.beginPath(); ctx.arc(0, -9, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#274b63'; ctx.beginPath(); ctx.arc(0, -11, 6.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawPickup(ctx, x, y, kind, time) {
  const bob = Math.sin(time * 3.2 + x * 0.03) * 5;
  ctx.save(); ctx.translate(x, y + bob);
  const colors = { fuel: '#e8873a', repair: '#3fae6a', shield: '#3f9fd8', twin: '#b45fd8', star: '#ffcf6e' };
  ctx.fillStyle = 'rgba(20,12,28,0.72)';
  ctx.strokeStyle = colors[kind] || '#fff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = colors[kind] || '#fff';
  ctx.font = 'bold 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const glyph = { fuel: 'F', repair: '+', shield: 'S', twin: 'W', star: '★' }[kind] || '?';
  ctx.fillText(glyph, 0, 1);
  ctx.restore();
}

export function drawMine(ctx, x, y, time) {
  ctx.save(); ctx.translate(x, y + Math.sin(time * 2 + x * 0.04) * 6);
  ctx.strokeStyle = '#2c2434'; ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
    ctx.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); ctx.stroke();
  }
  ctx.fillStyle = '#463a52';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
  const blink = Math.sin(time * 6 + x) > 0.3;
  ctx.fillStyle = blink ? '#ff4d4d' : '#7a2430';
  ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
