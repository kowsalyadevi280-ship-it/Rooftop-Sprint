(() => {
  "use strict";

  const CANVAS_WIDTH = 1920;
  const CANVAS_HEIGHT = 1080;

  function init() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    renderPlaceholder(ctx);
  }

  function renderPlaceholder(ctx) {
    // Sky gradient
    const skyGradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    skyGradient.addColorStop(0, "#0f172a");
    skyGradient.addColorStop(1, "#1e293b");
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Horizon rooftop silhouette
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 780, CANVAS_WIDTH, 300);

    // Title text
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 72px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ROOFTOP SPRINT", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "32px system-ui, -apple-system, sans-serif";
    ctx.fillText("1920 x 1080 Canvas Ready", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 30);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
