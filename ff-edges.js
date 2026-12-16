// A travelling illustration in the window's narrow outer margin. Distances are
// in CSS pixels, including around corners, so resizing never stretches a motif.
function edgeMotion(canvas) {
  const dims = fitCanvas(canvas, 1.5);
  if (!dims) return () => {};
  const {ctx: c, w, h} = dims;
  const key = theme;
  const [, , paper, ink, accent, pigment, second] = themes[key];
  const style = getComputedStyle(canvas.parentElement);
  const inset = key === 'post' ? 11 : 8;
  const small = Math.min(w / 550, h / 340, 1);
  const speed = {fish: 79, post: 138, sand: 105, court: 143, sakura: 82, film: 89}[key] || 108;

  // The two diagonals of the blossom window have different corner radii.
  const corner = radius => Math.max(6, (parseFloat(radius) || 0) - inset);
  const radii = [style.borderTopLeftRadius, style.borderTopRightRadius,
    style.borderBottomRightRadius, style.borderBottomLeftRadius].map(corner);
  let perimeter = 0;
  const bounds = [w - 2 * inset, h - 2 * inset];
  const sides = radii.map((startRadius, i) => {
    const radius = radii[(i + 1) % 4];
    const start = perimeter;
    const turn = start + bounds[i % 2] - startRadius - radius;
    perimeter = turn + radius * Math.PI / 2;
    return {startRadius, start, turn, end: perimeter, radius};
  });
  let head = 0;
  // Local x points forward, local y toward the interior of the panel.
  function position(behind, inward = 0) {
    const distance = ((head - behind) % perimeter + perimeter) % perimeter;
    const i = sides.findIndex(side => distance < side.end);
    const side = sides[i];
    const turn = Math.max(0, distance - side.turn) / side.radius;
    const x = side.startRadius + Math.min(distance, side.turn) - side.start +
      (side.radius - inward) * Math.sin(turn);
    const y = side.radius - (side.radius - inward) * Math.cos(turn);
    if (i === 0) return [inset + x, inset + y, turn];
    if (i === 1) return [w - inset - y, inset + x, Math.PI / 2 + turn];
    if (i === 2) return [w - inset - x, h - inset - y, Math.PI + turn];
    return [inset + y, h - inset - x, Math.PI * 1.5 + turn];
  }
  function place(behind, inward = 0, angle = 0) {
    const [x, y, direction] = position(behind, inward);
    c.save();
    c.translate(x, y);
    c.rotate(direction + angle);
    c.scale(small, small);
  }
  function trail(length, color, offset, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let d = 0; d <= length; d += 2) {
      const [x, y] = position(d, offset(d));
      c.lineTo(x, y);
    }
    c.stroke();
  }
  function dot(x, y, r, color) {
    c.fillStyle = color;
    circle(c, x, y, r);
  }
  function sand(t) {
    for (let i = 0; i < 3; i++) {
      c.globalAlpha = .38 - .08 * i;
      trail(165 + i * 36, accent, d => -4 + 2.7 * i + 1.4 * Math.sin(t * 4 - d / 16));
    }
    for (let i = 0; i < 255; i++) {
      const f = i / 255;
      const d = f * f * 390 + 12 * Math.sin(t + i);
      const spread = 3 + 3.3 * Math.cos(d / 14 - t * 4);
      const [x, y] = position(d, Math.sin(i * 414 + t * 2) * spread);
      c.globalAlpha = (1 - f * f) * (.86 + .14 * Math.cos(i + t * 6));
      dot(x, y, .55 + (i % 4) * .23, i % 4 ? pigment : '#fff6cf');
    }
  }
  function sakura(t) {
    for (let i = 0; i < 23; i++) {
      const phase = i * 2.4 + t;
      const [x, y] = position(i * 18 + Math.cos(phase) * 11, Math.sin(phase * 1.3) * 4.5);
      c.globalAlpha = 1 - i / 25;
      c.fillStyle = [pigment, accent, second][i % 3];
      drawPetal(c, x, y, 3.8 + 2.2 * Math.sin(phase), phase);
    }
    c.globalAlpha = 1;
    place(0, .4, t * .43);
    for (let i = 0; i < 5; i++) {
      c.rotate(tau / 5);
      c.fillStyle = i % 2 ? pigment : '#f48eaa';
      drawPetal(c, 0, -4.2, 5.3, 0);
    }
    dot(0, 0, 2.1, '#fff6de');
    dot(0, 0, .9, '#c67728');
    c.restore();
  }
  function post(t) {
    for (let i = 1; i <= 32; i++) {
      place(i * 11, 1.2 + 2.3 * Math.sin(t * 2 - i / 2));
      c.globalAlpha = .87 * (1 - i / 33);
      c.fillStyle = i % 4 ? second : pigment;
      c.fillRect(-2, -.8, 6, 1.6);
      c.restore();
    }
    place(0, .5 + Math.sin(t * 2), .08 * Math.sin(t * 2));
    c.beginPath();
    c.moveTo(11, 0);
    c.quadraticCurveTo(10, -2, 4, -2);
    for (const [x, y] of [[-2,-9],[-5,-9],[-2,-2],[-8,-1],[-11,-4],[-12,-4],[-11,0],
      [-12,4],[-11,4],[-8,1],[-2,2],[-5,9],[-2,9],[4,2]]) c.lineTo(x, y);
    c.quadraticCurveTo(10, 2, 11, 0);
    c.lineWidth = 1.7;
    c.strokeStyle = paper;
    c.stroke();
    c.fillStyle = ink;
    c.fill();
    c.fillStyle = pigment;
    c.fillRect(-5, -8.8, 3, 2);
    c.fillRect(-5, 6.8, 3, 2);
    c.fillStyle = paper;
    c.fillRect(6, -1, 1.3, 2);
    c.restore();
  }
  function court(t) {
    const hop = Math.abs(Math.sin(t * 3.2));
    c.setLineDash([3, 5]);
    c.globalAlpha = .56;
    trail(252, ink, d => 6.5 * Math.abs(Math.sin((t - d / speed) * 3.2)));
    c.setLineDash([]);
    c.globalAlpha = 1;
    place(0, -.8);
    c.fillStyle = '#67371750';
    c.beginPath();
    c.ellipse(0, -5.6, 7 - hop * 4, 1.3, 0, 0, tau);
    c.fill();
    c.restore();
    place(0, -.5 + 6.5 * hop);
    if (hop < .25) c.scale(1.08, .89);
    c.rotate(t * -5);
    dot(0, 0, 6.7, '#ff7c27');
    c.strokeStyle = '#482814';
    c.lineWidth = 1;
    circle(c, 0, 0, 6.7, true);
    c.beginPath();
    c.moveTo(-6.5, 0); c.lineTo(6.5, 0);
    c.moveTo(0, -6.5); c.lineTo(0, 6.5);
    for (const side of [1, -1]) {
      c.moveTo(4.5 * side, -5);
      c.quadraticCurveTo(1.6 * side, 0, 4.5 * side, 5);
    }
    c.stroke();
    c.restore();
  }
  function film(t) {
    for (let i = 0; i < 16; i++) {
      place(18 * i, -.8);
      c.globalAlpha = .86 * (1 - i / 16);
      c.fillStyle = i === 0 ? '#fff3b9' : pigment;
      c.fillRect(-9, -5.5, 18.4, 11);
      c.fillStyle = paper;
      for (let j = -8; j < 9; j += 4) {
        c.fillRect(j, -5, 2, 1.3);
        c.fillRect(j, 3.7, 2, 1.3);
      }
      c.globalAlpha *= .56 + .34 * Math.sin(t * 2.6 - i * 1.3);
      c.fillRect(-8, -3, 16, 6);
      c.restore();
    }
  }
  function fish(t) {
    for (let i = 0; i < 25; i++) {
      const [x, y] = position(60 + i * 13, 6 * Math.cos(i * 2.7 + t));
      c.globalAlpha = .62 * (1 - i / 25);
      c.strokeStyle = c.fillStyle = accent;
      particle(c, x, y, .8 + (i % 4) * .5, 0, i, key);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      const swim = Math.sin(t * 4 + i * 1.7);
      const distance = i * 34 + Math.cos(i * 2.1 + t) * 12;
      place(distance, (i % 2 ? 2.8 : -2.8) + swim * 1.7, swim * .15);
      const size = 1 - i * .09;
      c.scale(size, size);
      c.fillStyle = i % 3 === 1 ? '#ff9468' : accent;
      c.beginPath();
      c.moveTo(-6, 0);
      c.bezierCurveTo(-3, -6, 8, -4, 10, 0);
      c.bezierCurveTo(8, 4, -3, 6, -6, 0);
      c.lineTo(-12, swim * 2 - 4);
      c.lineTo(-11, swim * 2 + 4);
      c.fill();
      dot(6, -.45, 1.1, paper);
      c.fillStyle = '#ffffff96';
      c.fillRect(-2, -2, 3, 1);
      c.restore();
    }
  }
  function cd(t) {
    const colors = ['#5d6ee2', '#86c3f4', '#a9e9bd', '#ebcc93', '#d37fa4'];
    for (let i = 0; i < 5; i++) {
      c.globalAlpha = .53 + .24 * Math.sin(i + t * 2);
      trail(172 + i * 22, colors[i], d => (i - 2) * (1.8 + Math.sin(t - d / 20) * .6));
    }
    c.globalAlpha = 1;
    place(0, .4, t * 1.6);
    dot(0, 0, 8.2, ink);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = colors[i % 5];
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 7.5, i * tau / 10, (i + 1) * tau / 10);
      c.fill();
    }
    dot(0, 0, 2.8, paper);
    dot(0, 0, 1.7, ink);
    c.restore();
  }
  function print(t) {
    const colors = ['#008cc7', '#ee364f', '#fac500'];
    for (let i = 0; i < 46; i++) {
      place(14 + i * 6);
      c.globalAlpha = .87 - i / 60;
      c.globalCompositeOperation = 'multiply';
      colors.forEach((color, j) => dot(0, (j - 1) * (3.5 + Math.cos(t * 2 - i * .13)), 2.45 - .044 * i, color));
      c.restore();
    }
    place(0);
    c.strokeStyle = ink;
    circle(c, 0, 0, 4.5, true);
    c.fillStyle = ink;
    c.fillRect(-7, -.6, 14, 1.2);
    c.fillRect(-.6, -7, 1.2, 14);
    c.restore();
  }
  function book(t) {
    for (let i = 0; i < 28; i++) {
      place(9 * i, 1 + Math.sin(i * .21 - t * 2));
      c.globalAlpha = .94 - i / 31;
      c.scale(1, .68 + .28 * Math.cos(t * 3 - i * .33));
      c.beginPath();
      c.moveTo(-4.5, -5); c.lineTo(4.5, 0); c.lineTo(4.5, 7); c.lineTo(-4.5, 2);
      c.closePath();
      c.fillStyle = i % 2 ? '#a2b6ff' : '#fff7dc';
      c.fill();
      c.strokeStyle = accent;
      c.stroke();
      c.fillStyle = second;
      c.beginPath();
      c.moveTo(-4.5, -5); c.lineTo(-.5, -2.8); c.lineTo(-4.5, 0);
      c.fill();
      c.restore();
    }
  }
  function space(t) {
    for (let i = 1; i < 60; i++) {
      const [x, y] = position(i * 6, 3 * Math.sin(i / 6 - t));
      c.globalAlpha = 1 - i / 60;
      dot(x, y, 1.6 - i / 52, i < 17 ? accent : second);
    }
    c.globalAlpha = 1;
    place(0, 0, .15 * Math.sin(t));
    c.fillStyle = second;
    c.fillRect(-11, -.65, 22, 1.3);
    c.fillRect(-11, -3, 7, 6);
    c.fillRect(4, -3, 7, 6);
    c.fillStyle = paper;
    c.fillRect(-8, -3, .7, 6);
    c.fillRect(7, -3, .7, 6);
    c.fillStyle = accent;
    c.fillRect(-2.6, -4, 5.2, 8);
    dot(0, -4, 2.6, ink);
    c.restore();
  }
  function sun(t) {
    for (let i = 1; i < 42; i++) {
      place(10 + i * 7);
      c.fillStyle = i % 6 ? second : pigment;
      c.globalAlpha = .76 - i / 60;
      c.fillRect(0, -5, 1.6, i % 6 ? 5 : 10);
      c.restore();
    }
    place(0, 1, t * .4);
    dot(0, 0, 5.5, '#ff9937');
    c.fillStyle = accent;
    for (let j = 0; j < 12; j++) {
      c.rotate(tau / 12);
      c.fillRect(-.6, 6.6, 1.2, 2.1);
    }
    c.restore();
  }
  function clay(t) {
    for (let i = 0; i < 17; i++) {
      const squish = .89 + .21 * Math.sin(i / 2 - t * 4);
      const r = 6.4 - i * .32;
      place(14 * i + 7 * Math.sin(i / 2 - t * 4), 1 + Math.sin(i + t * 2) * 1.8);
      c.scale(1 / squish, squish);
      dot(0, 0, r, [pigment, second, '#6350d0'][i % 3]);
      dot(-r / 4, -r / 3, r * .33, '#fff6d174');
      c.restore();
    }
  }
  const draw = {sand, sakura, court, post, fish, film, cd, book, sun, clay, print, space}[key];
  function frame(t) {
    head = w * .54 + t * speed;
    // No pixels in the middle of the canvas are ever touched.
    c.clearRect(0, 0, w, 38);
    c.clearRect(0, h - 38, w, 38);
    c.clearRect(0, 38, 38, h - 76);
    c.clearRect(w - 38, 38, 38, h - 76);
    c.save();
    draw(t);
    c.restore();
  }
  frame(performance.now() / 1000);
  return frame;
}
