// Ember Coast — Canyon Rescue Run.
// Side-scrolling rescue flight: thread rings, pick up survivors, manage fuel,
// dodge flak and bring down the armored airship every third sector.
import { World, DIFFICULTIES } from './world.js';
import { SoundBank } from './audio.js';
import { seedFromQuery, clamp } from './rng.js';
import {
  W, H, drawBackdrop, drawTerrain, drawPlayerPlane, drawEnemyPlane,
  drawAirship, drawTurret, drawRing, drawSurvivor, drawPickup, drawMine, roundRect,
} from './art.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = seedFromQuery();
const sfx = new SoundBank();

let screen = 'title'; // title | playing | paused | gameover
let difficulty = 'normal';
let world = new World(seed, difficulty, sfx);
let titleTime = 0;
let muted = false;
let best = Number(localStorage.getItem('ember-coast-best') || 0);

const keys = new Set();
const pointer = { down: false, x: 0, y: 0, seen: false };

function startGame(diffKey) {
  difficulty = diffKey || difficulty;
  world = new World(seedFromQuery(), difficulty, sfx);
  screen = 'playing';
  sfx.ensure(); sfx.startEngine(); sfx.startMusic();
  sfx.click();
}

function toTitle() {
  screen = 'title';
  world = new World(seed, difficulty, sfx);
  sfx.setEngine(0, false);
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  sfx.ensure();
  if (screen === 'title') {
    if (k === '1') startGame('easy');
    else if (k === '2') startGame('normal');
    else if (k === '3') startGame('hard');
    else if (k === 'enter' || k === ' ') startGame(difficulty);
  } else if (screen === 'playing') {
    if (k === 'p' || k === 'escape') { screen = 'paused'; sfx.setEngine(0, false); }
    if (k === 'm') toggleMute();
    if (k === 'r') startGame(difficulty);
  } else if (screen === 'paused') {
    if (k === 'p' || k === 'escape' || k === 'enter') screen = 'playing';
    if (k === 'm') toggleMute();
    if (k === 'r') startGame(difficulty);
    if (k === 'q') toTitle();
  } else if (screen === 'gameover') {
    if (k === 'r' || k === 'enter' || k === ' ') startGame(difficulty);
    if (k === 'q' || k === 'escape') toTitle();
    if (k === 'm') toggleMute();
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function toggleMute() {
  muted = !muted;
  sfx.ensure(); sfx.setMuted(muted);
}

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointerdown', (e) => {
  sfx.ensure();
  const pos = canvasPos(e);
  pointer.down = true; pointer.seen = true; pointer.x = pos.x; pointer.y = pos.y;
  canvas.setPointerCapture(e.pointerId);
  if (screen === 'title') {
    const hit = difficultyAt(pos.x, pos.y);
    if (hit) startGame(hit);
    else if (pos.y > 560) startGame(difficulty);
  } else if (screen === 'gameover') {
    if (pos.y > 540 && pos.y < 630) startGame(difficulty);
  } else if (screen === 'paused') {
    screen = 'playing';
  }
});
canvas.addEventListener('pointermove', (e) => {
  const pos = canvasPos(e);
  pointer.x = pos.x; pointer.y = pos.y; pointer.seen = true;
});
canvas.addEventListener('pointerup', () => { pointer.down = false; });
canvas.addEventListener('pointercancel', () => { pointer.down = false; });

const DIFF_BUTTONS = [
  { key: 'easy', x: 340, y: 452, w: 180, h: 62 },
  { key: 'normal', x: 550, y: 452, w: 180, h: 62 },
  { key: 'hard', x: 760, y: 452, w: 180, h: 62 },
];
function difficultyAt(x, y) {
  for (const b of DIFF_BUTTONS) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.key;
  return null;
}

function readInput() {
  let pitch = 0, throttle = 0, fire = false;
  if (keys.has('arrowup') || keys.has('w')) pitch += 1;
  if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
  if (keys.has('arrowright') || keys.has('d')) throttle += 1;
  if (keys.has('arrowleft') || keys.has('a')) throttle -= 1;
  if (keys.has(' ') || keys.has('j') || keys.has('x')) fire = true;
  if (pointer.down && screen === 'playing') {
    // steer toward the pointer's height; holding also fires
    const dy = world.player.y - pointer.y;
    pitch = clamp(dy / 130, -1, 1);
    fire = true;
    if (pointer.x > W * 0.72) throttle = 1;
    else if (pointer.x < W * 0.22) throttle = -1;
  }
  return { pitch, throttle, fire };
}

// ---------- rendering ----------
function render() {
  const w = world;
  const camX = screen === 'title' ? titleTime * 130 : w.camX;
  const shakeX = w.shake ? (Math.random() - 0.5) * w.shake : 0;
  const shakeY = w.shake ? (Math.random() - 0.5) * w.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBackdrop(ctx, camX, w.sector, w.time + titleTime);
  const { floor, ceil } = w.terrainSamples(camX);
  drawTerrain(ctx, floor, camX, ceil);

  if (screen !== 'title') {
    drawEntities(camX);
    // bullets
    ctx.fillStyle = '#ffe9a8';
    for (const b of w.bullets) { ctx.beginPath(); ctx.ellipse(b.x - camX, b.y, 9, 2.6, Math.atan2(b.vy, b.vx), 0, Math.PI * 2); ctx.fill(); }
    for (const b of w.enemyBullets) {
      if (b.kind === 'flak') {
        ctx.fillStyle = '#2c2434'; ctx.beginPath(); ctx.arc(b.x - camX, b.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffcf6e'; ctx.beginPath(); ctx.arc(b.x - camX, b.y, 2.6, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#ff8a7a'; ctx.beginPath(); ctx.ellipse(b.x - camX, b.y, 8, 2.6, Math.atan2(b.vy, b.vx), 0, Math.PI * 2); ctx.fill();
      }
    }
    if (w.boss) drawAirship(ctx, w.boss.x - camX, w.boss.y, w.time, w.boss.flash > 0.4);
    const p = w.player;
    if (!p.dead) drawPlayerPlane(ctx, p.x - camX, p.y, p.pitch, w.time, p.shield > 0, p.invuln > 0);
    else drawPlayerPlane(ctx, p.x - camX, p.y, 0.7, w.time, false, false);
    // particles
    for (const pt of w.particles) {
      ctx.globalAlpha = clamp(pt.t / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - camX, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // floating texts
    ctx.font = 'bold 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const t of w.texts) {
      ctx.globalAlpha = clamp(t.t, 0, 1);
      ctx.fillStyle = 'rgba(20,10,24,0.75)';
      ctx.fillText(t.text, t.x - camX + 2, t.y + 2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x - camX, t.y);
    }
    ctx.globalAlpha = 1;
  } else {
    // title flyby
    const fy = 300 + Math.sin(titleTime * 1.3) * 42;
    drawPlayerPlane(ctx, 300 + Math.sin(titleTime * 0.6) * 60, fy, Math.cos(titleTime * 1.3) * -0.16, titleTime, false, false);
    drawRing(ctx, 760, 300 + Math.sin(titleTime * 1.1 + 2) * 30, 56, titleTime, false);
    drawSurvivor(ctx, 1010, 392 + Math.sin(titleTime * 0.9) * 16, titleTime, true);
    drawEnemyPlane(ctx, 1080, 170 + Math.sin(titleTime * 1.7) * 18, titleTime, 'ace');
  }
  ctx.restore();

  if (w.flashRed > 0) {
    ctx.fillStyle = `rgba(220,40,40,${w.flashRed * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (screen === 'title') drawTitle();
  else { drawHud(); if (screen === 'paused') drawPaused(); if (screen === 'gameover') drawGameOver(); }
}

function drawEntities(camX) {
  const w = world;
  for (const e of w.entities) {
    const sx = e.x - camX;
    if (sx < -260 || sx > W + 260) continue;
    if (e.kind === 'ring') drawRing(ctx, sx, e.y, e.r, w.time, e.taken);
    else if (e.kind === 'scout' || e.kind === 'ace') {
      drawEnemyPlane(ctx, sx, e.y, w.time, e.kind);
      if (e.flash > 0.4) { ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.beginPath(); ctx.arc(sx, e.y, 34, 0, Math.PI * 2); ctx.fill(); }
      if (e.kind === 'ace' && e.hp < 3) bar(sx - 26, e.y - 44, 52, 6, e.hp / 3, '#ffb347');
    } else if (e.kind === 'turret') {
      drawTurret(ctx, sx, e.y, e.angle, e.flash > 0.4);
      if (e.hp < 3) bar(sx - 24, e.y - 58, 48, 6, e.hp / 3, '#ff8a7a');
    } else if (e.kind === 'mine') drawMine(ctx, sx, e.y, w.time);
    else if (e.kind === 'survivor') drawSurvivor(ctx, sx, e.y, w.time, e.para);
    else if (e.kind === 'pickup') drawPickup(ctx, sx, e.y, e.pickup, w.time);
  }
}

function bar(x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(16,10,22,0.75)'; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0) { roundRect(ctx, x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2, (h - 2) / 2); ctx.fill(); }
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(22,13,32,0.82)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,130,0.45)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 16); ctx.stroke();
}

function drawHud() {
  const w = world, p = w.player;
  ctx.textBaseline = 'middle';
  // score, top center, big
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(20,10,24,0.7)'; ctx.fillText(String(w.score).padStart(6, '0'), W / 2 + 2, 42);
  ctx.fillStyle = '#fff3d6'; ctx.fillText(String(w.score).padStart(6, '0'), W / 2, 40);
  ctx.font = 'bold 17px system-ui, sans-serif'; ctx.fillStyle = '#ffcf9e';
  const comboTxt = w.combo > 1 ? `  ·  COMBO ×${w.combo}` : '';
  const deckTxt = w.deckBonus && screen === 'playing' ? '  ·  DECK ×2' : '';
  ctx.fillText(`SECTOR ${w.sector}${comboTxt}${deckTxt}`, W / 2, 76);
  // sector progress
  bar(W / 2 - 150, 92, 300, 8, w.progress, '#ffcf6e');

  // hull + planes, top-left corner
  ctx.textAlign = 'left';
  ctx.font = 'bold 19px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText('HULL', 26, 34);
  bar(26, 48, 210, 16, p.hull / p.maxHull, p.hull / p.maxHull > 0.35 ? '#5fd68a' : '#ff5d5d');
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98f';
  ctx.fillText('✈'.repeat(Math.max(0, p.planes)) + `  ×${Math.max(0, p.planes)}`, 26, 88);
  if (p.shield > 0) { ctx.fillStyle = '#9adcff'; ctx.font = 'bold 17px system-ui, sans-serif'; ctx.fillText(`SHIELD ${Math.ceil(p.shield)}s`, 26, 116); }
  if (p.twin > 0) { ctx.fillStyle = '#e3aaff'; ctx.font = 'bold 17px system-ui, sans-serif'; ctx.fillText(`TWIN GUNS ${Math.ceil(p.twin)}s`, 26, 140); }

  // fuel + rescued, top-right corner
  ctx.textAlign = 'right';
  ctx.font = 'bold 19px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText('FUEL', W - 26, 34);
  bar(W - 236, 48, 210, 16, p.fuel / 100, p.fuel > 24 ? '#ffb347' : (Math.sin(w.time * 8) > 0 ? '#ff5d5d' : '#ffb347'));
  ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillStyle = '#8affc1';
  ctx.fillText(`RESCUED ${w.rescued}`, W - 26, 88);
  ctx.font = 'bold 16px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,243,214,0.85)';
  ctx.fillText(`ALT ${w.altitude ?? 0}   ${Math.round(p.speed)} kt`, W - 26, 114);
  if (p.fuel <= 24 && screen === 'playing' && !p.dead) {
    ctx.font = 'bold 24px system-ui, sans-serif'; ctx.fillStyle = '#ff7a6b';
    ctx.textAlign = 'center';
    if (Math.sin(w.time * 7) > -0.2) ctx.fillText('⚠ LOW FUEL — grab an F can ⚠', W / 2, 132);
  }

  // boss bar
  if (w.boss && w.boss.entered) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillStyle = '#ffb3a0';
    ctx.fillText('ARMORED AIRSHIP', W / 2, H - 84);
    bar(W / 2 - 280, H - 70, 560, 18, w.boss.hp / w.boss.maxHp, '#ff6b4d');
  }

  // banner
  if (w.banner && screen === 'playing') {
    ctx.textAlign = 'center';
    ctx.globalAlpha = clamp(w.banner.t, 0, 1);
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(20,10,24,0.75)'; ctx.fillText(w.banner.text, W / 2 + 3, 203);
    ctx.fillStyle = '#ffe9c9'; ctx.fillText(w.banner.text, W / 2, 200);
    ctx.font = 'bold 23px system-ui, sans-serif'; ctx.fillStyle = '#ffcf9e';
    ctx.fillText(w.banner.sub, W / 2, 244);
    ctx.globalAlpha = 1;
  }
  // controls hint, bottom-left
  ctx.textAlign = 'left';
  ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,243,214,0.72)';
  ctx.fillText('↑↓ steer · ←→ throttle · SPACE fire · P pause · M mute · R restart', 24, H - 22);
  if (muted) { ctx.textAlign = 'right'; ctx.fillText('MUTED (M)', W - 24, H - 22); }
}

function drawTitle() {
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(20,10,24,0.8)'; ctx.fillText('EMBER COAST', W / 2 + 4, 134);
  const g = ctx.createLinearGradient(0, 84, 0, 180);
  g.addColorStop(0, '#fff3d6'); g.addColorStop(0.6, '#ffb37a'); g.addColorStop(1, '#ff7a5c');
  ctx.fillStyle = g; ctx.fillText('EMBER COAST', W / 2, 130);
  ctx.font = 'bold 30px system-ui, sans-serif'; ctx.fillStyle = '#ffe9c9';
  ctx.fillText('— Canyon Rescue Run —', W / 2, 196);
  panel(290, 232, 700, 196);
  ctx.font = '21px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  const lines = [
    'Thread the golden rings to build your combo.',
    'Scoop up waving survivors — every rescue counts.',
    'Mind your fuel, dodge flak, and skim the canyon',
    'floor for DECK ×2 points. Every 3rd sector, an',
    'armored airship blocks the coast. Bring it down!',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 268 + i * 32));
  for (const b of DIFF_BUTTONS) {
    const sel = difficulty === b.key;
    ctx.fillStyle = sel ? 'rgba(255,140,80,0.92)' : 'rgba(22,13,32,0.82)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.strokeStyle = sel ? '#ffe9c9' : 'rgba(255,190,130,0.5)'; ctx.lineWidth = 2.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.stroke();
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#2c1530' : '#fff3d6';
    ctx.fillText(DIFFICULTIES[b.key].label, b.x + b.w / 2, b.y + 24);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#5c2a30' : '#ffcf9e';
    ctx.fillText(`score ×${DIFFICULTIES[b.key].scoreMul} · key ${b.key === 'easy' ? 1 : b.key === 'normal' ? 2 : 3}`, b.x + b.w / 2, b.y + 47);
  }
  ctx.font = 'bold 24px system-ui, sans-serif'; ctx.fillStyle = '#ffe9c9';
  if (Math.sin(titleTime * 3.4) > -0.35) ctx.fillText('Pick a difficulty, or press ENTER to fly', W / 2, 562);
  ctx.font = '18px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,243,214,0.85)';
  ctx.fillText('↑↓ / W S steer · ←→ throttle · SPACE fire · mouse / touch: hold to steer + fire', W / 2, 606);
  if (best > 0) ctx.fillText(`Best score: ${best}`, W / 2, 640);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(16,9,26,0.62)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 260, 220, 520, 280);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 56px system-ui, sans-serif'; ctx.fillStyle = '#ffe9c9';
  ctx.fillText('PAUSED', W / 2, 292);
  ctx.font = '22px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText('P / ESC / tap — resume', W / 2, 356);
  ctx.fillText('R — restart run', W / 2, 394);
  ctx.fillText('M — mute · Q — title screen', W / 2, 432);
}

function drawGameOver() {
  const w = world;
  ctx.fillStyle = 'rgba(16,9,26,0.58)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 340, 108, 680, 504);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 68px system-ui, sans-serif'; ctx.fillStyle = '#ff8a7a';
  ctx.fillText('GAME OVER', W / 2, 176);
  ctx.font = 'bold 24px system-ui, sans-serif'; ctx.fillStyle = '#ffcf9e';
  ctx.fillText(w.deathCause || 'THE COAST CLAIMS ANOTHER', W / 2, 226);
  ctx.font = 'bold 30px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText('FINAL SCORE', W / 2, 282);
  ctx.font = 'bold 96px system-ui, sans-serif'; ctx.fillStyle = '#ffcf6e';
  ctx.fillText(String(w.score), W / 2, 362);
  ctx.font = '23px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  ctx.fillText(`Sector ${w.sector}   ·   Rescued ${w.rescued}   ·   Rings ${w.rings}`, W / 2, 442);
  ctx.fillText(`Kills ${w.kills}   ·   Best combo ×${w.bestCombo}   ·   ${DIFFICULTIES[difficulty].label}`, W / 2, 480);
  if (w.score >= best && w.score > 0) {
    ctx.font = 'bold 24px system-ui, sans-serif'; ctx.fillStyle = '#8affc1';
    ctx.fillText('★ NEW BEST SCORE ★', W / 2, 522);
  }
  ctx.font = 'bold 26px system-ui, sans-serif'; ctx.fillStyle = '#ffe9c9';
  ctx.fillText('R / ENTER / tap — fly again      Q — title', W / 2, 572);
}

// ---------- screenshot staging (?shot=cover|play|boss|end&seed=N) ----------
function stageShot(name) {
  difficulty = 'normal';
  world = new World(seed, difficulty, sfx);
  const w = world, p = w.player;
  if (name === 'end') {
    w.score = 18450; w.sector = 4; w.rescued = 9; w.rings = 23; w.kills = 14; w.bestCombo = 11;
    w.deathCause = 'FLAK BURST OVER SECTOR 4';
    p.planes = 0; p.hull = 0; p.fuel = 31;
    p.x = 5200;
    while (w.ceilY(p.x + 400) > 4 || w.ceilY(p.x) > 4) p.x += 200; // open sky behind panel
    screen = 'gameover';
    return;
  }
  screen = 'playing';
  p.x = 5200; p.y = 330; p.speed = 380; p.pitch = -0.12;
  w.sectorStartX = 0; w.progress = 0.55;
  w.score = name === 'boss' ? 24100 : 12650;
  w.combo = 7; w.comboT = 4; w.rescued = 5; w.rings = 16; w.kills = 8;
  p.fuel = 68; p.hull = 78; p.shield = name === 'cover' ? 9 : 0; p.twin = name === 'cover' ? 14 : 0;
  w.altitude = 238; w.deckBonus = false;
  w.spawnCursor = p.x + 4000;
  const fy = (x) => w.floorY(x);
  w.entities = [
    { kind: 'ring', x: p.x + 330, y: 300, r: 52, taken: false, passed: false },
    { kind: 'ring', x: p.x + 640, y: 220, r: 52, taken: false, passed: false },
    { kind: 'ring', x: p.x + 950, y: 330, r: 52, taken: false, passed: false },
    { kind: 'scout', x: p.x + 780, y: 170, baseY: 170, hp: 1, t: 1.2, shootCd: 9, flash: 0 },
    { kind: 'ace', x: p.x + 1080, y: 430, baseY: 430, hp: 2, t: 2.4, shootCd: 9, flash: 0 },
    { kind: 'turret', x: p.x + 520, y: fy(p.x + 520), hp: 2, cd: 9, angle: -2.4, flash: 0 },
    { kind: 'survivor', x: p.x + 860, y: 470, para: true, taken: false },
    { kind: 'pickup', pickup: 'fuel', x: p.x + 180, y: 470, taken: false },
    { kind: 'mine', x: p.x + 430, y: 520, hp: 1 },
  ];
  w.bullets = [
    { x: p.x + 150, y: 322, vx: 980, vy: 0 }, { x: p.x + 300, y: 318, vx: 980, vy: 0 },
    { x: p.x + 470, y: 312, vx: 980, vy: 0 },
  ];
  w.enemyBullets = [{ x: p.x + 700, y: 400, vx: -300, vy: -60, kind: 'flak', fuse: 2 }];
  w.texts = [{ x: p.x + 120, y: 240, text: 'RING ×7 +360', t: 1.2, color: '#fff3d6' }];
  w.banner = null;
  if (name === 'boss') {
    w.sector = 3; w.progress = 1;
    w.boss = { x: p.x + 640, y: 300, hp: 62, maxHp: 156, t: 2, volleyCd: 9, spawnCd: 9, flash: 0, entered: true };
    w.banner = null;
  }
  if (name === 'play') {
    w.sector = 2; w.texts = [];
    p.y = w.floorY(p.x) - 92; p.pitch = 0.1; w.deckBonus = true; w.altitude = 92;
    w.banner = { text: 'SECTOR 2', sub: 'Thread the rings · rescue survivors · watch your fuel', t: 2.6 };
  }
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot) { world.time += dt; render(); return; }
  if (screen === 'title') { titleTime += dt; world.time += dt; }
  else if (screen === 'playing') {
    world.update(dt, readInput());
    sfx.setEngine((world.player.speed - 215) / 255, !world.player.dead);
    if (world.state === 'gameover') {
      screen = 'gameover';
      if (world.score > best) { best = world.score; localStorage.setItem('ember-coast-best', String(best)); }
      sfx.setEngine(0, false);
    }
  } else if (screen === 'gameover') {
    world.updateFx(dt); world.time += dt;
  }
  render();
}

if (shot) stageShot(shot);
window.__game = {
  get screen() { return screen; },
  get world() { return world; },
  start: startGame, toTitle,
  setMuted(m) { muted = m; sfx.setMuted(m); },
  get muted() { return muted; },
};
requestAnimationFrame(frame);
