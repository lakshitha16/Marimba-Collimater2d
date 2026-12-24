const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");

const keys = new Set();

const state = {
  score: 0,
  highScore: Number(localStorage.getItem("html5_game_high_score")) || 0,
  lastTime: 0,
  time: 0,
};

// Organized game layout objects
const gameLayout = {
  beamSource: {
    x: 130,
    y: 287,
    radius: 20,
    color: "#38bdf8",
    glowColor: "rgba(56, 189, 248, 0.35)",
  },
  collimator: {
    x: 385,
    y: 287,
    minY: 165,
    maxY: 410,
    selectedNodeIndex: 0,
    draggingNodeIndex: -1,
    hoveredNodeIndex: -1,
    nodes: [
      { id: "upper", x: 385, y: 245, radius: 16, color: "#f59e0b" },
      { id: "lower", x: 385, y: 329, radius: 16, color: "#f59e0b" },
    ],
  },
  targetAperture: {
    x: 670,
    y: 287,
    outerRadius: 24,
    innerRadius: 12,
    color: "#10b981",
    glowColor: "rgba(16, 185, 129, 0.3)",
    positions: [
      { x: 670, y: 287 },
      { x: 670, y: 220 },
      { x: 670, y: 355 },
    ],
    activeIndex: 0,
    alignmentState: "idle", // "idle" | "aligned" | "misaligned"
    alignedHits: 0,
  },
  connectingPaths: [
    { from: { x: 150, y: 287 }, to: { x: 385, y: 287 }, label: "emitter-to-collimator" },
    { from: { x: 385, y: 287 }, to: { x: 646, y: 287 }, label: "collimator-to-aperture" },
  ],
};

// Parallel light rays emitted by the particle beam source
const particleBeam = {
  rays: [],
  spawnTimer: 0,
  spawnInterval: 0.16,
  laneOffsets: [-28, -14, 0, 14, 28],
  speed: 260,
  rayLength: 34,
};

const player = {
  x: canvas.width / 2 - 14,
  y: canvas.height - 96,
  width: 28,
  height: 28,
  speed: 240,
  color: "#38bdf8",
};

// Ambient floating musical motes for puzzle atmosphere
const motes = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 97) % canvas.width,
  y: (i * 53) % canvas.height,
  radius: 1.5 + (i % 3) * 0.8,
  speedY: -10 - (i % 4) * 5,
  phase: i * 0.7,
}));

// Wooden marimba platforms (resonator-backed bars)
const marimbaPlatforms = [
  { x: 115, y: 170, width: 170, height: 22, bars: 6 },
  { x: 515, y: 170, width: 170, height: 22, bars: 6 },
  { x: 300, y: 265, width: 200, height: 24, bars: 7 },
  { x: 140, y: 355, width: 150, height: 22, bars: 5 },
  { x: 510, y: 355, width: 150, height: 22, bars: 5 },
];

// Decorative stone pillars
const pillars = [
  { x: 62, y: 95, width: 28, height: 320 },
  { x: 710, y: 95, width: 28, height: 320 },
  { x: 245, y: 78, width: 22, height: 110 },
  { x: 533, y: 78, width: 22, height: 110 },
];

highScoreEl.textContent = state.highScore;

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
    e.preventDefault();
  }
  const key = e.key.toLowerCase();
  keys.add(key);

  if (key === "1") gameLayout.collimator.selectedNodeIndex = 0;
  if (key === "2") gameLayout.collimator.selectedNodeIndex = 1;
  if (key === "tab") {
    e.preventDefault();
    const target = gameLayout.targetAperture;
    target.activeIndex = (target.activeIndex + 1) % target.positions.length;
    const pos = target.positions[target.activeIndex];
    target.x = pos.x;
    target.y = pos.y;
    target.alignmentState = "idle";
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * canvas.width,
    y: ((e.clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener("mousedown", (e) => {
  const pos = getCanvasCoords(e);
  const { nodes } = gameLayout.collimator;
  for (let i = 0; i < nodes.length; i++) {
    const dx = pos.x - nodes[i].x;
    const dy = pos.y - nodes[i].y;
    if (dx * dx + dy * dy <= (nodes[i].radius + 8) * (nodes[i].radius + 8)) {
      gameLayout.collimator.draggingNodeIndex = i;
      gameLayout.collimator.selectedNodeIndex = i;
      break;
    }
  }
});

canvas.addEventListener("mousemove", (e) => {
  const pos = getCanvasCoords(e);
  const col = gameLayout.collimator;

  if (col.draggingNodeIndex !== -1) {
    const node = col.nodes[col.draggingNodeIndex];
    node.y = Math.max(col.minY, Math.min(col.maxY, pos.y));
    return;
  }

  col.hoveredNodeIndex = -1;
  for (let i = 0; i < col.nodes.length; i++) {
    const dx = pos.x - col.nodes[i].x;
    const dy = pos.y - col.nodes[i].y;
    if (dx * dx + dy * dy <= (col.nodes[i].radius + 8) * (col.nodes[i].radius + 8)) {
      col.hoveredNodeIndex = i;
      break;
    }
  }
});

window.addEventListener("mouseup", () => {
  gameLayout.collimator.draggingNodeIndex = -1;
});

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function circleRectOverlap(cx, cy, radius, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

function collidesWithEnvironment(rect) {
  for (const p of pillars) {
    if (rectsOverlap(rect, p)) return true;
  }
  for (const plat of marimbaPlatforms) {
    if (rectsOverlap(rect, plat)) return true;
  }
  const src = gameLayout.beamSource;
  if (circleRectOverlap(src.x, src.y, src.radius, rect)) return true;

  for (const node of gameLayout.collimator.nodes) {
    if (circleRectOverlap(node.x, node.y, node.radius, rect)) return true;
  }

  const target = gameLayout.targetAperture;
  if (circleRectOverlap(target.x, target.y, target.outerRadius, rect)) return true;

  return false;
}

function updateParticleBeam(dt) {
  const src = gameLayout.beamSource;
  particleBeam.spawnTimer += dt;

  if (particleBeam.spawnTimer >= particleBeam.spawnInterval) {
    particleBeam.spawnTimer -= particleBeam.spawnInterval;
    for (const offsetY of particleBeam.laneOffsets) {
      particleBeam.rays.push({
        x: src.x + src.radius * 0.6,
        y: src.y + offsetY,
        vx: particleBeam.speed,
        vy: 0,
        length: particleBeam.rayLength,
        alpha: 0.9,
      });
    }
  }

  const target = gameLayout.targetAperture;
  let frameAligned = false;
  let frameMisaligned = false;

  for (let i = particleBeam.rays.length - 1; i >= 0; i--) {
    const ray = particleBeam.rays[i];
    const prevX = ray.x;
    ray.x += ray.vx * dt;
    ray.y += ray.vy * dt;

    // Collimator interaction when ray crosses collimator.x
    const col = gameLayout.collimator;
    if (!ray.collimated && prevX < col.x && ray.x >= col.x) {
      const topY = Math.min(col.nodes[0].y, col.nodes[1].y);
      const bottomY = Math.max(col.nodes[0].y, col.nodes[1].y);

      if (ray.y < topY + 6 || ray.y > bottomY - 6) {
        // Blocked by collimator node/aperture wall
        particleBeam.rays.splice(i, 1);
        continue;
      }

      // Narrow and align the beam toward the collimator's central axis
      const gap = bottomY - topY;
      const midpointY = (topY + bottomY) / 2;
      const offsetFromMid = ray.y - midpointY;
      const narrowFactor = Math.max(0.15, Math.min(1, gap / 110));

      ray.y = midpointY + offsetFromMid * narrowFactor;
      ray.vy = (midpointY - src.y) * 1.4 * narrowFactor;
      ray.collimated = true;
      ray.narrowed = gap <= 54;
    }

    // Target aperture detection
    if (prevX < target.x && ray.x >= target.x) {
      const dy = Math.abs(ray.y - target.y);
      if (ray.narrowed && dy <= target.innerRadius) {
        frameAligned = true;
        state.score += 1;
        scoreEl.textContent = state.score;
        if (state.score > state.highScore) {
          state.highScore = state.score;
          localStorage.setItem("html5_game_high_score", String(state.highScore));
          highScoreEl.textContent = state.highScore;
        }
        particleBeam.rays.splice(i, 1);
        continue;
      } else {
        frameMisaligned = true;
      }
    }

    if (ray.x - ray.length > canvas.width - 44) {
      particleBeam.rays.splice(i, 1);
    }
  }

  if (frameAligned) {
    target.alignmentState = "aligned";
  } else if (frameMisaligned) {
    target.alignmentState = "misaligned";
  }
}

function update(dt) {
  state.time += dt;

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

  const minX = 44;
  const maxX = canvas.width - 44 - player.width;
  const minY = 118;
  const maxY = canvas.height - 36 - player.height;

  // Axis-separated movement and collision resolution
  const nextX = Math.max(minX, Math.min(maxX, player.x + dx * player.speed * dt));
  if (!collidesWithEnvironment({ x: nextX, y: player.y, width: player.width, height: player.height })) {
    player.x = nextX;
  }

  const nextY = Math.max(minY, Math.min(maxY, player.y + dy * player.speed * dt));
  if (!collidesWithEnvironment({ x: player.x, y: nextY, width: player.width, height: player.height })) {
    player.y = nextY;
  }

  // Update ambient musical motes
  for (const mote of motes) {
    mote.y += mote.speedY * dt;
    mote.x += Math.sin(state.time * 1.4 + mote.phase) * 8 * dt;
    if (mote.y < -10) {
      mote.y = canvas.height + 10;
    }
  }

  // Keyboard adjustment for selected collimator node (Q/E or [/])
  const col = gameLayout.collimator;
  const activeNode = col.nodes[col.selectedNodeIndex];
  if (keys.has("q") || keys.has("[")) {
    activeNode.y = Math.max(col.minY, activeNode.y - 140 * dt);
  }
  if (keys.has("e") || keys.has("]")) {
    activeNode.y = Math.min(col.maxY, activeNode.y + 140 * dt);
  }

  updateParticleBeam(dt);
}

function drawBackdrop() {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  skyGrad.addColorStop(0, "#14111f");
  skyGrad.addColorStop(0.45, "#231b2e");
  skyGrad.addColorStop(1, "#1a1523");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Warm amphitheater stage spotlight glow
  const glow = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height * 0.55,
    30,
    canvas.width / 2,
    canvas.height * 0.55,
    360
  );
  glow.addColorStop(0, "rgba(245, 158, 11, 0.16)");
  glow.addColorStop(0.6, "rgba(217, 119, 6, 0.06)");
  glow.addColorStop(1, "rgba(20, 17, 31, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawAmphitheaterTiers() {
  // Curved/stepped ancient stone seating tiers at the back
  const tiers = [
    { y: 42, h: 24, color: "#2d2638", border: "#443a54" },
    { y: 66, h: 24, color: "#362e44", border: "#4f4461" },
    { y: 90, h: 26, color: "#3f364f", border: "#5b4e70" },
  ];

  for (const tier of tiers) {
    ctx.fillStyle = tier.color;
    ctx.fillRect(40, tier.y, canvas.width - 80, tier.h);
    ctx.strokeStyle = tier.border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(40, tier.y, canvas.width - 80, tier.h);
  }

  // Ancient arched alcoves along the upper wall
  ctx.fillStyle = "#191424";
  for (let x = 135; x <= 635; x += 125) {
    ctx.beginPath();
    ctx.arc(x + 15, 76, 15, Math.PI, 0);
    ctx.lineTo(x + 30, 96);
    ctx.lineTo(x, 96);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWalkwaysAndFloor() {
  // Main stone amphitheater floor
  ctx.fillStyle = "#252030";
  ctx.fillRect(40, 116, canvas.width - 80, canvas.height - 150);

  // Outer stone border
  ctx.strokeStyle = "#4d435e";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 116, canvas.width - 80, canvas.height - 150);

  // Central vertical walkway
  const walkwayX = canvas.width / 2 - 42;
  ctx.fillStyle = "#3a3247";
  ctx.fillRect(walkwayX, 116, 84, canvas.height - 150);

  // Horizontal cross-walkway
  ctx.fillRect(90, 265, canvas.width - 180, 44);

  // Stone tile seams on central walkway
  ctx.strokeStyle = "#524763";
  ctx.lineWidth = 1;
  for (let y = 136; y < canvas.height - 40; y += 28) {
    ctx.beginPath();
    ctx.moveTo(walkwayX, y);
    ctx.lineTo(walkwayX + 84, y);
    ctx.stroke();
  }

  // Central acoustic medallion
  ctx.beginPath();
  ctx.arc(canvas.width / 2, 287, 30, 0, Math.PI * 2);
  ctx.fillStyle = "#473d57";
  ctx.fill();
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawMarimbaPlatform(plat) {
  // Shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fillRect(plat.x + 4, plat.y + 6, plat.width, plat.height);

  // Resonator frame underneath
  ctx.fillStyle = "#451a03";
  ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(plat.x, plat.y, plat.width, plat.height);

  // Individual wooden marimba bars
  const gap = 4;
  const barWidth = (plat.width - gap * (plat.bars + 1)) / plat.bars;
  for (let i = 0; i < plat.bars; i++) {
    const bx = plat.x + gap + i * (barWidth + gap);
    const by = plat.y + 3;
    const bh = plat.height - 6;

    ctx.fillStyle = i % 2 === 0 ? "#b45309" : "#d97706";
    ctx.fillRect(bx, by, barWidth, bh);

    // Subtle wood highlight
    ctx.fillStyle = "rgba(254, 243, 199, 0.22)";
    ctx.fillRect(bx + 2, by + 2, barWidth - 4, 3);
  }
}

function drawPillar(p) {
  // Pillar shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
  ctx.fillRect(p.x + 5, p.y + 6, p.width, p.height);

  // Column shaft
  const grad = ctx.createLinearGradient(p.x, 0, p.x + p.width, 0);
  grad.addColorStop(0, "#4b4458");
  grad.addColorStop(0.4, "#746b85");
  grad.addColorStop(1, "#3d3747");
  ctx.fillStyle = grad;
  ctx.fillRect(p.x, p.y, p.width, p.height);

  // Fluting lines
  ctx.strokeStyle = "rgba(20, 17, 31, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(p.x + p.width * 0.33, p.y + 10);
  ctx.lineTo(p.x + p.width * 0.33, p.y + p.height - 10);
  ctx.moveTo(p.x + p.width * 0.66, p.y + 10);
  ctx.lineTo(p.x + p.width * 0.66, p.y + p.height - 10);
  ctx.stroke();

  // Capital and base
  ctx.fillStyle = "#857b96";
  ctx.fillRect(p.x - 4, p.y - 6, p.width + 8, 10);
  ctx.fillRect(p.x - 4, p.y + p.height - 4, p.width + 8, 10);
}

function drawAmbientMotes() {
  for (const mote of motes) {
    const alpha = 0.25 + 0.25 * Math.sin(state.time * 2 + mote.phase);
    ctx.fillStyle = `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConnectingPaths() {
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.lineDashOffset = -state.time * 24;
  ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
  ctx.lineWidth = 2;

  for (const path of gameLayout.connectingPaths) {
    ctx.beginPath();
    ctx.moveTo(path.from.x, path.from.y);
    ctx.lineTo(path.to.x, path.to.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticleBeam() {
  ctx.save();
  ctx.lineCap = "round";

  for (const ray of particleBeam.rays) {
    const tailX = ray.x - ray.length;

    // Outer glow
    ctx.strokeStyle = ray.narrowed
      ? `rgba(125, 211, 252, ${(ray.alpha * 0.5).toFixed(2)})`
      : `rgba(56, 189, 248, ${(ray.alpha * 0.35).toFixed(2)})`;
    ctx.lineWidth = ray.narrowed ? 5 : 6;
    ctx.beginPath();
    ctx.moveTo(tailX, ray.y);
    ctx.lineTo(ray.x, ray.y);
    ctx.stroke();

    // Bright core
    ctx.strokeStyle = ray.narrowed
      ? `rgba(255, 255, 255, ${ray.alpha.toFixed(2)})`
      : `rgba(224, 242, 254, ${ray.alpha.toFixed(2)})`;
    ctx.lineWidth = ray.narrowed ? 2.5 : 2;
    ctx.beginPath();
    ctx.moveTo(tailX, ray.y);
    ctx.lineTo(ray.x, ray.y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBeamSource() {
  const src = gameLayout.beamSource;
  const pulse = 1 + 0.08 * Math.sin(state.time * 3);

  ctx.beginPath();
  ctx.arc(src.x, src.y, src.radius * 1.45 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = src.glowColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(src.x, src.y, src.radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.strokeStyle = src.color;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(src.x, src.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#e0f2fe";
  ctx.fill();
}

function drawCollimator() {
  const col = gameLayout.collimator;
  const { nodes, selectedNodeIndex, hoveredNodeIndex, draggingNodeIndex } = col;
  const upper = nodes[0];
  const lower = nodes[1];

  // Collimator alignment bracket
  ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(upper.x, upper.y);
  ctx.lineTo(lower.x, lower.y);
  ctx.stroke();

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const isSelected = i === selectedNodeIndex;
    const isHovered = i === hoveredNodeIndex || i === draggingNodeIndex;

    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius + 5, 0, Math.PI * 2);
      ctx.strokeStyle = isHovered ? "rgba(253, 224, 71, 0.7)" : "rgba(245, 158, 11, 0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fillStyle = "#292524";
    ctx.fill();
    ctx.strokeStyle = node.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(node.x, node.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#fde68a";
    ctx.fill();
  }
}

function drawTargetAperture() {
  const target = gameLayout.targetAperture;
  const isAligned = target.alignmentState === "aligned";
  const isMisaligned = target.alignmentState === "misaligned";

  const ringColor = isAligned ? "#34d399" : isMisaligned ? "#f87171" : target.color;
  const glowColor = isAligned
    ? "rgba(52, 211, 153, 0.45)"
    : isMisaligned
      ? "rgba(248, 113, 113, 0.35)"
      : target.glowColor;

  ctx.beginPath();
  ctx.arc(target.x, target.y, target.outerRadius * 1.4, 0, Math.PI * 2);
  ctx.fillStyle = glowColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(target.x, target.y, target.outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#064e3b";
  ctx.fill();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(target.x, target.y, target.innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#022c22";
  ctx.fill();
  ctx.strokeStyle = isAligned ? "#a7f3d0" : isMisaligned ? "#fca5a5" : "#6ee7b7";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Alignment status label
  if (target.alignmentState !== "idle") {
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = isAligned ? "#6ee7b7" : "#fca5a5";
    ctx.fillText(isAligned ? "ALIGNED" : "MISALIGNED", target.x, target.y - target.outerRadius - 12);
  }
}

function drawPlayer() {
  ctx.fillStyle = player.color;
  ctx.fillRect(player.x, player.y, player.width, player.height);
  ctx.strokeStyle = "#e0f2fe";
  ctx.lineWidth = 2;
  ctx.strokeRect(player.x, player.y, player.width, player.height);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawBackdrop();
  drawAmphitheaterTiers();
  drawWalkwaysAndFloor();

  for (const plat of marimbaPlatforms) {
    drawMarimbaPlatform(plat);
  }

  for (const pillar of pillars) {
    drawPillar(pillar);
  }

  drawConnectingPaths();
  drawParticleBeam();
  drawBeamSource();
  drawCollimator();
  drawTargetAperture();

  drawPlayer();
  drawAmbientMotes();
}

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
