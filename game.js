(() => {
  "use strict";

  // Logical game resolution
  const GAME_WIDTH = 800;
  const GAME_HEIGHT = 600;
  const MAX_DELTA_TIME = 0.05;
  const STORAGE_KEY = "neonDriftSettings";

  const SPEED_PRESETS = {
    slow: 200,
    normal: 280,
    fast: 380,
  };

  // DOM references
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const fpsEl = document.getElementById("fps");
  const statusEl = document.getElementById("status");

  // Overlays
  const mainMenuEl = document.getElementById("mainMenu");
  const howToPlayOverlayEl = document.getElementById("howToPlayOverlay");
  const settingsOverlayEl = document.getElementById("settingsOverlay");
  const pauseOverlayEl = document.getElementById("overlay");

  // Menu & modal buttons
  const playBtn = document.getElementById("playBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const menuSoundBtn = document.getElementById("menuSoundBtn");
  const menuSoundLabel = document.getElementById("menuSoundLabel");
  const hudSoundBtn = document.getElementById("hudSoundBtn");
  const howToPlayBackBtn = document.getElementById("howToPlayBackBtn");
  const settingsBackBtn = document.getElementById("settingsBackBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const mainMenuBtn = document.getElementById("mainMenuBtn");

  // Settings controls
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeValue = document.getElementById("volumeValue");
  const difficultySelect = document.getElementById("difficultySelect");
  const gridToggle = document.getElementById("gridToggle");

  // Persisted settings
  const defaultSettings = {
    soundEnabled: true,
    volume: 70,
    difficulty: "normal",
    showGrid: true,
  };

  const settings = loadSettings();

  // Lightweight Web Audio sound effects (no external assets needed)
  let audioCtx = null;

  function ensureAudioContext() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration = 0.08, type = "sine", gainScale = 0.14) {
    if (!settings.soundEnabled || settings.volume <= 0) return;
    const context = ensureAudioContext();
    if (!context) return;

    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gainNode = context.createGain();
    const volume = (settings.volume / 100) * gainScale;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, now);
    gainNode.gain.setValueAtTime(volume, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    oscillator.connect(gainNode);
    gainNode.connect(context.destination);

    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function playClickSound() {
    playTone(520, 0.07, "triangle", 0.12);
  }

  function playStartSound() {
    playTone(440, 0.09, "triangle", 0.14);
    setTimeout(() => playTone(660, 0.14, "sine", 0.14), 70);
  }

  function loadSettings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return { ...defaultSettings };
      return { ...defaultSettings, ...JSON.parse(saved) };
    } catch {
      return { ...defaultSettings };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors (e.g., private browsing restrictions)
    }
  }

  // Input tracking
  const keys = new Set();

  // Game state
  // mode: "menu" | "howtoplay" | "settings" | "playing" | "paused"
  const state = {
    running: true,
    mode: "menu",
    score: 0,
    lastTime: 0,
    fpsTimer: 0,
    frameCount: 0,
    fps: 0,
    time: 0,
  };

  // Starter player entity
  const player = {
    x: GAME_WIDTH / 2 - 20,
    y: GAME_HEIGHT / 2 - 20,
    width: 40,
    height: 40,
    speed: SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal,
    color: "#38bdf8",
  };

  // Ambient floating particles for an attractive live menu & arena background
  const particles = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 97) % GAME_WIDTH,
    y: (i * 61) % GAME_HEIGHT,
    radius: 1.5 + (i % 3),
    speedY: 16 + (i % 5) * 9,
    speedX: ((i % 2 === 0 ? 1 : -1) * (4 + (i % 3) * 3)),
    alpha: 0.18 + (i % 4) * 0.12,
    hue: i % 3 === 0 ? "#c084fc" : "#38bdf8",
  }));

  function setupCanvas() {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = GAME_WIDTH * dpr;
    canvas.height = GAME_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    if (nextMode !== "playing") {
      keys.clear();
    }
    updateHud();
    updateOverlays();
  }

  function startGame() {
    playStartSound();
    resetPlayerPosition();
    state.score = 0;
    setMode("playing");
  }

  function resetPlayerPosition() {
    player.x = GAME_WIDTH / 2 - player.width / 2;
    player.y = GAME_HEIGHT / 2 - player.height / 2;
  }

  function resetGame() {
    state.score = 0;
    resetPlayerPosition();
    if (state.mode === "paused") {
      setMode("playing");
    } else {
      updateHud();
    }
  }

  function togglePause() {
    if (state.mode === "playing") {
      playClickSound();
      setMode("paused");
    } else if (state.mode === "paused") {
      playClickSound();
      setMode("playing");
    }
  }

  function toggleSound() {
    settings.soundEnabled = !settings.soundEnabled;
    saveSettings();
    syncSoundUI();
    if (settings.soundEnabled) {
      playClickSound();
    }
  }

  function syncSoundUI() {
    const on = settings.soundEnabled;
    menuSoundLabel.textContent = on ? "Sound: ON" : "Sound: OFF";
    menuSoundBtn.setAttribute("aria-pressed", String(on));
    menuSoundBtn.classList.toggle("muted", !on);
    hudSoundBtn.classList.toggle("muted", !on);
    hudSoundBtn.setAttribute("aria-label", on ? "Mute sound" : "Unmute sound");
    hudSoundBtn.title = on ? "Mute sound" : "Unmute sound";

    for (const btn of [menuSoundBtn, hudSoundBtn]) {
      const iconOn = btn.querySelector(".icon-sound-on");
      const iconOff = btn.querySelector(".icon-sound-off");
      iconOn.classList.toggle("hidden", !on);
      iconOff.classList.toggle("hidden", on);
    }
  }

  function syncSettingsUI() {
    volumeSlider.value = String(settings.volume);
    volumeValue.textContent = `${settings.volume}%`;
    difficultySelect.value = settings.difficulty;
    gridToggle.checked = settings.showGrid;
    player.speed = SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal;
    syncSoundUI();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    fpsEl.textContent = String(state.fps);

    const statusLabels = {
      menu: "Menu",
      howtoplay: "Help",
      settings: "Settings",
      playing: "Running",
      paused: "Paused",
    };
    statusEl.textContent = statusLabels[state.mode] || "Menu";
  }

  function updateOverlays() {
    mainMenuEl.classList.toggle("hidden", state.mode !== "menu");
    howToPlayOverlayEl.classList.toggle("hidden", state.mode !== "howtoplay");
    settingsOverlayEl.classList.toggle("hidden", state.mode !== "settings");
    pauseOverlayEl.classList.toggle("hidden", state.mode !== "paused");
  }

  function handleKeyDown(event) {
    const key = event.key.toLowerCase();
    const isPlaying = state.mode === "playing";
    const isPaused = state.mode === "paused";

    if (key === "escape" && !event.repeat) {
      if (state.mode === "howtoplay" || state.mode === "settings" || isPlaying || isPaused) {
        playClickSound();
        setMode("menu");
      }
      return;
    }

    if ((isPlaying || isPaused) && ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }

    if ((key === "p" || key === " ") && !event.repeat && (isPlaying || isPaused)) {
      togglePause();
      return;
    }

    if (key === "r" && !event.repeat && (isPlaying || isPaused)) {
      playClickSound();
      resetGame();
      return;
    }

    if (isPlaying) {
      keys.add(key);
    }
  }

  function handleKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function handleBlur() {
    keys.clear();
  }

  function updateParticles(dt) {
    for (const p of particles) {
      p.x += p.speedX * dt;
      p.y += p.speedY * dt;

      if (p.y > GAME_HEIGHT + 8) {
        p.y = -8;
        p.x = Math.random() * GAME_WIDTH;
      }
      if (p.x < -8) p.x = GAME_WIDTH + 8;
      if (p.x > GAME_WIDTH + 8) p.x = -8;
    }
  }

  function updatePlayer(dt) {
    let moveX = 0;
    let moveY = 0;

    if (keys.has("arrowleft") || keys.has("a")) moveX -= 1;
    if (keys.has("arrowright") || keys.has("d")) moveX += 1;
    if (keys.has("arrowup") || keys.has("w")) moveY -= 1;
    if (keys.has("arrowdown") || keys.has("s")) moveY += 1;

    if (moveX !== 0 && moveY !== 0) {
      const length = Math.hypot(moveX, moveY);
      moveX /= length;
      moveY /= length;
    }

    player.x += moveX * player.speed * dt;
    player.y += moveY * player.speed * dt;

    player.x = Math.max(0, Math.min(GAME_WIDTH - player.width, player.x));
    player.y = Math.max(0, Math.min(GAME_HEIGHT - player.height, player.y));
  }

  function update(dt) {
    state.time += dt;

    if (state.mode !== "paused") {
      updateParticles(dt);
    }

    if (state.mode === "playing") {
      updatePlayer(dt);
    }
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    gradient.addColorStop(0, "#080f1f");
    gradient.addColorStop(1, "#0b1120");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle moving ambient glow
    const glowX = GAME_WIDTH * 0.5 + Math.sin(state.time * 0.6) * 140;
    const glowY = GAME_HEIGHT * 0.4 + Math.cos(state.time * 0.45) * 60;
    const radial = ctx.createRadialGradient(glowX, glowY, 20, glowX, glowY, 280);
    radial.addColorStop(0, "rgba(56, 189, 248, 0.14)");
    radial.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  function drawGrid(spacing = 40) {
    if (!settings.showGrid) return;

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

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.hue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    ctx.save();
    ctx.shadowColor = "rgba(56, 189, 248, 0.65)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);
    ctx.restore();

    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.strokeRect(player.x, player.y, player.width, player.height);
  }

  function render() {
    drawBackground();
    drawGrid();
    drawParticles();

    if (state.mode === "playing" || state.mode === "paused") {
      drawPlayer();
    }
  }

  function gameLoop(timestamp) {
    if (!state.running) return;

    if (state.lastTime === 0) {
      state.lastTime = timestamp;
    }

    const dt = Math.min((timestamp - state.lastTime) / 1000, MAX_DELTA_TIME);
    state.lastTime = timestamp;

    state.frameCount += 1;
    state.fpsTimer += dt;
    if (state.fpsTimer >= 1) {
      state.fps = Math.round(state.frameCount / state.fpsTimer);
      state.frameCount = 0;
      state.fpsTimer = 0;
      fpsEl.textContent = String(state.fps);
    }

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  function bindEvents() {
    window.addEventListener("resize", setupCanvas);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    playBtn.addEventListener("click", startGame);

    howToPlayBtn.addEventListener("click", () => {
      playClickSound();
      setMode("howtoplay");
    });

    howToPlayBackBtn.addEventListener("click", () => {
      playClickSound();
      setMode("menu");
    });

    settingsBtn.addEventListener("click", () => {
      playClickSound();
      setMode("settings");
    });

    settingsBackBtn.addEventListener("click", () => {
      playClickSound();
      setMode("menu");
    });

    menuSoundBtn.addEventListener("click", toggleSound);
    hudSoundBtn.addEventListener("click", toggleSound);

    resumeBtn.addEventListener("click", () => {
      playClickSound();
      setMode("playing");
    });

    mainMenuBtn.addEventListener("click", () => {
      playClickSound();
      setMode("menu");
    });

    volumeSlider.addEventListener("input", () => {
      settings.volume = Number(volumeSlider.value);
      volumeValue.textContent = `${settings.volume}%`;
      saveSettings();
    });

    volumeSlider.addEventListener("change", () => {
      playClickSound();
    });

    difficultySelect.addEventListener("change", () => {
      settings.difficulty = difficultySelect.value;
      player.speed = SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal;
      saveSettings();
      playClickSound();
    });

    gridToggle.addEventListener("change", () => {
      settings.showGrid = gridToggle.checked;
      saveSettings();
      playClickSound();
    });
  }

  function init() {
    setupCanvas();
    syncSettingsUI();
    bindEvents();
    updateHud();
    updateOverlays();
    requestAnimationFrame(gameLoop);
  }

  init();
})();
