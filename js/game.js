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
  };

  // Solid platforms: rooftops, thin bridges, walls, and overhangs
  const platforms = [
    { x: 0, y: 780, w: 680, h: 300, color: "#1e293b" },
    { x: 680, y: 680, w: 220, h: 20, color: "#475569" }, // thin bridge
    { x: 960, y: 740, w: 480, h: 340, color: "#1e293b" },
    { x: 1120, y: 540, w: 260, h: 28, color: "#334155" }, // overhead platform (head bump)
    { x: 1380, y: 610, w: 60, h: 130, color: "#334155" }, // wall
    { x: 1520, y: 780, w: 400, h: 300, color: "#1e293b" },
  ];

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
    respawnPlayer();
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
      } else if (player.x + player.width / 2 > CANVAS_WIDTH) {
        player.x = CANVAS_WIDTH - player.width / 2;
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

    // Respawn if fallen below the stage
    if (player.y - player.height > CANVAS_HEIGHT + 120) {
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
      drawPlatforms(context);
      drawPlayer(context, player);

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
    for (let i = 0; i < platforms.length; i += 1) {
      const plat = platforms[i];
      context.fillStyle = plat.color;
      context.fillRect(plat.x, plat.y, plat.w, plat.h);

      // Rooftop rim highlight
      context.fillStyle = "#64748b";
      context.fillRect(plat.x, plat.y, plat.w, 6);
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
