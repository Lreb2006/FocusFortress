function edgeMotion(canvas, waiting = false) {
  const dims = fitCanvas(canvas, 1.5);
  if (!dims) return () => {};
  const {ctx: c, w, h} = dims;
  const draw = ffCreateEdge(c, w, h, canvas.parentElement, theme, themes[theme].slice(2, 7), waiting);
  function frame(t) {
    // No pixels in the middle of the canvas are ever touched.
    c.clearRect(0, 0, w, 38);
    c.clearRect(0, h - 38, w, 38);
    c.clearRect(0, 38, 38, h - 76);
    c.clearRect(w - 38, 38, 38, h - 76);
    draw(t, waiting ? 1 - waitLeft() / Math.max(1, gate.total) : 0);
  }
  frame(performance.now() / 1000);
  return frame;
}
