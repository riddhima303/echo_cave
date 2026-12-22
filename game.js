// Echo Cave: find the exit in the dark without waking up the dragon

const COLS = 17;
const ROWS = 11;
const TILE = 40;

const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const byId = (id) => document.getElementById(id);

const SHOP_ITEMS = {
  lantern: { label: "Lantern: see a little around you", price: 6 },
  boots: { label: "Soft boots: silent footsteps", price: 8 },
  shield: { label: "Fire shield: survive fire once", price: 10 },
  decoy: { label: "Decoy: press Q to lure the dragon away", price: 5 },
};

/* ---------- saved progress ---------- */

let save = { level: 1, coins: 0, items: {} };
try {
  save = JSON.parse(localStorage.getItem("echoCave")) || save;
} catch {
  // storage can be blocked, the game still works without it
}

function saveGame() {
  try {
    localStorage.setItem("echoCave", JSON.stringify(save));
  } catch {}
}

/* ---------- game state ---------- */

let map, player, dragon, coins, rings, echoes, flames, decoy;
let state, level, frame, sleepTime, exitGlow;
const keys = {};

/* ---------- sound ---------- */

let audio, micAnalyser, micData;
let roomNoise = 0.02;
let ignoreMicUntil = 0;
let lastClap = 0;

// sounds are made in code, so there are no audio files
function playSound(from, to, seconds, type = "sine", volume = 0.12) {
  audio = audio || new AudioContext();
  audio.resume();

  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;

  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(to, now + seconds);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);

  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(now + seconds);

  // otherwise the mic hears our own sounds
  ignoreMicUntil = performance.now() + seconds * 1000 + 150;
}

function micVolume() {
  micAnalyser.getFloatTimeDomainData(micData);
  return Math.hypot(...micData) / Math.sqrt(micData.length);
}

/* ---------- helpers ---------- */

const center = (col, row) => ({ x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 });
const cellOf = (thing) => [Math.floor(thing.x / TILE), Math.floor(thing.y / TILE)];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const exit = center(COLS - 2, ROWS - 2);

function isWall(x, y) {
  return map[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] !== 0;
}

function randomOpenCell() {
  let col, row;
  do {
    col = Math.floor(Math.random() * COLS);
    row = Math.floor(Math.random() * ROWS);
  } while (map[row][col] !== 0);
  return [col, row];
}

/* ---------- level setup ---------- */

// carve a maze by walking randomly and going back at dead ends
function makeMap() {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
  const path = [[1, 1]];
  grid[1][1] = 0;

  while (path.length) {
    const [x, y] = path[path.length - 1];
    const choices = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(
      ([dx, dy]) => x + dx > 0 && x + dx < COLS - 1 && grid[y + dy]?.[x + dx] === 1
    );

    if (choices.length === 0) {
      path.pop();
      continue;
    }

    const [dx, dy] = choices[Math.floor(Math.random() * choices.length)];
    grid[y + dy / 2][x + dx / 2] = 0;
    grid[y + dy][x + dx] = 0;
    path.push([x + dx, y + dy]);
  }

  // a few extra gaps, so there is more than one way to escape
  for (let i = 0; i < 14; i++) {
    const x = 1 + Math.floor(Math.random() * (COLS - 2));
    const y = 1 + Math.floor(Math.random() * (ROWS - 2));
    if ((x + y) % 2) grid[y][x] = 0;
  }
  return grid;
}

function startLevel() {
  map = makeMap();
  level = save.level;
  player = { ...center(1, 1), facing: 1, steps: 0 };
  dragon = { ...center(COLS - 2, 1), next: null, goal: null, charge: 0, cooldown: 0, glow: 0 };

  coins = [];
  while (coins.length < 5) {
    const [col, row] = randomOpenCell();
    if (col + row > 3) coins.push({ ...center(col, row), glow: 0 });
  }

  rings = [];
  echoes = [];
  flames = [];
  decoy = null;
  exitGlow = 0;
  frame = 0;
  sleepTime = 180; // the dragon waits 3 seconds
  state = "play";
  byId("shop").hidden = true;
}

/* ---------- echo ---------- */

function makeNoise(strength) {
  const now = performance.now();
  if (state !== "play" || now - lastClap < 500) return;
  lastClap = now;

  const reach = 90 + strength * 260;
  const life = Math.max(45, 130 - level * 10);
  rings.push({ x: player.x, y: player.y, radius: 0, reach });

  // send rays all around and mark where they hit a wall
  for (let i = 0; i < 240; i++) {
    const angle = (i / 240) * Math.PI * 2;
    for (let d = 4; d < reach; d += 3) {
      const x = player.x + Math.cos(angle) * d;
      const y = player.y + Math.sin(angle) * d;
      if (isWall(x, y)) {
        echoes.push({ x, y, delay: d / 4, life, maxLife: life });
        break;
      }
    }
  }

  for (const coin of coins) {
    if (distance(coin, player) < reach) coin.glow = life;
  }
  if (distance(exit, player) < reach) exitGlow = life;

  // the dragon heard that
  if (distance(dragon, player) < reach) {
    dragon.glow = life;
    dragon.goal = cellOf(player);
  }
}

/* ---------- dragon ---------- */

// breadth-first search from the goal, returns the first step to take
function nextStep(from, goal) {
  const queue = [goal];
  const seen = new Set([String(goal)]);

  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cell = [x + dx, y + dy];
      if (map[cell[1]]?.[cell[0]] !== 0 || seen.has(String(cell))) continue;
      if (String(cell) === String(from)) return [x, y];
      seen.add(String(cell));
      queue.push(cell);
    }
  }
  return null;
}

function canSee(a, b) {
  for (let i = 1; i < 20; i++) {
    const t = i / 20;
    if (isWall(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

function breatheFire() {
  const aim = Math.atan2(player.y - dragon.y, player.x - dragon.x);
  for (let i = 0; i < 50; i++) {
    const angle = aim + (Math.random() - 0.5) * 0.6;
    const speed = 2 + Math.random() * 2.5;
    flames.push({
      x: dragon.x, y: dragon.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 35,
    });
  }
  playSound(200, 40, 0.6, "sawtooth", 0.2);
  dragon.cooldown = 150;
}

function updateDragon() {
  if (sleepTime > 0) {
    sleepTime--;
    return;
  }
  if (dragon.cooldown > 0) dragon.cooldown--;

  // it stands still and glows before firing
  if (dragon.charge > 0) {
    dragon.charge--;
    if (dragon.charge === 0) breatheFire();
    return;
  }
  if (!dragon.cooldown && distance(dragon, player) < 130 && canSee(dragon, player)) {
    dragon.charge = Math.max(20, 55 - level * 4);
    playSound(80, 160, 0.4, "square");
    return;
  }

  if (!dragon.next) {
    const here = cellOf(dragon);
    if (!dragon.goal || String(here) === String(dragon.goal)) dragon.goal = randomOpenCell();
    const step = nextStep(here, dragon.goal);
    if (step) dragon.next = center(...step);
    else dragon.goal = null;
  }
  if (!dragon.next) return;

  const speed = Math.min(1.9, 0.7 + level * 0.15);
  const gap = distance(dragon, dragon.next);
  if (gap <= speed) {
    dragon.x = dragon.next.x;
    dragon.y = dragon.next.y;
    dragon.next = null;
  } else {
    dragon.x += ((dragon.next.x - dragon.x) / gap) * speed;
    dragon.y += ((dragon.next.y - dragon.y) / gap) * speed;
  }
}

/* ---------- player ---------- */

function fits(x, y) {
  return [[-8, -8], [8, -8], [-8, 8], [8, 8]].every(([dx, dy]) => !isWall(x + dx, y + dy));
}

function updatePlayer() {
  const dx = (keys.arrowright || keys.d ? 2 : 0) - (keys.arrowleft || keys.a ? 2 : 0);
  const dy = (keys.arrowdown || keys.s ? 2 : 0) - (keys.arrowup || keys.w ? 2 : 0);

  // moving one axis at a time lets you slide along walls
  if (fits(player.x + dx, player.y)) player.x += dx;
  if (fits(player.x, player.y + dy)) player.y += dy;
  if (dx) player.facing = Math.sign(dx);

  if (!dx && !dy) return;
  player.steps++;
  if (player.steps % 20 === 0) {
    playSound(110, 70, 0.06, "triangle", 0.05);
    if (!save.items.boots && distance(dragon, player) < 120) dragon.goal = cellOf(player);
  }
}

function caught() {
  state = "lost";
  playSound(300, 50, 0.8, "sawtooth");
}

function updateFlames() {
  for (const flame of flames) {
    flame.x += flame.vx;
    flame.y += flame.vy;
    flame.life--;
    if (isWall(flame.x, flame.y)) flame.life = 0;

    if (flame.life > 0 && state === "play" && distance(flame, player) < 10) {
      if (save.items.shield) {
        delete save.items.shield;
        saveGame();
        flames = [];
        sleepTime = 90;
        playSound(500, 900, 0.3);
        break;
      }
      caught();
    }
  }
  flames = flames.filter((flame) => flame.life > 0);
}

function collectCoins() {
  coins = coins.filter((coin) => {
    if (distance(coin, player) > 16) return true;
    save.coins++;
    saveGame();
    playSound(700, 1400, 0.15);
    return false;
  });
}

/* ---------- main update ---------- */

function update() {
  if (micAnalyser && performance.now() > ignoreMicUntil) {
    const volume = micVolume();
    if (volume > roomNoise * 3) makeNoise(Math.min(1, (volume - roomNoise * 3) * 5));
  }
  if (state !== "play") return;

  frame++;
  updatePlayer();
  if (decoy) {
    decoy.life--;
    if (decoy.life <= 0) decoy = null;
    else dragon.goal = decoy.cell;
  }
  updateDragon();
  collectCoins();
  updateFlames();

  if (state === "play" && distance(dragon, player) < 18) caught();
  if (state === "play" && distance(exit, player) < 18) {
    state = "shop";
    save.level++;
    save.coins += 3;
    saveGame();
    playSound(400, 1200, 0.5);
    openShop();
  }
}

/* ---------- shop ---------- */

function openShop() {
  const shop = byId("shop");
  shop.hidden = false;
  shop.innerHTML = `<h2>Level cleared!</h2><p>Coins: ${save.coins}</p>`;

  for (const [id, item] of Object.entries(SHOP_ITEMS)) {
    const button = document.createElement("button");
    const owned = save.items[id];
    button.textContent = `${item.label} (${owned ? "owned" : item.price + " coins"})`;
    button.disabled = owned || save.coins < item.price;
    button.onclick = () => {
      save.coins -= item.price;
      save.items[id] = true;
      saveGame();
      playSound(600, 900, 0.2);
      openShop();
    };
    shop.append(button);
  }

  const next = document.createElement("button");
  next.textContent = "Start level " + save.level;
  next.onclick = startLevel;
  shop.append(next);
}

/* ---------- drawing ---------- */

function circle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function box(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawPlayer() {
  const { x, y, facing, steps } = player;
  const leg = (Math.floor(steps / 8) % 2) * 3;
  box(x - 5, y + 4, 3, 5 + leg, "#3b5bdb");
  box(x + 2, y + 4, 3, 8 - leg, "#3b5bdb");
  box(x - 6, y - 3, 12, 8, "#ffb454");
  circle(x, y - 7, 5, "#ffd9b3");
  box(x - 6, y - 13, 12, 4, "#8a4fff");
  box(x + facing * 2, y - 8, 2, 2, "#000");
}

function drawDragon() {
  const { x, y } = dragon;
  const side = player.x < x ? -1 : 1;
  const flap = Math.sin(frame / 8) * 6;

  ctx.fillStyle = "#b3243b"; // wing
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - side * 18, y - 12 - flap);
  ctx.lineTo(x - side * 12, y + 4);
  ctx.fill();

  circle(x, y + 2, 10, "#e03131");
  circle(x + side * 10, y - 6, 7, "#e03131");
  box(x + side * 8, y - 16, 3, 6, "#ffd43b");
  circle(x + side * 12, y - 8, 2, "#ffd43b");
  if (dragon.charge) circle(x + side * 16, y - 4, 4 + Math.random() * 4, "#ffa94d");
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (save.items.lantern) {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (map[row][col] && distance(center(col, row), player) < 75) {
          box(col * TILE, row * TILE, TILE, TILE, "#14303d");
        }
      }
    }
  }

  for (const ring of rings) {
    ring.radius += 4;
    ctx.strokeStyle = `rgba(127, 231, 255, ${0.4 * (1 - ring.radius / ring.reach)})`;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  rings = rings.filter((ring) => ring.radius < ring.reach);

  for (const echo of echoes) {
    if (echo.delay > 0) {
      echo.delay--;
      continue;
    }
    echo.life--;
    box(echo.x - 2, echo.y - 2, 4, 4, `rgba(127, 231, 255, ${echo.life / echo.maxLife})`);
  }
  echoes = echoes.filter((echo) => echo.life > 0);

  for (const coin of coins) {
    if (coin.glow-- > 0 || distance(coin, player) < 60) circle(coin.x, coin.y, 5, "#ffd43b");
  }
  if (exitGlow-- > 0 || distance(exit, player) < 60) {
    box(exit.x - 12, exit.y - 12, 24, 24, "#5aff8c");
  }
  if (decoy) circle(decoy.x, decoy.y, 4 + (frame % 20) / 4, "#c77dff");

  const dragonVisible = dragon.glow-- > 0 || dragon.charge || distance(dragon, player) < 110;
  if (dragonVisible || state === "lost") drawDragon();
  for (const f of flames) circle(f.x, f.y, 2 + f.life / 10, f.life > 18 ? "#ffd43b" : "#ff6b35");
  drawPlayer();

  if (state === "lost") {
    ctx.fillStyle = "#fff";
    ctx.font = "24px Verdana";
    ctx.textAlign = "center";
    ctx.fillText("The dragon got you! Press R", canvas.width / 2, canvas.height / 2);
  }
  const items = Object.keys(save.items).join(", ") || "none";
  byId("hud").textContent = `Level ${level}, coins ${save.coins}, items: ${items}`;
}

/* ---------- controls ---------- */

addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (key === " " || key.startsWith("arrow")) e.preventDefault();
  keys[key] = true;
  if (e.repeat) return;

  if (key === " ") makeNoise(0.4);
  if (key === "r" && state !== "shop") startLevel();
  if (key === "q" && state === "play" && save.items.decoy) {
    delete save.items.decoy;
    saveGame();
    decoy = { x: player.x, y: player.y, cell: cellOf(player), life: 300 };
    playSound(900, 900, 0.4, "square");
  }
});

addEventListener("keyup", (e) => (keys[e.key.toLowerCase()] = false));

byId("mic").onclick = async (e) => {
  e.target.blur();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
    audio = audio || new AudioContext();
    await audio.resume();

    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    micData = new Float32Array(analyser.fftSize);
    byId("msg").textContent = "Stay quiet for a second...";

    setTimeout(() => {
      analyser.getFloatTimeDomainData(micData);
      roomNoise = Math.max(0.01, Math.hypot(...micData) / Math.sqrt(micData.length));
      micAnalyser = analyser;
      byId("msg").textContent = "Mic on!";
    }, 1000);
  } catch {
    byId("msg").textContent = "Mic unavailable here. Use Space instead.";
  }
};

/* ---------- game loop ---------- */

// fixed 60 steps per second, so fast screens don't speed up the game
let last = 0;
let lag = 0;
function loop(now) {
  lag += Math.min(100, now - last);
  last = now;
  while (lag >= 1000 / 60) {
    update();
    draw();
    lag -= 1000 / 60;
  }
  requestAnimationFrame(loop);
}

startLevel();
requestAnimationFrame(loop);
