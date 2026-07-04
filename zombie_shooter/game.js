// game.js - Core engine for Zombie Shooter
// ------------------------------------------------
// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Utility functions
const rand = (min, max) => Math.random() * (max - min) + min;

// Game state
let lastTime = 0;
let deltaTime = 0;
let score = 0;
let playerHealth = 100;
let zombies = [];
let bullets = [];
let level = 0;
let exp = 0;
const maxLevel = 10;
let bulletSpeed = 600;
let bulletRadius = 5;
let zombieBatch = 5; // number of zombies spawned each interval
let killsCount = 0; // total zombies killed
let rightMouseDown = false;
let gameOver = false;
let autoShootInterval = null; // auto‑shoot interval ID
// Restart button listener
const restartBtn = document.getElementById('restartBtn');
restartBtn.addEventListener('click', () => {
  // Reset game state
  playerHealth = 100;
  score = 0;
  exp = 0;
  level = 0;
  killsCount = 0;
  zombieBatch = 5;
  bullets = [];
  zombies = [];
  gameOver = false;
  // Hide overlay
  document.getElementById('gameOverOverlay').style.display = 'none';
  updateUI();
  // Restart the game loop
  animationId = requestAnimationFrame(gameLoop);
  // Restart auto‑shoot
  if (!autoShootInterval) {
    autoShootInterval = setInterval(fireBullet, 150);
  }
});

// UI elements
const scoreEl = document.getElementById('score');
const healthEl = document.getElementById('health');
function updateUI() {
  scoreEl.textContent = `Score: ${score}`;
  healthEl.textContent = `Health: ${playerHealth}`;
  const levelEl = document.getElementById('level');
  const expFill = document.getElementById('expFill');
  levelEl.textContent = `Level: ${level}`;
  const maxExp = level < maxLevel ? 100 * (1 + level) : 100 * (1 + maxLevel);
  expFill.style.width = `${Math.min(exp / maxExp, 1) * 100}%`;
}

// Player object
const player = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  radius: 20,
  speed: 300, // pixels per second
  angle: 0, // aiming direction in radians
};

// Input handling
const keys = {};
window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  player.angle = Math.atan2(my - player.y, mx - player.x);
});

// Event listeners for shooting
canvas.addEventListener('contextmenu', e => e.preventDefault()); // block context menu

let shootInterval = null;

canvas.addEventListener('mousedown', e => {
  if (e.button === 0) {
    // left click – single shot
    fireBullet();
  } else if (e.button === 2) {
    // right click – hold to continuously fire
    rightMouseDown = true;
    if (!shootInterval) {
      shootInterval = setInterval(fireBullet, 150); // fire every 150ms
    }
  }
});

// Start automatic shooting when the game begins
if (!autoShootInterval) {
  autoShootInterval = setInterval(fireBullet, 150);
}

canvas.addEventListener('mouseup', e => {
  if (e.button === 2) {
    rightMouseDown = false;
    if (shootInterval) {
      clearInterval(shootInterval);
      shootInterval = null;
    }
  }
});

// Also stop firing if mouse leaves canvas while right button held
canvas.addEventListener('mouseleave', () => {
  if (rightMouseDown) {
    rightMouseDown = false;
    if (shootInterval) {
      clearInterval(shootInterval);
      shootInterval = null;
    }
  }
});

function fireBullet() {
  const speed = bulletSpeed;
  const bullet = {
    x: player.x + Math.cos(player.angle) * player.radius,
    y: player.y + Math.sin(player.angle) * player.radius,
    vx: Math.cos(player.angle) * speed,
    vy: Math.sin(player.angle) * speed,
    radius: bulletRadius,
    life: 1.5, // seconds
  };
  bullets.push(bullet);
}

// Zombie class (simple constructor function)
function spawnZombie() {
  // spawn at random edge
  const edge = Math.floor(rand(0, 4)); // 0=top,1=right,2=bottom,3=left
  let x, y;
  if (edge === 0) { x = rand(0, canvas.width); y = -30; }
  else if (edge === 1) { x = canvas.width + 30; y = rand(0, canvas.height); }
  else if (edge === 2) { x = rand(0, canvas.width); y = canvas.height + 30; }
  else { x = -30; y = rand(0, canvas.height); }
  const zombie = {
    x,
    y,
    radius: 25,
    speed: 80 + rand(0, 40), // variable speed
    health: 2,
    // direction will be recomputed each frame towards player
  };
  zombies.push(zombie);
}

let spawnTimer = 0;
let spawnInterval = 2; // seconds, will decrease over time for difficulty

function update(dt) {
  // Player movement
  const dir = { x: 0, y: 0 };
  if (keys['w'] || keys['arrowup']) { dir.y -= 1; }
  if (keys['s'] || keys['arrowdown']) { dir.y += 1; }
  if (keys['a'] || keys['arrowleft']) { dir.x -= 1; }
  if (keys['d'] || keys['arrowright']) { dir.x += 1; }
  const len = Math.hypot(dir.x, dir.y);
  if (len > 0) {
    player.x += (dir.x / len) * player.speed * dt;
    player.y += (dir.y / len) * player.speed * dt;
    // keep inside bounds
    player.x = Math.min(Math.max(player.radius, canvas.width - player.radius), player.x);
    player.y = Math.min(Math.max(player.radius, canvas.height - player.radius), player.y);
  }

  // Update bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -50 || b.x > canvas.width + 50 || b.y < -50 || b.y > canvas.height + 50) {
      bullets.splice(i, 1);
    }
  }

  // Spawn zombies over time
  spawnTimer += dt;
  if (spawnTimer >= spawnInterval) {
    // Determine how many zombies we can spawn without exceeding max 15
    const maxZombies = 15;
    const currentCount = zombies.length;
    const availableSlots = maxZombies - currentCount;
    const toSpawn = Math.min(zombieBatch, Math.max(0, availableSlots));
    for (let i = 0; i < toSpawn; i++) {
      spawnZombie();
    }
    spawnTimer = 0;
    // gradually increase difficulty
    spawnInterval = Math.max(0.5, spawnInterval - 0.02);
  }

  // Update zombies
  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    // Move towards player
    const angle = Math.atan2(player.y - z.y, player.x - z.x);
    z.x += Math.cos(angle) * z.speed * dt;
    z.y += Math.sin(angle) * z.speed * dt;

    // Check collision with player
    const distToPlayer = Math.hypot(z.x - player.x, z.y - player.y);
    if (distToPlayer < z.radius + player.radius) {
      playerHealth -= 20;
      // remove zombie
      zombies.splice(i, 1);
      if (playerHealth <= 0) {
        endGame();
        return;
      }
      continue;
    }

    // Check collisions with bullets
    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      const dist = Math.hypot(z.x - b.x, z.y - b.y);
      if (dist < z.radius + b.radius) {
        z.health -= 1;
        bullets.splice(j, 1);
        if (z.health <= 0) {
          // death animation placeholder – add CSS class later if using DOM sprites
          zombies.splice(i, 1);
          // reward player
          score += 10;
          exp += 10;
          // increment kill count and possibly increase spawn batch
          killsCount++;
          if (killsCount % 5 === 0 && zombieBatch < 15) {
            zombieBatch++;
          }
          // check for level up
          const requiredExp = 100 * (1 + level);
          if (level < maxLevel && exp >= requiredExp) {
            level++;
            // increase bullet stats (speed and radius) by 2 per level
            bulletSpeed += 2;
            bulletRadius += 2;
            // carry over excess exp
            exp -= requiredExp;
          }
          break;
        }
      }
    }
  }

  updateUI();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw player (simple circle with gun direction line)
  ctx.fillStyle = '#4caf50';
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fill();
  // gun direction
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(player.x + Math.cos(player.angle) * (player.radius + 10),
             player.y + Math.sin(player.angle) * (player.radius + 10));
  ctx.stroke();

  // Draw bullets
  ctx.fillStyle = '#ffeb3b';
  bullets.forEach(b => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  });

  // Draw zombies
  ctx.fillStyle = '#d32f2f';
  zombies.forEach(z => {
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

let animationId;
function gameLoop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  deltaTime = (timestamp - lastTime) / 1000; // convert to seconds
  lastTime = timestamp;

  update(deltaTime);
  draw();

  animationId = requestAnimationFrame(gameLoop);
}

function endGame() {
  // Set game over flag
  gameOver = true;
  cancelAnimationFrame(animationId);
  // Clear auto‑shoot interval
  if (autoShootInterval) {
    clearInterval(autoShootInterval);
    autoShootInterval = null;
  }
  // Show Game Over overlay
  const overlay = document.getElementById('gameOverOverlay');
  if (overlay) {
    overlay.style.display = 'flex';
  }
}

// Start the loop
animationId = requestAnimationFrame(gameLoop);
