(() => {
  "use strict";

  const CANVAS_WIDTH = 1920;
  const CANVAS_HEIGHT = 1080;
  const MAX_DELTA_MS = 33;

  let canvas = null;
  let ctx = null;
  let fullscreenBtn = null;
  let lastTimestamp = 0;
  let elapsedSeconds = 0;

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
    handleResize();
    window.addEventListener("resize", handleResize);

    lastTimestamp = performance.now();
    requestAnimationFrame(gameLoop);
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

    // Title text
    context.fillStyle = "#f8fafc";
    context.font = "bold 72px system-ui, -apple-system, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("ROOFTOP SPRINT", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);

    context.fillStyle = "#94a3b8";
    context.font = "32px system-ui, -apple-system, sans-serif";
    context.fillText(
      `1920 x 1080 Stage • ${elapsedSeconds.toFixed(1)}s`,
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2 + 30
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
