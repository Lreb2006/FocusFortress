// Same breathing field in the Windows popup and the browser's isolated renderer.
globalThis.ffDrawBreath = function (ctx, size, skin, palette, t, progress) {
  const [surface, ink, accent, pigment, secondary] = palette;
  const tau = Math.PI*2;
  const expansion = (1 - Math.cos(t*tau/8))/2;
  const sun = skin === 'sun';
  const tint = sun ? '#2855c1' : skin === 'obsidian' ? '#36d5bd' : pigment;
  const waves = {sand:3, sakura:5, court:2, fish:6, clay:7, book:4, space:2, sun:3}[skin] || 4;
  const radius = size*(.319 + .056*expansion);
  const orbit = size*.437;
  const angle = -Math.PI/2 + tau*progress;
  const dot = (x,y,r,color) => {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    ctx.fill();
  };
  ctx.save();
  ctx.translate(size/2,size/2);
  // Slowly crossing strands instead of equally spaced rigid circles.
  for(let i=0;i<26;i++){
    const u=i/25;
    const phase=u*4.4+t*.54;
    ctx.lineWidth=skin==='clay'?1.55:.85;
    ctx.strokeStyle=sun?(i<20?tint:'#ec8919'):(i<19?tint:secondary);
    ctx.globalAlpha=.105+.23*Math.sin(Math.PI*u);
    ctx.beginPath();
    for(let n=0;n<=160;n++){
      const a=n*tau/160;
      const swell=.057*Math.sin(waves*a+phase)+.035*Math.cos(2*a-t*.43+u);
      const r=radius*(.968+.075*u+swell);
      ctx.lineTo(r*Math.cos(a), r*Math.sin(a));
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.globalAlpha=.23;
  ctx.strokeStyle=ink;
  ctx.lineWidth=.8;
  ctx.beginPath();
  ctx.arc(0,0,orbit,0,tau);
  ctx.stroke();
  if(sun){
    ctx.save();
    for(let n=0;n<120;n++){
      ctx.rotate(tau/120);
      ctx.globalAlpha=n%10===0?.75:.25;
      ctx.fillStyle=n%10===0?accent:secondary;
      ctx.fillRect(-.6,-orbit-1,1.2,n%10===0?9:3.5);
    }
    ctx.restore();
  }
  const count=skin==='sand'?210:skin==='sakura'?16:44;
  for(let i=0;i<count;i++){
    const a=t*.094+i*2.4;
    const r=radius*(1.03+.084*Math.sin(i*3.97+t*.65));
    const x=r*Math.cos(a), y=r*Math.sin(a);
    ctx.globalAlpha=.44+.31*Math.sin(i+t);
    ctx.fillStyle=i%4?tint:secondary;
    if(skin==='sakura'){
      ctx.beginPath();
      ctx.ellipse(x,y,2,4,a+t*.45,0,tau);
      ctx.fill();
    }else if(skin==='obsidian')ctx.fillRect(x,y,1.8,1.8);
    else dot(x,y,skin==='sand'?.72:1.2,i%4?tint:pigment);
  }
  ctx.rotate(angle);
  ctx.translate(orbit,0);
  ctx.globalAlpha=1;
  if(sun){
    const r=size*.024;
    dot(0,0,r+2,surface);
    dot(0,0,r,'#ff8121');
    dot(-r*.13,-r*.15,r*.73,'#ffd359');
    ctx.fillStyle='#f58124';
    for(let i=0;i<20;i++){
      ctx.rotate(tau/20);
      ctx.fillRect(-.65,r*1.28,1.3,r*.45);
    }
  }else{
    dot(0,0,6,surface);
    dot(0,0,4,accent);
  }
  ctx.restore();
};

// Shared canvas primitives for the desktop controls and the extension.
globalThis.ffCircle = function (c, x, y, r, outline = false) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (outline) c.stroke();
  else c.fill();
};

globalThis.ffPetal = function (c, x, y, r, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r, r);
  c.beginPath();
  c.moveTo(0, .79);
  c.bezierCurveTo(-1, -.15, -.61, -1, 0, -.56);
  c.bezierCurveTo(.62, -1, .94, -.1, 0, .79);
  c.fill();
  c.restore();
};

// The caller clears the canvas. In the extension this layer shares it with the ring.
globalThis.ffCreateEdge = function (c, w, h, parent, key, palette, waiting = false) {
  const [paper, ink, accent, pigment, second] = palette;
  const tau = Math.PI * 2;
  const circle = ffCircle, drawPetal = ffPetal;
  function obsidian(t, progress) {
    const colors = ["#ff8d47", pigment, second, "#70ddde"];
    const index = Math.min(2, Math.floor(progress * 3));
    const beam = c.createConicGradient(t * tau / 9 - Math.PI / 2, w / 2, h / 2);
    beam.addColorStop(0, "transparent");
    beam.addColorStop(.46, colors[index + 1] + "18");
    beam.addColorStop(.82, colors[index + 1] + "9b");
    beam.addColorStop(1, colors[index]);
    c.save();
    c.strokeStyle = beam;
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const inset = 3 + i * 2;
      c.beginPath();
      c.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, 22 - inset);
      c.setLineDash([2, 3 + i, 2, 8 - i, 2, 2 + i * 3]);
      c.lineDashOffset = -t * (94 + i * 21);
      c.stroke();
    }
    c.restore();
  }
  if (key === 'obsidian') return obsidian;

  const style = getComputedStyle(parent);
  const inset = waiting ? (key === 'post' ? 15 : 11) : (key === 'post' ? 11 : 8);
  const small = Math.min(w / (waiting ? 430 : 550), h / 340, 1);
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
  let head = 0, opacity = 1;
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
      c.globalAlpha = opacity * (.38 - .08 * i);
      trail(165 + i * 36, accent, d => -4 + 2.7 * i + 1.4 * Math.sin(t * 4 - d / 16));
    }
    for (let i = 0; i < 255; i++) {
      const f = i / 255;
      const d = f * f * 390 + 12 * Math.sin(t + i);
      const spread = 3 + 3.3 * Math.cos(d / 14 - t * 4);
      const [x, y] = position(d, Math.sin(i * 414 + t * 2) * spread);
      c.globalAlpha = opacity * (1 - f * f) * (.86 + .14 * Math.cos(i + t * 6));
      dot(x, y, .55 + (i % 4) * .23, i % 4 ? pigment : '#fff6cf');
    }
  }
  function sakura(t) {
    for (let i = 0; i < 23; i++) {
      const phase = i * 2.4 + t;
      const [x, y] = position(i * 18 + Math.cos(phase) * 11, Math.sin(phase * 1.3) * 4.5);
      c.globalAlpha = opacity * (1 - i / 25);
      c.fillStyle = [pigment, accent, second][i % 3];
      drawPetal(c, x, y, 3.8 + 2.2 * Math.sin(phase), phase);
    }
    c.globalAlpha = opacity;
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
      c.globalAlpha = opacity * .87 * (1 - i / 33);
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
    c.globalAlpha = opacity * .56;
    trail(252, ink, d => 6.5 * Math.abs(Math.sin((t - d / speed) * 3.2)));
    c.setLineDash([]);
    c.globalAlpha = opacity;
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
      c.globalAlpha = opacity * .86 * (1 - i / 16);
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
      c.globalAlpha = opacity * .62 * (1 - i / 25);
      c.strokeStyle = c.fillStyle = accent;
      const r = .8 + (i % 4) * .5;
      circle(c, x, y, r, i % 3 !== 0);
      circle(c, x - r * .28, y - r * .42, r * .16);
    }
    c.globalAlpha = opacity;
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
      c.globalAlpha = opacity * (.53 + .24 * Math.sin(i + t * 2));
      trail(172 + i * 22, colors[i], d => (i - 2) * (1.8 + Math.sin(t - d / 20) * .6));
    }
    c.globalAlpha = opacity;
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
      c.globalAlpha = opacity * (.87 - i / 60);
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
      c.globalAlpha = opacity * (.94 - i / 31);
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
      c.globalAlpha = opacity * (1 - i / 60);
      dot(x, y, 1.6 - i / 52, i < 17 ? accent : second);
    }
    c.globalAlpha = opacity;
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
      c.globalAlpha = opacity * (.76 - i / 60);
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
  return function frame(t, progress = 0) {
    head = w * .54 + t * speed;
    c.save();
    draw(t);
    c.restore();
    if (waiting) {
      // A second, softer trail across the dial settles as the wait ends.
      head += perimeter / 2;
      c.save();
      opacity = c.globalAlpha = .78 - .32 * progress;
      draw(t + 1.6);
      opacity = 1;
      c.restore();
    }
  };
};
