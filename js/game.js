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
    showScreen("playing");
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
      context.fillStyle = "#f8fafc";
      context.font = "bold 56px system-ui, -apple-system, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(
        `LEVEL ${state.currentLevel}`,
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2 - 20
      );

      context.fillStyle = "#94a3b8";
      context.font = "28px system-ui, -apple-system, sans-serif";
      context.fillText(
        `Stage Active • ${elapsedSeconds.toFixed(1)}s`,
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2 + 40
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
