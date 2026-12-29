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
    soundEnabled: true,
    restartConfirmPending: false,
    restartConfirmTimer: null,
  };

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
  };

  const STREET_Y = 1140;

  const camera = {
    x: 0,
    y: 0,
    smoothX: 8,
    smoothY: 6,
  };

  let levelWidth = 6000;
  let platforms = [];
  let ladders = [];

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
    const rng = createSeededRng(levelNumber * 9973 + 1337);
    const generated = [];
    const generatedLadders = [];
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

    const buildingCount = 14 + levelNumber * 2;
    for (let i = 0; i < buildingCount; i += 1) {
      const prevY = currentY;
      const gap = 110 + Math.floor(rng() * (120 + levelNumber * 12));
      const width = 260 + Math.floor(rng() * 340);
      const heightDelta = Math.floor((rng() - 0.5) * 220);
      currentY = Math.max(460, Math.min(860, currentY + heightDelta));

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
      if (prevY - currentY > 50 || i % 3 === 1) {
        const ladderH = Math.min(STREET_Y - currentY, 260);
        generatedLadders.push({
          x: cursorX - 24,
          y: currentY,
          w: 36,
          h: ladderH,
        });
      }

      cursorX += width;
    }

    platforms = generated;
    ladders = generatedLadders;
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

    const btnPlay = document.getElementById("btnPlay");
    const btnLevels = document.getElementById("btnLevels");
    const btnInstructions = document.getElementById("btnInstructions");
    const btnSound = document.getElementById("btnSound");
    const btnRestart = document.getElementById("btnRestart");
    const restartStatus = document.getElementById("restartStatus");
    const btnBackFromInstructions = document.getElementById("btnBackFromInstructions");
    const btnBackFromLevels = document.getElementById("btnBackFromLevels");
    const btnBackToMenu = document.getElementById("btnBackToMenu");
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
        state.soundEnabled = !state.soundEnabled;
        btnSound.textContent = `Sound: ${state.soundEnabled ? "ON" : "OFF"}`;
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
        localStorage.removeItem(SAVE_KEY);
        state.currentLevel = 1;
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

    if (levelGrid) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const levelBtn = document.createElement("button");
        levelBtn.type = "button";
        levelBtn.className = "level-btn";
        levelBtn.textContent = `${i}`;
        levelBtn.setAttribute("aria-label", `Level ${i}`);
        levelBtn.addEventListener("click", () => startLevel(i));
        levelGrid.appendChild(levelBtn);
      }
    }

    showScreen("menu");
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

    if (name !== "menu") {
      const btnRestart = document.getElementById("btnRestart");
      const restartStatus = document.getElementById("restartStatus");
      clearTimeout(state.restartConfirmTimer);
      resetRestartButton(btnRestart, restartStatus);
    }
  }

  function startLevel(levelNumber) {
    state.currentLevel = levelNumber;
    const hudLevelLabel = document.getElementById("hudLevelLabel");
    if (hudLevelLabel) {
      hudLevelLabel.textContent = `Level ${levelNumber}`;
    }
    generateLevel(levelNumber);
    respawnPlayer();
    camera.x = 0;
    camera.y = Math.min(STREET_Y - CANVAS_HEIGHT, Math.max(0, player.y - CANVAS_HEIGHT * 0.65));
    showScreen("playing");
  }

  function respawnPlayer() {
    player.x = 240;
    player.y = 780;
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

    if (state.currentScreen !== "playing") {
      return;
    }

    updatePlayer(dt);
    updateCamera(dt);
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
    }

    // Variable jump height: cut upward velocity when jump is released early
    if (keys.jumpReleased) {
      if (player.vy < 0) {
        player.vy *= JUMP_CUT_MULTIPLIER;
      }
      keys.jumpReleased = false;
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

      // 2. Move & resolve Y
      player.y += stepDy;
      for (let i = 0; i < platforms.length; i += 1) {
        const plat = platforms[i];
        if (aabbOverlap(player, plat)) {
          if (stepDy > 0) {
            player.y = plat.y;
            player.vy = 0;
            player.onGround = true;
          } else if (stepDy < 0) {
            player.y = plat.y + plat.h + player.height;
            player.vy = 0;
          }
        }
      }
    }

    // Respawn if fallen below the street
    if (player.y - player.height > STREET_Y + 80) {
      respawnPlayer();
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
    // Sky gradient
    const skyGradient = context.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    skyGradient.addColorStop(0, "#0f172a");
    skyGradient.addColorStop(1, "#1e293b");
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Horizon rooftop silhouette
    context.fillStyle = "#090d16";
    context.fillRect(0, 780, CANVAS_WIDTH, 300);

    if (state.currentScreen === "playing") {
      context.save();
      context.translate(-Math.round(camera.x), -Math.round(camera.y));

      drawPlatforms(context);
      drawLadders(context);
      drawPlayer(context, player);

      // Street line
      context.fillStyle = "#020617";
      context.fillRect(0, STREET_Y, levelWidth, 240);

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

      // Roof cap
      context.fillStyle = plat.capColor || "#64748b";
      context.fillRect(plat.x - 6, plat.y, plat.w + 12, 14);
      context.fillStyle = "#94a3b8";
      context.fillRect(plat.x - 6, plat.y, plat.w + 12, 4);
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
