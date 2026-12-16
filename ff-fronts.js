// The moving front is anchored to the actual balance, never to a repeating tween.
// Local coordinates: x = 0 is the fill boundary, y = 0 is the midline, height = 80.
function quotaMotion(canvas) {
  const {ctx: c, w, h} = fitCanvas(canvas);
  const key = theme;
  const reserveLabel = ['court','sun','post','space','clay','fish'].includes(key);
  const bar = canvas.parentElement;
  const base = bar.querySelector('.quota-base');
  const scale = h / 80;
  const palette = themes[key];
  let basePixels = Math.round(base.width * ratio());
  let end = -1;
  let width = w / scale;
  const cycle = n => n - Math.floor(n);

  function line(x, y, x2, y2, color, weight = 1) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
  }

  function glint(x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.fillStyle = '#fffef4';
    c.beginPath();
    c.moveTo(-1, 0);
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(0, 0, 0, -1);
      c.rotate(Math.PI / 2);
    }
    c.fill();
    c.restore();
  }

  function sand(t) {
    // Sand settles in the same narrow strip. The ridge never slides forward.
    const inks = ['#fff4c4', '#ab6514', '#d89a32', '#fffdf1', '#965921'];
    for (let i = 0; i < 410; i++) {
      const rim = i < 290;
      const f = cycle(i * .618 + t * (.21 + i % 4 * .035));
      const y = 90 * f - 45;
      const depth = 3 + 23 * Math.cos(y * .034);
      const x = rim
        ? depth * (cycle(i * .3247) ** 2 - .23) + 2.8 * Math.sin(i + f * 10)
        : -width * cycle(i * .755) + 3 * Math.sin(i + f * 7);
      c.fillStyle = inks[i % inks.length];
      c.globalAlpha = (.44 + .48 * Math.sin(i * 13 + t * 3) ** 2) * Math.sin(Math.PI * f);
      const r = .4 + cycle(i * .327) * (rim ? 1.12 : .67);
      circle(c, x, y, r);
    }
    c.globalAlpha = .85;
    for (let i = 0; i < 6; i++) {
      const flash = Math.max(0, Math.sin(t * 2.3 + i * 7.32)) ** 8;
      glint(9 - i * 9, 28 * Math.sin(i * 27), flash * 4.4);
    }
  }

  function sakura(t) {
    const pinks = ['#db476d','#fb8297','#ee6685','#f6a3b8','#cc295a'];
    for (let i = 0; i < 30; i++) {
      const f = cycle(i * .619 + t / (2.5 + i % 5 * .33));
      const edge = i < 18;
      const x = edge ? -9 + f * (47 + i % 6 * 8) : -width * cycle(i * .792) + 20 * f;
      const y = 27 * Math.sin(17 * i) + 6 * Math.cos(f * 6 + i) + 27 * (f * f - .38);
      const angle = i * 2.7 + f * (i % 2 ? 5 : -4);
      c.globalAlpha = Math.sin(Math.PI * f) ** .8 * (edge ? 1 : .6);
      c.fillStyle = pinks[i % 5];
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(.4 + .6 * Math.abs(Math.cos(i + f * 6)), 1);
      drawPetal(c, 0, 0, 4 + i % 5, 0);
      c.restore();
    }
  }

  function cd(t) {
    // The iridescence fans out from the record's spindle, rather than sliding
    // a white rectangle along the progress track. Grooves catch different colors.
    const cx = 64 / scale;
    const cy = 16;
    const theta = Math.PI + Math.sin(t * .85) * .31;
    const spectrum = c.createConicGradient(theta - Math.PI, cx, cy);
    const bands = ['#344f9b00','#5d5ab955','#f894c785','#ffdd938c','#bff4bd99',
      '#75e6f298','#fdfefeef','#aba1ed85','#5a7eb675','#a8b3dd00'];
    bands.forEach((tone, i) => spectrum.addColorStop(.427 + i * .016, tone));
    c.fillStyle = spectrum;
    c.fillRect(-width, -40, width, 80);
    c.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const radius = cx + i * 3.2 / scale;
      const start = theta - .105 + .075 * Math.sin(i * .32 + t * 1.5);
      c.beginPath();
      c.strokeStyle = i % 2 ? '#5679ba63' : '#faffffd9';
      c.arc(cx, cy, radius, start, start + .16);
      c.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const r = cx + i * 11 + 4;
      const angle = theta + .06 * Math.sin(t * 1.6 + i);
      const size = 1.4 + 5.6 * Math.max(0, Math.cos(t * 2.5 + i * 4)) ** 5;
      glint(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, size);
    }
  }

  function court(t) {
    const f = cycle(t / 4.8);
    // Keep the bounce out of the two lines of text at low balances.
    const travel = Math.min(195, width - 242 / scale);
    if (travel <= 0) return;
    const x = -15 - travel * (.5 + .5 * Math.cos(tau * f));
    const height = Math.abs(Math.sin(tau * f * 3));
    const y = 21 - 44 * height;
    c.fillStyle = '#092f2580';
    c.beginPath();
    c.ellipse(x, 30, 10 - 4 * height, 2.2, 0, 0, tau);
    c.fill();
    particle(c, x, y, 5.2, t * 4, 0, 'court');
  }

  function film(t) {
    // A warm exposure travels from frame to frame, clear of the perforations.
    const frame = 102.4;
    for (let x = -width; x < 0; x += frame) {
      const exposure = Math.max(0, Math.cos(t * 2 - (x + width) / frame)) ** 4;
      c.fillStyle = '#fff0a5';
      c.globalAlpha = .34 * exposure;
      c.fillRect(x + 3, -28, frame - 6, 56);
    }
    c.globalAlpha = .65 + .28 * Math.sin(t * 3);
    const leak = c.createRadialGradient(-3, 0, 0, 0, 0, 34);
    leak.addColorStop(0, '#fff9d5');
    leak.addColorStop(.45, '#ffb421');
    leak.addColorStop(1, '#df360000');
    c.fillStyle = leak;
    c.fillRect(-36, -30, 36, 60);
  }

  function print(t) {
    const inks = ['#ff3760','#00aadd','#ffc90f'];
    const shift = (1 - Math.cos(t * 2.2)) * 2;
    for (let i = 0; i < 3; i++) {
      c.fillStyle = inks[i];
      for (let y = -38; y < 40; y += 7) {
        const r = 1.6 + .9 * Math.sin(t * 3 - y * .13 + i);
        circle(c, -3 - i * 6 - i * shift, y, r);
      }
    }
    c.globalAlpha = .41;
    for (let i = 0; i < 26; i++) {
      const x = -width * cycle(i * .381);
      c.fillStyle = inks[i % 3];
      circle(c, x + shift, 34 * Math.sin(i * 72), 1.5);
    }
  }

  function fish(t) {
    c.beginPath();
    for (let y = -40; y <= 40; y += 2) {
      const x = -2 + 2 * Math.sin(.08 * y - t * 2) + 3.5 * Math.cos(y * .12 + t * 1.3);
      c.lineTo(x, y);
    }
    c.strokeStyle = '#7eecfa9c';
    c.lineWidth = 1.6;
    c.stroke();
    c.strokeStyle = '#92f7ff';
    c.lineWidth = .85;
    for (let i = 0; i < 32; i++) {
      const f = cycle(i * .381 + t / (2.8 + i % 4));
      const x = (i < 12 ? -9 + 8 * Math.sin(i) : -width * cycle(i * .763)) + 6 * Math.cos(f * 5 + i);
      c.globalAlpha = Math.sin(f * Math.PI) * .77;
      circle(c, x, 44 - f * 88, .9 + (i % 5) * .47, true);
    }
  }

  function post(t) {
    c.strokeStyle = '#ae3824';
    c.lineWidth = 1.5;
    c.lineDashOffset = -t * 13;
    c.setLineDash([3,6]);
    c.beginPath();
    for (let x = 198 - width; x < -75; x += 120) {
      c.moveTo(x, 0);
      c.quadraticCurveTo(x + 30, -44, x + 60, 0);
      c.quadraticCurveTo(x + 90, 44, x + 120, 0);
    }
    c.stroke();
    if (width > 265) {
      c.setLineDash([2,4]);
      c.strokeStyle = '#244983';
      c.fillStyle = '#b43a2a';
      circle(c, -41, 0, 31, true);
      circle(c, -41 + 31 * Math.cos(t), 31 * Math.sin(t), 3);
    }
  }

  function book(t) {
    const phase = (.5 - .5 * Math.cos(t * 2.3));
    for (let x = 168 - width; x < 0; x += 74) {
      c.fillStyle = '#405586';
      c.globalAlpha = .12 * (.5 + .5 * Math.sin(x * .04 - t * 2));
      c.beginPath();
      c.moveTo(x, -40); c.lineTo(x + 37, 40); c.lineTo(x + 74, 40); c.fill();
    }
    if (width < 244) return;
    c.globalAlpha = 1;
    c.fillStyle = '#fffbe9';
    c.strokeStyle = '#364d9b';
    c.beginPath();
    c.moveTo(0, -40); c.lineTo(-35 - 9 * phase, -4 + 7 * phase);
    c.lineTo(0, 40); c.fill(); c.stroke();
    line(-35 - 9 * phase, -4 + 7 * phase, 0, 2, '#6e85cf92');
  }

  function space(t) {
    for (let i = 0; i < 12; i++) {
      const phase = cycle(t * .16 + i * .618);
      c.globalAlpha = Math.sin(phase * Math.PI);
      glint(-width * cycle(i * .41), 28 * Math.sin(i * 12), 3);
    }
    if (width <= 272) return;
    c.globalAlpha = 1;
    c.strokeStyle = '#264075';
    c.lineWidth = .7;
    c.beginPath(); c.arc(-40, 0, 34, t - 1.35, t); c.stroke();
    c.fillStyle = '#152743';
    circle(c, -40 + 34 * Math.cos(t), 34 * Math.sin(t), 2.6);
  }

  function clay(t) {
    if (end <= 260) return;
    for (let i = 0; i < 4; i++) {
      const f = cycle(i / 4 + t * .32);
      const x = -79 - f * (width - 79);
      const radius = 3.7 * Math.sin(f * Math.PI);
      c.fillStyle = i % 2 ? '#f5b23f' : '#ef8057';
      circle(c, x, Math.sin(i * 17 + t) * 23, radius);
    }
    c.fillStyle = '#fffae27a';
    circle(c, (-31 + 3 * Math.sin(t * 2)) / scale, -4, 3 / scale);
    circle(c, (-54 + 2 * Math.cos(t * 2)) / scale, -14, 1.6 / scale);
  }

  function sun(t) {
    for (let x = 4 - width; x < 0; x += 6) {
      const tick = 3 + 7 * Math.max(0, Math.cos(t * 2 + x * .04));
      line(x, -40, x, tick - 40, '#fff7cc');
    }
    if (width <= 224) return;
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12 + t * .22;
      line(-36 + 24 * Math.cos(a), 24 * Math.sin(a),
        -36 + 30 * Math.cos(a), 30 * Math.sin(a), '#bc5314', 1.3);
    }
  }

  const render = {sand, sakura, cd, court, film, print, fish, post, book, space, clay, sun}[key];
  return t => {
    const amount = Math.max(0, Math.min(1, ratio()));
    const pixels = Math.round(amount * base.width);
    if (pixels !== basePixels) {
      paint(base, (ctx, width, height) => {
        if (amount) art[key].bar(ctx, width, height, amount);
      });
      basePixels = pixels;
    }
    if (end !== w * amount) {
      end = w * amount;
      width = (reserveLabel ? motifEnd(end,w) : end) / scale;
    }
    c.clearRect(0, 0, w, h);
    if (!render || !amount || reduced.matches) return;
    const overflow = {sakura: 88, sand: 28, fish: 9}[key] || 0;
    c.save();
    // Keep the artwork continuous. Label contrast is handled by the theme.
    c.beginPath();
    c.rect(0, 0, end + overflow * scale, h);
    c.clip();
    c.translate(width * scale, h / 2);
    c.scale(scale, scale);
    render(t);
    c.restore();
  };
}
