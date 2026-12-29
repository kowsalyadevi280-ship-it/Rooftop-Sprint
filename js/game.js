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
    x: 420,
    y: 780,
    width: 64,
    height: 96,
    vx: 0,
    vy: 0,
    speed: 420,
    jumpForce: -860,
    gravity: 2100,
    groundY: 780,
    facing: 1,
    pose: "run",
    animTimer: 0,
    invincibleTimer: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    onGround: true,
  };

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
    player.x = 420;
    player.y = player.groundY;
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

    // Horizontal movement
    if (keys.left && !keys.right) {
      player.vx = -player.speed;
      player.facing = -1;
    } else if (keys.right && !keys.left) {
      player.vx = player.speed;
      player.facing = 1;
    } else {
      player.vx = 0;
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

    player.vy += player.gravity * dt;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    if (player.x < 60) {
      player.x = 60;
    } else if (player.x > CANVAS_WIDTH - 60) {
      player.x = CANVAS_WIDTH - 60;
    }

    if (player.y >= player.groundY) {
      player.y = player.groundY;
      player.vy = 0;
      player.onGround = true;
    }

    if (!player.onGround) {
      player.pose = player.vy < 0 ? "jump" : "fall";
    } else if (keys.up || keys.down) {
      player.pose = "climb";
    } else {
      player.pose = "run";
    }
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
      drawPlayer(context, player);

      context.fillStyle = "#94a3b8";
      context.font = "24px system-ui, -apple-system, sans-serif";
      context.textAlign = "left";
      context.textBaseline = "top";
      context.fillText(
        `Pose: ${player.pose.toUpperCase()}  |  Move: A/D or Arrows  |  Jump: Space/W  |  Climb: C  |  Respawn Flicker: R`,
        32,
        1020
      );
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

    // Shadow on ground
    context.fillStyle = "rgba(0, 0, 0, 0.35)";
    context.beginPath();
    context.ellipse(0, p.groundY - p.y + bodyBob, 26, 7, 0, 0, Math.PI * 2);
    context.fill();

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
