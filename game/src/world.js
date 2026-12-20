// World simulation: canyon terrain, spawning, flight physics, combat,
// rescues, fuel, sectors and the armored-airship boss every third sector.
import { makeRng, clamp, dist2 } from './rng.js';
import { W, H } from './art.js';

export const DIFFICULTIES = {
  easy:   { label: 'EASY',   fuelDrain: 0.72, damage: 0.6, enemyRate: 0.7, scoreMul: 1, hull: 120 },
  normal: { label: 'NORMAL', fuelDrain: 1.0,  damage: 1.0, enemyRate: 1.0, scoreMul: 1.5, hull: 100 },
  hard:   { label: 'HARD',   fuelDrain: 1.3,  damage: 1.45, enemyRate: 1.35, scoreMul: 2.25, hull: 85 },
};

const SECTOR_LEN = 9500;

export class World {
  constructor(seed, difficultyKey, sfx) {
    this.rng = makeRng(seed);
    this.diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.normal;
    this.diffKey = difficultyKey;
    this.sfx = sfx;
    this.time = 0;
    this.score = 0;
    this.bestCombo = 0;
    this.rescued = 0;
    this.kills = 0;
    this.rings = 0;
    this.sector = 1;
    this.state = 'flying'; // flying | sectorclear | gameover
    this.banner = null;
    this.shake = 0;
    this.flashRed = 0;
    this.resetPlane(true);
    this.startSector(1, true);
  }

  resetPlane(fresh) {
    this.player = {
      x: 340, y: 320, vy: 0, speed: 300, pitch: 0,
      hull: this.diff.hull, maxHull: this.diff.hull,
      planes: fresh ? 3 : this.player.planes,
      fuel: 100, invuln: fresh ? 0 : 2.5, shield: 0, twin: 0,
      fireCd: 0, dead: false, deadT: 0,
    };
    this.combo = 0; this.comboT = 0;
  }

  startSector(n, first = false) {
    this.sector = n;
    this.sectorStartX = first ? 0 : this.player.x;
    this.progress = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.spawnCursor = this.player.x + 900;
    this.entities = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.particles = [];
    this.texts = [];
    // terrain phase per sector keeps the canyon fresh but reproducible
    this.terrainSeed = this.rng() * 1000;
    this.roughness = Math.min(1, 0.45 + n * 0.09);
    if (!first) {
      this.player.fuel = clamp(this.player.fuel + 35, 0, 100);
      this.player.hull = clamp(this.player.hull + 30, 0, this.player.maxHull);
    }
    this.banner = { text: `SECTOR ${n}`, sub: n % 3 === 0 ? 'Armored airship ahead — bring it down!' : 'Thread the rings · rescue survivors · watch your fuel', t: 2.6 };
  }

  // ---- terrain ----
  floorY(x) {
    const s = this.terrainSeed;
    const base = 582
      - Math.sin(x * 0.0011 + s) * 78 * this.roughness
      - Math.sin(x * 0.0027 + s * 2.1) * 46 * this.roughness
      - Math.sin(x * 0.007 + s * 4.3) * 16;
    return clamp(base, 452, 668);
  }

  ceilY(x) {
    // overhanging cliff shelves in stretches; 0 = open sky
    const s = this.terrainSeed;
    const gate = Math.sin(x * 0.00045 + s * 1.7);
    if (gate < 0.55) return 0;
    const depth = 70 + Math.sin(x * 0.003 + s) * 34 + (gate - 0.55) * 130;
    return clamp(depth, 0, 196);
  }

  terrainSamples(camX) {
    const floor = [], ceil = [];
    for (let sx = -40; sx <= W + 40; sx += 16) {
      const wx = camX + sx;
      floor.push({ x: wx, y: this.floorY(wx) });
      ceil.push({ x: wx, y: this.ceilY(wx) });
    }
    return { floor, ceil };
  }

  get camX() { return this.player.x - 340; }

  addScore(base, x, y, label) {
    const deck = this.deckBonus ? 2 : 1;
    const pts = Math.round(base * this.diff.scoreMul * deck);
    this.score += pts;
    if (label) this.texts.push({ x, y, text: `${label} +${pts}`, t: 1.25, color: deck > 1 ? '#ffcf6e' : '#fff3d6' });
    return pts;
  }

  bumpCombo() {
    this.combo++; this.comboT = 4;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
  }

  burst(x, y, colors, n = 22, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, v = speed * (0.25 + this.rng() * 0.95);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        t: 0.5 + this.rng() * 0.8, max: 1.3,
        color: colors[(this.rng() * colors.length) | 0],
        size: 2 + this.rng() * 4.5,
      });
    }
  }

  // ---- spawning ----
  spawnAhead() {
    const horizon = this.player.x + W + 500;
    while (this.spawnCursor < horizon) {
      const x = this.spawnCursor;
      const r = this.rng();
      const fy = this.floorY(x), cy = this.ceilY(x);
      const midY = clamp((Math.max(cy, 90) + fy) / 2 + (this.rng() - 0.5) * 130, 130, fy - 90);
      const rate = this.diff.enemyRate * (1 + (this.sector - 1) * 0.12);
      if (r < 0.20) {
        // a short slalom of rings
        const n = 3 + ((this.rng() * 3) | 0);
        let ry = midY;
        for (let i = 0; i < n; i++) {
          this.entities.push({ kind: 'ring', x: x + i * 300, y: clamp(ry, 140, this.floorY(x + i * 300) - 80), r: 52, taken: false, passed: false });
          ry += (this.rng() - 0.5) * 190;
        }
        this.spawnCursor += n * 300 + 240;
      } else if (r < 0.20 + 0.16 * rate) {
        const ace = this.rng() < 0.22 + this.sector * 0.03;
        this.entities.push({ kind: ace ? 'ace' : 'scout', x, y: midY, baseY: midY, hp: ace ? 3 : 1, t: this.rng() * 6, shootCd: 1 + this.rng() * 1.6, flash: 0 });
        this.spawnCursor += 560 + this.rng() * 420;
      } else if (r < 0.42 + 0.14 * rate) {
        this.entities.push({ kind: 'turret', x, y: fy, hp: 3, cd: 0.6 + this.rng() * 1.4, angle: -2.2, flash: 0 });
        this.spawnCursor += 620 + this.rng() * 460;
      } else if (r < 0.52) {
        const para = this.rng() < 0.45;
        this.entities.push({ kind: 'survivor', x, y: para ? clamp(midY - 60, 150, 420) : fy - 26, para, taken: false });
        this.spawnCursor += 700 + this.rng() * 380;
      } else if (r < 0.62) {
        const kinds = ['fuel', 'fuel', 'repair', 'shield', 'twin', 'star'];
        this.entities.push({ kind: 'pickup', pickup: kinds[(this.rng() * kinds.length) | 0], x, y: midY, taken: false });
        this.spawnCursor += 640 + this.rng() * 380;
      } else if (r < 0.62 + 0.12 * rate) {
        this.entities.push({ kind: 'mine', x, y: clamp(midY + (this.rng() - 0.5) * 160, 130, fy - 80), hp: 1 });
        if (this.rng() < 0.5) this.entities.push({ kind: 'mine', x: x + 190, y: clamp(midY + 120, 150, fy - 70), hp: 1 });
        this.spawnCursor += 620 + this.rng() * 380;
      } else {
        this.spawnCursor += 420 + this.rng() * 320; // breathing room
      }
    }
  }

  // ---- main update ----
  update(dt, input) {
    this.time += dt;
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    this.shake = Math.max(0, this.shake - dt * 26);
    this.flashRed = Math.max(0, this.flashRed - dt * 2.2);
    this.updateFx(dt);
    if (this.state === 'gameover') return;

    const p = this.player;
    if (p.dead) {
      p.deadT -= dt;
      p.y += 260 * dt; p.x += 130 * dt;
      if (this.rng() < 0.7) this.burst(p.x - 20, p.y, ['#ff9a4d', '#5a4a52'], 2, 90);
      if (p.deadT <= 0) {
        if (p.planes <= 0) { this.state = 'gameover'; this.sfx.gameOver(); }
        else {
          const planes = p.planes, keepX = p.x;
          this.resetPlane(false);
          this.player.planes = planes;
          this.player.x = keepX;
          this.player.y = clamp((Math.max(this.ceilY(keepX), 80) + this.floorY(keepX)) / 2, 150, 460);
          this.enemyBullets = [];
        }
      }
      return;
    }

    // flight model: pitch steers altitude, throttle trades speed for fuel
    const targetSpeed = input.throttle > 0 ? 470 : input.throttle < 0 ? 215 : 320;
    p.speed += clamp(targetSpeed - p.speed, -260 * dt, 260 * dt);
    const climb = input.pitch * 395; // pitch +1 = climb
    p.vy += clamp(climb - p.vy, -1500 * dt, 1500 * dt);
    p.y -= p.vy * dt;
    p.x += p.speed * dt;
    p.pitch += clamp((-p.vy / 620) - p.pitch, -3.2 * dt, 3.2 * dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.shield = Math.max(0, p.shield - dt);
    p.twin = Math.max(0, p.twin - dt);
    p.fireCd -= dt;

    // fuel: faster flying and climbing burn more
    const burn = (0.62 + (p.speed - 215) / 255 * 0.85 + Math.max(0, p.vy) / 900) * this.diff.fuelDrain;
    p.fuel -= burn * dt;
    if (p.fuel <= 22 && p.fuel + burn * dt > 22) this.sfx.alarm();
    if (p.fuel <= 0) { p.fuel = 0; this.damage(999, 'OUT OF FUEL'); return; }

    // combo decay
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }

    // deck bonus: skimming the canyon floor doubles points
    const fy = this.floorY(p.x), cy = this.ceilY(p.x);
    this.deckBonus = fy - p.y < 118;
    this.altitude = Math.max(0, Math.round(fy - p.y));

    // terrain collision
    if (p.y > fy - 14) { this.crashInto('TERRAIN'); return; }
    if (cy > 4 && p.y < cy + 14) { this.crashInto('CLIFF SHELF'); return; }
    p.y = clamp(p.y, 46, H - 30);

    // firing
    if (input.fire && p.fireCd <= 0) {
      p.fireCd = 0.14;
      const offs = p.twin > 0 ? [-11, 11] : [0];
      for (const o of offs) {
        this.bullets.push({ x: p.x + 44, y: p.y + o + Math.sin(p.pitch) * 30, vx: 980, vy: Math.sin(p.pitch) * 980 * 0.55 });
      }
      this.sfx.shoot();
    }

    this.spawnAhead();
    this.updateEntities(dt);
    this.updateBullets(dt);
    this.updateBoss(dt);

    // sector progress / completion
    this.progress = clamp((p.x - this.sectorStartX) / SECTOR_LEN, 0, 1);
    if (this.progress >= 1 && !this.boss) {
      if (this.sector % 3 === 0 && !this.bossSpawned) this.spawnBoss();
      else if (this.sector % 3 !== 0) this.completeSector();
    }
    // cull behind
    const cut = this.camX - 320;
    this.entities = this.entities.filter((e) => e.x > cut && !e.gone);
    this.bullets = this.bullets.filter((b) => b.x < p.x + W && b.y > -40 && b.y < H + 40);
    this.enemyBullets = this.enemyBullets.filter((b) => b.x > cut && b.x < p.x + W + 300 && b.y > -60 && b.y < H + 60);
  }

  completeSector() {
    const bonus = 400 + this.sector * 100;
    this.addScore(bonus, this.player.x + 200, 240, `SECTOR ${this.sector} CLEAR`);
    this.sfx.sectorClear();
    this.startSector(this.sector + 1);
  }

  spawnBoss() {
    this.bossSpawned = true;
    const hp = 90 + this.sector * 22;
    this.boss = {
      x: this.player.x + W + 260, y: 300, hp, maxHp: hp,
      t: 0, volleyCd: 2.2, spawnCd: 5, flash: 0, entered: false,
    };
    this.banner = { text: '⚠ ARMORED AIRSHIP ⚠', sub: 'Shoot the envelope and gondola — dodge the flak volleys!', t: 3 };
    this.sfx.alarm();
  }

  updateBoss(dt) {
    const b = this.boss;
    if (!b) return;
    const p = this.player;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt * 6);
    const anchorX = p.x + 640; // screen x ≈ 980: whole envelope on screen
    if (!b.entered) {
      b.x -= 190 * dt;
      if (b.x <= anchorX) { b.x = anchorX; b.entered = true; }
    } else {
      b.x = anchorX + Math.sin(b.t * 0.5) * 46;
      b.y = 292 + Math.sin(b.t * 0.62) * 74;
    }
    if (!b.entered) return;
    b.volleyCd -= dt;
    if (b.volleyCd <= 0) {
      b.volleyCd = Math.max(1.15, 2.1 - this.sector * 0.08);
      // flak volley from the three gondola turrets, aimed with spread
      for (const tx of [-120, 0, 120]) {
        for (let i = 0; i < 2; i++) {
          const sx = b.x + tx, sy = b.y + 62;
          const dx = p.x - sx, dy = p.y - sy;
          const d = Math.hypot(dx, dy) || 1;
          const sp = 330 + this.rng() * 60;
          const spread = (this.rng() - 0.5) * 0.34;
          const cs = Math.cos(spread), sn = Math.sin(spread);
          this.enemyBullets.push({ x: sx, y: sy, vx: (dx / d * cs - dy / d * sn) * sp, vy: (dx / d * sn + dy / d * cs) * sp, kind: 'flak', fuse: 1.15 + this.rng() * 0.5 });
        }
      }
      this.sfx.flak();
    }
    b.spawnCd -= dt;
    if (b.spawnCd <= 0 && b.hp < b.maxHp * 0.75) {
      b.spawnCd = 6.5;
      this.entities.push({ kind: 'scout', x: b.x - 240, y: b.y + 90, baseY: b.y + 90, hp: 1, t: 0, shootCd: 2, flash: 0 });
      this.texts.push({ x: b.x - 200, y: b.y + 140, text: 'ESCORT LAUNCHED', t: 1.2, color: '#ffb3a0' });
    }
  }

  updateEntities(dt) {
    const p = this.player;
    for (const e of this.entities) {
      if (e.flash) e.flash = Math.max(0, e.flash - dt * 6);
      switch (e.kind) {
        case 'ring': {
          if (!e.passed && p.x >= e.x) {
            e.passed = true;
            if (Math.abs(p.y - e.y) < e.r - 6) {
              e.taken = true; this.rings++; this.bumpCombo();
              const pts = 100 + Math.min(this.combo, 15) * 20;
              this.addScore(pts, e.x, e.y - 66, `RING ×${this.combo}`);
              this.sfx.ring(this.combo);
              this.burst(e.x, e.y, ['#ffcf6e', '#fff3d6'], 16, 200);
            } else if (this.combo > 0) {
              this.texts.push({ x: e.x, y: e.y - 66, text: 'COMBO LOST', t: 1, color: '#ff9a8a' });
              this.combo = 0; this.comboT = 0;
            }
          }
          break;
        }
        case 'scout': case 'ace': {
          e.t += dt;
          e.x -= (e.kind === 'ace' ? 205 : 165) * dt;
          e.y = e.baseY + Math.sin(e.t * (e.kind === 'ace' ? 2.6 : 1.9)) * (e.kind === 'ace' ? 62 : 44);
          if (e.kind === 'ace' && e.x - p.x < 760 && e.x > p.x) {
            e.shootCd -= dt;
            if (e.shootCd <= 0) {
              e.shootCd = 1.7 + this.rng() * 0.8;
              const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
              this.enemyBullets.push({ x: e.x - 34, y: e.y, vx: dx / d * 430, vy: dy / d * 430, kind: 'shot' });
              this.sfx.enemyShoot();
            }
          }
          if (!p.dead && dist2(p.x, p.y, e.x, e.y) < 52 * 52) {
            e.gone = true; this.burst(e.x, e.y, ['#ff9a4d', '#ffd98f'], 26, 300);
            this.sfx.explode(); this.damage(26, 'MID-AIR COLLISION');
          }
          break;
        }
        case 'turret': {
          e.y = this.floorY(e.x);
          const dx = p.x - e.x, dy = p.y - (e.y - 22);
          e.angle = Math.atan2(dy, dx);
          if (Math.abs(dx) < 720 && dx < 240) {
            e.cd -= dt;
            if (e.cd <= 0) {
              e.cd = Math.max(1.15, 2.0 - this.sector * 0.07) + this.rng() * 0.5;
              const d = Math.hypot(dx, dy) || 1;
              const lead = 0.55;
              const tx = p.x + p.speed * lead * 0.55 - e.x, ty = p.y - (e.y - 22);
              const td = Math.hypot(tx, ty) || 1;
              this.enemyBullets.push({ x: e.x, y: e.y - 26, vx: tx / td * 360, vy: ty / td * 360, kind: 'flak', fuse: d / 360 });
              this.sfx.flak();
            }
          }
          break;
        }
        case 'mine': {
          if (!p.dead && dist2(p.x, p.y, e.x, e.y) < 46 * 46) {
            e.gone = true; this.burst(e.x, e.y, ['#ff6b4d', '#ffd98f', '#5a4a52'], 34, 360);
            this.sfx.explode(); this.damage(30, 'MINE STRIKE');
          }
          break;
        }
        case 'survivor': {
          if (e.para) e.y = Math.min(e.y + 26 * dt, this.floorY(e.x) - 26);
          if (!e.taken && !p.dead && dist2(p.x, p.y, e.x, e.y - 6) < 58 * 58) {
            e.taken = true; e.gone = true; this.rescued++; this.bumpCombo();
            this.addScore(250, e.x, e.y - 70, 'RESCUED!');
            p.fuel = clamp(p.fuel + 6, 0, 100);
            this.sfx.rescue();
            this.burst(e.x, e.y - 10, ['#8affc1', '#fff3d6'], 18, 190);
          }
          break;
        }
        case 'pickup': {
          if (!e.taken && !p.dead && dist2(p.x, p.y, e.x, e.y) < 54 * 54) {
            e.taken = true; e.gone = true;
            this.applyPickup(e.pickup, e.x, e.y);
          }
          break;
        }
      }
    }
  }

  applyPickup(kind, x, y) {
    const p = this.player;
    this.sfx.pickup();
    if (kind === 'fuel') { p.fuel = clamp(p.fuel + 38, 0, 100); this.texts.push({ x, y: y - 44, text: 'FUEL +38', t: 1.2, color: '#ffb37a' }); }
    else if (kind === 'repair') { p.hull = clamp(p.hull + 42, 0, p.maxHull); this.texts.push({ x, y: y - 44, text: 'HULL +42', t: 1.2, color: '#8affc1' }); }
    else if (kind === 'shield') { p.shield = 12; this.texts.push({ x, y: y - 44, text: 'SHIELD!', t: 1.2, color: '#9adcff' }); }
    else if (kind === 'twin') { p.twin = 22; this.texts.push({ x, y: y - 44, text: 'TWIN GUNS!', t: 1.2, color: '#e3aaff' }); }
    else { this.addScore(500, x, y - 44, 'STAR'); }
    this.burst(x, y, ['#fff3d6', '#ffcf6e'], 14, 170);
  }

  updateBullets(dt) {
    const p = this.player;
    for (const b of this.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > this.floorY(b.x)) { b.gone = true; this.burst(b.x, b.y, ['#ffb37a'], 4, 110); continue; }
      // boss hit (ellipse)
      if (this.boss && !b.gone) {
        const bo = this.boss;
        const nx = (b.x - bo.x) / 214, ny = (b.y - bo.y) / 82;
        const gondola = Math.abs(b.x - bo.x) < 96 && b.y > bo.y + 58 && b.y < bo.y + 108;
        if (nx * nx + ny * ny < 1 || gondola) {
          b.gone = true; bo.hp -= gondola ? 2 : 1; bo.flash = 1;
          this.burst(b.x, b.y, ['#ffd98f', '#ff9a4d'], 6, 180);
          if (bo.hp <= 0) this.killBoss();
          continue;
        }
      }
      for (const e of this.entities) {
        if (e.gone || b.gone) continue;
        const rad = e.kind === 'turret' ? 30 : e.kind === 'mine' ? 26 : (e.kind === 'scout' || e.kind === 'ace') ? 34 : 0;
        if (!rad) continue;
        const ey = e.kind === 'turret' ? e.y - 18 : e.y;
        if (dist2(b.x, b.y, e.x, ey) < rad * rad) {
          b.gone = true; e.hp--; e.flash = 1;
          this.burst(b.x, b.y, ['#ffd98f'], 5, 150);
          if (e.hp <= 0) this.killEntity(e);
        }
      }
    }
    this.bullets = this.bullets.filter((b) => !b.gone);

    for (const b of this.enemyBullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'flak') {
        b.fuse -= dt;
        if (b.fuse <= 0 && !b.gone) {
          b.gone = true;
          this.burst(b.x, b.y, ['#3a2c38', '#ff9a4d', '#ffd98f'], 12, 150);
          if (!p.dead && dist2(p.x, p.y, b.x, b.y) < 74 * 74) this.damage(11, 'FLAK BURST');
        }
      }
      if (!b.gone && !p.dead && dist2(p.x, p.y, b.x, b.y) < 30 * 30) {
        b.gone = true;
        this.damage(b.kind === 'flak' ? 13 : 9, b.kind === 'flak' ? 'FLAK HIT' : 'ENEMY FIRE');
      }
      if (b.y > this.floorY(b.x)) b.gone = true;
    }
    this.enemyBullets = this.enemyBullets.filter((b) => !b.gone);
  }

  killEntity(e) {
    e.gone = true; this.kills++;
    const ey = e.kind === 'turret' ? e.y - 18 : e.y;
    this.burst(e.x, ey, ['#ff9a4d', '#ffd98f', '#5a4a52'], e.kind === 'turret' ? 34 : 26, 330);
    this.sfx.explode();
    this.shake = Math.min(9, this.shake + 3);
    const base = { scout: 150, ace: 300, turret: 200, mine: 50 }[e.kind] || 100;
    this.bumpCombo();
    this.addScore(base, e.x, ey - 48, e.kind.toUpperCase());
    if ((e.kind === 'ace' || e.kind === 'turret') && this.rng() < 0.4) {
      const kinds = ['fuel', 'repair', 'shield', 'twin'];
      this.entities.push({ kind: 'pickup', pickup: kinds[(this.rng() * kinds.length) | 0], x: e.x + 60, y: clamp(ey - 30, 130, 520), taken: false });
    }
  }

  killBoss() {
    const b = this.boss;
    this.boss = null; this.kills++;
    for (let i = 0; i < 5; i++) {
      this.burst(b.x + (this.rng() - 0.5) * 320, b.y + (this.rng() - 0.5) * 120,
        ['#ff9a4d', '#ffd98f', '#ff6b4d', '#5a4a52'], 42, 420);
    }
    this.sfx.explode(true);
    this.shake = 14;
    this.addScore(2500, b.x - 160, b.y - 130, 'AIRSHIP DOWN!');
    this.player.fuel = clamp(this.player.fuel + 45, 0, 100);
    this.completeSector();
  }

  damage(amount, cause) {
    const p = this.player;
    if (p.dead || p.invuln > 0) return;
    if (p.shield > 0 && amount < 999) {
      p.shield = 0; p.invuln = 1.2;
      this.texts.push({ x: p.x, y: p.y - 58, text: 'SHIELD ABSORBED IT', t: 1.2, color: '#9adcff' });
      this.sfx.hit();
      return;
    }
    p.hull -= amount * this.diff.damage;
    p.invuln = 0.9;
    this.flashRed = 0.85;
    this.shake = Math.min(12, this.shake + 5);
    this.combo = 0; this.comboT = 0;
    this.burst(p.x, p.y, ['#ff9a4d', '#5a4a52'], 18, 260);
    this.sfx.hit();
    if (p.hull <= 0) this.losePlane(cause);
  }

  crashInto(cause) {
    const p = this.player;
    if (p.invuln > 0) { p.y = cause === 'TERRAIN' ? this.floorY(p.x) - 60 : this.ceilY(p.x) + 60; p.vy = cause === 'TERRAIN' ? 240 : -240; return; }
    this.burst(p.x, p.y, ['#ff9a4d', '#ffd98f', '#5a4a52'], 44, 400);
    this.sfx.explode(true);
    this.shake = 14; this.flashRed = 1;
    this.losePlane(cause);
  }

  losePlane(cause) {
    const p = this.player;
    p.planes--;
    p.dead = true; p.deadT = 1.7;
    this.deathCause = cause;
    this.banner = { text: p.planes > 0 ? 'PLANE DOWN!' : 'LAST PLANE DOWN!', sub: cause, t: 1.7 };
    if (p.planes <= 0) this.sfx.explode(true);
  }

  updateFx(dt) {
    for (const pt of this.particles) {
      pt.t -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 300 * dt; pt.vx *= (1 - 1.4 * dt);
    }
    this.particles = this.particles.filter((pt) => pt.t > 0);
    for (const t of this.texts) { t.t -= dt; t.y -= 42 * dt; }
    this.texts = this.texts.filter((t) => t.t > 0);
  }
}
