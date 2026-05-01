const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const scoreEl = document.querySelector("#score");
const bestEl = document.querySelector("#best");
const livesEl = document.querySelector("#lives");
const waveEl = document.querySelector("#wave");
const overlay = document.querySelector("#overlay");
const startBtn = document.querySelector("#start");
const restartBtn = document.querySelector("#restart");
const joystick = document.querySelector("#joystick");
const stick = document.querySelector("#stick");

const keys = new Set();
const touchMove = { x: 0, y: 0, active: false };
const bestKey = "star-rush-best";
const player = { x: 120, y: 270, size: 30, vx: 0, vy: 0, lives: 3, shield: 0, rapid: 0, fireTimer: 0, invincible: 0 };
const bullets = [];
const enemies = [];
const enemyShots = [];
const powerups = [];
const particles = [];
const stars = [];

let best = Number(localStorage.getItem(bestKey) || 0);
let running = false;
let lastTime = 0;
let runId = 0;
let score = 0;
let wave = 1;
let enemyTimer = 0;
let powerTimer = 0;
let shake = 0;

bestEl.textContent = best;
resizeCanvas();
makeStars();
draw();

function resetGame() {
  runId += 1;
  const currentRun = runId;
  running = true;
  lastTime = performance.now();
  score = 0;
  wave = 1;
  enemyTimer = 0.2;
  powerTimer = 6;
  shake = 0;
  player.x = canvas.width * 0.16;
  player.y = canvas.height * 0.5;
  player.vx = 0;
  player.vy = 0;
  player.lives = 3;
  player.shield = 0;
  player.rapid = 0;
  player.fireTimer = 0;
  player.invincible = 1.2;
  bullets.length = 0;
  enemies.length = 0;
  enemyShots.length = 0;
  powerups.length = 0;
  particles.length = 0;
  updateHud();
  overlay.classList.add("hidden");
  requestAnimationFrame((time) => loop(time, currentRun));
}

function endGame() {
  running = false;
  best = Math.max(best, Math.floor(score));
  localStorage.setItem(bestKey, best);
  bestEl.textContent = best;
  overlay.querySelector("h1").textContent = "Mission Lost";
  overlay.querySelector("p").textContent = "You reached wave " + wave + " with " + Math.floor(score) + " points.";
  startBtn.textContent = "Try Again";
  overlay.classList.remove("hidden");
}

function update(dt) {
  wave = Math.floor(score / 850) + 1;
  score += dt * (18 + wave * 2);
  player.shield = Math.max(0, player.shield - dt);
  player.rapid = Math.max(0, player.rapid - dt);
  player.invincible = Math.max(0, player.invincible - dt);
  shake = Math.max(0, shake - dt * 18);

  movePlayer(dt);
  fireBullets(dt);
  spawnThings(dt);
  moveThings(dt);
  collideThings();
  updateHud();
}

function movePlayer(dt) {
  const keyX = (keys.has("ArrowRight") || keys.has("d") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("a") ? 1 : 0);
  const keyY = (keys.has("ArrowDown") || keys.has("s") ? 1 : 0) - (keys.has("ArrowUp") || keys.has("w") ? 1 : 0);
  const moveX = touchMove.active ? touchMove.x : keyX;
  const moveY = touchMove.active ? touchMove.y : keyY;
  const length = Math.hypot(moveX, moveY) || 1;
  player.vx += (moveX / length) * 1150 * dt;
  player.vy += (moveY / length) * 1150 * dt;
  player.vx *= 0.86;
  player.vy *= 0.86;
  player.x = clamp(player.x + player.vx * dt, player.size, canvas.width - player.size);
  player.y = clamp(player.y + player.vy * dt, player.size, canvas.height - player.size);
}

function fireBullets(dt) {
  player.fireTimer -= dt;
  const delay = player.rapid > 0 ? 0.09 : 0.18;
  if (player.fireTimer <= 0) {
    bullets.push({ x: player.x + 20, y: player.y - 6, vx: 660, vy: -18, r: 4 });
    bullets.push({ x: player.x + 20, y: player.y + 6, vx: 660, vy: 18, r: 4 });
    if (player.rapid > 0) bullets.push({ x: player.x + 24, y: player.y, vx: 730, vy: 0, r: 5 });
    player.fireTimer = delay;
  }
}

function spawnThings(dt) {
  enemyTimer -= dt;
  powerTimer -= dt;
  if (enemyTimer <= 0) {
    spawnEnemy();
    enemyTimer = Math.max(0.34, 1.1 - wave * 0.07) + Math.random() * 0.25;
  }
  if (powerTimer <= 0) {
    spawnPowerup();
    powerTimer = 8 + Math.random() * 5;
  }
}

function spawnEnemy() {
  const type = Math.random() < Math.min(0.18 + wave * 0.02, 0.42) ? "hunter" : "drone";
  enemies.push({
    type,
    x: canvas.width + 42,
    y: 44 + Math.random() * (canvas.height - 88),
    r: type === "hunter" ? 24 : 19,
    hp: type === "hunter" ? 3 : 2,
    speed: (type === "hunter" ? 112 : 150) + wave * 11,
    phase: Math.random() * Math.PI * 2,
    shot: 0.8 + Math.random() * 1.4,
  });
}

function spawnPowerup() {
  powerups.push({
    x: canvas.width + 30,
    y: 42 + Math.random() * (canvas.height - 84),
    r: 15,
    type: Math.random() > 0.5 ? "rapid" : "shield",
    pulse: 0,
  });
}

function moveThings(dt) {
  for (const star of stars) {
    star.x -= star.speed * dt;
    if (star.x < 0) {
      star.x = canvas.width;
      star.y = Math.random() * canvas.height;
    }
  }
  for (const bullet of bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
  }
  for (const enemy of enemies) {
    enemy.x -= enemy.speed * dt;
    enemy.y += Math.sin(performance.now() * 0.004 + enemy.phase) * (enemy.type === "hunter" ? 1.4 : 0.8);
    enemy.shot -= dt;
    if (enemy.shot <= 0 && enemy.x < canvas.width - 40) {
      enemyShots.push({ x: enemy.x - enemy.r, y: enemy.y, vx: -260 - wave * 12, vy: (player.y - enemy.y) * 0.45, r: 5 });
      enemy.shot = enemy.type === "hunter" ? 1.1 : 1.8;
    }
  }
  for (const shot of enemyShots) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
  }
  for (const powerup of powerups) {
    powerup.x -= 150 * dt;
    powerup.pulse += dt * 5;
  }
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  prune(bullets, (item) => item.x > canvas.width + 40 || item.y < -40 || item.y > canvas.height + 40);
  prune(enemyShots, (item) => item.x < -50 || item.y < -50 || item.y > canvas.height + 50);
  prune(enemies, (item) => item.x < -80);
  prune(powerups, (item) => item.x < -40);
  prune(particles, (item) => item.life <= 0);
}

function collideThings() {
  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    const enemy = enemies[i];
    for (let j = bullets.length - 1; j >= 0; j -= 1) {
      if (distance(enemy, bullets[j]) < enemy.r + bullets[j].r) {
        bullets.splice(j, 1);
        enemy.hp -= 1;
        burst(enemy.x, enemy.y, enemy.type === "hunter" ? "#b47cff" : "#ff4d6d", 8);
        if (enemy.hp <= 0) {
          score += enemy.type === "hunter" ? 160 : 95;
          burst(enemy.x, enemy.y, "#ffd84d", 24);
          enemies.splice(i, 1);
        }
        break;
      }
    }
  }

  for (let i = powerups.length - 1; i >= 0; i -= 1) {
    if (distance(player, powerups[i]) < player.size * 0.7 + powerups[i].r) {
      if (powerups[i].type === "rapid") player.rapid = 7;
      if (powerups[i].type === "shield") player.shield = 8;
      score += 60;
      burst(powerups[i].x, powerups[i].y, powerups[i].type === "rapid" ? "#ffd84d" : "#35d6ff", 20);
      powerups.splice(i, 1);
    }
  }

  if (player.invincible > 0 || player.shield > 0) return;
  for (const enemy of enemies) {
    if (distance(player, enemy) < player.size * 0.7 + enemy.r) return hurtPlayer();
  }
  for (const shot of enemyShots) {
    if (distance(player, shot) < player.size * 0.7 + shot.r) return hurtPlayer();
  }
}

function hurtPlayer() {
  player.lives -= 1;
  player.invincible = 1.5;
  shake = 1;
  enemyShots.length = 0;
  burst(player.x, player.y, "#ff4d6d", 34);
  if (player.lives <= 0) endGame();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 8, (Math.random() - 0.5) * shake * 8);
  drawSpace();
  for (const powerup of powerups) drawPowerup(powerup);
  for (const bullet of bullets) drawCircle(bullet.x, bullet.y, bullet.r, "#a6ff4d", 14);
  for (const shot of enemyShots) drawCircle(shot.x, shot.y, shot.r, "#ff4d6d", 12);
  for (const enemy of enemies) drawEnemy(enemy);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    drawCircle(p.x, p.y, p.size, p.color, 0);
  }
  ctx.globalAlpha = 1;
  drawPlayer();
  ctx.restore();
}

function drawSpace() {
  ctx.fillStyle = "#05070c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const star of stars) {
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = star.color;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(53, 214, 255, 0.07)";
  for (let x = (score * -0.25) % 70; x < canvas.width; x += 70) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.vy * 0.003);
  if (player.invincible > 0 && Math.floor(performance.now() / 90) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.shadowColor = "#35d6ff";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#35d6ff";
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-18, -18);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-18, 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#a6ff4d";
  ctx.fillRect(-10, -5, 15, 10);
  if (player.shield > 0) {
    ctx.strokeStyle = "rgba(53, 214, 255, 0.72)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 33, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemy(enemy) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.rotate(enemy.phase + performance.now() * 0.002);
  ctx.fillStyle = enemy.type === "hunter" ? "#b47cff" : "#ff4d6d";
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(-enemy.r, 0);
  ctx.lineTo(enemy.r * 0.5, -enemy.r * 0.85);
  ctx.lineTo(enemy.r, 0);
  ctx.lineTo(enemy.r * 0.5, enemy.r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPowerup(powerup) {
  const color = powerup.type === "rapid" ? "#ffd84d" : "#35d6ff";
  drawCircle(powerup.x, powerup.y, powerup.r + Math.sin(powerup.pulse) * 3, color, 18);
  ctx.fillStyle = "#071014";
  ctx.fillRect(powerup.x - 5, powerup.y - 5, 10, 10);
}

function drawCircle(x, y, r, color, glow) {
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 80 + Math.random() * 260;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.35 + Math.random() * 0.45, size: 2 + Math.random() * 3, color });
  }
}

function makeStars() {
  stars.length = 0;
  for (let i = 0; i < 90; i += 1) {
    stars.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: 1 + Math.random() * 2,
      speed: 35 + Math.random() * 190,
      alpha: 0.25 + Math.random() * 0.65,
      color: Math.random() > 0.82 ? "#35d6ff" : "#f4f7fb",
    });
  }
}

function updateHud() {
  scoreEl.textContent = Math.floor(score);
  livesEl.textContent = player.lives;
  waveEl.textContent = wave;
}

function loop(now, currentRun) {
  if (!running || currentRun !== runId) return;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  if (running) requestAnimationFrame((time) => loop(time, currentRun));
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const nextWidth = Math.max(320, Math.round(rect.width));
  const nextHeight = Math.max(320, Math.round(rect.height));
  if (canvas.width === nextWidth && canvas.height === nextHeight) return;
  const scaleX = nextWidth / canvas.width;
  const scaleY = nextHeight / canvas.height;
  canvas.width = nextWidth;
  canvas.height = nextHeight;
  player.x *= Number.isFinite(scaleX) ? scaleX : 1;
  player.y *= Number.isFinite(scaleY) ? scaleY : 1;
  player.x = clamp(player.x, player.size, canvas.width - player.size);
  player.y = clamp(player.y, player.size, canvas.height - player.size);
  makeStars();
  draw();
}

function updateJoystick(event) {
  const rect = joystick.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const max = rect.width * 0.28;
  const rawX = event.clientX - centerX;
  const rawY = event.clientY - centerY;
  const distanceValue = Math.min(max, Math.hypot(rawX, rawY));
  const angle = Math.atan2(rawY, rawX);
  const x = Math.cos(angle) * distanceValue;
  const y = Math.sin(angle) * distanceValue;
  touchMove.x = x / max;
  touchMove.y = y / max;
  stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
}

function resetJoystick() {
  touchMove.active = false;
  touchMove.x = 0;
  touchMove.y = 0;
  stick.style.transform = "translate(-50%, -50%)";
}

function prune(items, shouldRemove) {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (shouldRemove(items[i])) items.splice(i, 1);
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

window.addEventListener("keydown", (event) => {
  keys.add(event.key);
  if (event.key === " " && !running) resetGame();
});
window.addEventListener("keyup", (event) => keys.delete(event.key));
window.addEventListener("resize", resizeCanvas);
startBtn.addEventListener("click", resetGame);
restartBtn.addEventListener("click", resetGame);
joystick.addEventListener("pointerdown", (event) => {
  touchMove.active = true;
  joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});
joystick.addEventListener("pointermove", (event) => {
  if (touchMove.active) updateJoystick(event);
});
joystick.addEventListener("pointerup", resetJoystick);
joystick.addEventListener("pointercancel", resetJoystick);
