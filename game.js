const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const TILE = 40, SIZE = 20;
const COLS = 17, ROWS = 11; // both must be odd
canvas.width = COLS * TILE;
canvas.height = ROWS * TILE;

const player = { x: 50, y: 50, speed: 3 };
const keys = {};
let map, level = 1;
let wave = null;
let lit = {}; // walls that are currently visible

function makeMap() {
  const m = Array.from({ length: ROWS }, () => Array(COLS).fill("1"));
  const stack = [[1, 1]];
  m[1][1] = "0";

  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const next = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && m[ny][nx] === "1";
    });

    if (next.length === 0) {
      stack.pop();
      continue;
    }

    const [dx, dy] = next[Math.floor(Math.random() * next.length)];
    m[y + dy / 2][x + dx / 2] = "0";
    m[y + dy][x + dx] = "0";
    stack.push([x + dx, y + dy]);
  }

  m[ROWS - 2][COLS - 2] = "E";
  return m;
}

function newMap() {
  map = makeMap();
  player.x = 50;
  player.y = 50;
  wave = null;
  lit = {};
}

// call this later when the dragon catches you
function playerOut() {
  newMap();
}

addEventListener("keydown", e => {
  keys[e.key] = true;
  if (e.key.toLowerCase() === "r") playerOut();
  if (e.key === " " && !e.repeat) {
    wave = { x: player.x + SIZE / 2, y: player.y + SIZE / 2, r: 0 };
  }
});
addEventListener("keyup", e => keys[e.key] = false);

function tileAt(x, y) {
  return map[Math.floor(y / TILE)][Math.floor(x / TILE)];
}

function hitsWall(x, y) {
  const s = SIZE - 1;
  return [[x, y], [x + s, y], [x, y + s], [x + s, y + s]]
    .some(([cx, cy]) => tileAt(cx, cy) === "1");
}

function updateWave() {
  for (const key in lit) {
    if (--lit[key] <= 0) delete lit[key];
  }
  if (!wave) return;

  wave.r += 5;
  map.forEach((row, r) => {
    row.forEach((tile, c) => {
      const d = Math.hypot(c * TILE + TILE / 2 - wave.x, r * TILE + TILE / 2 - wave.y);
      if (tile !== "0" && d <= wave.r && d > wave.r - 5) lit[r + "," + c] = 120;
    });
  });
  if (wave.r > 200) wave = null;
}

function update() {
  updateWave();

  let dx = 0, dy = 0;
  if (keys.ArrowRight) dx += player.speed;
  if (keys.ArrowLeft) dx -= player.speed;
  if (keys.ArrowDown) dy += player.speed;
  if (keys.ArrowUp) dy -= player.speed;

  if (!hitsWall(player.x + dx, player.y)) player.x += dx;
  if (!hitsWall(player.x, player.y + dy)) player.y += dy;

  if (tileAt(player.x + SIZE / 2, player.y + SIZE / 2) === "E") {
    level++;
    newMap();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  map.forEach((row, r) => {
    row.forEach((tile, c) => {
      const time = lit[r + "," + c];
      if (!time) return;
      ctx.globalAlpha = time / 120; // fades out
      ctx.fillStyle = tile === "E" ? "green" : "#345";
      ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
    });
  });
  ctx.globalAlpha = 1;

  // the sound wave ring
  if (wave) {
    ctx.strokeStyle = "#7fe7ff";
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "orange";
  ctx.fillRect(player.x, player.y, SIZE, SIZE);

  ctx.fillStyle = "white";
  ctx.font = "20px sans-serif";
  ctx.fillText("Level " + level, 10, 26);
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

newMap();
loop();