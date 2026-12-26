(() => {
  "use strict";

  // Logical arena resolution
  const GAME_WIDTH = 800;
  const GAME_HEIGHT = 600;
  const MAX_DELTA_TIME = 0.05;
  const ROUND_DURATION = 90; // 1:30 boxing round countdown
  const STORAGE_KEY = "ironRingSettings";

  const SPEED_PRESETS = {
    slow: 0.42,
    normal: 0.62,
    fast: 0.85,
  };

  // Ring trapezoid geometry in 2.5D elevated broadcast perspective
  const RING = {
    backLeft: 196,
    backRight: 604,
    backY: 274,
    frontLeft: 104,
    frontRight: 696,
    frontY: 462,
    apronHeight: 54,
    postHeightBack: 76,
    postHeightFront: 94,
    ropeRatios: [0.22, 0.44, 0.66, 0.88],
    ropeColors: ["#2563eb", "#f8fafc", "#f8fafc", "#dc2626"], // Bottom to top
  };

  // DOM references
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const levelEl = document.getElementById("level");
  const timerEl = document.getElementById("timer");
  const stanceEl = document.getElementById("stance");
  const fpsEl = document.getElementById("fps");
  const statusEl = document.getElementById("status");

  // Overlays
  const mainMenuEl = document.getElementById("mainMenu");
  const levelSelectOverlayEl = document.getElementById("levelSelectOverlay");
  const levelGridEl = document.getElementById("levelGrid");
  const howToPlayOverlayEl = document.getElementById("howToPlayOverlay");
  const settingsOverlayEl = document.getElementById("settingsOverlay");
  const pauseOverlayEl = document.getElementById("overlay");
  const gameOverOverlayEl = document.getElementById("gameOverOverlay");
  const resultBadgeEl = document.getElementById("resultBadge");
  const resultTitleEl = document.getElementById("resultTitle");
  const resultGradeEl = document.getElementById("resultGrade");
  const resultScoreEl = document.getElementById("resultScore");
  const resultBestEl = document.getElementById("resultBest");
  const resultBreakdownEl = document.getElementById("resultBreakdown");

  // Buttons
  const playBtn = document.getElementById("playBtn");
  const levelsBtn = document.getElementById("levelsBtn");
  const levelSelectBackBtn = document.getElementById("levelSelectBackBtn");
  const howToPlayBtn = document.getElementById("howToPlayBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const menuSoundBtn = document.getElementById("menuSoundBtn");
  const menuSoundLabel = document.getElementById("menuSoundLabel");
  const hudSoundBtn = document.getElementById("hudSoundBtn");
  const howToPlayBackBtn = document.getElementById("howToPlayBackBtn");
  const settingsBackBtn = document.getElementById("settingsBackBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const mainMenuBtn = document.getElementById("mainMenuBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const rematchBtn = document.getElementById("rematchBtn");
  const resultLevelsBtn = document.getElementById("resultLevelsBtn");
  const resultMenuBtn = document.getElementById("resultMenuBtn");

  // Settings controls
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeValue = document.getElementById("volumeValue");
  const difficultySelect = document.getElementById("difficultySelect");
  const effectsToggle = document.getElementById("effectsToggle");

  const defaultSettings = {
    soundEnabled: true,
    volume: 70,
    difficulty: "normal",
    effectsEnabled: true,
    bestScore: 0,
    unlockedLevels: ["training", "standard"],
  };

  const settings = loadSettings();

  // Lightweight Web Audio sound effects (bell & UI clicks)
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
    const osc = context.createOscillator();
    const gain = context.createGain();
    const vol = (settings.volume / 100) * gainScale;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playClickSound() {
    playTone(540, 0.06, "triangle", 0.12);
  }

  function playWhooshSound(heavy = false) {
    if (!settings.soundEnabled || settings.volume <= 0) return;
    const context = ensureAudioContext();
    if (!context) return;

    const now = context.currentTime;
    const duration = heavy ? 0.17 : 0.1;
    const bufferSize = Math.floor(context.sampleRate * duration);
    const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = context.createBufferSource();
    noise.buffer = buffer;

    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(heavy ? 360 : 720, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 120 : 260, now + duration);
    filter.Q.value = 1.6;

    const gain = context.createGain();
    const vol = (settings.volume / 100) * (heavy ? 0.24 : 0.16);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    noise.start(now);
  }

  // Procedural Web Audio looping background music (no external files needed)
  let musicTimerId = null;
  let musicStep = 0;

  function playMusicKick(context, vol) {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(vol * 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  function playMusicHat(context, vol) {
    const now = context.currentTime;
    const bufferSize = Math.floor(context.sampleRate * 0.045);
    const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2);
    }
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const hp = context.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 6500;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol * 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(context.destination);
    noise.start(now);
  }

  function playMusicBass(context, freq, vol, duration = 0.22) {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, now);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);
    gain.gain.setValueAtTime(vol * 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playMusicStep() {
    if (!settings.soundEnabled || settings.volume <= 0) return;
    if (state.mode === "paused") return;
    const context = ensureAudioContext();
    if (!context || context.state !== "running") return;

    const isFight = state.mode === "playing";
    const vol = (settings.volume / 100) * (isFight ? 0.52 : 0.24);
    const step = musicStep % 16;

    // Driving boxing arena beat pattern
    if (step % 4 === 0 || (isFight && step === 14)) {
      playMusicKick(context, vol);
    }
    if (step % 2 === 1 && isFight) {
      playMusicHat(context, vol);
    }

    // Minor key championship bass riff (A1, A1, C2, D2, A1, G1, F1, E1)
    const bassLine = [55, 55, 65.4, 73.4, 55, 49, 43.65, 41.2];
    if (step % 2 === 0) {
      playMusicBass(context, bassLine[(step / 2) % bassLine.length], vol, isFight ? 0.21 : 0.34);
    }

    musicStep += 1;
  }

  function startMusic() {
    if (musicTimerId !== null) return;
    if (!settings.soundEnabled || settings.volume <= 0) return;
    ensureAudioContext();
    musicTimerId = setInterval(playMusicStep, 230); // ~130 BPM eighth-note arena pulse
  }

  function stopMusic() {
    if (musicTimerId !== null) {
      clearInterval(musicTimerId);
      musicTimerId = null;
    }
  }

  function playBlockSound(isTimed = false) {
    playTone(isTimed ? 240 : 170, 0.08, "sine", isTimed ? 0.16 : 0.14);
    if (isTimed) {
      // Crisp bright guard-parry chime for a perfectly timed block
      playTone(880, 0.14, "triangle", 0.12);
    }
  }

  function playCounterSound() {
    playHitSound(true);
    playTone(523.25, 0.11, "triangle", 0.14);
    setTimeout(() => playTone(783.99, 0.16, "sine", 0.14), 55);
  }

  function playHitSound(heavy = false) {
    if (!settings.soundEnabled || settings.volume <= 0) return;
    const context = ensureAudioContext();
    if (!context) return;

    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(heavy ? 135 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (heavy ? 0.15 : 0.09));
    gain.gain.setValueAtTime((settings.volume / 100) * (heavy ? 0.34 : 0.22), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.1));
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + (heavy ? 0.17 : 0.11));
  }

  // Classic boxing ring bell chime on game start
  function playBellSound() {
    if (!settings.soundEnabled || settings.volume <= 0) return;
    const context = ensureAudioContext();
    if (!context) return;

    const now = context.currentTime;
    const freqs = [1180, 2340, 3120];
    freqs.forEach((f, idx) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      const vol = ((settings.volume / 100) * 0.16) / (idx + 1);
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9 - idx * 0.18);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now);
      osc.stop(now + 0.95);
    });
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
      // Ignore storage errors
    }
  }

  // Deterministic pseudo-random helper so crowd layout stays stable across frames
  function seededRandom(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // Map normalized ring coordinates (u, v in [0, 1]) to screen pixels
  function ringToScreen(u, v) {
    const leftX = RING.backLeft + (RING.frontLeft - RING.backLeft) * v;
    const rightX = RING.backRight + (RING.frontRight - RING.backRight) * v;
    return {
      x: leftX + (rightX - leftX) * u,
      y: RING.backY + (RING.frontY - RING.backY) * v,
    };
  }

  function postHeightAt(v) {
    return RING.postHeightBack + (RING.postHeightFront - RING.postHeightBack) * v;
  }

  // Generate tiered audience spectators once
  function createAudience() {
    const spectators = [];
    const shirtPalette = [
      "#1f2937", "#334155", "#7f1d1d", "#1e3a8a", "#3f3f46",
      "#4c1d95", "#0f766e", "#78350f", "#27272a", "#991b1b",
      "#1d4ed8", "#52525b", "#374151",
    ];
    const skinPalette = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac", "#b57c52"];
    let seed = 1;

    // Upper bowl rows (behind LED ribbon)
    for (let row = 0; row < 5; row += 1) {
      const y = 92 + row * 15;
      const scale = 0.56 + row * 0.04;
      const count = 48 + row * 2;
      for (let i = 0; i < count; i += 1) {
        const r = seededRandom(seed++);
        const x = (i / (count - 1)) * (GAME_WIDTH + 20) - 10 + (r - 0.5) * 10;
        spectators.push({
          layer: "upper",
          x,
          y: y + (seededRandom(seed++) - 0.5) * 4,
          scale,
          shirt: shirtPalette[Math.floor(seededRandom(seed++) * shirtPalette.length)],
          skin: skinPalette[Math.floor(seededRandom(seed++) * skinPalette.length)],
          phase: seededRandom(seed++) * Math.PI * 2,
          swayAmp: 0.7 + seededRandom(seed++) * 1.1,
          dim: 0.58 - (4 - row) * 0.08,
        });
      }
    }

    // Lower bowl back rows (below LED ribbon, behind ring)
    for (let row = 0; row < 4; row += 1) {
      const y = 198 + row * 19;
      const scale = 0.78 + row * 0.07;
      const count = 38;
      for (let i = 0; i < count; i += 1) {
        const x = (i / (count - 1)) * (GAME_WIDTH + 16) - 8 + (seededRandom(seed++) - 0.5) * 9;
        spectators.push({
          layer: "lower",
          x,
          y: y + (seededRandom(seed++) - 0.5) * 4,
          scale,
          shirt: shirtPalette[Math.floor(seededRandom(seed++) * shirtPalette.length)],
          skin: skinPalette[Math.floor(seededRandom(seed++) * skinPalette.length)],
          phase: seededRandom(seed++) * Math.PI * 2,
          swayAmp: 1.0 + seededRandom(seed++) * 1.5,
          dim: 0.28 - row * 0.04,
        });
      }
    }

    // Left and right ringside wings alongside the ring apron
    for (let row = 0; row < 6; row += 1) {
      const v = row / 5;
      const y = 278 + v * 238;
      const scale = 0.92 + v * 0.22;
      const leftEdge = RING.backLeft + (RING.frontLeft - RING.backLeft) * v;
      const rightEdge = RING.backRight + (RING.frontRight - RING.backRight) * v;

      // Left side crowd
      for (let x = 8; x < leftEdge - 28; x += 22) {
        spectators.push({
          layer: "wings",
          x: x + (seededRandom(seed++) - 0.5) * 8,
          y: y + (seededRandom(seed++) - 0.5) * 8,
          scale,
          shirt: shirtPalette[Math.floor(seededRandom(seed++) * shirtPalette.length)],
          skin: skinPalette[Math.floor(seededRandom(seed++) * skinPalette.length)],
          phase: seededRandom(seed++) * Math.PI * 2,
          swayAmp: 1.2 + seededRandom(seed++) * 1.5,
          dim: 0.22,
        });
      }

      // Right side crowd
      for (let x = rightEdge + 30; x < GAME_WIDTH - 4; x += 22) {
        spectators.push({
          layer: "wings",
          x: x + (seededRandom(seed++) - 0.5) * 8,
          y: y + (seededRandom(seed++) - 0.5) * 8,
          scale,
          shirt: shirtPalette[Math.floor(seededRandom(seed++) * shirtPalette.length)],
          skin: skinPalette[Math.floor(seededRandom(seed++) * skinPalette.length)],
          phase: seededRandom(seed++) * Math.PI * 2,
          swayAmp: 1.2 + seededRandom(seed++) * 1.5,
          dim: 0.22,
        });
      }
    }

    return spectators;
  }

  // Generate subtle floating dust/haze motes inside the light beams
  function createDustMotes() {
    return Array.from({ length: 48 }, (_, i) => ({
      x: 130 + seededRandom(i * 11 + 3) * 540,
      y: 60 + seededRandom(i * 17 + 9) * 390,
      radius: 0.9 + seededRandom(i * 23 + 5) * 1.8,
      vx: (seededRandom(i * 29 + 7) - 0.5) * 16,
      vy: 6 + seededRandom(i * 31 + 2) * 14,
      alpha: 0.14 + seededRandom(i * 37 + 1) * 0.26,
    }));
  }

  const audience = createAudience();
  const dustMotes = createDustMotes();
  const flashes = [];
  const impactSparks = [];
  const shockwaves = [];
  const callouts = [];
  let flashTimer = 0.25;
  let screenShake = 0;
  let damageFlash = 0;
  let hitstopTimer = 0;

  // Input tracking
  const keys = new Set();

  // Game state
  // mode: "menu" | "howtoplay" | "settings" | "playing" | "paused" | "gameover"
  const state = {
    running: true,
    mode: "menu",
    score: 0,
    lastTime: 0,
    fpsTimer: 0,
    frameCount: 0,
    fps: 0,
    time: 0,
    winner: null,
    level: "standard",
    matchTime: 0,
    timeRemaining: ROUND_DURATION,
    lastCountdownTick: ROUND_DURATION,
    endReason: "KO",
    streak: 0,
    maxStreak: 0,
    perfectBlocks: 0,
    lateBlocks: 0,
    hitsTaken: 0,
    countersLanded: 0,
    punchesThrown: 0,
    punchesLanded: 0,
    blockPoints: 0,
    counterPoints: 0,
    hitPoints: 0,
  };

  function getScoreMultiplier() {
    if (state.streak >= 10) return 2.5;
    if (state.streak >= 7) return 2.0;
    if (state.streak >= 4) return 1.5;
    if (state.streak >= 2) return 1.25;
    return 1.0;
  }

  function awardPoints(basePoints, category) {
    const mult = getScoreMultiplier();
    const earned = Math.round(basePoints * mult);
    state.score += earned;
    if (category === "block") state.blockPoints += earned;
    if (category === "counter") state.counterPoints += earned;
    if (category === "hit") state.hitPoints += earned;
    scoreEl.textContent = String(state.score);
    return { earned, mult };
  }

  function incrementStreak() {
    state.streak += 1;
    if (state.streak > state.maxStreak) {
      state.maxStreak = state.streak;
    }
  }

  // Health & timed blocking constants
  const MAX_HP = 100;
  const TIMED_BLOCK_WINDOW = 0.42; // Default seconds after pressing Space where block avoids 100% damage
  const LATE_BLOCK_CHIP_RATIO = 0.35; // Default holding Space too early leaks 35% chip damage

  const LEVEL_CONFIGS = {
    training: {
      id: "training",
      label: "Level 1: Training",
      roundDuration: 0,
      timed: false,
      staticArena: true,
      unlimitedPractice: true,
      timedBlockWindow: 0.64,
      chipRatio: 0.0,
      counterWindow: 1.65,
      punchSpeed: 0.78, // Slower, easier opponent attacks
      aiSpeedMult: 0.55,
      cooldownMin: 1.35,
      cooldownMax: 2.1,
      blockChance: 0.12,
    },
    standard: {
      id: "standard",
      label: "Championship",
      roundDuration: ROUND_DURATION,
      timed: true,
      staticArena: true,
      unlimitedPractice: false,
      timedBlockWindow: TIMED_BLOCK_WINDOW,
      chipRatio: LATE_BLOCK_CHIP_RATIO,
      counterWindow: 1.35,
      punchSpeed: 1.0,
      aiSpeedMult: 1.0,
      cooldownMin: null,
      cooldownMax: null,
      blockChance: null,
    },
    challenge: {
      id: "challenge",
      label: "Level 2: Challenge",
      roundDuration: 60,
      timed: true,
      staticArena: false, // Shifting stage geometry enabled
      unlimitedPractice: false,
      timedBlockWindow: 0.26, // Tighter timing requirement
      chipRatio: 0.5,
      counterWindow: 0.85,
      punchSpeed: 1.28, // Faster opponent attacks
      aiSpeedMult: 1.25,
      cooldownMin: 0.28,
      cooldownMax: 0.65,
      blockChance: 0.5,
    },
  };

  function getLevel() {
    return LEVEL_CONFIGS[state.level] || LEVEL_CONFIGS.standard;
  }

  const PUNCH_DAMAGE = {
    jab: 9,
    cross: 14,
    hook: 16,
    uppercut: 18,
  };

  // Distinct visual palettes for Player (Red Corner) and AI Opponent (Blue Corner)
  const PLAYER_PALETTE = {
    skinMain: "#d89a66",
    skinShade: "#b97947",
    headSkin: "#e0ac78",
    hair: "#111827",
    band: "#fbbf24",
    trunkMain: "#991b1b",
    trunkStripe: "#fbbf24",
    waistMain: "#f59e0b",
    waistPatch: "#fef3c7",
    bootMain: "#b91c1c",
    bootDark: "#991b1b",
    bootHighlight: "#ef4444",
    gloveMain: "#dc2626",
    gloveRear: "#b91c1c",
    gloveShade: "#7f1d1d",
    cuffTrim: "#fbbf24",
    trailHeavy: "#fde047",
    trailAccent: "rgba(239, 68, 68, 0.72)",
    ringAccent: "rgba(56, 189, 248, 0.58)",
  };

  const OPPONENT_PALETTE = {
    skinMain: "#9c6644",
    skinShade: "#7f4f24",
    headSkin: "#a47148",
    hair: "#090d16",
    band: "#38bdf8",
    trunkMain: "#1e3a8a",
    trunkStripe: "#e2e8f0",
    waistMain: "#3b82f6",
    waistPatch: "#e0f2fe",
    bootMain: "#1d4ed8",
    bootDark: "#1e3a8a",
    bootHighlight: "#3b82f6",
    gloveMain: "#2563eb",
    gloveRear: "#1d4ed8",
    gloveShade: "#1e3a8a",
    cuffTrim: "#38bdf8",
    trailHeavy: "#7dd3fc",
    trailAccent: "rgba(59, 130, 246, 0.72)",
    ringAccent: "rgba(248, 113, 113, 0.55)",
  };

  const PUNCH_DURATIONS = {
    jab: 0.28,
    cross: 0.36,
    hook: 0.42,
    uppercut: 0.46,
  };

  const PUNCH_REACH = {
    jab: 0.19,
    cross: 0.22,
    hook: 0.195,
    uppercut: 0.18,
  };

  const AI_PRESETS = {
    slow: { speedFactor: 0.58, cooldownMin: 0.95, cooldownMax: 1.75, blockChance: 0.22 },
    normal: { speedFactor: 0.78, cooldownMin: 0.58, cooldownMax: 1.25, blockChance: 0.36 },
    fast: { speedFactor: 0.98, cooldownMin: 0.35, cooldownMax: 0.85, blockChance: 0.52 },
  };

  // Player boxer positioned in normalized ring coordinates (u, v in [0, 1])
  const player = {
    name: "player",
    u: 0.34,
    v: 0.58,
    hp: MAX_HP,
    displayHp: MAX_HP,
    speed: SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal,
    facing: 1,
    bobPhase: 0,
    moving: false,
    blocking: false,
    action: "idle", // "idle" | "walk" | "block" | "jab" | "cross" | "hook" | "uppercut" | "hit"
    actionTimer: 0,
    actionDuration: 0,
    hitRegistered: false,
    comboNext: "jab",
    comboWindow: 0,
    queuedPunch: null,
    blockStartedAt: -10,
  };

  // AI opponent boxer in the blue corner
  const opponent = {
    name: "opponent",
    u: 0.68,
    v: 0.56,
    hp: MAX_HP,
    displayHp: MAX_HP,
    speed: (SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal) * 0.78,
    facing: -1,
    bobPhase: 1.7,
    moving: false,
    blocking: false,
    action: "idle",
    actionTimer: 0,
    actionDuration: 0,
    hitRegistered: false,
    aiState: "circle", // "approach" | "circle" | "retreat" | "block"
    aiTimer: 0.8,
    attackCooldown: 1.0,
    strafeDir: 1,
    comboQueue: [],
    blockDuration: 0,
    counterWindow: 0,
    counterMax: 0.9,
    counterReason: "",
    attackTelegraphHit: false,
  };

  function isPunchAction(action) {
    return (
      action === "jab" ||
      action === "cross" ||
      action === "hook" ||
      action === "uppercut"
    );
  }

  function isPunching() {
    return isPunchAction(player.action);
  }

  function spawnImpactSparks(u, v, heightOffset, color, count = 8) {
    // Cap active particles for consistent frame rate
    if (impactSparks.length > 90) {
      impactSparks.splice(0, impactSparks.length - 90);
    }
    const pos = ringToScreen(u, v);
    const baseY = pos.y - heightOffset;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 75 + Math.random() * 140;
      impactSparks.push({
        x: pos.x,
        y: baseY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        life: 0.18 + Math.random() * 0.14,
        maxLife: 0.32,
        size: 2.2 + Math.random() * 3,
        color,
      });
    }
  }

  function spawnCallout(u, v, heightOffset, text, color, scale = 1) {
    const pos = ringToScreen(u, v);
    callouts.push({
      x: pos.x,
      y: pos.y - heightOffset,
      vy: -42,
      text,
      color,
      life: 0.82,
      maxLife: 0.82,
      scale,
    });
  }

  function openCounterWindow(fighter, duration, reason) {
    fighter.counterWindow = Math.max(fighter.counterWindow, duration);
    fighter.counterMax = Math.max(fighter.counterWindow, duration);
    fighter.counterReason = reason;
  }

  function spawnShockwave(u, v, heightOffset, color, maxRadius = 64) {
    const pos = ringToScreen(u, v);
    shockwaves.push({
      x: pos.x,
      y: pos.y - heightOffset,
      radius: 10,
      maxRadius,
      life: 0.26,
      maxLife: 0.26,
      color,
    });
  }

  function startFighterPunch(fighter, type) {
    const isPlayerCounter =
      fighter.name === "player" && opponent.counterWindow > 0;

    fighter.blocking = false;
    fighter.action = type;
    fighter.actionTimer = 0;
    // Counterpunches snap out faster; AI punch speed scales with current level
    const level = getLevel();
    const baseDuration = PUNCH_DURATIONS[type];
    fighter.actionDuration = isPlayerCounter
      ? baseDuration * 0.8
      : fighter.name === "opponent"
        ? baseDuration / level.punchSpeed
        : baseDuration;
    fighter.hitRegistered = false;
    fighter.isCounterAttack = isPlayerCounter;

    if (isPlayerCounter) {
      // Lunge slightly forward toward the open opponent so counters connect reliably
      const du = opponent.u - player.u;
      const dist = Math.abs(du);
      if (dist > 0.11 && dist < 0.34) {
        player.u += Math.sign(du) * Math.min(0.065, dist - 0.105);
        player.u = Math.max(0.08, Math.min(0.92, player.u));
      }
      // Match vertical depth slightly so counter feels magnetic and fair
      const dv = opponent.v - player.v;
      if (Math.abs(dv) > 0.02 && Math.abs(dv) < 0.22) {
        player.v += Math.sign(dv) * Math.min(0.06, Math.abs(dv));
        player.v = Math.max(0.1, Math.min(0.9, player.v));
      }
    }

    if (fighter.name === "player") {
      state.punchesThrown += 1;
    }
    if (fighter.name === "opponent") {
      fighter.counterWindow = 0;
      fighter.attackTelegraphHit = false;
    }
    playWhooshSound(type !== "jab" || isPlayerCounter);
  }

  function triggerPunch(requestedType) {
    if (state.mode !== "playing" || player.action === "hit") return;

    let type = requestedType;
    if (type === "combo") {
      type = player.comboWindow > 0 ? player.comboNext : "jab";
    }

    // Allow instant block-cancel into counterattack when counter window is open
    if (isPunching()) {
      const progress = player.actionTimer / player.actionDuration;
      if (progress > 0.45) {
        player.queuedPunch = type;
      }
      return;
    }

    // Ensure player is facing opponent before throwing counterattack
    if (opponent.counterWindow > 0) {
      player.facing = opponent.u >= player.u ? 1 : -1;
    }

    startFighterPunch(player, type);
    player.comboWindow = 0.65;
    player.comboNext = type === "jab" ? "cross" : "jab";
    updateStanceHud();
  }

  function updateStanceHud() {
    if (!stanceEl) return;
    const labels = {
      idle: "Idle",
      walk: "Footwork",
      block: "Blocking",
      jab: "Left Punch!",
      cross: "Right Punch!",
      hook: "Hook!",
      uppercut: "Uppercut!",
      hit: "Staggered",
    };
    stanceEl.textContent = labels[player.action] || "Idle";
  }

  function setupCanvas() {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const targetW = Math.round(GAME_WIDTH * dpr);
    const targetH = Math.round(GAME_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    if (nextMode !== "playing") {
      keys.clear();
      player.moving = false;
    }
    updateHud();
    updateOverlays();
  }

  function startGame(levelId = "standard") {
    state.level = LEVEL_CONFIGS[levelId] ? levelId : "standard";
    playBellSound();
    resetPlayerPosition();
    state.score = 0;
    setMode("playing");
  }

  function resetPlayerPosition() {
    player.u = 0.34;
    player.v = 0.58;
    player.hp = MAX_HP;
    player.displayHp = MAX_HP;
    player.facing = 1;
    player.moving = false;
    player.blocking = false;
    player.action = "idle";
    player.actionTimer = 0;
    player.actionDuration = 0;
    player.hitRegistered = false;
    player.comboNext = "jab";
    player.comboWindow = 0;
    player.queuedPunch = null;
    player.blockStartedAt = -10;

    opponent.u = 0.68;
    opponent.v = 0.56;
    opponent.hp = MAX_HP;
    opponent.displayHp = MAX_HP;
    opponent.facing = -1;
    opponent.moving = false;
    opponent.blocking = false;
    opponent.action = "idle";
    opponent.actionTimer = 0;
    opponent.actionDuration = 0;
    opponent.hitRegistered = false;
    opponent.aiState = "circle";
    opponent.aiTimer = 0.7;
    opponent.attackCooldown = 0.9;
    opponent.comboQueue = [];
    opponent.blockDuration = 0;
    opponent.counterWindow = 0;
    opponent.counterMax = 0.9;
    opponent.counterReason = "";
    opponent.strafeDir = Math.random() < 0.5 ? 1 : -1;

    const level = getLevel();
    state.winner = null;
    state.matchTime = 0;
    state.timeRemaining = level.timed ? level.roundDuration : 0;
    state.lastCountdownTick = level.timed ? level.roundDuration : 0;
    state.endReason = "KO";
    state.streak = 0;
    state.maxStreak = 0;
    state.perfectBlocks = 0;
    state.lateBlocks = 0;
    state.hitsTaken = 0;
    state.countersLanded = 0;
    state.punchesThrown = 0;
    state.punchesLanded = 0;
    state.blockPoints = 0;
    state.counterPoints = 0;
    state.hitPoints = 0;

    impactSparks.length = 0;
    shockwaves.length = 0;
    callouts.length = 0;
    screenShake = 0;
    damageFlash = 0;
    hitstopTimer = 0;
    updateStanceHud();
  }

  function computePerformanceGrade(totalScore, accuracy, defenseRate, won) {
    if (won && totalScore >= 1800 && accuracy >= 65 && defenseRate >= 60) return "S";
    if (won && totalScore >= 1200) return "A";
    if (won || totalScore >= 750) return "B";
    if (totalScore >= 350) return "C";
    return "D";
  }

  function formatTime(seconds) {
    const clamped = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }

  function updateTimerHud() {
    if (timerEl) {
      timerEl.textContent = getLevel().timed ? formatTime(state.timeRemaining) : "∞";
    }
  }

  function triggerKnockout(winner, reason = "KO") {
    state.winner = winner;
    state.endReason = reason;
    const won = winner === "player";
    const isDraw = winner === "draw";
    playBellSound();
    setTimeout(playBellSound, 260);
    setTimeout(playBellSound, 520);

    const accuracy =
      state.punchesThrown > 0
        ? Math.min(100, Math.round((state.punchesLanded / state.punchesThrown) * 100))
        : 0;
    const totalDefended = state.perfectBlocks + state.lateBlocks;
    const defenseAttempts = totalDefended + state.hitsTaken;
    const defenseRate =
      defenseAttempts > 0 ? Math.round((totalDefended / defenseAttempts) * 100) : 100;

    // Performance bonuses awarded at match end
    const hpBonus = won ? Math.round(player.hp) * 5 : 0;
    const accuracyBonus = Math.round(accuracy * 3);
    const defenseBonus = Math.round(defenseRate * 2);
    const speedBonus = won && reason === "KO" ? Math.round(Math.max(0, 60 - state.matchTime) * 4) : 0;
    const perfBonus = hpBonus + accuracyBonus + defenseBonus + speedBonus;

    state.score += perfBonus;
    scoreEl.textContent = String(state.score);

    const isNewBest = state.score > (settings.bestScore || 0);
    if (isNewBest) {
      settings.bestScore = state.score;
      saveSettings();
    }

    // Unlock Level 3: Challenge upon winning Level 2: Championship
    if (won && state.level === "standard") {
      if (!Array.isArray(settings.unlockedLevels)) {
        settings.unlockedLevels = ["training", "standard"];
      }
      if (!settings.unlockedLevels.includes("challenge")) {
        settings.unlockedLevels.push("challenge");
        saveSettings();
      }
    }

    const grade = computePerformanceGrade(state.score, accuracy, defenseRate, won);

    const LEVEL_ORDER = ["training", "standard", "challenge"];
    const currentIdx = LEVEL_ORDER.indexOf(state.level);
    const nextLevelId = currentIdx >= 0 && currentIdx < LEVEL_ORDER.length - 1
      ? LEVEL_ORDER[currentIdx + 1]
      : null;

    if (reason === "TIME") {
      resultBadgeEl.textContent = isDraw
        ? "Split Draw"
        : won
          ? "Level Completed • Decision"
          : "Game Over • Decision";
      resultTitleEl.textContent = isDraw ? "DRAW!" : won ? "LEVEL COMPLETED!" : "GAME OVER";
    } else {
      resultBadgeEl.textContent = won ? "Level Completed • Knockout" : "Game Over • Knocked Out";
      resultTitleEl.textContent = won ? "LEVEL COMPLETED!" : "GAME OVER";
    }

    if (nextLevelBtn) {
      const canAdvance = won && nextLevelId && isLevelUnlocked(nextLevelId);
      nextLevelBtn.classList.toggle("hidden", !canAdvance);
      if (canAdvance) {
        nextLevelBtn.dataset.nextLevel = nextLevelId;
        nextLevelBtn.textContent = `Next Level: ${LEVEL_CONFIGS[nextLevelId].label}`;
      }
      rematchBtn.classList.toggle("btn-primary", !canAdvance);
    }
    resultGradeEl.textContent = grade;
    resultGradeEl.className = `grade-badge grade-${grade.toLowerCase()}`;
    resultScoreEl.textContent = String(state.score);
    resultBestEl.textContent = isNewBest ? "★ NEW BEST!" : `Best: ${settings.bestScore}`;

    resultBreakdownEl.innerHTML = [
      `<div class="stat-tile highlight"><span class="stat-name">Timed Blocks</span><span class="stat-val">${state.perfectBlocks} (+${state.blockPoints})</span></div>`,
      `<div class="stat-tile highlight"><span class="stat-name">Counters</span><span class="stat-val">${state.countersLanded} (+${state.counterPoints})</span></div>`,
      `<div class="stat-tile"><span class="stat-name">Accuracy</span><span class="stat-val">${accuracy}%</span></div>`,
      `<div class="stat-tile"><span class="stat-name">Defense Rate</span><span class="stat-val">${defenseRate}%</span></div>`,
      `<div class="stat-tile"><span class="stat-name">Best Streak</span><span class="stat-val">${state.maxStreak}</span></div>`,
      `<div class="stat-tile"><span class="stat-name">HP Bonus</span><span class="stat-val">+${hpBonus}</span></div>`,
      `<div class="stat-tile bonus" style="grid-column: 1 / -1;"><span class="stat-name">Total Performance Bonus (Acc / Def / Speed)</span><span class="stat-val">+${perfBonus}</span></div>`,
    ].join("");

    setMode("gameover");
  }

  function resetGame() {
    state.score = 0;
    resetPlayerPosition();
    if (state.mode === "paused" || state.mode === "gameover") {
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
      startMusic();
    } else {
      stopMusic();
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
      btn.querySelector(".icon-sound-on").classList.toggle("hidden", !on);
      btn.querySelector(".icon-sound-off").classList.toggle("hidden", on);
    }
  }

  function syncSettingsUI() {
    volumeSlider.value = String(settings.volume);
    volumeValue.textContent = `${settings.volume}%`;
    difficultySelect.value = settings.difficulty;
    effectsToggle.checked = settings.effectsEnabled;
    player.speed = SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal;
    syncSoundUI();
  }

  function isLevelUnlocked(levelId) {
    const unlocked = Array.isArray(settings.unlockedLevels)
      ? settings.unlockedLevels
      : ["training", "standard"];
    return unlocked.includes(levelId);
  }

  function renderLevelSelect() {
    if (!levelGridEl) return;
    const cards = [
      {
        id: "training",
        num: "Level 1",
        title: "Training",
        meta: "Easy • Static Arena • ∞ Practice",
        lockHint: "",
      },
      {
        id: "standard",
        num: "Level 2",
        title: "Championship",
        meta: "Normal • 1:30 Clock • Win to unlock Lvl 3",
        lockHint: "",
      },
      {
        id: "challenge",
        num: "Level 3",
        title: "Challenge",
        meta: "Hard • Shifting Stage • 1:00 Clock",
        lockHint: "Win Level 2 to Unlock",
      },
    ];

    levelGridEl.innerHTML = "";
    for (const card of cards) {
      const unlocked = isLevelUnlocked(card.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `level-card ${unlocked ? "unlocked" : "locked"}`;
      btn.disabled = !unlocked;

      const lockSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
      const statusHtml = unlocked
        ? `<span class="level-status unlocked">Unlocked</span>`
        : `<span class="level-status locked">${lockSvg} Locked</span>`;

      btn.innerHTML = `
        <span class="level-number">${card.num}</span>
        <span class="level-title">${card.title}</span>
        <span class="level-meta">${unlocked ? card.meta : card.lockHint}</span>
        ${statusHtml}
      `;

      if (unlocked) {
        btn.addEventListener("click", () => startGame(card.id));
      }
      levelGridEl.appendChild(btn);
    }
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    if (levelEl) {
      levelEl.textContent = state.mode === "playing" || state.mode === "paused" || state.mode === "gameover"
        ? getLevel().label
        : "Menu";
    }
    updateTimerHud();
    fpsEl.textContent = String(state.fps);
    updateStanceHud();
    const labels = {
      menu: "Arena",
      levels: "Levels",
      howtoplay: "Help",
      settings: "Settings",
      playing: "In Ring",
      paused: "Paused",
      gameover: "KO",
    };
    statusEl.textContent = labels[state.mode] || "Arena";
  }

  function updateOverlays() {
    mainMenuEl.classList.toggle("hidden", state.mode !== "menu");
    if (levelSelectOverlayEl) {
      levelSelectOverlayEl.classList.toggle("hidden", state.mode !== "levels");
      if (state.mode === "levels") renderLevelSelect();
    }
    howToPlayOverlayEl.classList.toggle("hidden", state.mode !== "howtoplay");
    settingsOverlayEl.classList.toggle("hidden", state.mode !== "settings");
    pauseOverlayEl.classList.toggle("hidden", state.mode !== "paused");
    gameOverOverlayEl.classList.toggle("hidden", state.mode !== "gameover");
  }

  function handleKeyDown(event) {
    const key = event.key.toLowerCase();
    const isPlaying = state.mode === "playing";
    const isPaused = state.mode === "paused";

    if (key === "escape" && !event.repeat) {
      if (state.mode !== "menu") {
        playClickSound();
        setMode("menu");
      }
      return;
    }

    if ((isPlaying || isPaused) && ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }

    if (key === "p" && !event.repeat && (isPlaying || isPaused)) {
      togglePause();
      return;
    }

    if (key === "r" && !event.repeat && (isPlaying || isPaused || state.mode === "gameover")) {
      playClickSound();
      resetGame();
      return;
    }

    if (isPlaying) {
      if (key === "j" && !event.repeat) {
        triggerPunch("jab");
        return;
      }

      if (key === "k" && !event.repeat) {
        triggerPunch("cross");
        return;
      }

      if (key === " " && !event.repeat && !player.blocking && !isPunching()) {
        player.blockStartedAt = state.time;
        playBlockSound();
      }

      keys.add(key);
    }
  }

  function handleKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function handleBlur() {
    keys.clear();
  }

  function updateFlashes(dt) {
    if (settings.effectsEnabled) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        flashTimer = 0.08 + Math.random() * 0.24;
        if (audience.length > 0) {
          const seat = audience[Math.floor(Math.random() * audience.length)];
          flashes.push({
            x: seat.x,
            y: seat.y - 6 * seat.scale,
            life: 0.28 + Math.random() * 0.14,
            maxLife: 0.42,
            size: 8 + Math.random() * 14,
          });
        }
      }
    }

    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) flashes.splice(i, 1);
    }
  }

  function updateDust(dt) {
    for (const m of dustMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y > 460) {
        m.y = 55;
        m.x = 140 + Math.random() * 520;
      }
      if (m.x < 100) m.x = 700;
      if (m.x > 700) m.x = 100;
    }
  }

  function updateSparks(dt) {
    for (let i = impactSparks.length - 1; i >= 0; i -= 1) {
      const sp = impactSparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 260 * dt;
      sp.life -= dt;
      if (sp.life <= 0) impactSparks.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = 10 + (sw.maxRadius - 10) * (1 - Math.pow(1 - t, 3));
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }
    for (let i = callouts.length - 1; i >= 0; i -= 1) {
      const c = callouts[i];
      c.y += c.vy * dt;
      c.vy *= 0.94;
      c.life -= dt;
      if (c.life <= 0) callouts.splice(i, 1);
    }
    if (screenShake > 0) {
      screenShake = Math.max(0, screenShake - dt * 28);
    }
    if (damageFlash > 0) {
      damageFlash = Math.max(0, damageFlash - dt * 2.6);
    }

    // Smoothly catch up trailing HP damage bar
    player.displayHp += (player.hp - player.displayHp) * Math.min(1, dt * 6);
    opponent.displayHp += (opponent.hp - opponent.displayHp) * Math.min(1, dt * 6);
  }

  function applyHitCheck(attacker, defender) {
    if (!isPunchAction(attacker.action) || attacker.hitRegistered) return;
    const progress = attacker.actionTimer / attacker.actionDuration;
    if (progress < 0.28 || progress > 0.52) return;

    const du = defender.u - attacker.u;
    const dv = defender.v - attacker.v;
    const isCounterAttempt =
      attacker.name === "player" &&
      (attacker.isCounterAttack || defender.counterWindow > 0);
    const baseReach = PUNCH_REACH[attacker.action] || 0.19;
    const reach = isCounterAttempt ? baseReach + 0.065 : baseReach;
    const depthTolerance = isCounterAttempt ? 0.22 : 0.16;
    const inFront = attacker.facing === 1 ? du > -0.02 : du < 0.02;

    if (inFront && Math.abs(du) <= reach && Math.abs(dv) <= depthTolerance) {
      attacker.hitRegistered = true;
      const heavy = attacker.action !== "jab";
      const baseDmg = PUNCH_DAMAGE[attacker.action] || 10;
      const midU = (attacker.u + defender.u) * 0.5;
      const midV = (attacker.v + defender.v) * 0.5;

      // Counterattacks ALWAYS break through opponent guard
      if (defender.action === "block" && !isCounterAttempt) {
        if (defender.name === "player") {
          const level = getLevel();
          const heldFor = state.time - player.blockStartedAt;
          const isTimedBlock = heldFor <= level.timedBlockWindow;

          if (isTimedBlock) {
            // Timed correctly: 0 HEALTH LOST + streak boost + big counter opportunity!
            state.perfectBlocks += 1;
            incrementStreak();
            const { earned, mult } = awardPoints(50, "block");
            playBlockSound(true);
            spawnImpactSparks(midU, midV, 62, "#34d399", 15);
            spawnShockwave(midU, midV, 62, "#34d399", 54);
            defender.u = Math.max(0.08, Math.min(0.92, defender.u + attacker.facing * 0.01));
            screenShake = Math.max(screenShake, 3.8);
            openCounterWindow(opponent, level.counterWindow, "PERFECT");
            const multTag = mult > 1 ? ` x${mult}` : "";
            spawnCallout(player.u, player.v, 100, `BLOCK! +${earned}${multTag}`, "#34d399", 1.16);
          } else {
            // Holding Space too early: guard leaks chip damage (0 in training mode)
            const chipDmg = level.chipRatio <= 0 ? 0 : Math.max(2, Math.round(baseDmg * level.chipRatio));
            player.hp = Math.max(0, player.hp - chipDmg);
            state.lateBlocks += 1;
            awardPoints(15, "block");
            playBlockSound();
            spawnImpactSparks(midU, midV, 62, "#fbbf24", 9);
            defender.u = Math.max(0.08, Math.min(0.92, defender.u + attacker.facing * (heavy ? 0.02 : 0.012)));
            screenShake = Math.max(screenShake, heavy ? 4.2 : 2.4);
            if (chipDmg > 0) damageFlash = Math.max(damageFlash, 0.25);
            openCounterWindow(opponent, level.counterWindow * 0.65, "BLOCKED");
            spawnCallout(player.u, player.v, 98, chipDmg > 0 ? `LATE -${chipDmg} HP` : "BLOCKED!", "#fbbf24", 0.96);

            if (player.hp <= 0) {
              if (level.unlimitedPractice) {
                player.hp = MAX_HP;
                spawnCallout(player.u, player.v, 118, "PRACTICE HP FULL", "#34d399", 1.0);
              } else {
                triggerKnockout("opponent");
                return;
              }
            }
          }

          // Cancel opponent's combo & stun them briefly open for the player's counterattack
          opponent.comboQueue = [];
          opponent.blocking = false;
          opponent.blockDuration = 0;
          opponent.attackCooldown = Math.max(opponent.attackCooldown, 1.15);
        } else {
          // AI blocks player punch: small chip damage
          const chip = heavy ? 3 : 1;
          opponent.hp = Math.max(0, opponent.hp - chip);
          playBlockSound();
          spawnImpactSparks(midU, midV, 62, "#7dd3fc", heavy ? 9 : 5);
          defender.u = Math.max(0.08, Math.min(0.92, defender.u + attacker.facing * (heavy ? 0.028 : 0.016)));
          screenShake = Math.max(screenShake, heavy ? 3 : 1.5);
          if (opponent.hp <= 0) {
            triggerKnockout("player");
          }
        }
      } else {
        const isCounter = attacker.name === "player" && isCounterAttempt;
        const dmg =
          attacker.name === "player"
            ? isCounter
              ? heavy
                ? 22
                : 15
              : heavy
                ? 13
                : 8
            : baseDmg;

        defender.hp = Math.max(0, defender.hp - dmg);
        if (isCounter) {
          playCounterSound();
        } else {
          playHitSound(heavy);
        }
        spawnImpactSparks(
          midU,
          midV,
          attacker.action === "uppercut" ? 68 : 60,
          isCounter ? "#34d399" : attacker.name === "opponent" ? "#ef4444" : heavy ? "#fde047" : "#f8fafc",
          isCounter ? 22 : heavy ? 13 : 8
        );
        if (isCounter) {
          spawnShockwave(midU, midV, 62, "#34d399", 78);
          hitstopTimer = 0.048; // Crisp arcade freeze-frame on counter impact!
        }

        defender.action = "hit";
        defender.actionTimer = 0;
        defender.actionDuration = isCounter ? 0.42 : heavy ? 0.28 : 0.18;
        defender.blocking = false;
        defender.u = Math.max(
          0.08,
          Math.min(0.92, defender.u + attacker.facing * (isCounter ? 0.08 : heavy ? 0.055 : 0.032))
        );
        screenShake = Math.max(screenShake, isCounter ? 9.5 : heavy ? 6.5 : 3.2);

        if (attacker.name === "player") {
          state.punchesLanded += 1;
          incrementStreak();

          if (isCounter) {
            state.countersLanded += 1;
            const { earned, mult } = awardPoints(heavy ? 150 : 100, "counter");
            opponent.counterWindow = 0;
            player.isCounterAttack = false;
            const multTag = mult > 1 ? ` x${mult}` : "";
            spawnCallout(opponent.u, opponent.v, 106, `COUNTER! +${earned}${multTag}`, "#34d399", 1.32);
          } else {
            const { earned, mult } = awardPoints(heavy ? 40 : 25, "hit");
            const multTag = mult > 1 ? ` x${mult}` : "";
            spawnCallout(opponent.u, opponent.v, 94, `+${earned}${multTag}`, heavy ? "#fde047" : "#f8fafc", heavy ? 1.0 : 0.88);
          }

          if (opponent.hp <= 0) {
            if (getLevel().unlimitedPractice) {
              opponent.hp = MAX_HP;
              spawnCallout(opponent.u, opponent.v, 118, "PRACTICE HP FULL", "#38bdf8", 1.0);
            } else {
              triggerKnockout("player");
            }
          }
        } else {
          // Player took an unblocked hit — resets momentum streak!
          state.hitsTaken += 1;
          state.streak = 0;
          damageFlash = Math.max(damageFlash, heavy ? 0.65 : 0.42);
          spawnCallout(player.u, player.v, 96, `-${dmg} HP`, "#f87171", heavy ? 1.1 : 0.95);

          if (player.hp <= 0) {
            if (getLevel().unlimitedPractice) {
              player.hp = MAX_HP;
              spawnCallout(player.u, player.v, 118, "PRACTICE HP FULL", "#34d399", 1.0);
            } else {
              triggerKnockout("opponent");
            }
          }
        }
      }
    }
  }

  function keepFightersSeparated() {
    const minDist = 0.095;
    const du = opponent.u - player.u;
    const dv = opponent.v - player.v;
    const dist = Math.hypot(du, dv);
    if (dist < minDist) {
      const nx = dist > 0.001 ? du / dist : 1;
      const ny = dist > 0.001 ? dv / dist : 0;
      const push = (minDist - dist) * 0.52;
      player.u = Math.max(0.08, Math.min(0.92, player.u - nx * push));
      player.v = Math.max(0.1, Math.min(0.9, player.v - ny * push * 0.7));
      opponent.u = Math.max(0.08, Math.min(0.92, opponent.u + nx * push));
      opponent.v = Math.max(0.1, Math.min(0.9, opponent.v + ny * push * 0.7));
    }
  }

  function updateFacing() {
    if (player.action !== "hit" && !isPunching()) {
      player.facing = opponent.u >= player.u ? 1 : -1;
    }
    if (opponent.action !== "hit" && !isPunchAction(opponent.action)) {
      opponent.facing = player.u >= opponent.u ? 1 : -1;
    }
  }

  function updatePlayer(dt) {
    let moveX = 0;
    let moveY = 0;

    if (keys.has("arrowleft")) moveX -= 1;
    if (keys.has("arrowright")) moveX += 1;
    if (keys.has("arrowup")) moveY -= 1;
    if (keys.has("arrowdown")) moveY += 1;

    const wantsBlock = keys.has(" ");
    const prevAction = player.action;

    if (player.comboWindow > 0) {
      player.comboWindow = Math.max(0, player.comboWindow - dt);
    }

    if (player.action === "hit") {
      player.actionTimer += dt;
      if (player.actionTimer >= player.actionDuration) {
        player.action = wantsBlock ? "block" : "idle";
        player.actionTimer = 0;
        player.actionDuration = 0;
      }
    } else if (isPunching()) {
      player.actionTimer += dt;
      applyHitCheck(player, opponent);
      if (player.actionTimer >= player.actionDuration) {
        const queued = player.queuedPunch;
        player.queuedPunch = null;
        player.action = wantsBlock ? "block" : "idle";
        player.actionTimer = 0;
        player.actionDuration = 0;
        if (queued) {
          triggerPunch(queued);
        }
      }
    } else {
      player.blocking = wantsBlock;
      player.action = wantsBlock ? "block" : moveX !== 0 || moveY !== 0 ? "walk" : "idle";
    }

    player.moving = moveX !== 0 || moveY !== 0;

    let speedFactor = 1;
    if (player.action === "block") speedFactor = 0.45;
    if (isPunching()) speedFactor = 0.25;
    if (player.action === "hit") speedFactor = 0.15;

    if (player.moving) {
      const len = Math.hypot(moveX, moveY);
      moveX /= len;
      moveY /= len;

      player.u += moveX * player.speed * speedFactor * dt;
      player.v += moveY * player.speed * 1.15 * speedFactor * dt;
      player.bobPhase += dt * (player.blocking ? 6 : 12.5);
    } else {
      player.bobPhase += dt * 4.2;
    }

    player.u = Math.max(0.08, Math.min(0.92, player.u));
    player.v = Math.max(0.1, Math.min(0.9, player.v));

    if (prevAction !== player.action) {
      updateStanceHud();
    }
  }

  function pickOpponentCombo() {
    const level = getLevel();
    const roll = Math.random();
    if (level.id === "training") {
      // Basic, readable attacks for easy training
      return roll < 0.72 ? ["jab"] : ["cross"];
    }
    if (level.id === "challenge") {
      // Aggressive, faster combinations
      if (roll < 0.25) return ["jab", "cross", "hook"];
      if (roll < 0.52) return ["jab", "uppercut"];
      if (roll < 0.76) return ["cross", "hook", "uppercut"];
      return ["hook", "cross"];
    }
    if (roll < 0.28) return ["jab", "cross"];
    if (roll < 0.5) return ["jab", "jab", "hook"];
    if (roll < 0.72) return ["cross", "uppercut"];
    if (roll < 0.88) return ["hook"];
    return ["uppercut"];
  }

  function updateOpponentAI(dt) {
    const level = getLevel();
    const basePreset = AI_PRESETS[settings.difficulty] || AI_PRESETS.normal;
    const preset = {
      speedFactor: basePreset.speedFactor * level.aiSpeedMult,
      cooldownMin: level.cooldownMin !== null ? level.cooldownMin : basePreset.cooldownMin,
      cooldownMax: level.cooldownMax !== null ? level.cooldownMax : basePreset.cooldownMax,
      blockChance: level.blockChance !== null ? level.blockChance : basePreset.blockChance,
    };
    opponent.speed = (SPEED_PRESETS[settings.difficulty] || SPEED_PRESETS.normal) * preset.speedFactor;

    const du = player.u - opponent.u;
    const dv = player.v - opponent.v;
    const absU = Math.abs(du);
    const absV = Math.abs(dv);
    const dist = Math.hypot(du, dv);

    opponent.attackCooldown = Math.max(0, opponent.attackCooldown - dt);
    opponent.aiTimer -= dt;
    opponent.blockDuration = Math.max(0, opponent.blockDuration - dt);
    opponent.counterWindow = Math.max(0, opponent.counterWindow - dt);

    // Handle active hit stagger
    if (opponent.action === "hit") {
      opponent.actionTimer += dt;
      opponent.moving = false;
      opponent.comboQueue = [];
      if (opponent.actionTimer >= opponent.actionDuration) {
        opponent.action = "idle";
        opponent.actionTimer = 0;
        opponent.actionDuration = 0;
        opponent.aiState = "retreat";
        opponent.aiTimer = 0.45;
      }
      return;
    }

    // Handle active punch animation & chained AI combos
    if (isPunchAction(opponent.action)) {
      opponent.actionTimer += dt;
      opponent.moving = false;
      applyHitCheck(opponent, player);

      // Whiffed heavy punch opens a visual counter window during recovery
      const progress = opponent.actionTimer / opponent.actionDuration;
      if (
        !opponent.hitRegistered &&
        opponent.action !== "jab" &&
        progress > 0.56 &&
        opponent.counterWindow <= 0
      ) {
        openCounterWindow(opponent, 0.72, "WHIFF");
      }

      if (opponent.actionTimer >= opponent.actionDuration) {
        if (opponent.comboQueue.length > 0 && absU < 0.24 && absV < 0.18 && opponent.counterWindow <= 0) {
          const nextPunch = opponent.comboQueue.shift();
          startFighterPunch(opponent, nextPunch);
        } else {
          opponent.comboQueue = [];
          opponent.action = "idle";
          opponent.actionTimer = 0;
          opponent.actionDuration = 0;
          opponent.attackCooldown =
            preset.cooldownMin + Math.random() * (preset.cooldownMax - preset.cooldownMin);
          opponent.aiState = Math.random() < 0.55 ? "retreat" : "circle";
          opponent.aiTimer = 0.45 + Math.random() * 0.45;
        }
      }
      return;
    }

    // While vulnerable in a counter window, opponent stays wide open (cannot block or attack)
    if (opponent.counterWindow > 0) {
      opponent.blocking = false;
      opponent.blockDuration = 0;
      opponent.moving = false;
      opponent.action = "idle";
      opponent.bobPhase += dt * 2.4;
      return;
    }

    // Reactive blocking when player punches nearby
    if (
      isPunching() &&
      dist < 0.24 &&
      opponent.blockDuration <= 0 &&
      Math.random() < preset.blockChance * dt * 8
    ) {
      opponent.blockDuration = 0.42 + Math.random() * 0.26;
      opponent.aiState = "block";
    }

    // Decide tactical AI movement state
    if (opponent.blockDuration > 0) {
      opponent.aiState = "block";
    } else if (opponent.aiTimer <= 0) {
      if (dist > 0.26) {
        opponent.aiState = "approach";
        opponent.aiTimer = 0.4 + Math.random() * 0.4;
      } else if (dist < 0.125) {
        opponent.aiState = "retreat";
        opponent.aiTimer = 0.35 + Math.random() * 0.25;
      } else {
        const roll = Math.random();
        if (roll < 0.55) {
          opponent.aiState = "circle";
          opponent.strafeDir = Math.random() < 0.5 ? 1 : -1;
          opponent.aiTimer = 0.5 + Math.random() * 0.55;
        } else if (roll < 0.8) {
          opponent.aiState = "approach";
          opponent.aiTimer = 0.3 + Math.random() * 0.3;
        } else {
          opponent.aiState = "retreat";
          opponent.aiTimer = 0.3 + Math.random() * 0.3;
        }
      }
    }

    // Launch varied attacks when in range and cooldown ready
    if (
      opponent.blockDuration <= 0 &&
      opponent.attackCooldown <= 0 &&
      absU >= 0.08 &&
      absU <= 0.215 &&
      absV <= 0.125
    ) {
      const combo = pickOpponentCombo();
      const first = combo.shift();
      opponent.comboQueue = combo;
      startFighterPunch(opponent, first);
      return;
    }

    // Execute AI movement vector
    let moveX = 0;
    let moveY = 0;

    if (opponent.aiState === "approach") {
      moveX = Math.sign(du);
      moveY = absV > 0.04 ? Math.sign(dv) : 0;
    } else if (opponent.aiState === "retreat") {
      moveX = -Math.sign(du) * 0.9;
      moveY = Math.sin(state.time * 2.2) * 0.5;
    } else if (opponent.aiState === "circle") {
      moveX = absU > 0.19 ? Math.sign(du) * 0.65 : absU < 0.13 ? -Math.sign(du) * 0.5 : 0;
      moveY = opponent.strafeDir * 0.85;
    } else if (opponent.aiState === "block") {
      moveX = absU < 0.14 ? -Math.sign(du) * 0.25 : 0;
      moveY = 0;
    }

    const isMoving = Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05;
    opponent.moving = isMoving;
    opponent.blocking = opponent.aiState === "block";
    opponent.action = opponent.blocking ? "block" : isMoving ? "walk" : "idle";

    if (isMoving) {
      const len = Math.hypot(moveX, moveY) || 1;
      const slow = opponent.blocking ? 0.35 : 1;
      opponent.u += (moveX / len) * opponent.speed * slow * dt;
      opponent.v += (moveY / len) * opponent.speed * 1.1 * slow * dt;
      opponent.bobPhase += dt * (opponent.blocking ? 6 : 11);
    } else {
      opponent.bobPhase += dt * 4;
    }

    // Clamp cleanly inside the ropes
    opponent.u = Math.max(0.08, Math.min(0.92, opponent.u));
    opponent.v = Math.max(0.1, Math.min(0.9, opponent.v));
  }

  function update(dt) {
    state.time += dt;
    if (state.mode !== "paused") {
      updateFlashes(dt);
      updateDust(dt);
      updateSparks(dt);
    }
    if (state.mode === "playing") {
      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - dt);
        return;
      }
      state.matchTime += dt;
      const level = getLevel();
      if (level.timed) {
        state.timeRemaining = Math.max(0, level.roundDuration - state.matchTime);
        updateTimerHud();

        // Subtle final-countdown tick sound on the last 5 seconds
        const secLeft = Math.ceil(state.timeRemaining);
        if (secLeft < state.lastCountdownTick && secLeft <= 5 && secLeft >= 1) {
          playTone(880, 0.06, "triangle", 0.14);
        }
        state.lastCountdownTick = secLeft;

        if (state.timeRemaining <= 0) {
          if (player.hp > opponent.hp) {
            triggerKnockout("player", "TIME");
          } else if (opponent.hp > player.hp) {
            triggerKnockout("opponent", "TIME");
          } else {
            triggerKnockout("draw", "TIME");
          }
          return;
        }
      }

      updatePlayer(dt);
      updateOpponentAI(dt);
      keepFightersSeparated();
      updateFacing();
    }
  }

  // ===== Arena Drawing Layers =====

  function drawArenaShell() {
    // Deep stadium ceiling & bowl backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
    bg.addColorStop(0, "#05070d");
    bg.addColorStop(0.28, "#0c111d");
    bg.addColorStop(0.55, "#090d16");
    bg.addColorStop(1, "#05060b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle colored stadium wash (red corner left, blue corner right)
    const redWash = ctx.createRadialGradient(130, 260, 10, 130, 260, 290);
    redWash.addColorStop(0, "rgba(220, 38, 38, 0.16)");
    redWash.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = redWash;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const blueWash = ctx.createRadialGradient(670, 260, 10, 670, 260, 290);
    blueWash.addColorStop(0, "rgba(37, 99, 235, 0.18)");
    blueWash.addColorStop(1, "rgba(37, 99, 235, 0)");
    ctx.fillStyle = blueWash;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Rafter crossbars
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= GAME_WIDTH; x += 100) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (x - GAME_WIDTH / 2) * 0.12, 92);
      ctx.stroke();
    }

    // Tiered seating band dividers
    ctx.fillStyle = "#080b14";
    ctx.fillRect(0, 82, GAME_WIDTH, 188);
    for (let row = 0; row < 5; row += 1) {
      ctx.fillStyle = row % 2 === 0 ? "rgba(255,255,255,0.015)" : "rgba(0,0,0,0.18)";
      ctx.fillRect(0, 86 + row * 15, GAME_WIDTH, 14);
    }
  }

  function drawLedRibbon() {
    const y = 166;
    const h = 20;

    // Dark LED casing
    ctx.fillStyle = "#05070c";
    ctx.fillRect(0, y, GAME_WIDTH, h);

    // Glowing gold/crimson trim lines
    ctx.fillStyle = "rgba(251, 191, 36, 0.55)";
    ctx.fillRect(0, y, GAME_WIDTH, 1.5);
    ctx.fillRect(0, y + h - 1.5, GAME_WIDTH, 1.5);

    // Subtle colored banner sweep
    const ribbonGrad = ctx.createLinearGradient(0, y, GAME_WIDTH, y);
    ribbonGrad.addColorStop(0, "rgba(220, 38, 38, 0.28)");
    ribbonGrad.addColorStop(0.5, "rgba(251, 191, 36, 0.16)");
    ribbonGrad.addColorStop(1, "rgba(37, 99, 235, 0.28)");
    ctx.fillStyle = ribbonGrad;
    ctx.fillRect(0, y + 1.5, GAME_WIDTH, h - 3);

    // Scrolling ticker text
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, GAME_WIDTH, h);
    ctx.clip();

    const text = "★  IRON RING CHAMPIONSHIP  •  LIVE ARENA  •  WORLD TITLE BOUT  •  ";
    ctx.font = "700 10.5px system-ui, sans-serif";
    ctx.fillStyle = "rgba(254, 243, 199, 0.78)";
    ctx.textBaseline = "middle";
    const textWidth = ctx.measureText(text).width;
    const offset = (state.time * 28) % textWidth;
    for (let x = -offset; x < GAME_WIDTH + textWidth; x += textWidth) {
      ctx.fillText(text, x, y + h / 2 + 0.5);
    }
    ctx.restore();
  }

  function drawSpectator(s) {
    const sway = Math.sin(state.time * 1.9 + s.phase) * s.swayAmp;
    const bob = Math.abs(Math.cos(state.time * 2.4 + s.phase)) * 0.9;
    const sx = s.x + sway;
    const sy = s.y - bob;
    const sc = s.scale;

    ctx.save();
    ctx.translate(sx, sy);

    // Shoulders / torso
    ctx.fillStyle = s.shirt;
    ctx.beginPath();
    ctx.roundRect(-8.5 * sc, -2 * sc, 17 * sc, 15 * sc, 5 * sc);
    ctx.fill();

    // Head
    ctx.fillStyle = s.skin;
    ctx.beginPath();
    ctx.arc(0, -6.5 * sc, 4.4 * sc, 0, Math.PI * 2);
    ctx.fill();

    // Depth atmospheric darkening
    ctx.fillStyle = `rgba(6, 9, 18, ${s.dim})`;
    ctx.beginPath();
    ctx.roundRect(-9 * sc, -12 * sc, 18 * sc, 26 * sc, 5 * sc);
    ctx.fill();

    ctx.restore();
  }

  function drawAudienceLayer(layerName) {
    for (const s of audience) {
      if (s.layer === layerName) drawSpectator(s);
    }
  }

  function drawCameraFlashes() {
    if (!settings.effectsEnabled) return;
    for (const f of flashes) {
      const alpha = Math.pow(f.life / f.maxLife, 1.5);
      ctx.save();
      ctx.translate(f.x, f.y);

      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, f.size);
      glow.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      glow.addColorStop(0.35, `rgba(224, 242, 254, ${alpha * 0.55})`);
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, f.size, 0, Math.PI * 2);
      ctx.fill();

      // Star glint cross
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-f.size * 0.75, 0);
      ctx.lineTo(f.size * 0.75, 0);
      ctx.moveTo(0, -f.size * 0.75);
      ctx.lineTo(0, f.size * 0.75);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawArenaFloor() {
    const floorGrad = ctx.createLinearGradient(0, 265, 0, GAME_HEIGHT);
    floorGrad.addColorStop(0, "#0b0e17");
    floorGrad.addColorStop(0.55, "#0d111b");
    floorGrad.addColorStop(1, "#07090f");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 268, GAME_WIDTH, GAME_HEIGHT - 268);

    // Subtle soft spotlight spill on the arena floor around the ring
    const floorGlow = ctx.createRadialGradient(400, 440, 120, 400, 440, 420);
    floorGlow.addColorStop(0, "rgba(251, 191, 36, 0.08)");
    floorGlow.addColorStop(0.5, "rgba(226, 232, 240, 0.04)");
    floorGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, 268, GAME_WIDTH, GAME_HEIGHT - 268);
  }

  function drawRingApronAndShadow() {
    // Contact shadow below raised ring platform
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.beginPath();
    ctx.ellipse(400, RING.frontY + RING.apronHeight + 6, 332, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Side aprons (subtle depth)
    ctx.fillStyle = "#0e1526";
    ctx.beginPath();
    ctx.moveTo(RING.backLeft, RING.backY);
    ctx.lineTo(RING.frontLeft, RING.frontY);
    ctx.lineTo(RING.frontLeft, RING.frontY + RING.apronHeight);
    ctx.lineTo(RING.backLeft, RING.backY + RING.apronHeight * 0.65);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(RING.backRight, RING.backY);
    ctx.lineTo(RING.frontRight, RING.frontY);
    ctx.lineTo(RING.frontRight, RING.frontY + RING.apronHeight);
    ctx.lineTo(RING.backRight, RING.backY + RING.apronHeight * 0.65);
    ctx.closePath();
    ctx.fill();

    // Front apron banner
    const apronGrad = ctx.createLinearGradient(RING.frontLeft, RING.frontY, RING.frontRight, RING.frontY);
    apronGrad.addColorStop(0, "#1e1b2e");
    apronGrad.addColorStop(0.2, "#111827");
    apronGrad.addColorStop(0.5, "#172033");
    apronGrad.addColorStop(0.8, "#111827");
    apronGrad.addColorStop(1, "#172554");

    ctx.fillStyle = apronGrad;
    ctx.fillRect(RING.frontLeft, RING.frontY, RING.frontRight - RING.frontLeft, RING.apronHeight);

    // Gold horizontal trim bars on apron
    ctx.fillStyle = "#d97706";
    ctx.fillRect(RING.frontLeft, RING.frontY, RING.frontRight - RING.frontLeft, 3);
    ctx.fillStyle = "rgba(251, 191, 36, 0.7)";
    ctx.fillRect(RING.frontLeft, RING.frontY + RING.apronHeight - 3, RING.frontRight - RING.frontLeft, 3);

    // Corner color panels on apron
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(RING.frontLeft, RING.frontY + 3, 28, RING.apronHeight - 6);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(RING.frontRight - 28, RING.frontY + 3, 28, RING.apronHeight - 6);

    // Championship apron branding
    ctx.save();
    ctx.font = "900 22px system-ui, sans-serif";
    ctx.fillStyle = "rgba(254, 243, 199, 0.88)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IRON RING", GAME_WIDTH / 2, RING.frontY + RING.apronHeight / 2 - 4);
    ctx.font = "600 9.5px system-ui, sans-serif";
    ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
    ctx.fillText("CHAMPIONSHIP BOXING", GAME_WIDTH / 2, RING.frontY + RING.apronHeight / 2 + 13);
    ctx.restore();

    // Small ringside stairs left & right
    drawRingSteps(RING.frontLeft - 14, RING.frontY + 26, -1);
    drawRingSteps(RING.frontRight + 14, RING.frontY + 26, 1);
  }

  function drawRingSteps(x, y, dir) {
    ctx.fillStyle = "#334155";
    for (let i = 0; i < 3; i += 1) {
      const w = 18;
      const sx = dir < 0 ? x - (i + 1) * 9 : x + i * 9;
      ctx.fillRect(sx, y + i * 10, w, 7);
      ctx.fillStyle = i % 2 === 0 ? "#475569" : "#1e293b";
    }
  }

  function drawRingCanvasMat() {
    // Base trapezoid mat with overhead spotlight gradient
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(RING.backLeft, RING.backY);
    ctx.lineTo(RING.backRight, RING.backY);
    ctx.lineTo(RING.frontRight, RING.frontY);
    ctx.lineTo(RING.frontLeft, RING.frontY);
    ctx.closePath();
    ctx.clip();

    const matGrad = ctx.createRadialGradient(400, 355, 25, 400, 365, 315);
    matGrad.addColorStop(0, "#f1f5f9");
    matGrad.addColorStop(0.55, "#cbd5e1");
    matGrad.addColorStop(0.85, "#94a3b8");
    matGrad.addColorStop(1, "#64748b");
    ctx.fillStyle = matGrad;
    ctx.fillRect(RING.frontLeft - 10, RING.backY - 10, RING.frontRight - RING.frontLeft + 20, RING.frontY - RING.backY + 20);

    // Subtle canvas weave lines
    ctx.strokeStyle = "rgba(15, 23, 42, 0.045)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16;
      const pTop = ringToScreen(t, 0);
      const pBot = ringToScreen(t, 1);
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pBot.x, pBot.y);
      ctx.stroke();

      const pLeft = ringToScreen(0, t);
      const pRight = ringToScreen(1, t);
      ctx.beginPath();
      ctx.moveTo(pLeft.x, pLeft.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.stroke();
    }

    // Inner painted championship boundary stripe
    const inset = 0.06;
    const c1 = ringToScreen(inset, inset);
    const c2 = ringToScreen(1 - inset, inset);
    const c3 = ringToScreen(1 - inset, 1 - inset);
    const c4 = ringToScreen(inset, 1 - inset);
    ctx.strokeStyle = "rgba(30, 41, 59, 0.35)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.closePath();
    ctx.stroke();

    // Red & blue corner mat wedges
    ctx.fillStyle = "rgba(220, 38, 38, 0.42)";
    ctx.beginPath();
    let p = ringToScreen(0, 0.68);
    ctx.moveTo(p.x, p.y);
    p = ringToScreen(0.18, 1);
    ctx.lineTo(p.x, p.y);
    p = ringToScreen(0, 1);
    ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(37, 99, 235, 0.42)";
    ctx.beginPath();
    p = ringToScreen(1, 0.68);
    ctx.moveTo(p.x, p.y);
    p = ringToScreen(0.82, 1);
    ctx.lineTo(p.x, p.y);
    p = ringToScreen(1, 1);
    ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();

    // Center championship ring emblem (perspective ellipse)
    const center = ringToScreen(0.5, 0.52);
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.scale(1, 0.46);

    ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(15, 23, 42, 0.1)";
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(217, 119, 6, 0.48)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = "900 32px system-ui, sans-serif";
    ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IRON RING", 0, 0);
    ctx.restore();

    ctx.restore();

    // Crisp mat edge border
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(RING.backLeft, RING.backY);
    ctx.lineTo(RING.backRight, RING.backY);
    ctx.lineTo(RING.frontRight, RING.frontY);
    ctx.lineTo(RING.frontLeft, RING.frontY);
    ctx.closePath();
    ctx.stroke();
  }

  function drawCornerPost(u, v, color) {
    const base = ringToScreen(u, v);
    const h = postHeightAt(v);
    const thickness = v > 0.5 ? 14 : 11;

    // Metallic pole
    const poleGrad = ctx.createLinearGradient(base.x - thickness / 2, 0, base.x + thickness / 2, 0);
    poleGrad.addColorStop(0, "#1e293b");
    poleGrad.addColorStop(0.45, "#94a3b8");
    poleGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = poleGrad;
    ctx.fillRect(base.x - thickness / 2, base.y - h - 8, thickness, h + 10);

    // Padded corner cushion facing inward
    const padColor = color === "red" ? "#dc2626" : color === "blue" ? "#2563eb" : "#e2e8f0";
    const padShadow = color === "red" ? "#7f1d1d" : color === "blue" ? "#1e3a8a" : "#94a3b8";
    const padW = v > 0.5 ? 18 : 14;
    const padH = h * 0.86;
    const padGrad = ctx.createLinearGradient(base.x - padW / 2, 0, base.x + padW / 2, 0);
    padGrad.addColorStop(0, padShadow);
    padGrad.addColorStop(0.45, padColor);
    padGrad.addColorStop(1, padShadow);

    ctx.fillStyle = padGrad;
    ctx.beginPath();
    ctx.roundRect(base.x - padW / 2, base.y - h + 4, padW, padH, 4);
    ctx.fill();

    // Post cap highlight
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.ellipse(base.x, base.y - h - 8, thickness * 0.58, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRopeSegment(p1, p2, yOffset1, yOffset2, color, width, sag = 2.5) {
    const startX = p1.x;
    const startY = p1.y - yOffset1;
    const endX = p2.x;
    const endY = p2.y - yOffset2;
    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2 + sag;

    // Dark outer outline for depth separation
    ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
    ctx.lineWidth = width + 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();

    // Main rope color
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();

    // Specular highlight along top edge of rope
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = Math.max(1, width * 0.28);
    ctx.beginPath();
    ctx.moveTo(startX, startY - width * 0.22);
    ctx.quadraticCurveTo(midX, midY - width * 0.22, endX, endY - width * 0.22);
    ctx.stroke();
  }

  function drawBackAndSideRopes() {
    const bl = ringToScreen(0, 0);
    const br = ringToScreen(1, 0);
    const fl = ringToScreen(0, 1);
    const fr = ringToScreen(1, 1);

    // Back corner posts behind ropes
    drawCornerPost(0, 0, "white");
    drawCornerPost(1, 0, "white");

    for (let i = 0; i < RING.ropeRatios.length; i += 1) {
      const ratio = RING.ropeRatios[i];
      const color = RING.ropeColors[i];
      const hBack = postHeightAt(0) * ratio;
      const hFront = postHeightAt(1) * ratio;

      // Back rope
      drawRopeSegment(bl, br, hBack, hBack, color, 4.2, 2.2);
      // Left & Right side ropes tapering into foreground
      drawRopeSegment(bl, fl, hBack, hFront, color, 4.6, 2.5);
      drawRopeSegment(br, fr, hBack, hFront, color, 4.6, 2.5);
    }

    // Center white vertical rope spacers on back & side ropes
    drawRopeSpacer(ringToScreen(0.33, 0), 0, 2.5);
    drawRopeSpacer(ringToScreen(0.67, 0), 0, 2.5);
    drawRopeSpacer(ringToScreen(0, 0.5), 0.5, 2.5);
    drawRopeSpacer(ringToScreen(1, 0.5), 0.5, 2.5);
  }

  function drawRopeSpacer(pos, v, width) {
    const hTop = postHeightAt(v) * RING.ropeRatios[3];
    const hBot = postHeightAt(v) * RING.ropeRatios[0];
    ctx.strokeStyle = "rgba(248, 250, 252, 0.65)";
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y - hTop);
    ctx.lineTo(pos.x, pos.y - hBot);
    ctx.stroke();
  }

  function drawFrontRopesAndPosts() {
    const fl = ringToScreen(0, 1);
    const fr = ringToScreen(1, 1);

    ctx.save();
    // Slight translucency on front ropes so fighters inside remain crisp & readable
    ctx.globalAlpha = 0.88;
    for (let i = 0; i < RING.ropeRatios.length; i += 1) {
      const ratio = RING.ropeRatios[i];
      const color = RING.ropeColors[i];
      const hFront = postHeightAt(1) * ratio;
      drawRopeSegment(fl, fr, hFront, hFront, color, 5.2, 3);
    }
    drawRopeSpacer(ringToScreen(0.33, 1), 1, 3);
    drawRopeSpacer(ringToScreen(0.67, 1), 1, 3);
    ctx.restore();

    // Foreground corner posts (Red & Blue corners)
    drawCornerPost(0, 1, "red");
    drawCornerPost(1, 1, "blue");
  }

  function drawCornerAccessories() {
    // Red corner stool & bucket outside left front
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(62, 476, 18, 12);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(65, 488, 3, 14);
    ctx.fillRect(74, 488, 3, 14);

    // Blue corner stool & bucket outside right front
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(720, 476, 18, 12);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(723, 488, 3, 14);
    ctx.fillRect(732, 488, 3, 14);
  }

  function drawRingsideDeskAndForegroundCrowd() {
    // Judges / broadcast press desk centered below ring apron
    ctx.fillStyle = "#0b101b";
    ctx.fillRect(218, 526, 364, 30);
    ctx.fillStyle = "rgba(251, 191, 36, 0.35)";
    ctx.fillRect(218, 526, 364, 2);

    // Small glowing monitor screens along broadcast desk
    for (let i = 0; i < 4; i += 1) {
      const mx = 248 + i * 86;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(mx, 514, 38, 14);
      ctx.fillStyle = i % 2 === 0 ? "rgba(56, 189, 248, 0.45)" : "rgba(251, 191, 36, 0.45)";
      ctx.fillRect(mx + 2, 516, 34, 10);
    }

    // Dark foreground ringside spectator silhouettes framing bottom edges
    ctx.fillStyle = "#05070c";
    const fgPositions = [20, 56, 94, 134, 174, 626, 666, 706, 744, 782];
    fgPositions.forEach((x, idx) => {
      const sway = Math.sin(state.time * 1.4 + idx) * 1.5;
      ctx.beginPath();
      ctx.arc(x + sway, 564 + (idx % 2) * 6, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x - 24 + sway, 576 + (idx % 2) * 6, 48, 42, 14);
      ctx.fill();
    });
  }

  // Punch extension curve: crisp wind-up, explosive snap, brief hold, smooth recovery
  function getPunchExtension(progress) {
    if (progress < 0.16) {
      // Quick coil/wind-up back
      return -0.22 * (progress / 0.16);
    }
    if (progress < 0.36) {
      // Fast snap forward (ease-out)
      const t = (progress - 0.16) / 0.2;
      const eased = 1 - Math.pow(1 - t, 3);
      return -0.22 + 1.22 * eased;
    }
    if (progress < 0.54) {
      // Brief extension hold for punch readability
      return 1.0;
    }
    // Smooth recoil back to guard
    const t = (progress - 0.54) / 0.46;
    const eased = 1 - Math.pow(1 - t, 2);
    return 1.0 - eased;
  }

  function drawArm(shoulderX, shoulderY, elbowX, elbowY, handX, handY, skinColor, tapeColor) {
    // Upper arm
    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 7.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.stroke();

    // Forearm
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Hand wrap / wrist tape near glove
    const dx = handX - elbowX;
    const dy = handY - elbowY;
    const dist = Math.hypot(dx, dy) || 1;
    const wx = handX - (dx / dist) * 6;
    const wy = handY - (dy / dist) * 6;
    ctx.strokeStyle = tapeColor;
    ctx.lineWidth = 6.8;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(handX, handY);
    ctx.stroke();
  }

  function drawBoxingGlove(x, y, radius, angle, mainColor, shadeColor, isExtended = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Wrist cuff
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-radius * 1.15, -radius * 0.56, radius * 0.65, radius * 1.12);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(-radius * 1.15, -radius * 0.56, 2.5, radius * 1.12);

    // Glove main body
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.1, 0, radius * 1.08, radius * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower shading contour
    ctx.fillStyle = shadeColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.08, radius * 0.28, radius * 0.88, radius * 0.44, 0, 0, Math.PI);
    ctx.fill();

    // Thumb ridge
    ctx.fillStyle = shadeColor;
    ctx.beginPath();
    ctx.ellipse(-radius * 0.18, radius * 0.55, radius * 0.42, radius * 0.28, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Leather shine highlight
    ctx.fillStyle = isExtended ? "rgba(255, 255, 255, 0.45)" : "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.ellipse(radius * 0.18, -radius * 0.34, radius * 0.52, radius * 0.22, -0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPunchTrail(startX, startY, endX, endY, mode, intensity, palette) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, intensity);

    if (mode === "uppercut") {
      // Surging vertical rising arc trail for uppercut
      const ctrlX = startX + 26;
      const ctrlY = (startY + endY) * 0.5 + 16;
      ctx.strokeStyle = palette.trailHeavy;
      ctx.lineWidth = 7.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.stroke();

      ctx.strokeStyle = palette.trailAccent;
      ctx.lineWidth = 13;
      ctx.globalAlpha = intensity * 0.35;
      ctx.stroke();
    } else if (mode === "heavy") {
      // Sweeping cross/hook arc
      const ctrlX = (startX + endX) * 0.5 + 8;
      const ctrlY = Math.min(startY, endY) - 18;
      ctx.strokeStyle = palette.trailHeavy;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.stroke();

      ctx.strokeStyle = palette.trailAccent;
      ctx.lineWidth = 12;
      ctx.globalAlpha = intensity * 0.35;
      ctx.stroke();
    } else {
      // Crisp straight jab speed lines
      const grad = ctx.createLinearGradient(startX, startY, endX, endY);
      grad.addColorStop(0, "rgba(255, 255, 255, 0)");
      grad.addColorStop(1, "rgba(254, 249, 195, 0.85)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX + 2, startY - 6);
      ctx.lineTo(endX - 2, endY - 6);
      ctx.moveTo(startX + 2, startY + 6);
      ctx.lineTo(endX - 2, endY + 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawImpactSparks() {
    for (const sw of shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4 * alpha + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const sp of impactSparks) {
      const alpha = Math.max(0, sp.life / sp.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * (0.4 + alpha * 0.7), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTimingBadge(x, y, label, bgColor, borderColor, textColor, pulseScale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulseScale, pulseScale);
    ctx.font = "800 10.5px system-ui, sans-serif";
    const padX = 9;
    const w = ctx.measureText(label).width + padX * 2;
    const h = 20;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 0.5);
    ctx.restore();
  }

  function drawOpponentTimingIndicators() {
    const pos = ringToScreen(opponent.u, opponent.v);
    const depthScale = 0.88 + opponent.v * 0.34;
    const punching = isPunchAction(opponent.action);

    // 1. BLOCK TIMING INDICATOR during opponent wind-up / imminent strike
    if (punching && opponent.actionDuration > 0 && !opponent.hitRegistered) {
      const progress = opponent.actionTimer / opponent.actionDuration;

      if (progress <= 0.38) {
        const urgency = Math.min(1, progress / 0.28);
        const imminent = progress >= 0.18;
        const ringColor = imminent ? "#ef4444" : "#fbbf24";
        const glowColor = imminent ? "rgba(239, 68, 68, 0.35)" : "rgba(251, 191, 36, 0.28)";

        // Position telegraph ring near the attacking side of the opponent
        const telegraphX = pos.x + opponent.facing * 26 * depthScale;
        const telegraphY = pos.y - (opponent.action === "uppercut" ? 44 : 62) * depthScale;

        // Outer shrinking timing ring converging to the hit moment
        const targetRadius = 11 * depthScale;
        const outerRadius = targetRadius + (1 - urgency) * 32 * depthScale;

        ctx.save();
        // Soft alert glow behind telegraph
        const halo = ctx.createRadialGradient(telegraphX, telegraphY, 2, telegraphX, telegraphY, outerRadius + 6);
        halo.addColorStop(0, glowColor);
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(telegraphX, telegraphY, outerRadius + 6, 0, Math.PI * 2);
        ctx.fill();

        // Target inner ring
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(telegraphX, telegraphY, targetRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Shrinking timing ring
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = imminent ? 3.4 : 2.5;
        ctx.beginPath();
        ctx.arc(telegraphX, telegraphY, outerRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Alert "!" spark directly at center
        ctx.font = `900 ${Math.round(14 * depthScale)}px system-ui, sans-serif`;
        ctx.fillStyle = ringColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!", telegraphX, telegraphY + 0.5);
        ctx.restore();

        // Subtle directional chevron toward player when inside threat range
        const dist = Math.hypot(player.u - opponent.u, player.v - opponent.v);
        if (dist < 0.28) {
          const badgeY = pos.y - 102 * depthScale;
          const pulse = imminent ? 1.04 + Math.sin(state.time * 28) * 0.04 : 1;
          drawTimingBadge(
            pos.x,
            badgeY,
            imminent ? "BLOCK! [SPACE]" : "INCOMING",
            imminent ? "rgba(127, 29, 29, 0.9)" : "rgba(120, 53, 15, 0.85)",
            ringColor,
            "#fef9c3",
            pulse
          );

          // Ground danger highlight under player feet
          const pPos = ringToScreen(player.u, player.v);
          const pScale = 0.88 + player.v * 0.34;
          ctx.save();
          ctx.strokeStyle = player.action === "block" ? "#34d399" : ringColor;
          ctx.globalAlpha = imminent ? 0.85 : 0.45;
          ctx.lineWidth = player.action === "block" ? 3 : 2.2;
          ctx.beginPath();
          ctx.ellipse(pPos.x, pPos.y + 3, 28 * pScale, 10.5 * pScale, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 2. COUNTER WINDOW INDICATOR after player blocks or opponent whiffs a heavy attack
    if (opponent.counterWindow > 0) {
      const ratio = Math.max(0, Math.min(1, opponent.counterWindow / Math.max(0.01, opponent.counterMax)));
      const cx = pos.x;
      const cy = pos.y - 54 * depthScale;
      const ringRadius = 31 * depthScale;
      const pulse = 1 + Math.sin(state.time * 18) * 0.05;

      ctx.save();
      // Glowing emerald ring on the mat beneath open opponent
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.35 + ratio * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 3, 30 * depthScale, 11 * depthScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Radial depleting countdown arc framing the vulnerable opponent
      ctx.strokeStyle = "rgba(15, 23, 42, 0.5)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      // Subtle crosshair ticks
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const angle = (Math.PI / 2) * i + state.time * 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * (ringRadius - 6), cy + Math.sin(angle) * (ringRadius - 6));
        ctx.lineTo(cx + Math.cos(angle) * (ringRadius + 5), cy + Math.sin(angle) * (ringRadius + 5));
        ctx.stroke();
      }
      ctx.restore();

      drawTimingBadge(
        pos.x,
        pos.y - 104 * depthScale,
        "COUNTER! [J / K]",
        "rgba(6, 78, 59, 0.92)",
        "#34d399",
        "#ecfdf5",
        pulse
      );
    }
  }

  function drawCallouts() {
    for (const c of callouts) {
      const alpha = Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.4));
      const pop = 1 + (1 - c.life / c.maxLife) * 0.12;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale * pop, c.scale * pop);
      ctx.font = "900 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(7, 10, 18, 0.85)";
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      ctx.restore();
    }
  }

  function drawTimingLegend() {
    // Compact broadcast-style legend pills tucked cleanly along bottom corners
    drawTimingBadge(126, 578, "YELLOW/RED ! = TIME [SPACE]", "rgba(15, 23, 42, 0.78)", "rgba(251, 191, 36, 0.55)", "#fef3c7", 1);
    drawTimingBadge(674, 578, "GREEN RING = COUNTER [J / K]", "rgba(15, 23, 42, 0.78)", "rgba(52, 211, 153, 0.55)", "#d1fae5", 1);
  }

  function drawHealthBars() {
    const barW = 322;
    const barH = 24;
    const topY = 18;
    const leftX = 22;
    const rightX = GAME_WIDTH - 22 - barW;

    // Subtle broadcast top plate for crisp readability over overhead arena lights
    ctx.save();
    ctx.fillStyle = "rgba(5, 7, 13, 0.72)";
    ctx.beginPath();
    ctx.roundRect(12, 10, GAME_WIDTH - 24, 58, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Player Health Bar (Red Corner)
    drawSingleHealthBar(
      leftX,
      topY,
      barW,
      barH,
      player.hp,
      player.displayHp,
      "PLAYER",
      "RED CORNER",
      "#dc2626",
      "#fbbf24",
      false
    );

    // Opponent Health Bar (Blue Corner)
    drawSingleHealthBar(
      rightX,
      topY,
      barW,
      barH,
      opponent.hp,
      opponent.displayHp,
      "OPPONENT",
      "BLUE CORNER",
      "#2563eb",
      "#38bdf8",
      true
    );

    // Center VS medallion & round countdown timer
    const centerY = topY + barH / 2;
    ctx.save();
    ctx.fillStyle = "#090c14";
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(GAME_WIDTH / 2, centerY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = "900 13px system-ui, sans-serif";
    ctx.fillStyle = "#fef3c7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("VS", GAME_WIDTH / 2, centerY + 0.5);
    ctx.restore();

    // Countdown timer clock badge centered beneath VS medallion
    const level = getLevel();
    const secs = Math.ceil(state.timeRemaining);
    const isUrgent = level.timed && secs <= 10 && secs > 0;
    const isWarning = level.timed && secs <= 20 && secs > 10;
    const clockText = level.timed ? formatTime(state.timeRemaining) : "∞ TRAIN";
    const clockPulse = isUrgent && state.mode === "playing" ? 1 + Math.sin(state.time * 16) * 0.06 : 1;

    ctx.save();
    ctx.translate(GAME_WIDTH / 2, 74);
    ctx.scale(clockPulse, clockPulse);
    ctx.fillStyle = isUrgent ? "rgba(127, 29, 29, 0.94)" : "rgba(9, 12, 20, 0.92)";
    ctx.strokeStyle = isUrgent ? "#ef4444" : isWarning ? "#fbbf24" : !level.timed ? "#34d399" : "rgba(251, 191, 36, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-44, -14, 88, 28, 999);
    ctx.fill();
    ctx.stroke();

    ctx.font = "900 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = isUrgent ? "#fecaca" : isWarning ? "#fde047" : !level.timed ? "#a7f3d0" : "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(clockText, 0, 0.5);
    ctx.restore();

    // Current level badge tucked cleanly beneath the countdown clock
    drawTimingBadge(
      GAME_WIDTH / 2,
      100,
      level.label.toUpperCase(),
      "rgba(9, 12, 20, 0.82)",
      level.id === "training"
        ? "rgba(52, 211, 153, 0.6)"
        : level.id === "challenge"
          ? "rgba(239, 68, 68, 0.7)"
          : "rgba(251, 191, 36, 0.55)",
      level.id === "training" ? "#a7f3d0" : level.id === "challenge" ? "#fecaca" : "#fef3c7",
      1
    );

    // Live multiplier & streak pill beneath level badge when building momentum
    if (state.streak >= 2 && state.mode === "playing") {
      const mult = getScoreMultiplier();
      drawTimingBadge(
        GAME_WIDTH / 2,
        126,
        `${state.streak} STREAK  •  x${mult}`,
        mult >= 2 ? "rgba(120, 53, 15, 0.92)" : "rgba(6, 78, 59, 0.9)",
        mult >= 2 ? "#fbbf24" : "#34d399",
        "#fef9c3",
        1 + Math.sin(state.time * 12) * 0.03
      );
    }
  }

  function drawSingleHealthBar(x, y, w, h, hp, displayHp, name, cornerLabel, fillColor, accentColor, alignRight) {
    const ratio = Math.max(0, Math.min(1, hp / MAX_HP));
    const trailRatio = Math.max(ratio, Math.min(1, displayHp / MAX_HP));
    const lowHp = ratio > 0 && ratio <= 0.25;
    const pulse = lowHp ? 0.55 + Math.sin(state.time * 14) * 0.45 : 0;

    ctx.save();

    // Low-health danger halo
    if (lowHp) {
      ctx.shadowColor = "rgba(239, 68, 68, 0.85)";
      ctx.shadowBlur = 10 + pulse * 10;
    }

    // Outer backing container
    ctx.fillStyle = "rgba(10, 14, 24, 0.95)";
    ctx.strokeStyle = lowHp ? `rgba(248, 113, 113, ${0.6 + pulse * 0.4})` : "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    const pad = 3;
    const innerX = x + pad;
    const innerY = y + pad;
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;

    // Delayed white/gold damage trail bar
    const trailW = innerW * trailRatio;
    if (trailW > 0) {
      ctx.fillStyle = "rgba(254, 243, 199, 0.78)";
      const tx = alignRight ? innerX + innerW - trailW : innerX;
      ctx.beginPath();
      ctx.roundRect(tx, innerY, trailW, innerH, 5);
      ctx.fill();
    }

    // Active HP fill gradient
    const fillW = innerW * ratio;
    if (fillW > 0) {
      const grad = ctx.createLinearGradient(x, y, x + w, y);
      if (lowHp) {
        grad.addColorStop(0, "#b91c1c");
        grad.addColorStop(1, "#f97316");
      } else if (alignRight) {
        grad.addColorStop(0, accentColor);
        grad.addColorStop(1, fillColor);
      } else {
        grad.addColorStop(0, fillColor);
        grad.addColorStop(1, accentColor);
      }
      ctx.fillStyle = grad;
      const fx = alignRight ? innerX + innerW - fillW : innerX;
      ctx.beginPath();
      ctx.roundRect(fx, innerY, fillW, innerH, 5);
      ctx.fill();
    }

    // Gloss highlight along top strip
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(innerX + 2, innerY + 1, innerW - 4, 5);

    // Subtle 10% segment notch dividers
    ctx.strokeStyle = "rgba(7, 10, 18, 0.35)";
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 10; i += 1) {
      const nx = innerX + (innerW * i) / 10;
      ctx.beginPath();
      ctx.moveTo(nx, innerY);
      ctx.lineTo(nx, innerY + innerH);
      ctx.stroke();
    }

    // Numeric HP readout inside the bar for instant visibility
    const hpText = `${Math.ceil(hp)} / ${MAX_HP}`;
    ctx.font = "900 11.5px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(7, 10, 18, 0.8)";
    ctx.fillStyle = "#f8fafc";
    if (alignRight) {
      ctx.textAlign = "left";
      ctx.strokeText(hpText, innerX + 10, y + h / 2 + 0.5);
      ctx.fillText(hpText, innerX + 10, y + h / 2 + 0.5);
    } else {
      ctx.textAlign = "right";
      ctx.strokeText(hpText, innerX + innerW - 10, y + h / 2 + 0.5);
      ctx.fillText(hpText, innerX + innerW - 10, y + h / 2 + 0.5);
    }

    // Fighter name & corner label directly underneath the bar
    ctx.font = "800 11px system-ui, sans-serif";
    ctx.textBaseline = "top";
    if (alignRight) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(name, x + w - 2, y + h + 6);
      ctx.textAlign = "left";
      ctx.fillStyle = accentColor;
      ctx.fillText(cornerLabel, x + 2, y + h + 6);
    } else {
      ctx.textAlign = "left";
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(name, x + 2, y + h + 6);
      ctx.textAlign = "right";
      ctx.fillStyle = accentColor;
      ctx.fillText(cornerLabel, x + w - 2, y + h + 6);
    }

    ctx.restore();
  }

  function drawDamageVignette() {
    if (damageFlash <= 0.01) return;
    const grad = ctx.createRadialGradient(400, 300, 180, 400, 300, 490);
    grad.addColorStop(0, "rgba(239, 68, 68, 0)");
    grad.addColorStop(1, `rgba(220, 38, 38, ${damageFlash * 0.58})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  function drawBoxer(fighter, palette) {
    const pos = ringToScreen(fighter.u, fighter.v);
    const depthScale = 0.88 + fighter.v * 0.34;
    const phase = fighter.bobPhase;
    const punching = isPunchAction(fighter.action);
    const progress = punching && fighter.actionDuration > 0
      ? Math.min(1, fighter.actionTimer / fighter.actionDuration)
      : 0;
    const ext = punching ? getPunchExtension(progress) : 0;

    // Pose variables driven by fighter state
    let bodyBounce = Math.abs(Math.sin(phase)) * 3.2;
    let bodyCrouch = 0;
    let torsoLean = Math.sin(phase * 0.5) * 0.04;
    let headBobX = Math.sin(phase * 0.5) * 1.4;
    let headBobY = Math.sin(phase) * 0.9;
    let stride = 0;
    let shiftX = 0;

    let rearShoulder = { x: -11, y: -56 };
    let rearElbow = { x: -6, y: -40 + Math.sin(phase) * 1.8 };
    let rearHand = { x: 8, y: -56 + Math.sin(phase + 0.5) * 2.2 };
    let rearAngle = -0.35;
    let rearGloveScale = 1;

    let leadShoulder = { x: 11, y: -56 };
    let leadElbow = { x: 14, y: -41 + Math.cos(phase) * 1.8 };
    let leadHand = { x: 20, y: -59 + Math.cos(phase + 0.5) * 2.2 };
    let leadAngle = -0.2;
    let leadGloveScale = 1;

    if (fighter.action === "walk") {
      bodyBounce = Math.abs(Math.sin(phase)) * 5;
      torsoLean = 0.1;
      stride = Math.sin(phase) * 7.5;
    } else if (fighter.action === "block") {
      bodyBounce = Math.abs(Math.sin(phase)) * 1.1;
      bodyCrouch = 7;
      torsoLean = 0.14;
      headBobX = -1.5;
      headBobY = 4;

      rearElbow = { x: 4, y: -42 };
      rearHand = { x: 7, y: -62 };
      rearAngle = -1.2;
      leadElbow = { x: 14, y: -43 };
      leadHand = { x: 15, y: -63 };
      leadAngle = -1.1;
      rearGloveScale = 1.08;
      leadGloveScale = 1.08;
    } else if (fighter.action === "hit") {
      const hitProg = Math.min(1, fighter.actionTimer / Math.max(0.01, fighter.actionDuration));
      const snapBack = Math.sin(hitProg * Math.PI);
      torsoLean = -0.26 * snapBack;
      shiftX = -9 * snapBack;
      headBobX = -5 * snapBack;
      headBobY = -2 * snapBack;
      rearElbow = { x: -10, y: -44 };
      rearHand = { x: 2, y: -56 };
      leadElbow = { x: 10, y: -45 };
      leadHand = { x: 14, y: -52 };
    } else if (fighter.action === "jab") {
      bodyBounce = 1;
      torsoLean = 0.08 + ext * 0.14;
      shiftX = ext * 8;
      headBobX = -ext * 2;
      stride = ext * 4;

      rearElbow = { x: -3, y: -42 };
      rearHand = { x: 5, y: -59 };
      rearAngle = -0.8;

      leadShoulder = { x: 11 + ext * 4, y: -56 };
      leadElbow = { x: 15 + ext * 21, y: -47 - ext * 9 };
      leadHand = { x: 20 + ext * 44, y: -58 - ext * 2 };
      leadAngle = 0.02;
      leadGloveScale = 1 + Math.max(0, ext) * 0.16;
    } else if (fighter.action === "cross") {
      bodyBounce = 0.5;
      bodyCrouch = Math.max(0, ext) * 3;
      torsoLean = 0.06 + ext * 0.24;
      shiftX = ext * 11;
      headBobX = ext * 3;
      stride = ext * 7;

      leadElbow = { x: 6, y: -41 };
      leadHand = { x: 8, y: -56 };
      leadAngle = -0.9;

      rearShoulder = { x: -10 + ext * 14, y: -56 };
      rearElbow = { x: -2 + ext * 34, y: -45 - ext * 11 };
      rearHand = { x: 10 + ext * 54, y: -58 - ext * 1 };
      rearAngle = 0.04;
      rearGloveScale = 1 + Math.max(0, ext) * 0.24;
    } else if (fighter.action === "hook") {
      bodyBounce = 0.5;
      bodyCrouch = 2 + Math.max(0, ext) * 4;
      torsoLean = 0.1 + ext * 0.22;
      shiftX = ext * 9;
      headBobX = ext * 2.5;
      stride = ext * 6;

      leadElbow = { x: 8, y: -41 };
      leadHand = { x: 6, y: -57 };
      leadAngle = -1.0;

      const arcLift = Math.sin(Math.max(0, progress - 0.12) * Math.PI * 1.15) * 14;
      rearShoulder = { x: -10 + ext * 12, y: -56 };
      rearElbow = { x: -8 + ext * 28, y: -48 - arcLift * 0.9 };
      rearHand = { x: 6 + ext * 44, y: -62 - arcLift * 0.35 };
      rearAngle = -0.3 + ext * 0.4;
      rearGloveScale = 1 + Math.max(0, ext) * 0.28;
    } else if (fighter.action === "uppercut") {
      // Deep coiled dip followed by explosive rising chin-shot
      const dip = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.22);
      bodyBounce = 0;
      bodyCrouch = dip * 11 - Math.max(0, ext) * 6;
      torsoLean = -0.05 + ext * 0.14;
      shiftX = ext * 8;
      stride = ext * 5;

      leadElbow = { x: 6, y: -41 };
      leadHand = { x: 8, y: -58 };
      leadAngle = -1.0;

      rearShoulder = { x: -6 + ext * 13, y: -54 };
      rearElbow = { x: 4 + ext * 19, y: -32 - ext * 20 };
      rearHand = { x: 14 + ext * 28, y: -36 - ext * 50 };
      rearAngle = -1.25;
      rearGloveScale = 1 + Math.max(0, ext) * 0.3;
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);

    // Contact shadow on ring canvas
    const shadowWidth = (22 + Math.max(0, ext) * 8) * depthScale;
    ctx.fillStyle = "rgba(15, 23, 42, 0.38)";
    ctx.beginPath();
    ctx.ellipse(shiftX * 0.45 * depthScale, 3, shadowWidth, 7.5 * depthScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle ground indicator ring during active block
    if (fighter.action === "block") {
      ctx.strokeStyle = palette.ringAccent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 3, 25 * depthScale, 9 * depthScale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.scale(fighter.facing * depthScale, depthScale);
    ctx.translate(shiftX, -bodyBounce + bodyCrouch);

    // Back leg & boot
    ctx.strokeStyle = palette.skinShade;
    ctx.lineWidth = 8.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7, -28);
    ctx.lineTo(-10 - stride * 0.55, -14 + Math.max(0, bodyCrouch) * 0.2);
    ctx.lineTo(-14 - stride * 0.8, -3);
    ctx.stroke();

    ctx.fillStyle = palette.bootDark;
    ctx.beginPath();
    ctx.roundRect(-19 - stride * 0.8, -11, 10, 9, 2.5);
    ctx.fill();
    ctx.fillStyle = palette.bootMain;
    ctx.beginPath();
    ctx.ellipse(-12 - stride * 0.8, -1, 8.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-19 - stride * 0.8, 1.5, 14, 2);

    // Front leg & boot
    ctx.strokeStyle = palette.skinMain;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(7, -28);
    ctx.lineTo(12 + stride * 0.55, -14 + Math.max(0, bodyCrouch) * 0.2);
    ctx.lineTo(13 + stride * 0.75, -3);
    ctx.stroke();

    ctx.fillStyle = palette.bootMain;
    ctx.beginPath();
    ctx.roundRect(8 + stride * 0.75, -11, 10, 9, 2.5);
    ctx.fill();
    ctx.fillStyle = palette.bootHighlight;
    ctx.beginPath();
    ctx.ellipse(15 + stride * 0.75, -1, 9, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(7 + stride * 0.75, 1.5, 15, 2);

    // Upper body rotation
    ctx.save();
    ctx.translate(0, -30);
    ctx.rotate(torsoLean);
    ctx.translate(0, 30);

    const rearInFront =
      fighter.action === "cross" ||
      fighter.action === "hook" ||
      fighter.action === "uppercut" ||
      fighter.action === "block";

    if (!rearInFront) {
      drawArm(rearShoulder.x, rearShoulder.y, rearElbow.x, rearElbow.y, rearHand.x, rearHand.y, palette.skinShade, "#e2e8f0");
      drawBoxingGlove(rearHand.x, rearHand.y, 7.6 * rearGloveScale, rearAngle, palette.gloveRear, palette.gloveShade, false);
    }

    // Championship boxing trunks
    ctx.fillStyle = palette.trunkMain;
    ctx.beginPath();
    ctx.roundRect(-14, -38, 28, 17, 4);
    ctx.fill();
    ctx.fillStyle = palette.trunkStripe;
    ctx.fillRect(9, -35, 4, 14);
    ctx.fillStyle = palette.waistMain;
    ctx.fillRect(-14, -39, 28, 5);
    ctx.fillStyle = palette.waistPatch;
    ctx.fillRect(-5, -38, 10, 3);

    // Athletic torso
    ctx.fillStyle = palette.skinMain;
    ctx.beginPath();
    ctx.moveTo(-11, -38);
    ctx.lineTo(-15, -58);
    ctx.quadraticCurveTo(0, -64, 15, -58);
    ctx.lineTo(11, -38);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(30, 20, 10, 0.2)";
    ctx.beginPath();
    ctx.roundRect(-7, -53, 14, 12, 3);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 237, 213, 0.2)";
    ctx.beginPath();
    ctx.ellipse(5, -53, 6, 3.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Neck
    ctx.fillStyle = palette.skinShade;
    ctx.fillRect(-4.5, -67, 9, 8);

    // Head
    ctx.save();
    ctx.translate(headBobX, headBobY - 73);
    ctx.fillStyle = palette.headSkin;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.2, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(-1, -3.5, 9.2, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.fillStyle = palette.band;
    ctx.fillRect(-8.8, -5.8, 17.8, 2.8);

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(2, -1.5, 4.5, 1.8);
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(5, 1, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Lead arm
    drawArm(leadShoulder.x, leadShoulder.y, leadElbow.x, leadElbow.y, leadHand.x, leadHand.y, palette.skinMain, "#f8fafc");
    drawBoxingGlove(leadHand.x, leadHand.y, 7.8 * leadGloveScale, leadAngle, palette.gloveMain, palette.gloveShade, fighter.action === "jab" && ext > 0.5);

    // Rear arm drawn in front during block, cross, hook, uppercut
    if (rearInFront) {
      drawArm(rearShoulder.x, rearShoulder.y, rearElbow.x, rearElbow.y, rearHand.x, rearHand.y, palette.skinMain, "#f8fafc");
      drawBoxingGlove(rearHand.x, rearHand.y, 8 * rearGloveScale, rearAngle, palette.gloveMain, palette.gloveShade, ext > 0.5 && punching);
    }

    // Subtle charged emerald-gold glow on player's gloves while a counter window is open
    if (fighter.name === "player" && opponent.counterWindow > 0 && state.mode === "playing") {
      const pulse = 0.65 + Math.sin(state.time * 22) * 0.35;
      ctx.save();
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.75 * pulse})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(leadHand.x, leadHand.y, 12.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rearHand.x, rearHand.y, 12.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active punch speed trail
    if (punching && progress >= 0.16 && progress <= 0.58) {
      const trailAlpha = 1 - Math.abs(progress - 0.34) / 0.24;
      if (fighter.action === "jab") {
        drawPunchTrail(20, -58, leadHand.x - 4, leadHand.y, "jab", trailAlpha, palette);
      } else if (fighter.action === "uppercut") {
        drawPunchTrail(12, -34, rearHand.x - 2, rearHand.y + 4, "uppercut", trailAlpha, palette);
      } else {
        drawPunchTrail(8, -58, rearHand.x - 4, rearHand.y, "heavy", trailAlpha, palette);
      }
    }

    // Active block guard shimmer arc (bright emerald/gold while timed window is fresh, muted slate if held too early)
    if (fighter.action === "block") {
      const isPlayerGuardFresh =
        fighter.name !== "player" || state.time - player.blockStartedAt <= TIMED_BLOCK_WINDOW;
      ctx.save();
      ctx.strokeStyle = isPlayerGuardFresh ? "#34d399" : "rgba(148, 163, 184, 0.65)";
      ctx.lineWidth = isPlayerGuardFresh ? 3.6 : 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(13, -62, 16, -Math.PI * 0.6, Math.PI * 0.42);
      ctx.stroke();

      ctx.strokeStyle = isPlayerGuardFresh ? "rgba(254, 249, 195, 0.75)" : "rgba(251, 191, 36, 0.3)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(14, -62, 20, -Math.PI * 0.5, Math.PI * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  function drawOverheadLightRig() {
    // Steel truss gantry bar spanning overhead
    ctx.fillStyle = "#111827";
    ctx.fillRect(110, 22, 580, 12);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(110, 22, 580, 12);

    // Truss diagonal bracing
    ctx.beginPath();
    for (let x = 110; x < 690; x += 24) {
      ctx.moveTo(x, 22);
      ctx.lineTo(x + 12, 34);
      ctx.lineTo(x + 24, 22);
    }
    ctx.stroke();

    // Hanging vertical rig mounts
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(190, 0, 6, 22);
    ctx.fillRect(604, 0, 6, 22);

    const lampXs = [190, 274, 358, 442, 526, 610];

    // Volumetric spotlight cones illuminating the ring
    if (settings.effectsEnabled) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      lampXs.forEach((lx, i) => {
        const pulse = 0.92 + Math.sin(state.time * 1.1 + i * 0.9) * 0.08;
        const spreadTop = 10;
        const spreadBot = 128;
        const targetX = 400 + (lx - 400) * 0.62;
        const coneGrad = ctx.createLinearGradient(lx, 42, targetX, 460);
        coneGrad.addColorStop(0, `rgba(254, 249, 195, ${0.26 * pulse})`);
        coneGrad.addColorStop(0.55, `rgba(226, 232, 240, ${0.08 * pulse})`);
        coneGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(lx - spreadTop, 42);
        ctx.lineTo(lx + spreadTop, 42);
        ctx.lineTo(targetX + spreadBot, 468);
        ctx.lineTo(targetX - spreadBot, 468);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }

    // Floodlight fixtures + glowing bulbs
    lampXs.forEach((lx) => {
      ctx.fillStyle = "#1f2937";
      ctx.fillRect(lx - 13, 34, 26, 11);
      ctx.fillStyle = "#fef9c3";
      ctx.fillRect(lx - 10, 42, 20, 4);

      if (settings.effectsEnabled) {
        const halo = ctx.createRadialGradient(lx, 44, 1, lx, 44, 32);
        halo.addColorStop(0, "rgba(255, 251, 235, 0.88)");
        halo.addColorStop(0.4, "rgba(253, 224, 71, 0.25)");
        halo.addColorStop(1, "rgba(253, 224, 71, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lx, 44, 32, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  function drawAtmosphericDust() {
    if (!settings.effectsEnabled) return;
    ctx.save();
    for (const m of dustMotes) {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawArenaVignette() {
    const vig = ctx.createRadialGradient(400, 320, 210, 400, 320, 490);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(0, 0, 0, 0.56)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  function render() {
    ctx.save();
    if (screenShake > 0.2) {
      ctx.translate(
        (Math.random() - 0.5) * screenShake,
        (Math.random() - 0.5) * screenShake * 0.7
      );
    }

    // Shifting stage geometry transform in Level 2: Challenge mode
    const level = getLevel();
    if (!level.staticArena && state.mode === "playing") {
      const swayX = Math.sin(state.time * 0.9) * 14;
      const swayY = Math.cos(state.time * 0.65) * 6;
      const tilt = Math.sin(state.time * 0.55) * 0.016;
      ctx.translate(GAME_WIDTH / 2 + swayX, GAME_HEIGHT / 2 + swayY);
      ctx.rotate(tilt);
      ctx.translate(-GAME_WIDTH / 2, -GAME_HEIGHT / 2);
    }

    drawArenaShell();
    drawAudienceLayer("upper");
    drawLedRibbon();
    drawAudienceLayer("lower");
    drawArenaFloor();
    drawAudienceLayer("wings");
    drawCameraFlashes();

    drawRingApronAndShadow();
    drawRingCanvasMat();
    drawCornerAccessories();
    drawBackAndSideRopes();

    if (state.mode === "playing" || state.mode === "paused" || state.mode === "gameover") {
      // Depth-sort boxers by their ring depth (v) so the closer fighter renders in front
      const fighters = [
        { fighter: player, palette: PLAYER_PALETTE },
        { fighter: opponent, palette: OPPONENT_PALETTE },
      ].sort((a, b) => a.fighter.v - b.fighter.v);

      for (const entry of fighters) {
        drawBoxer(entry.fighter, entry.palette);
      }

      if (state.mode === "playing") {
        drawOpponentTimingIndicators();
      }
      drawImpactSparks();
      drawCallouts();
    }

    drawFrontRopesAndPosts();
    drawOverheadLightRig();
    drawAtmosphericDust();
    drawRingsideDeskAndForegroundCrowd();
    drawArenaVignette();
    drawDamageVignette();

    if (state.mode === "playing" || state.mode === "paused" || state.mode === "gameover") {
      drawHealthBars();
    }
    if (state.mode === "playing") {
      drawTimingLegend();
    }

    ctx.restore();
  }

  function gameLoop(timestamp) {
    if (!state.running) return;
    if (state.lastTime === 0) state.lastTime = timestamp;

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

    // Allow clicking on the canvas during play to throw Left/Right punches
    canvas.addEventListener("mousedown", (event) => {
      if (state.mode !== "playing") return;
      if (event.button === 0) triggerPunch("jab");
      if (event.button === 2) triggerPunch("cross");
    });

    canvas.addEventListener("contextmenu", (event) => {
      if (state.mode === "playing") event.preventDefault();
    });

    playBtn.addEventListener("click", () => {
      startMusic();
      startGame("standard");
    });

    levelsBtn.addEventListener("click", () => {
      startMusic();
      playClickSound();
      setMode("levels");
    });

    levelSelectBackBtn.addEventListener("click", () => {
      playClickSound();
      setMode("menu");
    });

    resultLevelsBtn.addEventListener("click", () => {
      playClickSound();
      setMode("levels");
    });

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

    if (nextLevelBtn) {
      nextLevelBtn.addEventListener("click", () => {
        const nextId = nextLevelBtn.dataset.nextLevel;
        if (nextId && LEVEL_CONFIGS[nextId]) {
          startMusic();
          startGame(nextId);
        }
      });
    }

    rematchBtn.addEventListener("click", () => {
      playBellSound();
      resetGame();
    });

    resultMenuBtn.addEventListener("click", () => {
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

    effectsToggle.addEventListener("change", () => {
      settings.effectsEnabled = effectsToggle.checked;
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
