"use strict";
/* Wayfarer Vale — a hand-written open-world errand. Canvas 2D, no assets. */

// ---------- basics ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let viewW = 1280, viewH = 720, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth; viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener("resize", resize);
resize();

const WORLD_W = 3400, WORLD_H = 2600;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// deterministic seeded rng so the vale is the same every visit
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261224);
const rr = (a, b) => a + rng() * (b - a);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// ---------- world layout ----------
const LANDMARKS = [
  { id: "market",     name: "Emberwick Market",    x: 620,  y: 1920, icon: "◆" },
  { id: "windmill",   name: "Galeheart Windmill",  x: 880,  y: 720,  icon: "✦" },
  { id: "shrine",     name: "Mistfall Shrine",     x: 1760, y: 420,  icon: "☾" },
  { id: "observatory",name: "Starwatch Observatory", x: 2620, y: 520, icon: "★" },
  { id: "lighthouse", name: "Saltspire Lighthouse", x: 3060, y: 1080, icon: "▲" },
  { id: "harbor",     name: "Gullhaven Harbor",    x: 2920, y: 1960, icon: "⚓" },
];
const lm = (id) => LANDMARKS.find((l) => l.id === id);

// roads as polylines; they stitch every landmark together
const ROADS = [
  // market -> bridge -> harbor (the great east road)
  [[620, 1920], [1050, 1800], [1380, 1560], [1520, 1400], [1850, 1400], [2250, 1520], [2620, 1780], [2920, 1960]],
  // market -> windmill -> shrine
  [[620, 1920], [700, 1500], [800, 1080], [880, 760], [1180, 560], [1480, 470], [1760, 440]],
  // shrine -> observatory -> lighthouse
  [[1760, 440], [2180, 470], [2620, 540], [2920, 760], [3060, 1040]],
  // lighthouse -> harbor coast road
  [[3060, 1080], [3050, 1500], [2980, 1800], [2920, 1960]],
  // bridge -> shrine river road
  [[1850, 1400], [1900, 1000], [1820, 640], [1760, 450]],
  // market lane south to the meadow
  [[620, 1920], [560, 2220], [760, 2400], [1200, 2420]],
];
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}
function distToRoads(x, y) {
  let best = 1e9;
  for (const road of ROADS)
    for (let i = 0; i + 1 < road.length; i++)
      best = Math.min(best, distToSeg(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
}
const riverX = (y) => 1660 + 170 * Math.sin(y / 430) + 60 * Math.sin(y / 173);
const LAKE = { x: 2280, y: 2180, rx: 430, ry: 250 };
function inWater(x, y) {
  if (Math.abs(x - riverX(y)) < 78) {
    // the stone bridge deck is dry land
    if (y > 1330 && y < 1470 && x > 1420 && x < 1960) return false;
    return true;
  }
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  return dx * dx + dy * dy < 1;
}

// ---------- generated scenery (seeded) ----------
const colliders = [];   // {x,y,r}
const trees = [], rocks = [], flowers = [], tufts = [], houses = [], lamps = [], fences = [];
const ROOFS = ["#b4503c", "#8a5a3b", "#5d7d8c", "#a03d4e", "#6b7f4a", "#c07a3e"];
const WALLS = ["#f0e2c4", "#e8d3ae", "#f4ead2", "#e2cfae"];

function addHouse(x, y, w, h) {
  houses.push({ x, y, w, h, roof: pick(ROOFS), wall: pick(WALLS), seed: rng() });
  colliders.push({ x, y: y + h * 0.1, r: Math.max(w, h) * 0.52 });
}
// Emberwick Market village
[[-150, -120], [130, -150], [-190, 60], [180, 40], [-60, -210], [90, 170], [-230, -40], [250, -60]]
  .forEach(([dx, dy]) => addHouse(620 + dx, 1920 + dy, rr(86, 118), rr(74, 96)));
// Gullhaven cottages
[[-170, -90], [-60, -180], [60, 150], [-210, 80]].forEach(([dx, dy]) =>
  addHouse(2920 + dx, 1960 + dy, rr(80, 104), rr(70, 90)));
// scattered farmsteads
[[1150, 2150], [1080, 950], [2350, 1050], [2150, 1750], [420, 1150]].forEach(([x, y]) =>
  addHouse(x, y, rr(84, 110), rr(72, 92)));

for (let i = 0; i < 520; i++) {
  const x = rr(70, WORLD_W - 70), y = rr(70, WORLD_H - 70);
  const forestBias = (x < 1250 && y < 1250) ? 0.85 : 0.35; // thick woods NW
  if (rng() > forestBias) continue;
  if (inWater(x, y) || distToRoads(x, y) < 78) continue;
  if (LANDMARKS.some((l) => dist(x, y, l.x, l.y) < 150)) continue;
  if (houses.some((h) => dist(x, y, h.x, h.y) < 110)) continue;
  const pine = x < 1250 && y < 1250 && rng() < 0.75;
  trees.push({ x, y, s: rr(0.75, 1.45), pine, hue: rng() });
  colliders.push({ x, y: y + 6, r: 13 });
}
for (let i = 0; i < 130; i++) {
  const x = rr(60, WORLD_W - 60), y = rr(60, WORLD_H - 60);
  if (inWater(x, y) || distToRoads(x, y) < 60) continue;
  rocks.push({ x, y, s: rr(0.5, 1.5), seed: rng() });
  if (rng() < 0.6) colliders.push({ x, y, r: 12 });
}
for (let i = 0; i < 900; i++) {
  const x = rr(40, WORLD_W - 40), y = rr(40, WORLD_H - 40);
  if (inWater(x, y)) continue;
  if (rng() < 0.45) flowers.push({ x, y, c: pick(["#f2c14e", "#e86a8a", "#f6f0e0", "#9a7fd4", "#e8834c"]) });
  else tufts.push({ x, y, s: rr(0.7, 1.4) });
}
// lamps along the roads
for (const road of ROADS) {
  for (let i = 0; i + 1 < road.length; i++) {
    const [ax, ay] = road[i], [bx, by] = road[i + 1];
    const len = dist(ax, ay, bx, by), steps = Math.floor(len / 340);
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1);
      const side = (s % 2 === 0) ? 46 : -46;
      const nx = -(by - ay) / len, ny = (bx - ax) / len;
      lamps.push({ x: lerp(ax, bx, t) + nx * side, y: lerp(ay, by, t) + ny * side });
    }
  }
}
// fences around the market green
for (let i = 0; i < 9; i++) fences.push({ x: 420 + i * 52, y: 2110, horiz: true });
for (let i = 0; i < 6; i++) fences.push({ x: 420, y: 2110 - i * 46, horiz: false });

const stalls = [
  { x: 520, y: 1840, c: "#c0453e" }, { x: 730, y: 1845, c: "#3e7d8c" },
  { x: 545, y: 2010, c: "#e8a13c" }, { x: 715, y: 2005, c: "#6b9a4a" },
];
stalls.forEach((s) => colliders.push({ x: s.x, y: s.y, r: 34 }));
// landmark colliders
colliders.push({ x: lm("windmill").x, y: lm("windmill").y, r: 52 });
colliders.push({ x: lm("observatory").x, y: lm("observatory").y, r: 66 });
colliders.push({ x: lm("lighthouse").x, y: lm("lighthouse").y, r: 46 });
colliders.push({ x: lm("shrine").x, y: lm("shrine").y - 30, r: 40 });

// ---------- game state ----------
const PARCEL_SPOTS = [[980, 1620], [430, 1330], [1210, 620], [2050, 1180], [1320, 2280]];
const BEACONS = [
  { id: "windmill", x: 990, y: 820, lit: false },
  { id: "shrine", x: 1760, y: 540, lit: false },
  { id: "lighthouse", x: 2960, y: 1180, lit: false },
];
const NPC_DEFS = [
  { name: "Elder Mara", x: 640, y: 1880, c: "#7a4a8c", elder: true,
    lines: ["Oh! A wayfarer, just in time.", "The vale looks after those who wander it."] },
  { name: "Pip", x: 700, y: 1960, c: "#3e7d8c", lines: ["I saw a parcel by the old road!", "Coins glint near the lake, they say."] },
  { name: "Bram", x: 2860, y: 1900, c: "#b4503c", lines: ["Harbor's quiet since the beacons died.", "Mind the gulls, friend."] },
  { name: "Sella", x: 950, y: 800, c: "#6b9a4a", lines: ["The windmill misses its light.", "Lovely day for a drive, no?"] },
  { name: "Odo", x: 1700, y: 1500, c: "#c07a3e", lines: ["Bridge toll? Nah, walk free.", "River's cold. Bridge is warmer."] },
  { name: "Wren", x: 2560, y: 620, c: "#4a6a9a", lines: ["Stars over Starwatch tonight!", "I charted a coin by the shrine."] },
];

let S;
function freshState() {
  return {
    mode: "title",            // title | play | win
    paused: false, help: false, muted: false, rain: false,
    time: 8.2,                // hour of day
    elapsed: 0,
    quest: 0,                 // 0 talk, 1 parcels, 2 deliver, 3 beacons, 4 return, 5 done
    parcelsGot: 0, beaconsLit: 0, coins: 0, distance: 0,
    player: { x: 620, y: 1990, dir: 1, walk: 0, moving: false, stamina: 1, face: -Math.PI / 2 },
    car: { x: 860, y: 2020, angle: -0.5, speed: 0 },
    driving: false,
    parcels: PARCEL_SPOTS.map(([x, y]) => ({ x, y, got: false })),
    beacons: BEACONS.map((b) => ({ ...b })),
    coinsList: [],
    npcs: NPC_DEFS.map((n) => ({ ...n, tx: n.x, ty: n.y, wait: rr(0, 3), bubble: 0, line: 0, walk: 0 })),
    toast: "", toastT: 0, banner: "", bannerT: 0,
    cam: { x: 620, y: 1920 },
    shake: 0,
    discovered: {},           // landmark id -> true, for the places-found tally
  };
}
function seedCoins() {
  const r2 = mulberry32(777);
  S.coinsList = [];
  let guard = 0;
  while (S.coinsList.length < 30 && guard++ < 4000) {
    const x = 90 + r2() * (WORLD_W - 180), y = 90 + r2() * (WORLD_H - 180);
    if (inWater(x, y)) continue;
    S.coinsList.push({ x, y, got: false, ph: r2() * 6.28 });
  }
}
S = freshState(); seedCoins();

const QUEST_TEXT = [
  "Speak with Elder Mara in Emberwick Market",
  "Gather the 5 lost parcels",
  "Drive the parcels to Gullhaven Harbor",
  "Light the 3 vale beacons",
  "Return to Elder Mara",
  "The vale glows again",
];
function focusPos() { return S.driving ? S.car : S.player; }
function objective() {
  switch (S.quest) {
    case 0: return { x: 640, y: 1880, label: "Elder Mara" };
    case 1: {
      const p = S.parcels.find((q) => !q.got);
      return p ? { x: p.x, y: p.y, label: "Lost parcel" } : null;
    }
    case 2: return { x: lm("harbor").x, y: lm("harbor").y, label: "Gullhaven Harbor" };
    case 3: {
      const b = S.beacons.find((q) => !q.lit);
      return b ? { x: b.x, y: b.y, label: "Beacon" } : null;
    }
    case 4: return { x: 640, y: 1880, label: "Elder Mara" };
    default: return null;
  }
}

// ---------- audio (generated, starts on first gesture) ----------
let AC = null, masterGain = null, noteTimer = 0, noteIdx = 0;
const MELODY = [392, 440, 494, 587, 494, 440, 392, 330, 392, 440, 494, 440, 392, 0, 330, 0];
function ensureAudio() {
  if (AC) { if (AC.state === "suspended") AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = AC.createGain(); masterGain.gain.value = 0.5;
    masterGain.connect(AC.destination);
  } catch (e) { AC = null; }
}
function blip(freq, dur, type, vol) {
  if (!AC || S.muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || "sine"; o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.16, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + (dur || 0.18));
  o.connect(g); g.connect(masterGain);
  o.start(); o.stop(AC.currentTime + (dur || 0.18));
}
const sfx = {
  coin: () => { blip(988, 0.12, "triangle", 0.14); setTimeout(() => blip(1319, 0.16, "triangle", 0.12), 60); },
  parcel: () => { blip(523, 0.15, "triangle"); setTimeout(() => blip(784, 0.2, "triangle"), 90); },
  quest: () => [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.28, "triangle", 0.15), i * 120)),
  beacon: () => [392, 587, 880].forEach((f, i) => setTimeout(() => blip(f, 0.4, "sine", 0.16), i * 140)),
  door: () => blip(196, 0.12, "square", 0.07),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.45, "triangle", 0.16), i * 170)),
};

// ---------- input ----------
const keys = {};
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys[k] = true;
  ensureAudio();
  if (S.mode === "title" && (k === "enter" || k === " ")) startGame();
  else if (S.mode === "win" && k === "r") restart();
  else if (S.mode === "play") {
    if (k === "e") interact();
    if (k === "h") toggleHelp();
    if (k === "p" || k === "escape") togglePause();
    if (k === "m") { S.muted = !S.muted; toast(S.muted ? "Sound off" : "Sound on"); }
    if (k === "v") { S.rain = !S.rain; toast(S.rain ? "Rain rolls over the vale" : "The rain passes"); }
    if (k === "r") restart();
  }
});
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
const down = (...ks) => ks.some((k) => keys[k]);

const $ = (id) => document.getElementById(id);
$("startBtn").addEventListener("click", () => { ensureAudio(); startGame(); });
$("restartBtn").addEventListener("click", () => { ensureAudio(); restart(); });
$("helpClose").addEventListener("click", toggleHelp);
$("resumeBtn").addEventListener("click", togglePause);
canvas.addEventListener("pointerdown", () => {
  ensureAudio();
  if (S.mode === "title") startGame();
});

function startGame() {
  if (S.mode !== "title") return;
  S.mode = "play";
  $("title").classList.add("hidden");
  banner("Chapter I — Emberwick Market");
  toast("Find Elder Mara by the market stalls");
  blip(659, 0.25, "triangle");
}
function restart() {
  const muted = S.muted;
  S = freshState(); seedCoins(); S.muted = muted; S.mode = "play";
  $("title").classList.add("hidden");
  $("win").classList.add("hidden");
  $("pause").classList.add("hidden");
  $("help").classList.add("hidden");
  banner("A new morning in the vale");
}
function toggleHelp() {
  S.help = !S.help;
  $("help").classList.toggle("hidden", !S.help);
}
function togglePause() {
  if (S.mode !== "play") return;
  S.paused = !S.paused;
  $("pause").classList.toggle("hidden", !S.paused);
}
function toast(msg) { S.toast = msg; S.toastT = 3.4; }
function banner(msg) { S.banner = msg; S.bannerT = 3.2; }

// ---------- interaction & quests ----------
function nearElder() { return dist(S.player.x, S.player.y, 640, 1880) < 95; }
function nearCar() { return dist(S.player.x, S.player.y, S.car.x, S.car.y) < 95; }
function nearBeacon() {
  return S.beacons.find((b) => !b.lit && dist(S.player.x, S.player.y, b.x, b.y) < 95);
}
function interact() {
  if (S.paused || S.help) return;
  if (S.driving) {
    if (Math.abs(S.car.speed) > 60) { toast("Slow down before hopping out"); return; }
    S.driving = false;
    S.player.x = S.car.x + Math.cos(S.car.angle + Math.PI / 2) * 46;
    S.player.y = S.car.y + Math.sin(S.car.angle + Math.PI / 2) * 46;
    sfx.door(); toast("On foot again");
    return;
  }
  if ((S.quest === 0 || S.quest === 4) && nearElder()) {
    if (S.quest === 0) {
      S.quest = 1; sfx.quest();
      banner("Chapter II — The Lost Parcels");
      toast("Elder Mara: “Five parcels scattered on the roads. Bring them home.”");
    } else {
      winGame();
    }
    return;
  }
  if (S.quest === 3) {
    const b = nearBeacon();
    if (b) {
      b.lit = true; S.beaconsLit++; sfx.beacon();
      if (S.beaconsLit >= 3) {
        S.quest = 4; banner("Chapter V — The Way Home");
        toast("All three beacons burn. Return to Elder Mara.");
      } else toast("Beacon lit — " + S.beaconsLit + " of 3");
      return;
    }
  }
  if (nearCar()) {
    S.driving = true; sfx.door();
    toast(S.quest === 2 ? "East, over the bridge, to Gullhaven Harbor!" : "The little roadster purrs. WASD to drive.");
    return;
  }
  // friendly chatter
  const npc = S.npcs.find((n) => !n.elder && dist(S.player.x, S.player.y, n.x, n.y) < 90);
  if (npc) { npc.bubble = 3.2; npc.line = (npc.line + 1) % npc.lines.length; blip(740, 0.1, "triangle", 0.08); }
}
function winGame() {
  S.quest = 5; S.mode = "win"; sfx.win();
  const mins = Math.floor(S.elapsed / 60), secs = Math.floor(S.elapsed % 60);
  $("winStats").innerHTML =
    "<div><b>" + mins + ":" + String(secs).padStart(2, "0") + "</b><span>journey time</span></div>" +
    "<div><b>" + S.coins + " / 30</b><span>coins found</span></div>" +
    "<div><b>" + (S.distance / 1000).toFixed(1) + " km</b><span>travelled</span></div>" +
    "<div><b>" + clockText() + "</b><span>home by</span></div>" +
    "<div style=\"grid-column: span 2\"><b>" + Object.keys(S.discovered).length + " / " + LANDMARKS.length +
    "</b><span>named places discovered</span></div>";
  $("win").classList.remove("hidden");
}
function clockText() {
  const h = Math.floor(S.time) % 24, m = Math.floor((S.time % 1) * 60);
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

// ---------- movement ----------
function blocked(x, y, r) {
  if (x < 40 + r || y < 40 + r || x > WORLD_W - 40 - r || y > WORLD_H - 40 - r) return true;
  if (inWater(x, y)) return true;
  for (const c of colliders) if (dist(x, y, c.x, c.y) < r + c.r) return true;
  return false;
}
function moveActor(a, dx, dy, r) {
  if (!blocked(a.x + dx, a.y, r)) a.x += dx;
  if (!blocked(a.x, a.y + dy, r)) a.y += dy;
}

function update(dt) {
  // day cycle always drifts (also behind title/win for living backdrops)
  S.time += dt * (S.mode === "play" ? 0.011 : 0.004);
  if (S.time >= 24) S.time -= 24;
  if (S.toastT > 0) S.toastT -= dt;
  if (S.bannerT > 0) S.bannerT -= dt;

  // NPC wander
  for (const n of S.npcs) {
    if (n.bubble > 0) n.bubble -= dt;
    if (n.elder) continue;
    n.wait -= dt;
    const d = dist(n.x, n.y, n.tx, n.ty);
    if (d < 8 || n.wait < -14) {
      const home = NPC_DEFS.find((m) => m.name === n.name);
      n.tx = home.x + rr(-190, 190); n.ty = home.y + rr(-150, 150);
      n.wait = rr(1, 4);
    } else if (n.wait <= 0) {
      const sp = 46 * dt;
      n.x += (n.tx - n.x) / d * sp; n.y += (n.ty - n.y) / d * sp;
      n.walk += dt * 7;
    }
  }
  if (S.mode !== "play" || S.paused || S.help) {
    // title camera slowly pans around the market
    if (S.mode === "title") {
      const t = performance.now() / 1000;
      S.cam.x = 760 + Math.sin(t * 0.07) * 260;
      S.cam.y = 1850 + Math.cos(t * 0.05) * 160;
    }
    return;
  }
  S.elapsed += dt;

  // gentle music
  noteTimer -= dt;
  if (noteTimer <= 0) {
    noteTimer = 0.42;
    const f = MELODY[noteIdx++ % MELODY.length];
    if (f) blip(f, 0.5, "sine", 0.045);
  }

  const p = S.player, car = S.car;
  if (S.driving) {
    const accel = 340, maxF = 560, maxR = -190;
    if (down("w", "arrowup")) car.speed += accel * dt;
    else if (down("s", "arrowdown")) car.speed -= (car.speed > 0 ? 520 : 240) * dt;
    else car.speed -= car.speed * 0.55 * dt;               // rolling friction
    if (down(" ")) car.speed -= car.speed * 2.4 * dt;      // handbrake
    car.speed = clamp(car.speed, maxR, maxF);
    const steer = (down("a", "arrowleft") ? -1 : 0) + (down("d", "arrowright") ? 1 : 0);
    if (steer && Math.abs(car.speed) > 4)
      car.angle += steer * 2.05 * dt * clamp(Math.abs(car.speed) / 260, 0.25, 1) * Math.sign(car.speed);
    const ox = car.x, oy = car.y;
    moveActor(car, Math.cos(car.angle) * car.speed * dt, Math.sin(car.angle) * car.speed * dt, 26);
    if (Math.abs(car.x - ox) + Math.abs(car.y - oy) < Math.abs(car.speed) * dt * 0.25 && Math.abs(car.speed) > 120) {
      car.speed *= 0.35; S.shake = 0.25; blip(110, 0.15, "square", 0.08);
    }
    S.distance += dist(ox, oy, car.x, car.y);
    p.x = car.x; p.y = car.y; p.face = car.angle;
    // harbor delivery
    if (S.quest === 2 && dist(car.x, car.y, lm("harbor").x, lm("harbor").y) < 210) {
      S.quest = 3; sfx.quest();
      banner("Chapter IV — Light the Beacons");
      toast("Parcels delivered! Now light the 3 vale beacons (gold markers).");
    }
  } else {
    let dx = (down("d", "arrowright") ? 1 : 0) - (down("a", "arrowleft") ? 1 : 0);
    let dy = (down("s", "arrowdown") ? 1 : 0) - (down("w", "arrowup") ? 1 : 0);
    const len = Math.hypot(dx, dy);
    p.moving = len > 0;
    if (p.moving) {
      dx /= len; dy /= len;
      const sprint = down("shift") && p.stamina > 0.02;
      const speed = sprint ? 335 : 205;
      p.stamina = clamp(p.stamina + (sprint ? -0.32 : 0.16) * dt, 0, 1);
      const ox = p.x, oy = p.y;
      moveActor(p, dx * speed * dt, dy * speed * dt, 15);
      S.distance += dist(ox, oy, p.x, p.y);
      p.walk += dt * (sprint ? 13 : 9.5);
      if (dx !== 0) p.dir = Math.sign(dx);
      p.face = Math.atan2(dy, dx);
    } else {
      p.stamina = clamp(p.stamina + 0.22 * dt, 0, 1);
    }
    // pickups on foot (and a slow drive-through for coins)
    if (S.quest === 1) {
      for (const q of S.parcels) {
        if (!q.got && dist(p.x, p.y, q.x, q.y) < 42) {
          q.got = true; S.parcelsGot++; sfx.parcel();
          if (S.parcelsGot >= 5) {
            S.quest = 2; sfx.quest();
            banner("Chapter III — The Harbor Run");
            toast("All 5 parcels! Take the roadster east to Gullhaven Harbor.");
          } else toast("Parcel gathered — " + S.parcelsGot + " of 5");
        }
      }
    }
  }
  for (const c of S.coinsList) {
    if (!c.got && dist(p.x, p.y, c.x, c.y) < (S.driving ? 52 : 36)) {
      c.got = true; S.coins++; sfx.coin();
      if (S.coins % 10 === 0) toast(S.coins + " coins! The vale provides.");
    }
  }
  if (S.shake > 0) S.shake -= dt;

  // landmark discovery: first arrival at each named place is celebrated
  for (const l of LANDMARKS) {
    if (!S.discovered[l.id] && dist(focusPos().x, focusPos().y, l.x, l.y) < 300) {
      S.discovered[l.id] = true;
      const found = Object.keys(S.discovered).length;
      toast("Discovered " + l.name + "  ·  places " + found + " / " + LANDMARKS.length);
      blip(880, 0.3, "triangle", 0.12);
      setTimeout(() => blip(1175, 0.35, "triangle", 0.1), 130);
    }
  }

  // camera follows whoever we are
  const focus = S.driving ? car : p;
  const lookX = S.driving ? Math.cos(car.angle) * 90 : 0;
  const lookY = S.driving ? Math.sin(car.angle) * 90 : 0;
  S.cam.x = lerp(S.cam.x, focus.x + lookX, 1 - Math.pow(0.0015, dt));
  S.cam.y = lerp(S.cam.y, focus.y + lookY, 1 - Math.pow(0.0015, dt));
  S.cam.x = clamp(S.cam.x, viewW / 2 - 160, WORLD_W - viewW / 2 + 160);
  S.cam.y = clamp(S.cam.y, viewH / 2 - 160, WORLD_H - viewH / 2 + 160);
}

// ---------- drawing helpers ----------
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function darkness() {
  const t = S.time;
  if (t < 5.5 || t > 20.5) return 0.52;
  if (t < 7.5) return lerp(0.52, 0, (t - 5.5) / 2);
  if (t > 17.5) return lerp(0, 0.52, (t - 17.5) / 3);
  return 0;
}
function duskGlow() { // warm tint strength near sunrise/sunset
  const t = S.time;
  return Math.max(0, 1 - Math.abs(t - 18.4) / 1.6, 1 - Math.abs(t - 6.6) / 1.4);
}

function drawWorld(now) {
  const camX = S.cam.x - viewW / 2 + (S.shake > 0 ? (Math.random() - 0.5) * 8 : 0);
  const camY = S.cam.y - viewH / 2 + (S.shake > 0 ? (Math.random() - 0.5) * 8 : 0);
  const vx0 = camX - 80, vy0 = camY - 80, vx1 = camX + viewW + 80, vy1 = camY + viewH + 80;
  ctx.save();
  ctx.translate(-camX, -camY);

  // --- terrain base
  const base = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  base.addColorStop(0, "#79a85b"); base.addColorStop(0.5, "#8ab86a"); base.addColorStop(1, "#a9c078");
  ctx.fillStyle = base; ctx.fillRect(vx0, vy0, viewW + 160, viewH + 160);
  // meadow / forest floor / hills / shore patches
  const patch = (x, y, rx, ry, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
  };
  patch(650, 650, 780, 640, "rgba(62,104,58,0.55)");          // NW forest floor
  patch(2650, 420, 760, 460, "rgba(178,164,106,0.5)");        // NE hills
  patch(1300, 2250, 850, 420, "rgba(196,214,120,0.45)");      // south meadow
  patch(3150, 1400, 330, 1150, "rgba(232,214,160,0.65)");     // east shore sand
  patch(620, 1920, 420, 330, "rgba(214,196,148,0.5)");        // market green worn
  // hill contour rings
  ctx.strokeStyle = "rgba(120,105,64,0.4)"; ctx.lineWidth = 3;
  [[2620, 400, 300], [2620, 400, 200], [2620, 400, 110], [2150, 300, 170], [2150, 300, 95]].forEach(([x, y, r]) => {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, 6.29); ctx.stroke();
  });

  // --- water: lake then river
  ctx.fillStyle = "#e6d9ae";
  ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 26, LAKE.ry + 22, 0, 0, 6.29); ctx.fill();
  const lakeGrad = ctx.createRadialGradient(LAKE.x - 120, LAKE.y - 80, 60, LAKE.x, LAKE.y, LAKE.rx);
  lakeGrad.addColorStop(0, "#7fc4d8"); lakeGrad.addColorStop(1, "#3e86a8");
  ctx.fillStyle = lakeGrad;
  ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, 6.29); ctx.fill();

  const riverPath = (width, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let y = -60; y <= WORLD_H + 60; y += 60) {
      const x = riverX(y);
      if (y === -60) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  riverPath(196, "#e6d9ae");
  riverPath(168, "#4a96b8");
  riverPath(120, "#63aec9");
  // flowing highlights
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 4;
  for (let i = 0; i < 26; i++) {
    const y = ((i * 173 + now * 55) % (WORLD_H + 200)) - 100;
    const x = riverX(y) + Math.sin(i * 7.3) * 42;
    if (x < vx0 || x > vx1 || y < vy0 || y > vy1) continue;
    ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y + 6); ctx.stroke();
  }
  // lake sparkles
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 22; i++) {
    const x = LAKE.x + Math.sin(i * 12.9) * LAKE.rx * 0.8;
    const y = LAKE.y + Math.cos(i * 7.7) * LAKE.ry * 0.75 + Math.sin(now * 1.4 + i) * 3;
    ctx.fillRect(x, y, 16, 3);
  }

  // --- roads
  for (const road of ROADS) {
    const trace = () => {
      ctx.beginPath();
      road.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
      ctx.stroke();
    };
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#b99a68"; ctx.lineWidth = 62; trace();
    ctx.strokeStyle = "#d9bf8a"; ctx.lineWidth = 52; trace();
    ctx.strokeStyle = "rgba(255,250,230,0.75)"; ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]); trace(); ctx.setLineDash([]);
  }
  // stone bridge over the river
  ctx.fillStyle = "#9a958c"; rrPath(1440, 1332, 520, 136, 14); ctx.fill();
  ctx.fillStyle = "#b5b0a4"; rrPath(1440, 1348, 520, 104, 10); ctx.fill();
  ctx.strokeStyle = "rgba(90,85,75,0.55)"; ctx.lineWidth = 3;
  for (let x = 1470; x < 1950; x += 44) { ctx.beginPath(); ctx.moveTo(x, 1350); ctx.lineTo(x, 1450); ctx.stroke(); }
  ctx.fillStyle = "#8a857a";
  ctx.fillRect(1440, 1332, 520, 12); ctx.fillRect(1440, 1456, 520, 12);
  for (let x = 1460; x < 1950; x += 62) { ctx.fillRect(x, 1324, 12, 24); ctx.fillRect(x, 1452, 12, 24); }

  // harbor dock + boats
  ctx.fillStyle = "#8a6a48";
  ctx.fillRect(3000, 2020, 300, 34); ctx.fillRect(3220, 1960, 34, 190);
  ctx.strokeStyle = "rgba(70,50,30,0.6)"; ctx.lineWidth = 2;
  for (let x = 3010; x < 3300; x += 30) { ctx.beginPath(); ctx.moveTo(x, 2020); ctx.lineTo(x, 2054); ctx.stroke(); }
  const boat = (x, y, c, ph) => {
    const bob = Math.sin(now * 1.3 + ph) * 3;
    ctx.save(); ctx.translate(x, y + bob); ctx.rotate(0.4);
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(-42, 0); ctx.quadraticCurveTo(0, 26, 46, 0); ctx.quadraticCurveTo(0, -14, -42, 0); ctx.fill();
    ctx.fillStyle = "#f6ecd7"; ctx.beginPath();
    ctx.moveTo(0, -4); ctx.lineTo(0, -52); ctx.lineTo(30, -6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#6a4a2e"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -54); ctx.stroke();
    ctx.restore();
  };
  boat(3130, 2140, "#b4503c", 0); boat(3260, 1880, "#3e7d8c", 2.1); boat(3080, 1830, "#e8a13c", 4.2);

  // ground detail
  for (const t of tufts) {
    if (t.x < vx0 || t.x > vx1 || t.y < vy0 || t.y > vy1) continue;
    ctx.strokeStyle = "rgba(70,120,55,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y); ctx.lineTo(t.x - 4 * t.s, t.y - 9 * t.s);
    ctx.moveTo(t.x + 3, t.y); ctx.lineTo(t.x + 5 * t.s, t.y - 11 * t.s);
    ctx.stroke();
  }
  for (const f of flowers) {
    if (f.x < vx0 || f.x > vx1 || f.y < vy0 || f.y > vy1) continue;
    ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(f.x, f.y, 1.2, 0, 6.29); ctx.fill();
  }
  // fences
  ctx.strokeStyle = "#8a6a48"; ctx.lineWidth = 4;
  for (const f of fences) {
    ctx.beginPath();
    if (f.horiz) { ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + 52, f.y); }
    else { ctx.moveTo(f.x, f.y); ctx.lineTo(f.x, f.y - 46); }
    ctx.stroke();
    ctx.fillStyle = "#6f5335"; ctx.fillRect(f.x - 3, f.y - 12, 6, 16);
  }
  // signposts at landmarks
  ctx.font = "600 15px Verdana, sans-serif"; ctx.textAlign = "center";
  for (const l of LANDMARKS) {
    if (l.x < vx0 - 200 || l.x > vx1 + 200 || l.y < vy0 - 200 || l.y > vy1 + 200) continue;
    ctx.fillStyle = "#6f5335"; ctx.fillRect(l.x + 66, l.y + 52, 6, 40);
    ctx.fillStyle = "#8a6a48"; rrPath(l.x + 30, l.y + 40, 78, 24, 5); ctx.fill();
    ctx.fillStyle = "#fdf6e0"; ctx.fillText(l.icon, l.x + 69, l.y + 57);
  }

  // coins & parcels (glowing pickups)
  for (const c of S.coinsList) {
    if (c.got || c.x < vx0 || c.x > vx1 || c.y < vy0 || c.y > vy1) continue;
    const bob = Math.sin(now * 2.6 + c.ph) * 4;
    ctx.fillStyle = "rgba(232,182,76,0.35)";
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, 17, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#f2c14e"; ctx.beginPath(); ctx.arc(c.x, c.y + bob, 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffe9a8"; ctx.beginPath(); ctx.arc(c.x - 3, c.y + bob - 3, 4, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#b8862e"; ctx.font = "bold 12px Verdana, sans-serif";
    ctx.fillText("★", c.x, c.y + bob + 4);
  }
  if (S.quest >= 1) for (const q of S.parcels) {
    if (q.got) continue;
    const bob = Math.sin(now * 2.2 + q.x) * 4;
    ctx.fillStyle = "rgba(255,217,122,0.4)";
    ctx.beginPath(); ctx.arc(q.x, q.y + bob, 30 + Math.sin(now * 3) * 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#c89a5e"; rrPath(q.x - 17, q.y - 13 + bob, 34, 27, 4); ctx.fill();
    ctx.strokeStyle = "#8a6238"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(q.x - 17, q.y + bob); ctx.lineTo(q.x + 17, q.y + bob);
    ctx.moveTo(q.x, q.y - 13 + bob); ctx.lineTo(q.x, q.y + 14 + bob); ctx.stroke();
    ctx.fillStyle = "#c0453e"; ctx.beginPath(); ctx.arc(q.x, q.y + bob, 5, 0, 6.29); ctx.fill();
  }
  // beacons
  for (const b of S.beacons) {
    ctx.fillStyle = "#7d7668"; rrPath(b.x - 16, b.y - 34, 32, 44, 6); ctx.fill();
    ctx.fillStyle = "#5d574c"; rrPath(b.x - 20, b.y - 44, 40, 14, 5); ctx.fill();
    if (b.lit) {
      const fl = 1 + Math.sin(now * 9 + b.x) * 0.16;
      const g = ctx.createRadialGradient(b.x, b.y - 58, 4, b.x, b.y - 58, 95);
      g.addColorStop(0, "rgba(255,214,110,0.85)"); g.addColorStop(1, "rgba(255,160,60,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y - 58, 95, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffb84c"; ctx.beginPath();
      ctx.ellipse(b.x, b.y - 56, 11 * fl, 19 * fl, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffe9a8"; ctx.beginPath();
      ctx.ellipse(b.x, b.y - 52, 5.5, 10, 0, 0, 6.29); ctx.fill();
    } else if (S.quest === 3) {
      ctx.fillStyle = "rgba(255,217,122," + (0.55 + Math.sin(now * 4) * 0.35) + ")";
      ctx.font = "bold 26px Verdana, sans-serif"; ctx.fillText("!", b.x, b.y - 66 + Math.sin(now * 3) * 4);
    }
  }

  // --- depth-sorted objects & actors
  const drawables = [];
  for (const h of houses) if (h.x > vx0 - 140 && h.x < vx1 + 140 && h.y > vy0 - 160 && h.y < vy1 + 160)
    drawables.push({ y: h.y + h.h / 2, fn: () => drawHouse(h) });
  for (const t of trees) if (t.x > vx0 - 90 && t.x < vx1 + 90 && t.y > vy0 - 120 && t.y < vy1 + 90)
    drawables.push({ y: t.y + 14, fn: () => drawTree(t, now) });
  for (const r of rocks) if (r.x > vx0 - 60 && r.x < vx1 + 60 && r.y > vy0 - 60 && r.y < vy1 + 60)
    drawables.push({ y: r.y + 8, fn: () => drawRock(r) });
  for (const s of stalls) drawables.push({ y: s.y + 26, fn: () => drawStall(s) });
  drawables.push({ y: lm("windmill").y + 60, fn: () => drawWindmill(now) });
  drawables.push({ y: lm("observatory").y + 60, fn: () => drawObservatory(now) });
  drawables.push({ y: lm("lighthouse").y + 60, fn: () => drawLighthouse(now) });
  drawables.push({ y: lm("shrine").y + 40, fn: () => drawShrine(now) });
  for (const n of S.npcs) drawables.push({ y: n.y + 16, fn: () => drawPerson(n.x, n.y, n.c, n.walk, 1, n.elder) });
  drawables.push({ y: S.car.y + 20, fn: () => drawCar(now) });
  if (!S.driving) drawables.push({ y: S.player.y + 16, fn: () => drawPlayer(now) });
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.fn());

  // landmark name labels when near (or always on title backdrop)
  for (const l of LANDMARKS) {
    const focus = S.driving ? S.car : S.player;
    const near = S.mode !== "play" || dist(focus.x, focus.y, l.x, l.y) < 560;
    if (!near || l.x < vx0 - 200 || l.x > vx1 + 200 || l.y < vy0 - 200 || l.y > vy1 + 200) continue;
    ctx.font = "bold 19px Georgia, serif";
    const w = ctx.measureText(l.name).width + 34;
    const ly = l.y - 128;
    ctx.fillStyle = "rgba(22,38,30,0.82)"; rrPath(l.x - w / 2, ly - 22, w, 34, 17); ctx.fill();
    ctx.strokeStyle = "rgba(232,182,76,0.8)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#fdf6e0"; ctx.fillText(l.icon + "  " + l.name, l.x, ly + 1);
  }

  // NPC speech bubbles
  for (const n of S.npcs) {
    const show = n.bubble > 0 || (n.elder && S.mode === "play" && (S.quest === 0 || S.quest === 4) && nearElder());
    if (!show) continue;
    const text = n.elder && S.quest === 0 ? "Wayfarer! Five parcels are lost…"
      : n.elder ? "You lit them all, dear heart." : n.lines[n.line];
    ctx.font = "15px Georgia, serif";
    const w = ctx.measureText(text).width + 26;
    ctx.fillStyle = "rgba(253,246,224,0.95)"; rrPath(n.x - w / 2, n.y - 96, w, 34, 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(n.x - 7, n.y - 63); ctx.lineTo(n.x + 7, n.y - 63); ctx.lineTo(n.x, n.y - 50); ctx.fill();
    ctx.fillStyle = "#33402c"; ctx.fillText(text, n.x, n.y - 74);
  }
  // quest giver marker
  if (S.mode === "play" && (S.quest === 0 || S.quest === 4)) {
    ctx.fillStyle = "#ffd97a"; ctx.font = "bold 34px Verdana, sans-serif";
    ctx.fillText("!", 640, 1796 + Math.sin(now * 3.4) * 6);
  }

  // drifting cloud shadows
  ctx.fillStyle = "rgba(40,70,50,0.13)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 613 + now * 22) % (WORLD_W + 700)) - 350;
    const cy = (i * 389) % WORLD_H;
    ctx.beginPath(); ctx.ellipse(cx, cy, 260, 105, 0.3, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 150, cy + 40, 180, 80, 0.3, 0, 6.29); ctx.fill();
  }
  ctx.restore();

  // --- sky tint, lamps, headlights
  const dark = darkness(), dusk = duskGlow();
  if (dusk > 0.03) { ctx.fillStyle = "rgba(240,140,70," + (dusk * 0.16) + ")"; ctx.fillRect(0, 0, viewW, viewH); }
  if (dark > 0.02) { ctx.fillStyle = "rgba(14,22,52," + dark + ")"; ctx.fillRect(0, 0, viewW, viewH); }
  if (dark > 0.06 || dusk > 0.25) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const l of lamps) {
      const sx = l.x - camX, sy = l.y - camY;
      if (sx < -120 || sx > viewW + 120 || sy < -120 || sy > viewH + 120) continue;
      const g = ctx.createRadialGradient(sx, sy - 34, 2, sx, sy - 34, 78);
      g.addColorStop(0, "rgba(255,205,110,0.55)"); g.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy - 34, 78, 0, 6.29); ctx.fill();
    }
    if (S.driving || S.mode === "play") {
      // roadster headlight cone
      const car = S.car, sx = car.x - camX, sy = car.y - camY;
      if (sx > -500 && sx < viewW + 500 && sy > -500 && sy < viewH + 500) {
        const g = ctx.createRadialGradient(sx, sy, 10, sx + Math.cos(car.angle) * 330, sy + Math.sin(car.angle) * 330, 360);
        g.addColorStop(0, "rgba(255,232,160,0.5)"); g.addColorStop(1, "rgba(255,220,140,0)");
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, 380, car.angle - 0.34, car.angle + 0.34);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  // lamp posts (drawn after tint so they read at dusk)
  ctx.strokeStyle = "#3d4a3a"; ctx.lineWidth = 4;
  for (const l of lamps) {
    const sx = l.x - camX, sy = l.y - camY;
    if (sx < -60 || sx > viewW + 60 || sy < -80 || sy > viewH + 60) continue;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 38); ctx.stroke();
    ctx.fillStyle = (dark > 0.05 || dusk > 0.2) ? "#ffd97a" : "#e9e2c8";
    ctx.beginPath(); ctx.arc(sx, sy - 42, 6, 0, 6.29); ctx.fill();
  }
  // birds crossing the vale by day, heading home at dusk
  if (darkness() < 0.3) {
    ctx.strokeStyle = "rgba(40,55,45,0.75)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (let flock = 0; flock < 2; flock++) {
      const speed = flock === 0 ? 34 : 24;
      const bx = ((now * speed + flock * 900) % (viewW + 420)) - 210;
      const by = 90 + flock * 130 + Math.sin(now * 0.5 + flock * 2) * 26;
      for (let i = 0; i < 7; i++) {
        const ox = -Math.abs(i - 3) * 26, oy = Math.abs(i - 3) * 13;
        const flap = Math.sin(now * 9 + i * 1.3) * 5;
        ctx.beginPath();
        ctx.moveTo(bx + ox - 11, by + oy - flap);
        ctx.quadraticCurveTo(bx + ox, by + oy + 4, bx + ox + 11, by + oy - flap);
        ctx.stroke();
      }
    }
  }
  // rain
  if (S.rain) {
    ctx.fillStyle = "rgba(30,50,80,0.18)"; ctx.fillRect(0, 0, viewW, viewH);
    ctx.strokeStyle = "rgba(190,220,255,0.55)"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (i * 97 + now * 420) % (viewW + 60) - 30;
      const y = (i * 61 + now * 760) % (viewH + 40) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 18);
    }
    ctx.stroke();
  }
  return { camX, camY };
}

function shadow(x, y, rx, ry) {
  ctx.fillStyle = "rgba(30,50,30,0.28)";
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
}
function drawHouse(h) {
  shadow(h.x, h.y + h.h / 2 + 6, h.w * 0.58, 15);
  ctx.fillStyle = h.wall; rrPath(h.x - h.w / 2, h.y - h.h / 2 + 16, h.w, h.h - 8, 6); ctx.fill();
  ctx.fillStyle = h.roof; ctx.beginPath();
  ctx.moveTo(h.x - h.w / 2 - 12, h.y - h.h / 2 + 22);
  ctx.lineTo(h.x, h.y - h.h / 2 - 30);
  ctx.lineTo(h.x + h.w / 2 + 12, h.y - h.h / 2 + 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.16)"; ctx.beginPath();
  ctx.moveTo(h.x, h.y - h.h / 2 - 30);
  ctx.lineTo(h.x + h.w / 2 + 12, h.y - h.h / 2 + 22);
  ctx.lineTo(h.x, h.y - h.h / 2 + 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#6f4a2e"; rrPath(h.x - 11, h.y + h.h / 2 - 38, 22, 38, 8); ctx.fill();
  const lit = darkness() > 0.08 || duskGlow() > 0.3;
  ctx.fillStyle = lit ? "#ffd97a" : "#9fc4d4";
  ctx.fillRect(h.x - h.w / 2 + 14, h.y - 6, 17, 19);
  ctx.fillRect(h.x + h.w / 2 - 31, h.y - 6, 17, 19);
  ctx.strokeStyle = "rgba(90,70,45,0.7)"; ctx.lineWidth = 2;
  ctx.strokeRect(h.x - h.w / 2 + 14, h.y - 6, 17, 19);
  ctx.strokeRect(h.x + h.w / 2 - 31, h.y - 6, 17, 19);
  // chimney + smoke
  ctx.fillStyle = "#9a8a7a"; ctx.fillRect(h.x + h.w * 0.24, h.y - h.h / 2 - 26, 15, 30);
}
function drawStall(s) {
  shadow(s.x, s.y + 26, 46, 12);
  ctx.fillStyle = "#8a6a48"; rrPath(s.x - 38, s.y - 6, 76, 34, 5); ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? "#fdf6e0" : s.c;
    ctx.beginPath();
    ctx.moveTo(s.x - 46 + i * 15.4, s.y - 8);
    ctx.lineTo(s.x - 38 + i * 15.4, s.y - 40);
    ctx.lineTo(s.x - 22.6 + i * 15.4, s.y - 40);
    ctx.lineTo(s.x - 30.6 + i * 15.4, s.y - 8);
    ctx.closePath(); ctx.fill();
  }
  const goods = ["#e86a4c", "#f2c14e", "#8ab86a", "#c0453e"];
  goods.forEach((c, i) => {
    ctx.fillStyle = c; ctx.beginPath();
    ctx.arc(s.x - 24 + i * 16, s.y + 8, 7, 0, 6.29); ctx.fill();
  });
}
function drawTree(t, now) {
  shadow(t.x + 8, t.y + 16, 26 * t.s, 9 * t.s);
  ctx.fillStyle = "#6f4a2e"; ctx.fillRect(t.x - 4 * t.s, t.y - 6, 8 * t.s, 24 * t.s);
  const sway = Math.sin(now * 0.9 + t.x * 0.05) * 2;
  if (t.pine) {
    const greens = ["#2f5d3a", "#386b44", "#417a4e"];
    greens.forEach((c, i) => {
      ctx.fillStyle = c; ctx.beginPath();
      const w = (40 - i * 10) * t.s, top = t.y - (52 + i * 30) * t.s;
      ctx.moveTo(t.x - w / 2 + sway * i * 0.4, t.y - i * 26 * t.s);
      ctx.lineTo(t.x + sway * (i + 1) * 0.4, top);
      ctx.lineTo(t.x + w / 2 + sway * i * 0.4, t.y - i * 26 * t.s);
      ctx.closePath(); ctx.fill();
    });
  } else {
    const greens = ["#4a7d3c", "#5c9448", "#71ab55", "#86bd63"];
    [[0, -34, 30], [-20, -20, 22], [20, -20, 22], [0, -52, 22]].forEach(([dx, dy, r], i) => {
      ctx.fillStyle = greens[Math.floor(t.hue * 2 + i) % 4];
      ctx.beginPath(); ctx.arc(t.x + dx * t.s + sway, t.y + dy * t.s, r * t.s, 0, 6.29); ctx.fill();
    });
    ctx.fillStyle = "rgba(255,240,180,0.35)";
    ctx.beginPath(); ctx.arc(t.x - 10 * t.s + sway, t.y - 46 * t.s, 11 * t.s, 0, 6.29); ctx.fill();
  }
}
function drawRock(r) {
  shadow(r.x, r.y + 8 * r.s, 20 * r.s, 7 * r.s);
  ctx.fillStyle = "#9a958c"; ctx.beginPath();
  ctx.moveTo(r.x - 20 * r.s, r.y + 8 * r.s);
  ctx.lineTo(r.x - 8 * r.s, r.y - 14 * r.s);
  ctx.lineTo(r.x + 10 * r.s, r.y - 18 * r.s);
  ctx.lineTo(r.x + 21 * r.s, r.y + 6 * r.s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b5b0a4"; ctx.beginPath();
  ctx.moveTo(r.x - 8 * r.s, r.y - 14 * r.s);
  ctx.lineTo(r.x + 10 * r.s, r.y - 18 * r.s);
  ctx.lineTo(r.x + 4 * r.s, r.y - 2 * r.s);
  ctx.closePath(); ctx.fill();
}
function drawWindmill(now) {
  const { x, y } = lm("windmill");
  shadow(x, y + 58, 62, 16);
  ctx.fillStyle = "#e8dcc0"; ctx.beginPath();
  ctx.moveTo(x - 42, y + 58); ctx.lineTo(x - 24, y - 84);
  ctx.lineTo(x + 24, y - 84); ctx.lineTo(x + 42, y + 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b4503c"; ctx.beginPath();
  ctx.moveTo(x - 34, y - 80); ctx.lineTo(x, y - 128); ctx.lineTo(x + 34, y - 80); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#6f4a2e"; rrPath(x - 12, y + 16, 24, 42, 10); ctx.fill();
  ctx.fillStyle = (darkness() > 0.08 || duskGlow() > 0.3) ? "#ffd97a" : "#9fc4d4";
  ctx.fillRect(x - 9, y - 52, 18, 22);
  // rotating sails
  ctx.save(); ctx.translate(x, y - 92); ctx.rotate(now * 0.45);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = "#6f5335"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.stroke();
    ctx.fillStyle = "rgba(253,246,224,0.92)";
    ctx.fillRect(3, -102, 30, 74);
    ctx.strokeStyle = "rgba(140,110,70,0.7)"; ctx.lineWidth = 2;
    ctx.strokeRect(3, -102, 30, 74);
  }
  ctx.restore();
  ctx.fillStyle = "#8a6238"; ctx.beginPath(); ctx.arc(x, y - 92, 10, 0, 6.29); ctx.fill();
}
function drawObservatory(now) {
  const { x, y } = lm("observatory");
  shadow(x, y + 56, 78, 17);
  ctx.fillStyle = "#cfd4d8"; rrPath(x - 58, y - 30, 116, 86, 8); ctx.fill();
  ctx.fillStyle = "#aeb6bc"; rrPath(x - 58, y + 28, 116, 28, 8); ctx.fill();
  // dome
  ctx.fillStyle = "#7d94a8"; ctx.beginPath(); ctx.arc(x, y - 28, 56, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#93aabe"; ctx.beginPath(); ctx.arc(x - 14, y - 34, 40, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#33424e"; ctx.fillRect(x - 7, y - 86, 14, 60);
  // telescope poking out
  ctx.save(); ctx.translate(x, y - 62); ctx.rotate(-0.7 + Math.sin(now * 0.2) * 0.08);
  ctx.fillStyle = "#c8a24c"; rrPath(0, -8, 74, 16, 7); ctx.fill();
  ctx.fillStyle = "#8a6f2e"; rrPath(60, -10, 16, 20, 5); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#4a3b2c"; rrPath(x - 13, y + 12, 26, 44, 10); ctx.fill();
  ctx.fillStyle = (darkness() > 0.08 || duskGlow() > 0.3) ? "#ffd97a" : "#9fc4d4";
  ctx.fillRect(x - 44, y - 8, 17, 20); ctx.fillRect(x + 27, y - 8, 17, 20);
}
function drawLighthouse(now) {
  const { x, y } = lm("lighthouse");
  shadow(x, y + 58, 52, 15);
  // rotating beam at dusk/night
  if (darkness() > 0.04 || duskGlow() > 0.2) {
    const a = now * 0.55;
    const g = ctx.createRadialGradient(x, y - 118, 6, x + Math.cos(a) * 420, y - 118 + Math.sin(a) * 420, 430);
    g.addColorStop(0, "rgba(255,238,170,0.5)"); g.addColorStop(1, "rgba(255,238,170,0)");
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(x, y - 118);
    ctx.arc(x, y - 118, 440, a - 0.13, a + 0.13);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? "#fdf6e0" : "#c0453e";
    const wTop = 30 - i * 2.4, wBot = 34 - i * 2.4, yTop = y + 56 - (i + 1) * 34;
    ctx.beginPath();
    ctx.moveTo(x - wBot, yTop + 34); ctx.lineTo(x - wTop, yTop);
    ctx.lineTo(x + wTop, yTop); ctx.lineTo(x + wBot, yTop + 34);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#33424e"; rrPath(x - 26, y - 128, 52, 16, 5); ctx.fill();
  ctx.fillStyle = "#ffd97a"; ctx.beginPath(); ctx.arc(x, y - 140, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#c0453e"; ctx.beginPath();
  ctx.moveTo(x - 22, y - 148); ctx.lineTo(x, y - 176); ctx.lineTo(x + 22, y - 148); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#4a3b2c"; rrPath(x - 11, y + 18, 22, 38, 9); ctx.fill();
}
function drawShrine(now) {
  const { x, y } = lm("shrine");
  shadow(x, y + 34, 86, 15);
  ctx.fillStyle = "rgba(220,228,222,0.5)";
  ctx.beginPath(); ctx.ellipse(x, y + 6, 110, 44, 0, 0, 6.29); ctx.fill();
  // torii-like gate
  ctx.fillStyle = "#a83a34";
  ctx.fillRect(x - 62, y - 96, 15, 118); ctx.fillRect(x + 47, y - 96, 15, 118);
  ctx.beginPath();
  ctx.moveTo(x - 92, y - 118); ctx.quadraticCurveTo(x, y - 100, x + 92, y - 118);
  ctx.lineTo(x + 92, y - 100); ctx.quadraticCurveTo(x, y - 84, x - 92, y - 100);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(x - 70, y - 76, 140, 12);
  ctx.fillRect(x - 6, y - 100, 12, 40);
  // stone lanterns with soft glow
  [-96, 96].forEach((dx) => {
    ctx.fillStyle = "#8a857a";
    ctx.fillRect(x + dx - 6, y - 22, 12, 44);
    rrPath(x + dx - 15, y - 44, 30, 24, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + dx - 19, y - 44); ctx.lineTo(x + dx, y - 60); ctx.lineTo(x + dx + 19, y - 44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,217,122," + (0.65 + Math.sin(now * 5 + dx) * 0.2) + ")";
    ctx.fillRect(x + dx - 8, y - 38, 16, 12);
  });
  // hanging wishes
  ctx.strokeStyle = "rgba(90,70,45,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 54, y - 62); ctx.quadraticCurveTo(x, y - 48, x + 54, y - 62); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = ["#e86a8a", "#f2c14e", "#9fc4d4", "#f6f0e0"][i % 4];
    ctx.fillRect(x - 46 + i * 15, y - 58 + Math.sin(i) * 3, 8, 14);
  }
}
function drawPerson(x, y, cloak, walkPhase, dir, elder) {
  shadow(x, y + 20, 17, 6);
  const bob = Math.abs(Math.sin(walkPhase)) * 3;
  const legSwing = Math.sin(walkPhase) * 8;
  ctx.strokeStyle = "#4a3b2c"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 6 - bob); ctx.lineTo(x - 5 + legSwing * 0.6, y + 20);
  ctx.moveTo(x + 5, y + 6 - bob); ctx.lineTo(x + 5 - legSwing * 0.6, y + 20);
  ctx.stroke();
  // cloak body
  ctx.fillStyle = cloak; ctx.beginPath();
  ctx.moveTo(x - 14, y + 12 - bob);
  ctx.quadraticCurveTo(x - 15, y - 18 - bob, x, y - 22 - bob);
  ctx.quadraticCurveTo(x + 15, y - 18 - bob, x + 14, y + 12 - bob);
  ctx.quadraticCurveTo(x, y + 18 - bob, x - 14, y + 12 - bob);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(x - 3, y - 20 - bob, 6, 32);
  // arms
  ctx.strokeStyle = cloak; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 12 - bob); ctx.lineTo(x - 17, y + 2 - bob + legSwing * 0.4);
  ctx.moveTo(x + 12, y - 12 - bob); ctx.lineTo(x + 17, y + 2 - bob - legSwing * 0.4);
  ctx.stroke();
  // head + hair/hat
  ctx.fillStyle = "#f0c8a0"; ctx.beginPath(); ctx.arc(x, y - 32 - bob, 11, 0, 6.29); ctx.fill();
  if (elder) {
    ctx.fillStyle = "#e8e4da"; ctx.beginPath(); ctx.arc(x, y - 38 - bob, 11, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 47 - bob, 6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#8a6a48"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 17, y - 16 - bob); ctx.lineTo(x + 20, y + 20); ctx.stroke();
  } else {
    ctx.fillStyle = "#5a4230"; ctx.beginPath(); ctx.arc(x, y - 36 - bob, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  }
  ctx.fillStyle = "#33402c";
  ctx.beginPath(); ctx.arc(x - 4 + dir * 2, y - 31 - bob, 1.7, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 4 + dir * 2, y - 31 - bob, 1.7, 0, 6.29); ctx.fill();
}
function drawPlayer(now) {
  const p = S.player;
  drawPerson(p.x, p.y, "#1f7d74", p.moving ? p.walk : 0, p.dir, false);
  // satchel + scarf + pointed hat
  const bob = p.moving ? Math.abs(Math.sin(p.walk)) * 3 : Math.sin(now * 2) * 1;
  ctx.fillStyle = "#c89a5e"; rrPath(p.x - p.dir * 20 - 7, p.y - 12 - bob, 15, 17, 4); ctx.fill();
  ctx.fillStyle = "#e8b64c"; ctx.fillRect(p.x - 10, p.y - 24 - bob, 20, 6);
  ctx.fillStyle = "#e86a4c";
  ctx.beginPath();
  ctx.moveTo(p.x - 10, p.y - 18 - bob);
  ctx.quadraticCurveTo(p.x - p.dir * 26, p.y - 12 - bob + Math.sin(now * 6) * 2, p.x - p.dir * 30, p.y - 4 - bob);
  ctx.lineTo(p.x - 8, p.y - 12 - bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2e6b5e"; ctx.beginPath();
  ctx.moveTo(p.x - 15, p.y - 40 - bob);
  ctx.quadraticCurveTo(p.x, p.y - 66 - bob, p.x + 9, p.y - 58 - bob);
  ctx.quadraticCurveTo(p.x + 14, p.y - 46 - bob, p.x + 15, p.y - 40 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#24544a"; ctx.beginPath();
  ctx.ellipse(p.x, p.y - 40 - bob, 17, 5, 0, 0, 6.29); ctx.fill();
}
function drawCar(now) {
  const car = S.car;
  ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
  shadow(0, 6, 52, 26);
  const rumble = S.driving && Math.abs(car.speed) > 10 ? Math.sin(now * 40) * 0.7 : 0;
  ctx.translate(0, rumble);
  // wheels
  ctx.fillStyle = "#2b2b30";
  [[-30, -26], [30, -26], [-30, 26], [30, 26]].forEach(([wx, wy]) => {
    rrPath(wx - 13, wy - 8, 26, 16, 6); ctx.fill();
    ctx.fillStyle = "#8a8f96"; ctx.beginPath(); ctx.arc(wx, wy, 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#2b2b30";
  });
  // body
  const bodyGrad = ctx.createLinearGradient(0, -28, 0, 28);
  bodyGrad.addColorStop(0, "#e0564a"); bodyGrad.addColorStop(0.5, "#c23a30"); bodyGrad.addColorStop(1, "#9c2b23");
  ctx.fillStyle = bodyGrad; rrPath(-52, -27, 104, 54, 20); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.25)"; rrPath(-46, -24, 88, 14, 8); ctx.fill();
  // cabin + windshield
  ctx.fillStyle = "#7d1f18"; rrPath(-26, -22, 46, 44, 12); ctx.fill();
  ctx.fillStyle = "#bfe0ea"; rrPath(2, -19, 17, 38, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)"; rrPath(5, -17, 6, 34, 3); ctx.fill();
  if (S.driving) { // driver silhouette
    ctx.fillStyle = "#2e6b5e"; ctx.beginPath(); ctx.arc(-10, 0, 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#f0c8a0"; ctx.beginPath(); ctx.arc(-8, 0, 6.5, 0, 6.29); ctx.fill();
  }
  // stripes, lights, grille
  ctx.fillStyle = "#fdf6e0"; ctx.fillRect(22, -7, 30, 5); ctx.fillRect(22, 2, 30, 5);
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(50, -17, 7, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(50, 17, 7, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#ff8a7a";
  ctx.beginPath(); ctx.arc(-51, -16, 5, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(-51, 16, 5, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#e8e4da"; rrPath(48, -9, 6, 18, 3); ctx.fill();
  ctx.restore();
  if (!S.driving && S.mode === "play") {
    ctx.fillStyle = "rgba(22,38,30,0.8)"; rrPath(car.x - 52, car.y - 72, 104, 26, 13); ctx.fill();
    ctx.fillStyle = "#fdf6e0"; ctx.font = "bold 14px Verdana, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("🚗 roadster", car.x, car.y - 54);
  }
}

// ---------- HUD ----------
function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(20,36,28,0.82)"; rrPath(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(246,236,215,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawHUD(now, camX, camY) {
  if (S.mode !== "play") return;
  ctx.textAlign = "left";
  // quest tracker
  panel(18, 18, 348, 104);
  ctx.fillStyle = "#e8b64c"; ctx.font = "bold 11px Verdana, sans-serif";
  ctx.fillText("✦  Q U E S T   " + Math.min(S.quest + 1, 5) + " / 5", 36, 42);
  ctx.fillStyle = "#fdf6e0"; ctx.font = "bold 17px Georgia, serif";
  wrapText(QUEST_TEXT[S.quest], 36, 66, 316, 21);
  let sub = "";
  if (S.quest === 1) sub = "Parcels: " + S.parcelsGot + " / 5";
  else if (S.quest === 3) sub = "Beacons lit: " + S.beaconsLit + " / 3";
  else if (S.quest === 2) sub = S.driving ? "Follow the gold marker east" : "The roadster waits east of the market";
  const obj = objective();
  const focus = S.driving ? S.car : S.player;
  if (obj) sub += (sub ? "   ·   " : "") + Math.round(dist(focus.x, focus.y, obj.x, obj.y) / 10) + " m";
  ctx.fillStyle = "#cfe0cf"; ctx.font = "13px Verdana, sans-serif";
  ctx.fillText(sub, 36, 108);
  // progress pips
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < S.quest ? "#e8b64c" : "rgba(246,236,215,0.3)";
    ctx.beginPath(); ctx.arc(322 + i * 0, 0, 0, 0, 6.29); ctx.fill();
  }

  // status: stamina / coins / clock / speed
  panel(18, viewH - 92, 300, 74);
  ctx.fillStyle = "#cfe0cf"; ctx.font = "bold 11px Verdana, sans-serif";
  ctx.fillText(S.driving ? "ROADSTER" : "STAMINA", 36, viewH - 66);
  ctx.fillStyle = "rgba(246,236,215,0.22)"; rrPath(36, viewH - 58, 170, 12, 6); ctx.fill();
  ctx.fillStyle = S.driving ? "#e0564a" : "#7fc46a";
  const frac = S.driving ? clamp(Math.abs(S.car.speed) / 560, 0, 1) : S.player.stamina;
  if (frac > 0.01) { rrPath(36, viewH - 58, 170 * frac, 12, 6); ctx.fill(); }
  ctx.fillStyle = "#fdf6e0"; ctx.font = "bold 16px Verdana, sans-serif";
  ctx.fillText(S.driving ? Math.round(Math.abs(S.car.speed) * 0.22) + " km/h" : "on foot", 218, viewH - 47);
  ctx.fillStyle = "#ffd97a"; ctx.font = "bold 17px Verdana, sans-serif";
  ctx.fillText("★ " + S.coins + " / 30", 36, viewH - 28);
  ctx.fillStyle = "#cfe0cf"; ctx.font = "14px Verdana, sans-serif";
  const phase = S.time < 6 ? "night" : S.time < 8 ? "dawn" : S.time < 17 ? "day" : S.time < 19.5 ? "dusk" : "night";
  ctx.fillText("◷ " + clockText() + "  " + phase + (S.rain ? "  ·  rain" : "") + (S.muted ? "  ·  muted" : ""), 150, viewH - 28);

  drawMinimap(now);
  drawEdgeIndicator(now, camX, camY);

  // interaction prompt
  let prompt = "";
  if (S.driving) prompt = "E — hop out   ·   Space — handbrake";
  else if ((S.quest === 0 || S.quest === 4) && nearElder()) prompt = "E — talk to Elder Mara";
  else if (S.quest === 3 && nearBeacon()) prompt = "E — light the beacon 🔥";
  else if (nearCar()) prompt = "E — drive the roadster";
  if (prompt) {
    ctx.font = "bold 16px Verdana, sans-serif";
    const w = ctx.measureText(prompt).width + 44;
    ctx.fillStyle = "rgba(20,36,28,0.88)"; rrPath(viewW / 2 - w / 2, viewH - 84, w, 42, 21); ctx.fill();
    ctx.strokeStyle = "#e8b64c"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#fdf6e0"; ctx.textAlign = "center";
    ctx.fillText(prompt, viewW / 2, viewH - 57);
    ctx.textAlign = "left";
  }
  // toast + banner
  if (S.toastT > 0 && S.toast) {
    ctx.globalAlpha = clamp(S.toastT, 0, 1);
    ctx.font = "16px Georgia, serif";
    const w = Math.min(ctx.measureText(S.toast).width + 44, viewW - 80);
    ctx.fillStyle = "rgba(253,246,224,0.94)"; rrPath(viewW / 2 - w / 2, 26, w, 42, 12); ctx.fill();
    ctx.fillStyle = "#33402c"; ctx.textAlign = "center";
    ctx.fillText(S.toast, viewW / 2, 53, w - 30);
    ctx.textAlign = "left"; ctx.globalAlpha = 1;
  }
  if (S.bannerT > 0 && S.banner) {
    ctx.globalAlpha = clamp(S.bannerT / 1.2, 0, 1);
    ctx.fillStyle = "#fdf6e0"; ctx.font = "bold 34px Georgia, serif"; ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 10;
    ctx.fillText(S.banner, viewW / 2, 138);
    ctx.shadowBlur = 0; ctx.textAlign = "left"; ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "rgba(253,246,224,0.85)"; ctx.font = "12px Verdana, sans-serif"; ctx.textAlign = "right";
  ctx.fillText("H help · P pause · M mute", viewW - 20, viewH - 16);
  ctx.textAlign = "left";
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(" "); let line = "", yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ""; yy += lh; }
    line += w + " ";
  }
  ctx.fillText(line.trim(), x, yy);
}
function drawMinimap(now) {
  const mw = 252, mh = 196, mx = viewW - mw - 18, my = 18;
  panel(mx - 8, my - 8, mw + 16, mh + 40);
  ctx.fillStyle = "#e8b64c"; ctx.font = "bold 11px Verdana, sans-serif"; ctx.textAlign = "left";
  ctx.fillText("✦  W A Y F A R E R   V A L E", mx + 2, my + mh + 24);
  ctx.fillStyle = "#cfe0cf"; ctx.textAlign = "right";
  ctx.fillText("places " + Object.keys(S.discovered).length + "/" + LANDMARKS.length, mx + mw - 2, my + mh + 24);
  ctx.textAlign = "left";
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  ctx.save();
  rrPath(mx, my, mw, mh, 10); ctx.clip();
  ctx.fillStyle = "#7fae62"; ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = "rgba(62,104,58,0.7)";
  ctx.beginPath(); ctx.ellipse(mx + 650 * sx, my + 650 * sy, 780 * sx, 640 * sy, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = "rgba(232,214,160,0.9)";
  ctx.beginPath(); ctx.ellipse(mx + 3150 * sx, my + 1400 * sy, 330 * sx, 1150 * sy, 0, 0, 6.29); ctx.fill();
  // river + lake
  ctx.strokeStyle = "#4a96b8"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = 0; y <= WORLD_H; y += 90) {
    const px = mx + riverX(y) * sx, py = my + y * sy;
    if (y === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = "#4a96b8";
  ctx.beginPath(); ctx.ellipse(mx + LAKE.x * sx, my + LAKE.y * sy, LAKE.rx * sx, LAKE.ry * sy, 0, 0, 6.29); ctx.fill();
  // roads
  ctx.strokeStyle = "#e6d3a0"; ctx.lineWidth = 3.4; ctx.lineJoin = "round";
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => i === 0 ? ctx.moveTo(mx + x * sx, my + y * sy) : ctx.lineTo(mx + x * sx, my + y * sy));
    ctx.stroke();
  }
  // parcels / beacons
  if (S.quest === 1) for (const q of S.parcels) if (!q.got) {
    ctx.fillStyle = "#fff2c8"; ctx.beginPath();
    ctx.arc(mx + q.x * sx, my + q.y * sy, 3.4, 0, 6.29); ctx.fill();
  }
  if (S.quest === 3) for (const b of S.beacons) {
    ctx.fillStyle = b.lit ? "#ffb84c" : "#ffffff";
    ctx.beginPath(); ctx.arc(mx + b.x * sx, my + b.y * sy, 4, 0, 6.29); ctx.fill();
  }
  // landmarks
  ctx.font = "bold 9.5px Verdana, sans-serif"; ctx.textAlign = "center";
  for (const l of LANDMARKS) {
    ctx.fillStyle = "#33402c";
    ctx.beginPath(); ctx.arc(mx + l.x * sx, my + l.y * sy, 4.6, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#fdf6e0";
    ctx.beginPath(); ctx.arc(mx + l.x * sx, my + l.y * sy, 2.6, 0, 6.29); ctx.fill();
    const short = l.name.split(" ")[0];
    ctx.fillStyle = "rgba(28,44,32,0.9)";
    ctx.fillText(short, mx + l.x * sx + 1, my + l.y * sy - 7);
    ctx.fillStyle = "#fdf6e0";
    ctx.fillText(short, mx + l.x * sx, my + l.y * sy - 8);
  }
  // car + player
  ctx.fillStyle = "#c23a30"; rrPath(mx + S.car.x * sx - 5, my + S.car.y * sy - 3.4, 10, 6.8, 3); ctx.fill();
  const focus = S.driving ? S.car : S.player;
  ctx.fillStyle = "#ffffff"; ctx.beginPath();
  ctx.arc(mx + focus.x * sx, my + focus.y * sy, 6, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#1f7d74"; ctx.beginPath();
  ctx.arc(mx + focus.x * sx, my + focus.y * sy, 4, 0, 6.29); ctx.fill();
  // objective pulse + route line
  const obj = objective();
  if (obj) {
    ctx.strokeStyle = "rgba(255,217,122,0.85)"; ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(mx + focus.x * sx, my + focus.y * sy);
    ctx.lineTo(mx + obj.x * sx, my + obj.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
    const pr = 8 + Math.sin(now * 4) * 3;
    ctx.strokeStyle = "#ffd97a"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(mx + obj.x * sx, my + obj.y * sy, pr, 0, 6.29); ctx.stroke();
    ctx.fillStyle = "#ffd97a"; ctx.beginPath();
    ctx.arc(mx + obj.x * sx, my + obj.y * sy, 3.6, 0, 6.29); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(246,236,215,0.5)"; ctx.lineWidth = 1.5;
  rrPath(mx, my, mw, mh, 10); ctx.stroke();
}
function drawEdgeIndicator(now, camX, camY) {
  const obj = objective();
  if (!obj) return;
  const sx = obj.x - camX, sy = obj.y - camY;
  if (sx > 60 && sx < viewW - 60 && sy > 60 && sy < viewH - 60) {
    // on-screen bobbing marker
    ctx.fillStyle = "#ffd97a";
    const y = sy - 54 + Math.sin(now * 3.4) * 6;
    ctx.beginPath();
    ctx.moveTo(sx - 13, y); ctx.lineTo(sx + 13, y); ctx.lineTo(sx, y + 20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(90,60,10,0.8)"; ctx.lineWidth = 2; ctx.stroke();
    return;
  }
  const cx = viewW / 2, cy = viewH / 2;
  const ang = Math.atan2(sy - cy, sx - cx);
  let ex = clamp(sx, 86, viewW - 86);
  const ey = clamp(sy, 120, viewH - 110);
  if (ey < 270 && ex > viewW - 350) ex = viewW - 350;   // keep clear of the minimap
  if (ey < 160 && ex < 400) ex = 400;                    // keep clear of the quest log
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-12, -14); ctx.lineTo(-6, 0); ctx.lineTo(-12, 14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(90,60,10,0.8)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  const focus = S.driving ? S.car : S.player;
  ctx.fillStyle = "#fdf6e0"; ctx.font = "bold 13px Verdana, sans-serif"; ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 5;
  ctx.fillText(obj.label + " · " + Math.round(dist(focus.x, focus.y, obj.x, obj.y) / 10) + " m", ex, ey + 34);
  ctx.shadowBlur = 0; ctx.textAlign = "left";
}

// ---------- screenshot staging (?shot=title|foot|drive|win) ----------
function stageShot(name) {
  if (name === "title") {
    S.mode = "title"; S.time = 17.9;
    S.cam.x = 560; S.cam.y = 1880;
    S.player.x = 745; S.player.y = 1925;
    S.discovered = { market: true };
    return;
  }
  $("title").classList.add("hidden");
  S.mode = "play";
  if (name === "foot") {
    S.time = 10.4; S.quest = 1; S.parcelsGot = 2; S.coins = 7;
    S.parcels[0].got = true; S.parcels[1].got = true;
    S.player.x = 962; S.player.y = 1750; S.player.dir = 1; S.player.moving = true; S.player.walk = 1.2;
    S.car.x = 905; S.car.y = 1985; S.car.angle = -0.45;
    S.cam.x = 830; S.cam.y = 1870;
    S.discovered = { market: true, windmill: true };
    toast("Parcel gathered — 2 of 5");
  } else if (name === "drive") {
    S.time = 18.55; S.quest = 2; S.parcelsGot = 5; S.coins = 12;
    S.parcels.forEach((q) => q.got = true);
    S.driving = true;
    S.car.x = 1710; S.car.y = 1400; S.car.angle = 0.02; S.car.speed = 430;
    S.player.x = S.car.x; S.player.y = S.car.y;
    S.cam.x = 1790; S.cam.y = 1400;
    S.discovered = { market: true, windmill: true, shrine: true };
    banner("Chapter III — The Harbor Run");
    toast("East, over the bridge, to Gullhaven Harbor!");
  } else if (name === "win") {
    S.time = 18.9; S.quest = 4; S.parcelsGot = 5; S.beaconsLit = 3;
    S.beacons.forEach((b) => b.lit = true);
    S.coins = 18; S.elapsed = 754; S.distance = 14200;
    S.player.x = 660; S.player.y = 1910;
    S.cam.x = 760; S.cam.y = 1880;
    S.discovered = { market: true, windmill: true, shrine: true, observatory: true, lighthouse: true, harbor: true };
    winGame();
  }
}
const shotParam = new URLSearchParams(window.location.search).get("shot");
if (shotParam) stageShot(shotParam);

// ---------- main loop ----------
let last = performance.now();
function frame(nowMs) {
  const dt = clamp((nowMs - last) / 1000, 0, 0.05);
  last = nowMs;
  // staged shots hold their pose (no input needed for a stable frame)
  if (!shotParam) update(dt);
  else { S.time += dt * 0.0004; for (const n of S.npcs) if (n.bubble > 0) n.bubble -= dt; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { camX, camY } = drawWorld(nowMs / 1000);
  drawHUD(nowMs / 1000, camX, camY);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
