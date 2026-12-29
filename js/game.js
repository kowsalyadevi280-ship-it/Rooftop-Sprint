(() => {
  "use strict";

  const CANVAS_WIDTH = 1920;
  const CANVAS_HEIGHT = 1080;
  const MAX_DELTA_MS = 33;
  const TOTAL_LEVELS = 10;
  const SAVE_KEY = "rooftop_sprint_save";

  let canvas = null;
  let ctx = null;
  let fullscreenBtn = null;
  let lastTimestamp = 0;
  let elapsedSeconds = 0;

  const state = {
    currentScreen: "menu",
    currentLevel: 1,
    unlockedLevel: 1,
    bestResults: {},
    soundEnabled: true,
    paused: false,
    restartConfirmPending: false,
    restartConfirmTimer: null,
  };

  function loadSaveData() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.unlockedLevel === "number") {
        state.unlockedLevel = Math.max(1, Math.min(TOTAL_LEVELS, parsed.unlockedLevel));
      }
      if (parsed && parsed.bestResults && typeof parsed.bestResults === "object") {
        state.bestResults = parsed.bestResults;
      }
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          unlockedLevel: state.unlockedLevel,
          bestResults: state.bestResults,
        })
      );
    } catch (_err) {
      // Ignore storage errors
    }
  }

  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    jumpPressed: false,
    jumpReleased: false,
  };

  const COYOTE_TIME = 0.12;
  const JUMP_BUFFER_TIME = 0.12;
  const JUMP_CUT_MULTIPLIER = 0.45;

  const player = {
    x: 240,
    y: 780,
    width: 44,
    height: 92,
    vx: 0,
    vy: 0,
    maxSpeed: 460,
    accel: 2600,
    friction: 2200,
    jumpForce: -880,
    gravity: 2100,
    maxFallSpeed: 1200,
    facing: 1,
    pose: "run",
    animTimer: 0,
    invincibleTimer: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    onGround: true,
    isClimbing: false,
    activeLadder: null,
    lives: 5,
    score: 0,
    coins: 0,
    timeRemaining: 60,
    safeX: 240,
    safeY: 780,
  };

  const STREET_Y = 1140;

  const LEVEL_DATA = [
    {
      name: "Sunny Rooftops",
      seed: 1011,
      timer: 65,
      buildingCount: 14,
      gapRange: [100, 170],
      heightRange: [620, 840],
      roofWidth: [320, 520],
      weights: { ladder: 0.25, spring: 0.25, elevator: 0.1, bridge: 0.15 },
      hazardChance: 0.2,
      skyColors: ["#0284c7", "#38bdf8"],
    },
    {
      name: "Ladder Challenge",
      seed: 2029,
      timer: 70,
      buildingCount: 15,
      gapRange: [110, 190],
      heightRange: [480, 860],
      roofWidth: [280, 460],
      weights: { ladder: 0.75, spring: 0.2, elevator: 0.15, bridge: 0.2 },
      hazardChance: 0.25,
      skyColors: ["#0369a1", "#7dd3fc"],
    },
    {
      name: "Spike Escape",
      seed: 3047,
      timer: 70,
      buildingCount: 16,
      gapRange: [120, 200],
      heightRange: [560, 840],
      roofWidth: [340, 520],
      weights: { ladder: 0.3, spring: 0.35, elevator: 0.15, bridge: 0.2 },
      hazardChance: 0.65,
      skyColors: ["#1e3a8a", "#3b82f6"],
    },
    {
      name: "Water Trouble",
      seed: 4073,
      timer: 75,
      buildingCount: 17,
      gapRange: [160, 260],
      heightRange: [600, 860],
      roofWidth: [260, 420],
      weights: { ladder: 0.3, spring: 0.35, elevator: 0.2, bridge: 0.55 },
      hazardChance: 0.45,
      skyColors: ["#0f766e", "#2dd4bf"],
    },
    {
      name: "Sunset Race",
      seed: 5099,
      timer: 75,
      buildingCount: 18,
      gapRange: [140, 230],
      heightRange: [520, 840],
      roofWidth: [280, 460],
      weights: { ladder: 0.35, spring: 0.4, elevator: 0.25, bridge: 0.4 },
      hazardChance: 0.5,
      skyColors: ["#7c2d12", "#f97316"],
    },
    {
      name: "Sky Elevator",
      seed: 6131,
      timer: 80,
      buildingCount: 19,
      gapRange: [130, 220],
      heightRange: [440, 860],
      roofWidth: [260, 440],
      weights: { ladder: 0.35, spring: 0.3, elevator: 0.7, bridge: 0.3 },
      hazardChance: 0.5,
      skyColors: ["#312e81", "#6366f1"],
    },
    {
      name: "Night Runner",
      seed: 7177,
      timer: 80,
      buildingCount: 20,
      gapRange: [150, 250],
      heightRange: [500, 850],
      roofWidth: [260, 430],
      weights: { ladder: 0.4, spring: 0.4, elevator: 0.3, bridge: 0.45 },
      hazardChance: 0.6,
      skyColors: ["#090d16", "#1e293b"],
    },
    {
      name: "Moving Rooftop Race",
      seed: 8209,
      timer: 85,
      buildingCount: 21,
      gapRange: [160, 260],
      heightRange: [520, 840],
      roofWidth: [250, 400],
      weights: { ladder: 0.35, spring: 0.35, elevator: 0.35, bridge: 0.75 },
      hazardChance: 0.6,
      skyColors: ["#4c1d95", "#8b5cf6"],
    },
    {
      name: "Wind Tunnel",
      seed: 9241,
      timer: 85,
      buildingCount: 22,
      gapRange: [160, 270],
      heightRange: [480, 850],
      roofWidth: [260, 420],
      weights: { ladder: 0.4, spring: 0.45, elevator: 0.35, bridge: 0.5 },
      hazardChance: 0.75,
      skyColors: ["#164e63", "#06b6d4"],
    },
    {
      name: "Rooftop Finale",
      seed: 10301,
      timer: 95,
      buildingCount: 25,
      gapRange: [170, 280],
      heightRange: [440, 860],
      roofWidth: [240, 400],
      weights: { ladder: 0.5, spring: 0.5, elevator: 0.5, bridge: 0.65 },
      hazardChance: 0.8,
      skyColors: ["#450a0a", "#dc2626"],
    },
  ];

  const camera = {
    x: 0,
    y: 0,
    smoothX: 8,
    smoothY: 6,
  };

  let levelWidth = 6000;
  let levelTimer = 0;
  let platforms = [];
  let ladders = [];
  let springboards = [];
  let elevators = [];
  let movingBridges = [];
  let spikes = [];
  let crates = [];
  let windZones = [];
  let collectibles = [];
  let finishGate = null;
  let audioCtx = null;

  function playTone(freqStart, freqEnd, duration, type = "sine", volume = 0.14) {
    if (!state.soundEnabled) {
      return;
    }
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          audioCtx = new AudioContextClass();
        }
      }
      if (!audioCtx) {
        return;
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, audioCtx.currentTime + duration);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_err) {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function playSpringSound() {
    playTone(220, 660, 0.18, "triangle", 0.18);
  }

  function playJumpSound() {
    playTone(260, 480, 0.12, "sine", 0.12);
  }

  function playCoinSound() {
    playTone(660, 990, 0.1, "sine", 0.12);
  }

  function playHurtSound() {
    playTone(220, 90, 0.22, "sawtooth", 0.15);
  }

  function playWinSound() {
    playTone(440, 880, 0.3, "triangle", 0.16);
  }

  function createSeededRng(seed) {
    let s = seed >>> 0;
    return () => {
      s += 0x6d2b79f5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateLevel(levelNumber) {
    const cfg = LEVEL_DATA[Math.max(0, Math.min(LEVEL_DATA.length - 1, levelNumber - 1))];
    const rng = createSeededRng(cfg.seed);
    const generated = [];
    const generatedLadders = [];
    const generatedSprings = [];
    const generatedElevators = [];
    const generatedBridges = [];
    const generatedSpikes = [];
    const generatedCrates = [];
    const generatedWind = [];
    const generatedCollectibles = [];
    const buildingPalette = ["#1e293b", "#172554", "#1e1b4b", "#27272a", "#0f172a"];

    // Safe starting rooftop
    let cursorX = 0;
    let currentY = 780;
    const startW = 560;
    generated.push({
      x: cursorX,
      y: currentY,
      w: startW,
      h: STREET_Y - currentY,
      color: buildingPalette[0],
      capColor: "#64748b",
      seed: Math.floor(rng() * 10000),
    });
    cursorX += startW;

    const [minGap, maxGap] = cfg.gapRange;
    const [minH, maxH] = cfg.heightRange;
    const [minW, maxW] = cfg.roofWidth;

    for (let i = 0; i < cfg.buildingCount; i += 1) {
      const prevY = currentY;
      const gap = minGap + Math.floor(rng() * (maxGap - minGap));
      const width = minW + Math.floor(rng() * (maxW - minW));
      const heightDelta = Math.floor((rng() - 0.5) * 240);
      currentY = Math.max(minH, Math.min(maxH, currentY + heightDelta));

      cursorX += gap;
      generated.push({
        x: cursorX,
        y: currentY,
        w: width,
        h: STREET_Y - currentY,
        color: buildingPalette[Math.floor(rng() * buildingPalette.length)],
        capColor: "#64748b",
        seed: Math.floor(rng() * 10000),
      });

      // Place a ladder against tall walls
      if (prevY - currentY > 50 || rng() < cfg.weights.ladder) {
        const ladderH = Math.min(STREET_Y - currentY, 260);
        generatedLadders.push({
          x: cursorX - 24,
          y: currentY,
          w: 36,
          h: ladderH,
        });
      }

      // Place a springboard on some rooftops
      if (rng() < cfg.weights.spring && width >= 280) {
        generatedSprings.push({
          x: cursorX + Math.floor(width * 0.55),
          y: currentY - 18,
          w: 56,
          h: 18,
          squashTimer: 0,
        });
      }

      // Place spikes or solid crates fairly in the middle of wider rooftops
      if (width >= 320 && rng() < cfg.hazardChance) {
        if (rng() < 0.55) {
          generatedSpikes.push({
            x: cursorX + Math.floor(width * 0.35),
            y: currentY - 22,
            w: 64,
            h: 22,
          });
        } else {
          generatedCrates.push({
            x: cursorX + Math.floor(width * 0.4),
            y: currentY - 52,
            w: 52,
            h: 52,
          });
        }
      }

      // Place a wind zone over some gaps
      if (rng() < cfg.hazardChance * 0.65) {
        generatedWind.push({
          x: cursorX - gap - 20,
          y: currentY - 220,
          w: gap + 40,
          h: 240,
          forceX: rng() < 0.5 ? 480 : -420,
        });
      }

      // Coins in an arc over the gap
      const arcSteps = 4;
      for (let a = 1; a <= arcSteps; a += 1) {
        const t = a / (arcSteps + 1);
        const arcX = cursorX - gap + gap * t;
        const arcY = Math.min(prevY, currentY) - 70 - Math.sin(t * Math.PI) * 90;
        generatedCollectibles.push({
          type: "coin",
          x: arcX,
          y: arcY,
          r: 14,
          collected: false,
        });
      }

      // Coins in a row over rooftops, plus occasional large gold coins and star bonuses
      if (i % 2 === 0) {
        const rowCount = Math.min(5, Math.floor((width - 80) / 48));
        for (let c = 0; c < rowCount; c += 1) {
          const isBig = c === Math.floor(rowCount / 2) && i % 4 === 0;
          generatedCollectibles.push({
            type: isBig ? "bigCoin" : "coin",
            x: cursorX + 50 + c * 48,
            y: currentY - (isBig ? 54 : 42),
            r: isBig ? 22 : 14,
            collected: false,
          });
        }
      }

      if (i % 5 === 3) {
        generatedCollectibles.push({
          type: "star",
          x: cursorX + Math.floor(width * 0.5),
          y: currentY - 110,
          r: 20,
          collected: false,
        });
      }

      // Place a vertical elevator between roofs
      if (i % 4 === 2) {
        const lowY = Math.min(860, currentY + 140);
        const highY = Math.max(420, currentY - 140);
        generatedElevators.push({
          x: cursorX + width + 18,
          y: lowY,
          w: 96,
          h: 20,
          minY: highY,
          maxY: lowY,
          speed: 140,
          dir: -1,
          pauseTimer: 0.6,
          dy: 0,
        });
        cursorX += 116;
      }

      // Place a moving platform, rope bridge, or bobbing bridge across wide gaps
      if (i % 4 === 1) {
        const span = 220;
        const bridgeX = cursorX + width;
        const bridgeY = currentY + 10;
        const mod = i % 3;
        if (mod === 0) {
          // Horizontal moving platform
          generatedBridges.push({
            type: "horizontal",
            baseX: bridgeX + 40,
            baseY: bridgeY,
            x: bridgeX + 40,
            y: bridgeY,
            w: 110,
            h: 20,
            range: 65,
            freq: 2.0,
            phase: i * 0.7,
            dx: 0,
            dy: 0,
          });
        } else if (mod === 1) {
          // Rope bridge
          generatedBridges.push({
            type: "rope",
            baseX: bridgeX + 10,
            baseY: bridgeY,
            x: bridgeX + 10,
            y: bridgeY,
            w: span - 20,
            h: 16,
            range: 6,
            freq: 3.0,
            phase: i * 0.5,
            dx: 0,
            dy: 0,
          });
        } else {
          // Bobbing bridge
          generatedBridges.push({
            type: "bobbing",
            baseX: bridgeX + 30,
            baseY: bridgeY,
            x: bridgeX + 30,
            y: bridgeY,
            w: span - 60,
            h: 20,
            range: 38,
            freq: 2.4,
            phase: i * 0.9,
            dx: 0,
            dy: 0,
          });
        }
        cursorX += span;
      }

      cursorX += width;
    }

    platforms = generated;
    ladders = generatedLadders;
    springboards = generatedSprings;
    elevators = generatedElevators;
    movingBridges = generatedBridges;
    spikes = generatedSpikes;
    crates = generatedCrates;
    windZones = generatedWind;
    collectibles = generatedCollectibles;
    const lastPlat = generated[generated.length - 1];
    finishGate = {
      x: lastPlat.x + lastPlat.w - 90,
      y: lastPlat.y - 120,
      w: 24,
      h: 120,
      isTrophy: levelNumber === 10,
    };
    levelWidth = cursorX + 320;
  }

  const screens = {};

  function init() {
    canvas = document.getElementById("gameCanvas");
    if (!canvas) {
      return;
    }

    ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    fullscreenBtn = document.getElementById("fullscreenBtn");
    loadSaveData();
    setupFullscreen();
    setupScreenManager();
    setupInput();
    handleResize();
    window.addEventListener("resize", handleResize);

    lastTimestamp = performance.now();
    requestAnimationFrame(gameLoop);
  }

  function setupScreenManager() {
    screens.menu = document.getElementById("screen-menu");
    screens.instructions = document.getElementById("screen-instructions");
    screens.levels = document.getElementById("screen-levels");
    screens.playing = document.getElementById("screen-playing");
    screens.gameover = document.getElementById("screen-gameover");
    screens.levelcomplete = document.getElementById("screen-levelcomplete");
    screens.victory = document.getElementById("screen-victory");

    const btnPlay = document.getElementById("btnPlay");
    const btnLevels = document.getElementById("btnLevels");
    const btnInstructions = document.getElementById("btnInstructions");
    const btnSound = document.getElementById("btnSound");
    const btnRestart = document.getElementById("btnRestart");
    const restartStatus = document.getElementById("restartStatus");
    const btnBackFromInstructions = document.getElementById("btnBackFromInstructions");
    const btnBackFromLevels = document.getElementById("btnBackFromLevels");
    const btnBackToMenu = document.getElementById("btnBackToMenu");
    const btnPause = document.getElementById("btnPause");
    const btnHudRestart = document.getElementById("btnHudRestart");
    const btnHudSound = document.getElementById("btnHudSound");
    const btnRetry = document.getElementById("btnRetry");
    const btnGameOverMenu = document.getElementById("btnGameOverMenu");
    const btnNextLevel = document.getElementById("btnNextLevel");
    const btnCompleteRetry = document.getElementById("btnCompleteRetry");
    const btnCompleteMenu = document.getElementById("btnCompleteMenu");
    const btnPlayAgain = document.getElementById("btnPlayAgain");
    const btnVictoryMenu = document.getElementById("btnVictoryMenu");
    const levelGrid = document.getElementById("levelGrid");

    if (btnPlay) {
      btnPlay.addEventListener("click", () => startLevel(state.currentLevel));
    }

    if (btnLevels) {
      btnLevels.addEventListener("click", () => showScreen("levels"));
    }

    if (btnInstructions) {
      btnInstructions.addEventListener("click", () => showScreen("instructions"));
    }

    if (btnSound) {
      btnSound.addEventListener("click", () => {
        toggleSound();
      });
    }

    if (btnHudSound) {
      btnHudSound.addEventListener("click", () => {
        toggleSound();
      });
    }

    if (btnPause) {
      btnPause.addEventListener("click", () => {
        state.paused = !state.paused;
        btnPause.textContent = state.paused ? "Resume" : "Pause";
      });
    }

    if (btnHudRestart) {
      btnHudRestart.addEventListener("click", () => {
        startLevel(state.currentLevel);
      });
    }

    if (btnRetry) {
      btnRetry.addEventListener("click", () => {
        startLevel(state.currentLevel);
      });
    }

    if (btnGameOverMenu) {
      btnGameOverMenu.addEventListener("click", () => {
        showScreen("menu");
      });
    }

    if (btnNextLevel) {
      btnNextLevel.addEventListener("click", () => {
        if (state.currentLevel < TOTAL_LEVELS) {
          startLevel(state.currentLevel + 1);
        } else {
          showScreen("menu");
        }
      });
    }

    if (btnCompleteRetry) {
      btnCompleteRetry.addEventListener("click", () => {
        startLevel(state.currentLevel);
      });
    }

    if (btnCompleteMenu) {
      btnCompleteMenu.addEventListener("click", () => {
        showScreen("menu");
      });
    }

    if (btnPlayAgain) {
      btnPlayAgain.addEventListener("click", () => {
        startLevel(1);
      });
    }

    if (btnVictoryMenu) {
      btnVictoryMenu.addEventListener("click", () => {
        showScreen("menu");
      });
    }

    if (btnRestart) {
      btnRestart.addEventListener("click", () => {
        if (!state.restartConfirmPending) {
          state.restartConfirmPending = true;
          btnRestart.textContent = "Click Again to Confirm";
          btnRestart.classList.add("confirming");
          if (restartStatus) {
            restartStatus.textContent = "This will erase your saved progress.";
          }

          clearTimeout(state.restartConfirmTimer);
          state.restartConfirmTimer = setTimeout(() => {
            resetRestartButton(btnRestart, restartStatus);
          }, 4000);
          return;
        }

        clearTimeout(state.restartConfirmTimer);
        try {
          localStorage.removeItem(SAVE_KEY);
        } catch (_err) {
          // Ignore storage errors
        }
        state.currentLevel = 1;
        state.unlockedLevel = 1;
        state.bestResults = {};
        renderLevelGrid();
        resetRestartButton(btnRestart, restartStatus);
        if (restartStatus) {
          restartStatus.textContent = "Save progress erased.";
        }
      });
    }

    if (btnBackFromInstructions) {
      btnBackFromInstructions.addEventListener("click", () => showScreen("menu"));
    }

    if (btnBackFromLevels) {
      btnBackFromLevels.addEventListener("click", () => showScreen("menu"));
    }

    if (btnBackToMenu) {
      btnBackToMenu.addEventListener("click", () => showScreen("menu"));
    }

    renderLevelGrid();
    showScreen("menu");
  }

  function renderLevelGrid() {
    const levelGrid = document.getElementById("levelGrid");
    if (!levelGrid) {
      return;
    }
    levelGrid.innerHTML = "";
    for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
      const isLocked = i > state.unlockedLevel;
      const levelBtn = document.createElement("button");
      levelBtn.type = "button";
      levelBtn.className = "level-btn";
      levelBtn.disabled = isLocked;
      levelBtn.textContent = isLocked ? `🔒 ${i}` : `${i}`;
      levelBtn.setAttribute("aria-label", isLocked ? `Level ${i} (Locked)` : `Level ${i}`);
      if (!isLocked) {
        levelBtn.addEventListener("click", () => startLevel(i));
      }
      levelGrid.appendChild(levelBtn);
    }
  }

  function resetRestartButton(btnRestart, restartStatus) {
    state.restartConfirmPending = false;
    if (btnRestart) {
      btnRestart.textContent = "Restart";
      btnRestart.classList.remove("confirming");
    }
    if (restartStatus) {
      restartStatus.textContent = "";
    }
  }

  function showScreen(name) {
    state.currentScreen = name;
    Object.keys(screens).forEach((key) => {
      if (screens[key]) {
        screens[key].classList.toggle("active", key === name);
      }
    });

    if (name === "levels") {
      renderLevelGrid();
    }

    if (name !== "menu") {
      const btnRestart = document.getElementById("btnRestart");
      const restartStatus = document.getElementById("restartStatus");
      clearTimeout(state.restartConfirmTimer);
      resetRestartButton(btnRestart, restartStatus);
    }
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    const label = `Sound: ${state.soundEnabled ? "ON" : "OFF"}`;
    const btnSound = document.getElementById("btnSound");
    const btnHudSound = document.getElementById("btnHudSound");
    if (btnSound) {
      btnSound.textContent = label;
    }
    if (btnHudSound) {
      btnHudSound.textContent = label;
    }
  }

  function startLevel(levelNumber) {
    state.currentLevel = levelNumber;
    const cfg = LEVEL_DATA[Math.max(0, Math.min(LEVEL_DATA.length - 1, levelNumber - 1))];
    state.paused = false;
    const btnPause = document.getElementById("btnPause");
    if (btnPause) {
      btnPause.textContent = "Pause";
    }
    const hudLevelLabel = document.getElementById("hudLevelLabel");
    if (hudLevelLabel) {
      hudLevelLabel.textContent = `${levelNumber}. ${cfg.name}`;
    }
    player.lives = 5;
    player.score = 0;
    player.coins = 0;
    player.timeRemaining = cfg.timer;
    updateLivesHud();
    updateScoreHud();
    updateTimeHud();
    levelTimer = 0;
    generateLevel(levelNumber);
    respawnPlayer(true);
    updateDistanceHud();
    camera.x = 0;
    camera.y = Math.min(STREET_Y - CANVAS_HEIGHT, Math.max(0, player.y - CANVAS_HEIGHT * 0.65));
    showScreen("playing");
  }

  function updateLivesHud() {
    const hudLivesLabel = document.getElementById("hudLivesLabel");
    if (hudLivesLabel) {
      hudLivesLabel.textContent = `Lives: ${player.lives}`;
    }
  }

  function updateScoreHud() {
    const hudScoreLabel = document.getElementById("hudScoreLabel");
    const hudCoinsLabel = document.getElementById("hudCoinsLabel");
    if (hudScoreLabel) {
      hudScoreLabel.textContent = `Score: ${player.score}`;
    }
    if (hudCoinsLabel) {
      hudCoinsLabel.textContent = `Coins: ${player.coins}`;
    }
  }

  function updateTimeHud() {
    const hudTimeLabel = document.getElementById("hudTimeLabel");
    if (hudTimeLabel) {
      hudTimeLabel.textContent = `Time: ${Math.max(0, Math.ceil(player.timeRemaining))}s`;
    }
  }

  function updateDistanceHud() {
    const totalMeters = Math.max(1, Math.round(levelWidth / 50));
    const currentMeters = Math.min(totalMeters, Math.max(0, Math.round(player.x / 50)));
    const pct = Math.min(100, Math.max(0, (player.x / levelWidth) * 100));

    const hudDistanceLabel = document.getElementById("hudDistanceLabel");
    const hudProgressBar = document.getElementById("hudProgressBar");
    if (hudDistanceLabel) {
      hudDistanceLabel.textContent = `${currentMeters}m / ${totalMeters}m`;
    }
    if (hudProgressBar) {
      hudProgressBar.style.width = `${pct.toFixed(1)}%`;
    }
  }

  function triggerGameOver(reason) {
    const reasonEl = document.getElementById("gameOverReason");
    if (reasonEl) {
      reasonEl.textContent = reason;
    }
    showScreen("gameover");
  }

  function hurtPlayer(fallIntoWater) {
    if (player.invincibleTimer > 0 && !fallIntoWater) {
      return;
    }

    player.lives -= 1;
    updateLivesHud();
    playHurtSound();

    if (player.lives <= 0) {
      triggerGameOver("Out of lives!");
      return;
    }

    respawnPlayer(false);
  }

  function respawnPlayer(fullReset) {
    if (fullReset) {
      player.safeX = 240;
      player.safeY = 780;
    }
    player.x = player.safeX;
    player.y = player.safeY;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.pose = "run";
    player.onGround = true;
    player.isClimbing = false;
    player.activeLadder = null;
    player.invincibleTimer = 2.0;
  }

  function setupInput() {
    if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
      document.body.classList.add("touch-device");
    }

    window.addEventListener("keydown", (event) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        keys.left = true;
      } else if (event.code === "ArrowRight" || event.code === "KeyD") {
        keys.right = true;
      } else if (event.code === "ArrowUp" || event.code === "KeyW") {
        keys.up = true;
        if (!keys.jump) {
          keys.jumpPressed = true;
        }
        keys.jump = true;
      } else if (event.code === "ArrowDown" || event.code === "KeyS") {
        keys.down = true;
      } else if (event.code === "Space") {
        if (!keys.jump) {
          keys.jumpPressed = true;
        }
        keys.jump = true;
      } else if (event.code === "KeyR" && state.currentScreen === "playing") {
        respawnPlayer();
      }
    });

    window.addEventListener("keyup", (event) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        keys.left = false;
      } else if (event.code === "ArrowRight" || event.code === "KeyD") {
        keys.right = false;
      } else if (event.code === "ArrowUp" || event.code === "KeyW") {
        keys.up = false;
        if (keys.jump) {
          keys.jumpReleased = true;
        }
        keys.jump = false;
      } else if (event.code === "ArrowDown" || event.code === "KeyS") {
        keys.down = false;
      } else if (event.code === "Space") {
        if (keys.jump) {
          keys.jumpReleased = true;
        }
        keys.jump = false;
      }
    });

    bindTouchButton("touchLeft", "left");
    bindTouchButton("touchRight", "right");
    bindTouchButton("touchUp", "up");
    bindTouchButton("touchDown", "down");
    bindTouchJump("touchJump");
  }

  function bindTouchButton(elementId, keyName) {
    const btn = document.getElementById(elementId);
    if (!btn) {
      return;
    }

    const press = (event) => {
      event.preventDefault();
      keys[keyName] = true;
      btn.classList.add("pressed");
    };

    const release = (event) => {
      event.preventDefault();
      keys[keyName] = false;
      btn.classList.remove("pressed");
    };

    btn.addEventListener("touchstart", press, { passive: false });
    btn.addEventListener("touchend", release, { passive: false });
    btn.addEventListener("touchcancel", release, { passive: false });
  }

  function bindTouchJump(elementId) {
    const btn = document.getElementById(elementId);
    if (!btn) {
      return;
    }

    const press = (event) => {
      event.preventDefault();
      if (!keys.jump) {
        keys.jumpPressed = true;
      }
      keys.jump = true;
      btn.classList.add("pressed");
    };

    const release = (event) => {
      event.preventDefault();
      if (keys.jump) {
        keys.jumpReleased = true;
      }
      keys.jump = false;
      btn.classList.remove("pressed");
    };

    btn.addEventListener("touchstart", press, { passive: false });
    btn.addEventListener("touchend", release, { passive: false });
    btn.addEventListener("touchcancel", release, { passive: false });
  }

  function handleResize() {
    if (!canvas) {
      return;
    }

    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;
    const targetAspect = CANVAS_WIDTH / CANVAS_HEIGHT;
    const windowAspect = windowWidth / windowHeight;

    let displayWidth = windowWidth;
    let displayHeight = windowHeight;

    if (windowAspect > targetAspect) {
      displayHeight = windowHeight;
      displayWidth = displayHeight * targetAspect;
    } else {
      displayWidth = windowWidth;
      displayHeight = displayWidth / targetAspect;
    }

    canvas.style.width = `${Math.floor(displayWidth)}px`;
    canvas.style.height = `${Math.floor(displayHeight)}px`;
  }

  function setupFullscreen() {
    if (!fullscreenBtn) {
      return;
    }

    const container = document.querySelector(".game-container");
    if (!container || !document.fullscreenEnabled) {
      fullscreenBtn.style.display = "none";
      return;
    }

    const updateButtonLabel = () => {
      fullscreenBtn.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
    };

    const toggleFullscreen = async () => {
      try {
        if (!document.fullscreenElement) {
          await container.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (_err) {
        // Ignore fullscreen rejection (e.g. if blocked by browser policy)
      }
    };

    fullscreenBtn.addEventListener("click", toggleFullscreen);
    document.addEventListener("fullscreenchange", updateButtonLabel);
    window.addEventListener("keydown", (event) => {
      if (event.key === "f" || event.key === "F") {
        toggleFullscreen();
      }
    });

    updateButtonLabel();
  }

  function gameLoop(timestamp) {
    const rawDeltaMs = timestamp - lastTimestamp;
    lastTimestamp = timestamp;

    const clampedDeltaMs = Math.min(Math.max(rawDeltaMs, 0), MAX_DELTA_MS);
    const dt = clampedDeltaMs / 1000;

    update(dt);
    render(ctx);

    requestAnimationFrame(gameLoop);
  }

  function update(dt) {
    elapsedSeconds += dt;

    if (state.currentScreen !== "playing" || state.paused) {
      return;
    }

    levelTimer += dt;
    player.timeRemaining = Math.max(0, player.timeRemaining - dt);
    updateTimeHud();
    if (player.timeRemaining <= 0) {
      triggerGameOver("Time's up!");
      return;
    }
    updateElevators(dt);
    updateMovingBridges();
    updateSpringboards(dt);
    updatePlayer(dt);
    checkCollectibles();
    updateDistanceHud();
    if (finishGate && player.x >= finishGate.x) {
      playWinSound();
      triggerLevelComplete();
      return;
    }
    updateCamera(dt);
  }

  function triggerLevelComplete() {
    const cfg = LEVEL_DATA[Math.max(0, Math.min(LEVEL_DATA.length - 1, state.currentLevel - 1))];
    const timeBonus = Math.ceil(player.timeRemaining) * 10;
    const livesBonus = player.lives * 100;
    const totalScore = player.score + timeBonus + livesBonus;
    const timeTaken = Math.max(0, Math.round(levelTimer));

    // Unlock next level and save best result
    if (state.currentLevel >= state.unlockedLevel && state.currentLevel < TOTAL_LEVELS) {
      state.unlockedLevel = state.currentLevel + 1;
    }
    const prevBest = state.bestResults[state.currentLevel];
    if (!prevBest || totalScore > prevBest.score) {
      state.bestResults[state.currentLevel] = {
        score: totalScore,
        coins: player.coins,
        bestTime: timeTaken,
      };
    }
    saveProgress();

    const titleEl = document.getElementById("completeLevelTitle");
    if (titleEl) {
      titleEl.textContent = `Level ${state.currentLevel}: ${cfg.name}`;
    }

    const statsEl = document.getElementById("completeStats");
    if (statsEl) {
      statsEl.innerHTML = `
        <div><strong>Score:</strong> ${totalScore} (Base ${player.score} + Time Bonus ${timeBonus} + Lives Bonus ${livesBonus})</div>
        <div><strong>Coins:</strong> ${player.coins}</div>
        <div><strong>Time Taken:</strong> ${timeTaken}s</div>
        <div><strong>Lives Remaining:</strong> ${player.lives}</div>
      `;
    }

    const btnNext = document.getElementById("btnNextLevel");
    if (btnNext) {
      btnNext.style.display = state.currentLevel < TOTAL_LEVELS ? "block" : "none";
    }

    if (state.currentLevel === TOTAL_LEVELS) {
      triggerVictoryScreen();
      return;
    }

    showScreen("levelcomplete");
  }

  function triggerVictoryScreen() {
    let totalScore = 0;
    let totalCoins = 0;
    let totalTime = 0;

    Object.keys(state.bestResults).forEach((lvl) => {
      const res = state.bestResults[lvl];
      if (res) {
        totalScore += res.score || 0;
        totalCoins += res.coins || 0;
        totalTime += res.bestTime || 0;
      }
    });

    const statsEl = document.getElementById("victoryStats");
    if (statsEl) {
      statsEl.innerHTML = `
        <div><strong>Total Score:</strong> ${totalScore}</div>
        <div><strong>Total Coins:</strong> ${totalCoins}</div>
        <div><strong>Total Completion Time:</strong> ${totalTime}s</div>
      `;
    }

    showScreen("victory");
  }

  function checkCollectibles() {
    const px = player.x;
    const py = player.y - player.height / 2;

    for (let i = 0; i < collectibles.length; i += 1) {
      const item = collectibles[i];
      if (item.collected) {
        continue;
      }

      const dx = px - item.x;
      const dy = py - item.y;
      const hitDist = item.r + 28;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        item.collected = true;
        playCoinSound();
        if (item.type === "coin") {
          player.coins += 1;
          player.score += 10;
        } else if (item.type === "bigCoin") {
          player.coins += 1;
          player.score += 50;
        } else if (item.type === "star") {
          player.timeRemaining += 5;
          player.score += 25;
          updateTimeHud();
        }
        updateScoreHud();
      }
    }
  }

  function updateMovingBridges() {
    for (let i = 0; i < movingBridges.length; i += 1) {
      const b = movingBridges[i];
      const prevX = b.x;
      const prevY = b.y;
      const offset = Math.sin(levelTimer * b.freq + b.phase) * b.range;

      if (b.type === "horizontal") {
        b.x = b.baseX + offset;
        b.y = b.baseY;
      } else {
        b.x = b.baseX;
        b.y = b.baseY + offset;
      }

      b.dx = b.x - prevX;
      b.dy = b.y - prevY;
    }
  }

  function updateElevators(dt) {
    for (let i = 0; i < elevators.length; i += 1) {
      const el = elevators[i];
      const prevY = el.y;

      if (el.pauseTimer > 0) {
        el.pauseTimer = Math.max(0, el.pauseTimer - dt);
        el.dy = 0;
        continue;
      }

      el.y += el.dir * el.speed * dt;
      if (el.y <= el.minY) {
        el.y = el.minY;
        el.dir = 1;
        el.pauseTimer = 0.6;
      } else if (el.y >= el.maxY) {
        el.y = el.maxY;
        el.dir = -1;
        el.pauseTimer = 0.6;
      }
      el.dy = el.y - prevY;
    }
  }

  function updateSpringboards(dt) {
    for (let i = 0; i < springboards.length; i += 1) {
      const sp = springboards[i];
      if (sp.squashTimer > 0) {
        sp.squashTimer = Math.max(0, sp.squashTimer - dt);
      }
    }
  }

  function updateCamera(dt) {
    const targetX = player.x - CANVAS_WIDTH * 0.35;
    const targetY = player.y - CANVAS_HEIGHT * 0.65;

    const maxCamX = Math.max(0, levelWidth - CANVAS_WIDTH);
    const maxCamY = Math.max(0, STREET_Y - CANVAS_HEIGHT);

    const clampedTargetX = Math.max(0, Math.min(maxCamX, targetX));
    const clampedTargetY = Math.max(-200, Math.min(maxCamY, targetY));

    const alphaX = 1 - Math.exp(-camera.smoothX * dt);
    const alphaY = 1 - Math.exp(-camera.smoothY * dt);

    camera.x += (clampedTargetX - camera.x) * alphaX;
    camera.y += (clampedTargetY - camera.y) * alphaY;
  }

  function updatePlayer(dt) {
    player.animTimer += dt;

    if (player.invincibleTimer > 0) {
      player.invincibleTimer = Math.max(0, player.invincibleTimer - dt);
    }

    // Jump buffer & coyote time timers
    if (keys.jumpPressed) {
      player.jumpBufferTimer = JUMP_BUFFER_TIME;
      keys.jumpPressed = false;
    } else if (player.jumpBufferTimer > 0) {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    if (player.onGround) {
      player.coyoteTimer = COYOTE_TIME;
    } else if (player.coyoteTimer > 0) {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    // Check ladder grab
    const overlappingLadder = findOverlappingLadder(player);
    if (!player.isClimbing && overlappingLadder && (keys.up || keys.down)) {
      player.isClimbing = true;
      player.activeLadder = overlappingLadder;
      player.vx = 0;
      player.vy = 0;
      player.x = overlappingLadder.x + overlappingLadder.w / 2;
      player.onGround = false;
    }

    // Climbing state (gravity off)
    if (player.isClimbing && player.activeLadder) {
      const climbSpeed = 280;
      if (keys.jumpPressed) {
        player.isClimbing = false;
        player.activeLadder = null;
        player.vy = player.jumpForce;
        player.jumpBufferTimer = 0;
      } else {
        let climbDir = 0;
        if (keys.up) {
          climbDir -= 1;
        }
        if (keys.down) {
          climbDir += 1;
        }
        player.y += climbDir * climbSpeed * dt;
        player.pose = "climb";

        // Lift onto roof when reaching the top
        if (player.y <= player.activeLadder.y) {
          player.y = player.activeLadder.y;
          player.x = player.activeLadder.x + player.activeLadder.w + 16;
          player.vy = 0;
          player.onGround = true;
          player.isClimbing = false;
          player.activeLadder = null;
        } else if (player.y > player.activeLadder.y + player.activeLadder.h) {
          player.y = player.activeLadder.y + player.activeLadder.h;
          player.isClimbing = false;
          player.activeLadder = null;
        }
        return;
      }
    }

    // Horizontal acceleration & friction
    if (keys.left && !keys.right) {
      player.vx = Math.max(-player.maxSpeed, player.vx - player.accel * dt);
      player.facing = -1;
    } else if (keys.right && !keys.left) {
      player.vx = Math.min(player.maxSpeed, player.vx + player.accel * dt);
      player.facing = 1;
    } else if (player.vx > 0) {
      player.vx = Math.max(0, player.vx - player.friction * dt);
    } else if (player.vx < 0) {
      player.vx = Math.min(0, player.vx + player.friction * dt);
    }

    // Execute buffered jump if within coyote time
    if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = player.jumpForce;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      playJumpSound();
    }

    // Variable jump height: cut upward velocity when jump is released early
    if (keys.jumpReleased) {
      if (player.vy < 0) {
        player.vy *= JUMP_CUT_MULTIPLIER;
      }
      keys.jumpReleased = false;
    }

    // Wind zones push the player while in the air
    if (!player.onGround) {
      for (let i = 0; i < windZones.length; i += 1) {
        const w = windZones[i];
        if (aabbOverlap(player, w)) {
          player.vx += w.forceX * dt;
          break;
        }
      }
    }

    player.vy = Math.min(player.maxFallSpeed, player.vy + player.gravity * dt);

    // Sub-stepped separate X and Y AABB resolution to prevent tunnelling through thin bridges
    const totalDx = player.vx * dt;
    const totalDy = player.vy * dt;
    const maxStep = 12;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(totalDx), Math.abs(totalDy)) / maxStep));
    const stepDx = totalDx / steps;
    const stepDy = totalDy / steps;

    player.onGround = false;

    for (let s = 0; s < steps; s += 1) {
      // 1. Move & resolve X
      player.x += stepDx;
      if (player.x - player.width / 2 < 0) {
        player.x = player.width / 2;
        player.vx = 0;
      } else if (player.x + player.width / 2 > levelWidth) {
        player.x = levelWidth - player.width / 2;
        player.vx = 0;
      }

      for (let i = 0; i < platforms.length; i += 1) {
        const plat = platforms[i];
        if (aabbOverlap(player, plat)) {
          if (stepDx > 0) {
            player.x = plat.x - player.width / 2;
          } else if (stepDx < 0) {
            player.x = plat.x + plat.w + player.width / 2;
          }
          player.vx = 0;
        }
      }

      for (let i = 0; i < crates.length; i += 1) {
        const c = crates[i];
        if (aabbOverlap(player, c)) {
          if (stepDx > 0) {
            player.x = c.x - player.width / 2;
          } else if (stepDx < 0) {
            player.x = c.x + c.w + player.width / 2;
          }
          player.vx = 0;
        }
      }

      // 2. Move & resolve Y
      player.y += stepDy;
      for (let i = 0; i < platforms.length; i += 1) {
        const plat = platforms[i];
        if (aabbOverlap(player, plat)) {
          if (stepDy > 0) {
            player.y = plat.y;
            player.vy = 0;
            player.onGround = true;
            player.safeX = Math.max(plat.x + 40, Math.min(plat.x + plat.w - 40, player.x));
            player.safeY = plat.y;
          } else if (stepDy < 0) {
            player.y = plat.y + plat.h + player.height;
            player.vy = 0;
          }
        }
      }

      for (let i = 0; i < crates.length; i += 1) {
        const c = crates[i];
        if (aabbOverlap(player, c)) {
          if (stepDy > 0) {
            player.y = c.y;
            player.vy = 0;
            player.onGround = true;
          } else if (stepDy < 0) {
            player.y = c.y + c.h + player.height;
            player.vy = 0;
          }
        }
      }

      // Resolve Y against vertical elevators and carry player
      for (let i = 0; i < elevators.length; i += 1) {
        const el = elevators[i];
        if (aabbOverlap(player, el) && stepDy >= 0 && player.y - stepDy <= el.y + 12) {
          player.y = el.y;
          player.vy = 0;
          player.onGround = true;
          if (s === steps - 1) {
            player.y += el.dy;
          }
        }
      }

      // Resolve Y against moving platforms and bridges and carry player
      for (let i = 0; i < movingBridges.length; i += 1) {
        const b = movingBridges[i];
        if (aabbOverlap(player, b) && stepDy >= 0 && player.y - stepDy <= b.y + 14) {
          player.y = b.y;
          player.vy = 0;
          player.onGround = true;
          if (s === steps - 1) {
            player.x += b.dx;
            player.y += b.dy;
          }
        }
      }
    }

    // Check springboard launch
    for (let i = 0; i < springboards.length; i += 1) {
      const sp = springboards[i];
      if (aabbOverlap(player, sp) && player.vy >= 0) {
        player.y = sp.y;
        player.vy = -1280;
        player.onGround = false;
        sp.squashTimer = 0.28;
        playSpringSound();
        break;
      }
    }

    // Check spike contact
    for (let i = 0; i < spikes.length; i += 1) {
      if (aabbOverlap(player, spikes[i])) {
        hurtPlayer(false);
        break;
      }
    }

    // Water street gap hazard
    if (player.y > STREET_Y - 10) {
      hurtPlayer(true);
      return;
    }

    if (!player.onGround) {
      player.pose = player.vy < 0 ? "jump" : "fall";
    } else if (keys.up || keys.down) {
      player.pose = "climb";
    } else {
      player.pose = "run";
    }
  }

  function findOverlappingLadder(p) {
    const pLeft = p.x - p.width / 2;
    const pRight = p.x + p.width / 2;
    const pTop = p.y - p.height;
    const pBottom = p.y;

    for (let i = 0; i < ladders.length; i += 1) {
      const l = ladders[i];
      if (
        pLeft < l.x + l.w &&
        pRight > l.x &&
        pTop < l.y + l.h &&
        pBottom > l.y
      ) {
        return l;
      }
    }
    return null;
  }

  function aabbOverlap(p, rect) {
    const left = p.x - p.width / 2;
    const right = p.x + p.width / 2;
    const top = p.y - p.height;
    const bottom = p.y;

    return (
      left < rect.x + rect.w &&
      right > rect.x &&
      top < rect.y + rect.h &&
      bottom > rect.y
    );
  }

  function render(context) {
    const cfg = LEVEL_DATA[Math.max(0, Math.min(LEVEL_DATA.length - 1, state.currentLevel - 1))];
    // Sky gradient
    const skyGradient = context.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    skyGradient.addColorStop(0, state.currentScreen === "playing" ? cfg.skyColors[0] : "#0f172a");
    skyGradient.addColorStop(1, state.currentScreen === "playing" ? cfg.skyColors[1] : "#1e293b");
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (state.currentScreen === "playing") {
      drawThemeBackdrop(context, cfg);
    }

    // Horizon rooftop silhouette
    context.fillStyle = "#090d16";
    context.fillRect(0, 780, CANVAS_WIDTH, 300);

    if (state.currentScreen === "playing") {
      context.save();
      context.translate(-Math.round(camera.x), -Math.round(camera.y));

      drawPlatforms(context);
      drawMovingBridges(context);
      drawLadders(context);
      drawSpringboards(context);
      drawElevators(context);
      drawCrates(context);
      drawSpikes(context);
      drawCollectibles(context);
      drawFinishGate(context);
      drawWindZones(context);
      drawPlayer(context, player);

      // Water or street surface
      const isNight = state.currentLevel >= 7;
      if (state.currentLevel === 4 || state.currentLevel === 9) {
        context.fillStyle = "#0284c7";
        context.fillRect(0, STREET_Y - 16, levelWidth, 24);
        context.fillStyle = "#0369a1";
        context.fillRect(0, STREET_Y + 8, levelWidth, 240);
      } else {
        context.fillStyle = isNight ? "#090d16" : "#1e293b";
        context.fillRect(0, STREET_Y - 16, levelWidth, 256);
        context.fillStyle = "#facc15";
        for (let dx = 40; dx < levelWidth; dx += 120) {
          context.fillRect(dx, STREET_Y + 24, 60, 6);
        }
      }

      context.restore();

      context.fillStyle = "#94a3b8";
      context.font = "24px system-ui, -apple-system, sans-serif";
      context.textAlign = "left";
      context.textBaseline = "top";
      context.fillText(
        `Pose: ${player.pose.toUpperCase()}  |  Move: A/D or Arrows  |  Jump: Space/W  |  Respawn: R`,
        32,
        1020
      );
    }
  }

  function drawPlatforms(context) {
    const viewLeft = camera.x - 100;
    const viewRight = camera.x + CANVAS_WIDTH + 100;

    for (let i = 0; i < platforms.length; i += 1) {
      const plat = platforms[i];
      if (plat.x + plat.w < viewLeft || plat.x > viewRight) {
        continue;
      }

      // Building body
      context.fillStyle = plat.color;
      context.fillRect(plat.x, plat.y, plat.w, plat.h);

      // Windows grid
      const winW = 22;
      const winH = 30;
      const padX = 22;
      const padY = 24;
      const cols = Math.floor((plat.w - padX * 2) / (winW + 16));
      const rows = Math.floor((plat.h - 40) / (winH + 20));

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const isLit = ((plat.seed + r * 31 + c * 17) % 5) !== 0;
          context.fillStyle = isLit ? "rgba(250, 204, 21, 0.72)" : "rgba(15, 23, 42, 0.75)";
          const wx = plat.x + padX + c * (winW + 16);
          const wy = plat.y + padY + r * (winH + 20);
          context.fillRect(wx, wy, winW, winH);
        }
      }

      // Roof cap (neon edge for night levels)
      const isNight = state.currentLevel >= 7;
      context.fillStyle = plat.capColor || "#64748b";
      context.fillRect(plat.x - 6, plat.y, plat.w + 12, 14);
      context.fillStyle = isNight ? "#38bdf8" : "#94a3b8";
      context.fillRect(plat.x - 6, plat.y, plat.w + 12, 4);
    }
  }

  function drawThemeBackdrop(context, cfg) {
    const isNight = state.currentLevel >= 7;
    const isSunset = state.currentLevel === 5 || state.currentLevel === 10;

    // Stars for night levels
    if (isNight) {
      context.fillStyle = "rgba(248, 250, 252, 0.75)";
      for (let i = 0; i < 45; i += 1) {
        const sx = ((i * 193 + cfg.seed) % CANVAS_WIDTH);
        const sy = ((i * 97 + cfg.seed) % 520);
        const r = (i % 3 === 0) ? 2.2 : 1.3;
        context.beginPath();
        context.arc(sx, sy, r, 0, Math.PI * 2);
        context.fill();
      }
    }

    // Sun, sunset, or moon
    context.save();
    if (isNight) {
      context.fillStyle = "#e2e8f0";
      context.beginPath();
      context.arc(1580, 180, 52, 0, Math.PI * 2);
      context.fill();
    } else if (isSunset) {
      context.fillStyle = "rgba(251, 146, 60, 0.9)";
      context.beginPath();
      context.arc(1520, 420, 95, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = "rgba(253, 224, 71, 0.9)";
      context.beginPath();
      context.arc(1560, 190, 64, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    // Drifting clouds
    context.fillStyle = isNight ? "rgba(148, 163, 184, 0.12)" : "rgba(255, 255, 255, 0.22)";
    for (let c = 0; c < 6; c += 1) {
      const cx = ((c * 380 - camera.x * 0.1 + levelTimer * 18) % (CANVAS_WIDTH + 240)) - 120;
      const cy = 120 + (c % 3) * 90;
      context.beginPath();
      context.ellipse(cx, cy, 90, 28, 0, 0, Math.PI * 2);
      context.ellipse(cx + 45, cy - 12, 60, 24, 0, 0, Math.PI * 2);
      context.fill();
    }

    // Parallax Skyline Layer 1 (Far)
    drawSkylineLayer(context, 0.18, isNight ? "rgba(15, 23, 42, 0.55)" : "rgba(15, 23, 42, 0.25)", 260, 140);
    // Parallax Skyline Layer 2 (Mid)
    drawSkylineLayer(context, 0.38, isNight ? "rgba(9, 13, 22, 0.72)" : "rgba(15, 23, 42, 0.42)", 180, 110);
  }

  function drawSkylineLayer(context, factor, color, baseHeight, stepW) {
    context.fillStyle = color;
    const offset = (camera.x * factor) % stepW;
    const count = Math.ceil(CANVAS_WIDTH / stepW) + 2;

    for (let i = 0; i < count; i += 1) {
      const bx = i * stepW - offset;
      const idx = Math.floor((camera.x * factor) / stepW) + i;
      const h = baseHeight + ((idx * 73) % 180);
      context.fillRect(bx, CANVAS_HEIGHT - h - 120, stepW - 8, h + 120);
    }
  }

  function drawLadders(context) {
    const viewLeft = camera.x - 60;
    const viewRight = camera.x + CANVAS_WIDTH + 60;

    for (let i = 0; i < ladders.length; i += 1) {
      const l = ladders[i];
      if (l.x + l.w < viewLeft || l.x > viewRight) {
        continue;
      }

      // Rails
      context.fillStyle = "#eab308";
      context.fillRect(l.x, l.y, 6, l.h);
      context.fillRect(l.x + l.w - 6, l.y, 6, l.h);

      // Rungs
      context.fillStyle = "#fde047";
      for (let ry = l.y + 16; ry < l.y + l.h; ry += 24) {
        context.fillRect(l.x + 4, ry, l.w - 8, 5);
      }
    }
  }

  function drawSpringboards(context) {
    const viewLeft = camera.x - 80;
    const viewRight = camera.x + CANVAS_WIDTH + 80;

    for (let i = 0; i < springboards.length; i += 1) {
      const sp = springboards[i];
      if (sp.x + sp.w < viewLeft || sp.x > viewRight) {
        continue;
      }

      const squash = sp.squashTimer > 0 ? Math.sin((sp.squashTimer / 0.28) * Math.PI) * 8 : 0;
      const drawY = sp.y + squash;
      const drawH = Math.max(6, sp.h - squash);

      // Base
      context.fillStyle = "#475569";
      context.fillRect(sp.x + 6, sp.y + sp.h - 5, sp.w - 12, 5);

      // Coils
      context.fillStyle = "#cbd5e1";
      context.fillRect(sp.x + 14, drawY + 6, sp.w - 28, Math.max(2, drawH - 10));

      // Top pad
      context.fillStyle = "#f97316";
      context.fillRect(sp.x, drawY, sp.w, 8);
    }
  }

  function drawElevators(context) {
    const viewLeft = camera.x - 120;
    const viewRight = camera.x + CANVAS_WIDTH + 120;

    for (let i = 0; i < elevators.length; i += 1) {
      const el = elevators[i];
      if (el.x + el.w < viewLeft || el.x > viewRight) {
        continue;
      }

      // Guide cable
      context.fillStyle = "rgba(148, 163, 184, 0.35)";
      context.fillRect(el.x + el.w / 2 - 2, el.minY - 20, 4, el.maxY - el.minY + 40);

      // Platform
      context.fillStyle = "#0ea5e9";
      context.fillRect(el.x, el.y, el.w, el.h);
      context.fillStyle = "#bae6fd";
      context.fillRect(el.x, el.y, el.w, 5);
    }
  }

  function drawMovingBridges(context) {
    const viewLeft = camera.x - 260;
    const viewRight = camera.x + CANVAS_WIDTH + 260;

    for (let i = 0; i < movingBridges.length; i += 1) {
      const b = movingBridges[i];
      if (b.x + b.w < viewLeft || b.x > viewRight) {
        continue;
      }

      if (b.type === "rope") {
        // Rope cables
        context.strokeStyle = "#b45309";
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(b.x, b.y + 4);
        context.lineTo(b.x + b.w, b.y + 4);
        context.stroke();

        // Wooden planks
        context.fillStyle = "#d97706";
        for (let px = b.x + 4; px < b.x + b.w - 12; px += 22) {
          context.fillRect(px, b.y, 16, 10);
        }
      } else if (b.type === "horizontal") {
        context.fillStyle = "#10b981";
        context.fillRect(b.x, b.y, b.w, b.h);
        context.fillStyle = "#a7f3d0";
        context.fillRect(b.x, b.y, b.w, 5);
      } else {
        // Bobbing bridge
        context.fillStyle = "#8b5cf6";
        context.fillRect(b.x, b.y, b.w, b.h);
        context.fillStyle = "#ddd6fe";
        context.fillRect(b.x, b.y, b.w, 5);
      }
    }
  }

  function drawCrates(context) {
    const viewLeft = camera.x - 80;
    const viewRight = camera.x + CANVAS_WIDTH + 80;

    for (let i = 0; i < crates.length; i += 1) {
      const c = crates[i];
      if (c.x + c.w < viewLeft || c.x > viewRight) {
        continue;
      }
      context.fillStyle = "#b45309";
      context.fillRect(c.x, c.y, c.w, c.h);
      context.strokeStyle = "#fde68a";
      context.lineWidth = 3;
      context.strokeRect(c.x + 2, c.y + 2, c.w - 4, c.h - 4);
      context.beginPath();
      context.moveTo(c.x + 4, c.y + 4);
      context.lineTo(c.x + c.w - 4, c.y + c.h - 4);
      context.stroke();
    }
  }

  function drawSpikes(context) {
    const viewLeft = camera.x - 80;
    const viewRight = camera.x + CANVAS_WIDTH + 80;

    for (let i = 0; i < spikes.length; i += 1) {
      const s = spikes[i];
      if (s.x + s.w < viewLeft || s.x > viewRight) {
        continue;
      }
      context.fillStyle = "#ef4444";
      const count = 4;
      const toothW = s.w / count;
      for (let t = 0; t < count; t += 1) {
        const sx = s.x + t * toothW;
        context.beginPath();
        context.moveTo(sx, s.y + s.h);
        context.lineTo(sx + toothW / 2, s.y);
        context.lineTo(sx + toothW, s.y + s.h);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawCollectibles(context) {
    const viewLeft = camera.x - 60;
    const viewRight = camera.x + CANVAS_WIDTH + 60;

    for (let i = 0; i < collectibles.length; i += 1) {
      const item = collectibles[i];
      if (item.collected || item.x + item.r < viewLeft || item.x - item.r > viewRight) {
        continue;
      }

      const bob = Math.sin(levelTimer * 4 + item.x * 0.02) * 5;
      const spinScale = 0.45 + 0.55 * Math.abs(Math.cos(levelTimer * 4.5 + item.x * 0.01));

      context.save();
      context.translate(item.x, item.y + bob);

      if (item.type === "star") {
        context.rotate(levelTimer * 2);
        context.fillStyle = "#38bdf8";
        context.beginPath();
        for (let p = 0; p < 5; p += 1) {
          const outerAngle = (p * 2 * Math.PI) / 5 - Math.PI / 2;
          const innerAngle = outerAngle + Math.PI / 5;
          context.lineTo(Math.cos(outerAngle) * item.r, Math.sin(outerAngle) * item.r);
          context.lineTo(Math.cos(innerAngle) * (item.r * 0.45), Math.sin(innerAngle) * (item.r * 0.45));
        }
        context.closePath();
        context.fill();
      } else {
        context.scale(spinScale, 1);
        context.fillStyle = item.type === "bigCoin" ? "#f59e0b" : "#facc15";
        context.beginPath();
        context.arc(0, 0, item.r, 0, Math.PI * 2);
        context.fill();

        context.strokeStyle = "#fef08a";
        context.lineWidth = 3;
        context.stroke();
      }

      context.restore();
    }
  }

  function drawFinishGate(context) {
    if (!finishGate) {
      return;
    }
    const g = finishGate;

    // Pole
    context.fillStyle = "#e2e8f0";
    context.fillRect(g.x, g.y, 10, g.h);

    // Checkered banner
    const bannerW = 64;
    const bannerH = 40;
    const cell = 8;
    for (let r = 0; r < bannerH / cell; r += 1) {
      for (let c = 0; c < bannerW / cell; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
        context.fillRect(g.x + 10 + c * cell, g.y + r * cell, cell, cell);
      }
    }

    // Golden trophy on Level 10
    if (g.isTrophy) {
      const tx = g.x + 42;
      const ty = g.y + g.h - 24;
      context.fillStyle = "#facc15";
      context.beginPath();
      context.arc(tx, ty - 16, 14, 0, Math.PI, false);
      context.fill();
      context.fillRect(tx - 4, ty - 4, 8, 12);
      context.fillRect(tx - 12, ty + 8, 24, 6);
    }
  }

  function drawWindZones(context) {
    const viewLeft = camera.x - 300;
    const viewRight = camera.x + CANVAS_WIDTH + 300;

    for (let i = 0; i < windZones.length; i += 1) {
      const w = windZones[i];
      if (w.x + w.w < viewLeft || w.x > viewRight) {
        continue;
      }

      context.fillStyle = "rgba(56, 189, 248, 0.08)";
      context.fillRect(w.x, w.y, w.w, w.h);

      context.strokeStyle = "rgba(186, 230, 253, 0.65)";
      context.lineWidth = 3;
      const dir = w.forceX >= 0 ? 1 : -1;
      for (let s = 0; s < 5; s += 1) {
        const progress = ((levelTimer * 1.4 + s * 0.2) % 1);
        const startX = dir > 0 ? w.x + progress * (w.w - 40) : w.x + w.w - progress * (w.w - 40);
        const sy = w.y + 30 + s * 42;
        context.beginPath();
        context.moveTo(startX, sy);
        context.lineTo(startX + dir * 36, sy);
        context.stroke();
      }
    }
  }

  function drawPlayer(context, p) {
    // Flicker effect during temporary invincibility
    if (p.invincibleTimer > 0 && Math.floor(p.invincibleTimer * 18) % 2 === 0) {
      return;
    }

    const cycle = p.animTimer * 11;
    let legSwing = 0;
    let armSwing = 0;
    let bodyBob = 0;

    if (p.pose === "run") {
      const speedFactor = p.vx !== 0 ? 1 : 0.45;
      legSwing = Math.sin(cycle) * 0.75 * speedFactor;
      armSwing = -Math.sin(cycle) * 0.7 * speedFactor;
      bodyBob = Math.abs(Math.cos(cycle)) * 4 * speedFactor;
    } else if (p.pose === "jump") {
      legSwing = 0.55;
      armSwing = -0.9;
    } else if (p.pose === "fall") {
      legSwing = -0.4;
      armSwing = -1.25;
    } else if (p.pose === "climb") {
      legSwing = Math.sin(cycle * 0.9) * 0.6;
      armSwing = Math.cos(cycle * 0.9) * 0.85 - 0.6;
    }

    context.save();
    context.translate(p.x, p.y - bodyBob);
    context.scale(p.facing, 1);

    // Shadow on ground (only when grounded)
    if (p.onGround) {
      context.fillStyle = "rgba(0, 0, 0, 0.35)";
      context.beginPath();
      context.ellipse(0, bodyBob, 24, 6, 0, 0, Math.PI * 2);
      context.fill();
    }

    // Back arm
    drawLimb(context, -2, -56, armSwing * -1, 26, 9, "#f59e0b");
    // Back leg
    drawLimb(context, -4, -28, legSwing * -1, 28, 11, "#1d4ed8");

    // Torso (vibrant jacket)
    context.fillStyle = "#ef4444";
    roundRect(context, -16, -64, 32, 38, 8);
    context.fill();

    // Backpack
    context.fillStyle = "#0284c7";
    roundRect(context, -24, -60, 10, 28, 4);
    context.fill();

    // Front leg
    drawLimb(context, 4, -28, legSwing, 28, 11, "#2563eb");

    // Head
    context.fillStyle = "#fde68a";
    context.beginPath();
    context.arc(2, -78, 16, 0, Math.PI * 2);
    context.fill();

    // Headband + trailing tail
    context.fillStyle = "#38bdf8";
    roundRect(context, -14, -87, 32, 7, 3);
    context.fill();
    context.beginPath();
    context.moveTo(-14, -84);
    context.lineTo(-28, -80 + Math.sin(cycle) * 3);
    context.lineTo(-24, -74 + Math.sin(cycle) * 3);
    context.closePath();
    context.fill();

    // Eye
    context.fillStyle = "#0f172a";
    context.beginPath();
    context.arc(9, -78, 3, 0, Math.PI * 2);
    context.fill();

    // Front arm
    drawLimb(context, 2, -56, armSwing, 26, 9, "#fbbf24");

    context.restore();
  }

  function drawLimb(context, originX, originY, angle, length, thickness, color) {
    context.save();
    context.translate(originX, originY);
    context.rotate(angle);
    context.fillStyle = color;
    roundRect(context, -thickness / 2, 0, thickness, length, thickness / 2);
    context.fill();
    context.restore();
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
