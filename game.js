const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");

const keys = new Set();

const state = {
  score: 0,
  highScore: Number(localStorage.getItem("html5_game_high_score")) || 0,
  gameOver: false,
  lastTime: 0,
  spawnTimer: 0,
};

const player = {
  x: canvas.width / 2 - 20,
  y: canvas.height - 60,
  width: 40,
  height: 40,
  speed: 340,
  color: "#38bdf8",
};

let obstacles = [];
let coins = [];

highScoreEl.textContent = state.highScore;

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
    e.preventDefault();
  }
  keys.add(e.key.toLowerCase());

  if (e.key === " " && state.gameOver) {
    resetGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

function resetGame() {
  state.score = 0;
  state.gameOver = false;
  state.spawnTimer = 0;
  obstacles = [];
  coins = [];
  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height - 60;
  scoreEl.textContent = state.score;
}

function spawnEntity() {
  const isCoin = Math.random() < 0.35;
  if (isCoin) {
    const radius = 12;
    coins.push({
      x: radius + Math.random() * (canvas.width - radius * 2),
      y: -radius,
      radius,
      speed: 170 + Math.random() * 80,
    });
  } else {
    const width = 30 + Math.random() * 40;
    obstacles.push({
      x: Math.random() * (canvas.width - width),
      y: -30,
      width,
      height: 24,
      speed: 190 + Math.random() * 140,
    });
  }
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function circleRectOverlap(circle, rect) {
  const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  return dx * dx + dy * dy < circle.radius * circle.radius;
}

function update(dt) {
  if (state.gameOver) return;

  // Player movement
  let dx = 0;
  let dy = 0;
  if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
  if (keys.has("arrowright") || keys.has("d")) dx += 1;
  if (keys.has("arrowup") || keys.has("w")) dy -= 1;
  if (keys.has("arrowdown") || keys.has("s")) dy += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x + dx * player.speed * dt));
  player.y = Math.max(0, Math.min(canvas.height - player.height, player.y + dy * player.speed * dt));

  // Spawning
  state.spawnTimer += dt;
  if (state.spawnTimer >= 0.55) {
    state.spawnTimer = 0;
    spawnEntity();
  }

  // Update obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.y += obs.speed * dt;

    if (rectsOverlap(player, obs)) {
      state.gameOver = true;
      if (state.score > state.highScore) {
        state.highScore = state.score;
        localStorage.setItem("html5_game_high_score", String(state.highScore));
        highScoreEl.textContent = state.highScore;
      }
      return;
    }

    if (obs.y > canvas.height) {
      obstacles.splice(i, 1);
    }
  }

  // Update coins
  for (let i = coins.length - 1; i >= 0; i--) {
    const coin = coins[i];
    coin.y += coin.speed * dt;

    if (circleRectOverlap(coin, player)) {
      state.score += 10;
      scoreEl.textContent = state.score;
      coins.splice(i, 1);
      continue;
    }

    if (coin.y - coin.radius > canvas.height) {
      coins.splice(i, 1);
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw player
  ctx.fillStyle = player.color;
  ctx.fillRect(player.x, player.y, player.width, player.height);

  // Draw coins
  ctx.fillStyle = "#facc15";
  for (const coin of coins) {
    ctx.beginPath();
    ctx.arc(coin.x, coin.y, coin.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw obstacles
  ctx.fillStyle = "#ef4444";
  for (const obs of obstacles) {
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
  }

  if (state.gameOver) {
    ctx.fillStyle = "rgba(2, 6, 23, 0.75)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Game Over", canvas.width / 2, canvas.height / 2 - 12);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "20px system-ui, sans-serif";
    ctx.fillText("Press Space to Restart", canvas.width / 2, canvas.height / 2 + 28);
  }
}

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
