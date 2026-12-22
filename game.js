(() => {
  "use strict";

  // Logical game resolution
  const GAME_WIDTH = 800;
  const GAME_HEIGHT = 600;
  const MAX_DELTA_TIME = 0.05; // Clamp dt to prevent huge jumps when tabbing away

  // DOM references
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const fpsEl = document.getElementById("fps");
  const statusEl = document.getElementById("status");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlayTitle");
  const overlayMessageEl = document.getElementById("overlayMessage");

  // Input tracking
  const keys = new Set();

  // Game state
  const state = {
    running: true,
    paused: false,
    score: 0,
    lastTime: 0,
    fpsTimer: 0,
    frameCount: 0,
    fps: 0,
  };

  // Starter player entity
  const player = {
    x: GAME_WIDTH / 2 - 20,
    y: GAME_HEIGHT / 2 - 20,
    width: 40,
    height: 40,
    speed: 280, // pixels per second
    color: "#38bdf8",
  };

  function setupCanvas() {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = GAME_WIDTH * dpr;
    canvas.height = GAME_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resetGame() {
    state.score = 0;
    state.paused = false;
    player.x = GAME_WIDTH / 2 - player.width / 2;
    player.y = GAME_HEIGHT / 2 - player.height / 2;
    updateHud();
    updateOverlay();
  }

  function togglePause() {
    state.paused = !state.paused;
    updateHud();
    updateOverlay();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    fpsEl.textContent = String(state.fps);
    statusEl.textContent = state.paused ? "Paused" : "Running";
  }

  function updateOverlay() {
    if (state.paused) {
      overlayTitleEl.textContent = "Paused";
      overlayMessageEl.textContent = "Press P or Space to resume";
      overlayEl.classList.remove("hidden");
    } else {
      overlayEl.classList.add("hidden");
    }
  }

  function handleKeyDown(event) {
    const key = event.key.toLowerCase();

    if (
      ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)
    ) {
      event.preventDefault();
    }

    if ((key === "p" || key === " ") && !event.repeat) {
      togglePause();
      return;
    }

    if (key === "r" && !event.repeat) {
      resetGame();
      return;
    }

    keys.add(key);
  }

  function handleKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function handleBlur() {
    keys.clear();
  }

  function update(dt) {
    let moveX = 0;
    let moveY = 0;

    if (keys.has("arrowleft") || keys.has("a")) moveX -= 1;
    if (keys.has("arrowright") || keys.has("d")) moveX += 1;
    if (keys.has("arrowup") || keys.has("w")) moveY -= 1;
    if (keys.has("arrowdown") || keys.has("s")) moveY += 1;

    // Normalize diagonal movement
    if (moveX !== 0 && moveY !== 0) {
      const length = Math.hypot(moveX, moveY);
      moveX /= length;
      moveY /= length;
    }

    player.x += moveX * player.speed * dt;
    player.y += moveY * player.speed * dt;

    // Keep player within canvas bounds
    player.x = Math.max(0, Math.min(GAME_WIDTH - player.width, player.x));
    player.y = Math.max(0, Math.min(GAME_HEIGHT - player.height, player.y));
  }

  function drawGrid(spacing = 40) {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = spacing; x < GAME_WIDTH; x += spacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GAME_HEIGHT);
    }

    for (let y = spacing; y < GAME_HEIGHT; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(GAME_WIDTH, y);
    }

    ctx.stroke();
  }

  function render() {
    // Clear background
    ctx.fillStyle = "#0b1120";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Reference grid
    drawGrid();

    // Draw player
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);

    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.strokeRect(player.x, player.y, player.width, player.height);
  }

  function gameLoop(timestamp) {
    if (!state.running) return;

    if (state.lastTime === 0) {
      state.lastTime = timestamp;
    }

    const dt = Math.min((timestamp - state.lastTime) / 1000, MAX_DELTA_TIME);
    state.lastTime = timestamp;

    // FPS tracking (updated once per second)
    state.frameCount += 1;
    state.fpsTimer += dt;
    if (state.fpsTimer >= 1) {
      state.fps = Math.round(state.frameCount / state.fpsTimer);
      state.frameCount = 0;
      state.fpsTimer = 0;
      fpsEl.textContent = String(state.fps);
    }

    if (!state.paused) {
      update(dt);
    }

    render();
    requestAnimationFrame(gameLoop);
  }

  function init() {
    setupCanvas();
    window.addEventListener("resize", setupCanvas);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    updateHud();
    updateOverlay();
    requestAnimationFrame(gameLoop);
  }

  init();
})();
