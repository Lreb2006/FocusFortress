(() => {
  const TAU = 2 * Math.PI;

  function line(ctx, x, y, x2, y2, ink, weight = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  function ellipse(ctx, x, y, rx, ry, fill, stroke, weight = 1, tilt = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, TAU);
    paint(ctx, fill, stroke, weight);
  }

  function dot(ctx, x, y, r, ink) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = ink;
    ctx.fill();
  }

  function paint(ctx, fill, stroke, weight) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
  }

  function shape(ctx, path, fill, stroke, weight = 1) {
    const p = new Path2D(path);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.stroke(p);
    }
  }

  function center(ctx, width, height) {
    const scale = Math.min(width / 330, height / 184);
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }

  function grain(ctx, w, h, ink, density, seed = 387) {
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = ink;
    for (let i = 0; i < w * h * density; i++) {
      ctx.fillRect(random() * w, random() * h, random() * 1.8, .82);
    }
  }

  // Keep the real quota edge aligned with the time data, even near zero.
  function strip(ctx, w, h, p, base, draw) {
    const end = Math.max(0, Math.min(p, 1)) * w;
    if (!end) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, end, h);
    ctx.clip();
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, end, h);
    ctx.translate(0, h / 2);
    const scale = h / 80;
    ctx.scale(scale, scale);
    draw(end / scale, motifEnd(end, w) / scale);
    ctx.restore();
  }

  function registration(ctx, x, y, r, ink) {
    ellipse(ctx, x, y, r * .65, r * .65, null, ink);
    line(ctx, x - r, y, x + r, y, ink);
    line(ctx, x, y - r, x, y + r, ink);
  }

  function rays(ctx, radius, count, ink, major, minor) {
    ctx.save();
    for (let i = 0; i < count; i++) {
      const heavy = i % 5 === 0;
      line(ctx, radius - (heavy ? major : minor), 0, radius, 0, ink, heavy ? 1.6 : .65);
      ctx.rotate(TAU / count);
    }
    ctx.restore();
  }

  function printScreen(ctx, x, y, angle, ink) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, TAU);
    ctx.clip();
    ctx.fillStyle = ink;
    for (let v = -60; v <= 60; v += 4) {
      for (let u = -60; u <= 60; u += 4) {
        dot(ctx, u, v, 1.82 + (u - v) / 115, ink);
      }
    }
    ctx.restore();
  }

  const cyan = '#00aadd', red = '#ff3760', yellow = '#ffc90f';
  window.art.print = {
    scene(ctx, w, h) {
      center(ctx, w, h);
      ctx.globalCompositeOperation = 'multiply';
      printScreen(ctx, 0, -25, 0, yellow);
      printScreen(ctx, -41, 20, -Math.PI / 12, cyan);
      printScreen(ctx, 41, 20, Math.PI / 4, red);
      for (const x of [-124, 124]) {
        registration(ctx, x, 0, 8, '#25262b');
        for (const y of [-69, 69]) {
          line(ctx, x, y, x * .91, y, '#25262b');
          line(ctx, x, y, x, y * .85, '#25262b');
        }
      }
      [cyan, red, yellow, '#17181e'].forEach((ink, i) => {
        ctx.fillStyle = ink;
        ctx.fillRect(66 + i * 11, -69, 10, 7);
      });
    },
    ground(ctx, w, h) {
      grain(ctx, w, h, '#201d1915', .068);
      for (const x of [16, w - 16]) {
        for (const y of [16, h - 16]) registration(ctx, x, y, 6, '#28232b4a');
      }
    },
    bar(ctx, w, h, p) {
      strip(ctx, w, h, p, '#b0e5ee', (end,front) => {
        ctx.globalCompositeOperation = 'multiply';
        for (let x = 3; x < end; x += 7) {
          const t = Math.max(0, Math.min(1, (x - 155) / 150, (front + 20 - x) / 90));
          for (let y = -35; y <= 35; y += 7) {
            const phase = Math.sin(x / 51 + y / 20);
            dot(ctx, x, y, .45 + t * (2.3 + phase), cyan);
            if (t) dot(ctx, x + 3, y + 3, t * (2.2 - phase), red);
          }
        }
        [red, cyan, yellow].forEach((ink, i) => {
          ctx.fillStyle = ink;
          ctx.fillRect(end - 6 * (i + 1), -40, 6, 80);
        });
      });
    }
  };

  function airmail(ctx, end, y, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(0, y);
    ctx.transform(1, 0, -.63, 1, 0, 0);
    for (let x = 0; x <= end + 18; x += 28) {
      ctx.fillStyle = '#c63e27';
      ctx.fillRect(x, 0, 10, 5);
      ctx.fillStyle = '#264d87';
      ctx.fillRect(x + 14, 0, 10, 5);
    }
    ctx.restore();
  }

  function plane(ctx, ink) {
    shape(ctx, 'M-59 4 L-62 -13 Q-60 -19 -53 -18 L-39 -4 L18 -12 Q36 -14 44 -10 L47 3 Q22 14 8 13 L-58 7 Z', ink);
    shape(ctx, 'M4 -12 Q9 -26 15 -12 M-13 -7 Q-7 -19 -2 -8', ink);
    ellipse(ctx, 50, -4, 2, 25, null, ink);
    dot(ctx, 51, -4, 3, ink);
    for (const x of [-27, -4, 21]) {
      line(ctx, x, -21, x + 5, 10, ink, 1.6);
      line(ctx, x + 16, -21, x + 4, 10, ink, .8);
    }
    shape(ctx, 'M-38 -20 Q-41 -24 -31 -25 L32 -25 Q37 -24 37 -21 Z M-27 10 L32 8 L26 14 L-28 15 Z', ink);
    line(ctx, 13, 10, 19, 23, ink, 2);
    line(ctx, 32, 9, 19, 23, ink, 2);
    ellipse(ctx, 19, 23, 4.8, 5.3, '#fffae7', ink, 2.2);
    line(ctx, -36, 3, 5, -3, '#fff2c9', 1.3);
    line(ctx, 34, -8, 37, 4, '#fff2c9', 1.3);
  }

  window.art.post = {
    scene(ctx, w, h) {
      center(ctx, w, h);
      const ink = '#244983', carmine = '#bb3f29', paper = '#fffbee';
      ctx.save();
      ctx.rotate(-.145);
      // Perforations are transparent cutouts rather than a fringe of white dots.
      ctx.fillStyle = '#e4d1ae';
      ctx.fillRect(-100, -62, 204, 132);
      ctx.fillStyle = paper;
      ctx.fillRect(-102, -66, 204, 132);
      ctx.globalCompositeOperation = 'destination-out';
      for (let x = -102; x <= 102; x += 8.5) {
        dot(ctx, x, -66, 2.65, paper);
        dot(ctx, x + 2, 68, 4.6, paper);
      }
      for (let y = -66; y <= 68; y += 8.25) {
        dot(ctx, -102, y, 2.65, paper);
        dot(ctx, 104, y, 4.6, paper);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = carmine;
      ctx.lineWidth = 2;
      ctx.strokeRect(-95, -59, 190, 118);
      ctx.fillStyle = carmine;
      ctx.fillRect(-92, -56, 184, 112);
      for (let x = -85; x < 87; x += 4) {
        ellipse(ctx, x, 0, 6, 54, null, '#fff4da88', .65, .05);
      }
      ellipse(ctx, 0, 0, 79, 50, paper, carmine, 3);
      ellipse(ctx, 0, 0, 75, 47, paper, carmine);
      for (let y = -40; y <= 41; y += 4) {
        const span = 70 * Math.sqrt(1 - y * y / (45 * 45));
        line(ctx, -span, y, span, y, '#24498338', .65);
      }
      for (const x of [-79, 79]) {
        for (const y of [-43, 43]) {
          dot(ctx, x, y, 10, paper);
          shape(ctx, 'M'+x+' '+(y-7)+' l2 5 6 0 -5 3 2 6 -5 -4 -5 4 2 -6 -5 -3 6 0 Z', carmine);
        }
      }
      plane(ctx, ink);
      ctx.translate(-91, -54);
      grain(ctx, 182, 108, '#fffdf185', .115);
      ctx.restore();
      ctx.translate(93, 23);
      ctx.rotate(.26);
      ctx.globalAlpha *= .76;
      for (const r of [37, 34, 25]) ellipse(ctx, 0, 0, r, r, null, '#202f4a', 1.2);
      rays(ctx, 32, 30, ink, 5, 2);
      for (let i = 0; i < 5; i++) {
        ctx.translate(0, i === 0 ? -15 : 7);
        shape(ctx, 'M-15 0 C-1 -5 8 5 25 0 S51 6 65 0', null, '#202f4a', 1.8);
      }
    },
    ground(ctx, w, h) {
      grain(ctx, w, h, '#674c281a', .08);
      airmail(ctx, w, 0, .48);
      airmail(ctx, w, h - 5, .48);
    },
    bar(ctx, w, h, p) {
      strip(ctx, w, h, p, '#f0d9ae', (end,front) => {
        for (let x = 212; x < end; x += 74) {
          shape(ctx, 'M'+x+' -40 l-16 80 h14 l16 -80 Z', '#64452013');
          line(ctx, x, -40, x - 16, 40, '#fff9dd', 2);
        }
        airmail(ctx, end, -39, .9);
        airmail(ctx, end, 34, .9);
        ctx.setLineDash([3, 6]);
        for (let x = 198; x < front - 76; x += 120) {
          shape(ctx, 'M'+x+' 0 q30 -44 60 0 t60 0', null, '#905543', 1.5);
          dot(ctx, x + 30, -22, 3, '#b43a2a');
        }
        ctx.setLineDash([]);
        if (front > 265) {
          ctx.translate(front - 41, 0);
          dot(ctx, 0, 0, 28, '#fffae8');
          ctx.rotate(-.23);
          ctx.scale(.4, .4);
          plane(ctx, '#244983');
        }
      });
    }
  };

  window.art.book = {
    scene(ctx, w, h) {
      center(ctx, w, h);
      const ink = '#254393';
      const paper = '#fffbe9';
      const draw = (path, fill, weight = 1.25) => shape(ctx, path, fill, ink, weight);
      draw('M-140 29 L-42 -12 L0 -6 L44 -12 L140 29 L0 83 Z', ink, 2.4);
      draw('M-137 31 V24 L0 68 L137 24 V31 L0 80 Z', '#d2dafa');
      for (const y of [29, 32]) draw('M-128 '+y+' L0 '+(y+45)+' L128 '+y, null, .65);
      draw('M-137 24 L-45 -13 L0 -2 L45 -13 L137 24 L0 71 Z', paper);
      draw('M0 71 V-2 M-137 24 Q-77 32 0 71 Q59 35 137 24');
      draw('M-93 15 L-1 -17 L94 15 L0 50 Z', '#f7e0c0');
      draw('M-84 18 V-49 L0 -82 L84 -49 V18 L0 -13 Z', paper, 1.65);
      draw('M0 -82 L84 -49 V18 L0 -13 Z', '#e2e9fb');
      draw('M-84 -49 L-101 -36 V23 L-84 18 Z M84 -49 L99 -37 V24 L84 18 Z', '#b4c3ef');
      draw('M-84 18 L-84 -49 L0 -82 L84 -49 V18 M0 -82 V-13');
      draw('M-69 -43 L-18 -63 V-16 L-69 3 Z', paper);
      draw('M-65 -41 L-22 -58 V-19 L-65 -3 Z', '#b7dfff');
      dot(ctx, -32, -44, 6.2, '#ffad43');
      draw('M-64 -21 Q-59 -30 -54 -25 Q-51 -41 -43 -29 Q-35 -31 -37 -26 L-64 -16 Z', paper, .85);
      draw('M-43 -50 V-11 M-65 -25 L-22 -42', null, 1.8);
      draw('M-74 5 L-15 -18 L-9 -15 L-67 9 Z', paper);
      draw('M15 -61 L45 -50 V-20 L15 -31 Z', paper, 1.6);
      draw('M20 -38 L27 -46 L32 -40 L40 -47 L40 -27 Z', '#ef8753', .8);
      dot(ctx, 23, -51, 2.6, ink);
      draw('M57 -45 L73 -39 V-22 L57 -28 Z', '#ffdd8e');
      draw('M60 -37 l4 -3 6 9 M56 -14 l14 5 M48 -11 l22 8', null, .85);
      // The desk, chair and plant stand on separate paper tabs.
      draw('M-59 15 V29 L-55 31 V16 L-19 29 V43 L-15 45 V27 Z', '#a4bce9');
      draw('M-62 13 L-38 4 L8 20 L-16 30 Z', '#ffc98e');
      draw('M-62 13 V17 L-16 34 L8 24 V20 L-16 30 Z', paper);
      draw('M-39 16 l12 -5 20 7 -12 6 Z M-28 19 l12 -5', paper, .9);
      draw('M-47 13 L-51 0 L-38 -6 L-36 -3', null, 2);
      draw('M-41 -7 L-35 -9 Q-28 -8 -28 0 L-41 -3 Z M-53 14 L-47 11 L-42 14 Z', '#f0794f');
      draw('M4 29 L21 22 L37 28 L19 36 Z M4 29 V35 L19 42 L37 35 V28 L19 36 Z', '#8ba4e6');
      draw('M21 22 V4 L37 10 V28 Z M4 35 v8 M19 42 v8 M37 35 v8', paper);
      draw('M52 21 Q46 -3 38 -11 M52 19 Q52 -2 59 -7 M53 19 Q65 7 70 8', null, 1.3);
      draw('M46 4 Q30 4 35 -14 Q48 -14 46 4 M53 5 Q47 -11 63 -14 Q70 -6 53 5 M60 13 Q63 -3 78 4 Q76 16 60 13', '#69ba96');
      draw('M40 14 L62 14 L58 28 H44 Z', '#f28b5d');
      draw('M-113 23 L-86 32 M-107 21 L-87 27 M-100 20 L-88 24 M81 32 L110 22 M81 36 L103 28 M82 39 L98 33', null, .75);
    },
    ground(ctx, w, h) {
      grain(ctx, w, h, '#633e1716', .056);
      ctx.setLineDash([4, 4]);
      for (const x of [13, w - 13]) line(ctx, x, 0, x, h, '#314eb731');
    },
    bar(ctx, w, h, p) {
      strip(ctx, w, h, p, '#c9d6fc', end => {
        for (let x = 168; x < end + 37; x += 74) {
          shape(ctx, 'M'+x+' -40 l37 80 h37 Z', '#9bb1eb', '#314eb799', .8);
          shape(ctx, 'M'+x+' -40 h74 V40 Z', '#fff5dc', '#314eb799', .8);
          shape(ctx, 'M'+x+' -40 l18 40 h37 Z', '#f5a37a');
          line(ctx, x + 37, -40, x + 37, 40, '#425a975a', .8);
        }
        if (end > 244) shape(ctx, 'M'+end+' -40 l-35 36 35 44 Z', '#fffbe9', '#314eb7');
      });
    }
  };

  function satellite(ctx, x, y, angle, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    line(ctx, -32, 0, 32, 0, '#c2e1ff', 2);
    for (const side of [-1, 1]) {
      const x1 = side < 0 ? -30 : 10;
      ctx.fillStyle = '#2f5ac0';
      ctx.fillRect(x1, -7, 20, 14);
      ctx.strokeStyle = '#aecdf4';
      ctx.lineWidth = .85;
      ctx.strokeRect(x1, -7, 20, 14);
      for (let j = 1; j < 4; j++) line(ctx, x1 + j*5, -7, x1 + j*5, 7, '#aecdf4', .68);
      line(ctx, x1, 0, x1 + 20, 0, '#aecdf4', .6);
    }
    shape(ctx, 'M-6 -9 H6 V10 H-6 Z', '#e6a847', '#fcde85');
    shape(ctx, 'M-9 -15 Q0 -2 9 -15 Z', '#fff9d7', '#fff9d7');
    line(ctx, 0, -12, 0, -19, '#fff9d7');
    dot(ctx, 0, -19, 1.5, '#fff9d7');
    ctx.restore();
  }

  window.art.space = {
    scene(ctx, w, h,t=0) {
      center(ctx, w, h);
      const ice = '#90cddf';
      const gold = '#f9c961';
      ellipse(ctx, 0, 0, 131, 35, null, '#93b5f7ad', .9, -.34);
      ellipse(ctx, 0, 0, 81, 39, null, gold, .85, 1.15);
      ctx.save();
      ctx.rotate(.27);
      dot(ctx, 0, 0, 58, '#111c34');
      ellipse(ctx, 0, 0, 58, 58, null, ice);
      for (let i = 1; i < 10; i++) {
        const t = Math.PI * i / 10;
        const y = 54 * Math.cos(t);
        const r = 58 * Math.sin(t);
        ellipse(ctx, 0, y, r, r * .31, null, '#71b7cd82', .65);
        ellipse(ctx, 0, 0, 58*Math.sin(t/2), 58, null, '#95c8df65', .6);
      }
      ctx.restore();
      const position=-t*.42;
      for (let i = 0; i < 60; i++) {
        const a = position + .06 + .05*i;
        const x = 131 * Math.cos(a), y = 35 * Math.sin(a);
        const px = x * Math.cos(.34) + y * Math.sin(.34);
        const py = -x * Math.sin(.34) + y * Math.cos(.34);
        dot(ctx, px, py, 1.85 - i*.022, i < 18 ? gold : '#abbfff');
      }
      ctx.save();
      ctx.rotate(1.15);
      ctx.beginPath();
      ctx.ellipse(0, 0, 81, 39, 0, 0, Math.PI);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      dot(ctx, 81, 0, 3.8, gold);
      ctx.restore();
      ctx.save();
      ctx.rotate(-.34);
      satellite(ctx, 131*Math.cos(position),35*Math.sin(position),.82+position,.93);
      ctx.restore();
      for (const [x,y,r] of [[-105,-45,4],[-119,17,2],[92,56,5],[62,-67,3],[-71,65,2]]) {
        line(ctx, x-r, y, x+r, y, ice);
        line(ctx, x, y-r, x, y+r, ice);
      }
    },
    ground(ctx, w, h) {
      grain(ctx, w, h, '#bfdaff80', .00037);
      for (const x of [0, w]) ellipse(ctx, x, 0, w*.5, h*.24, null, '#99c5fb1d', .8, x ? -.31 : .31);
    },
    bar(ctx, w, h, p) {
      strip(ctx, w, h, p, '#f4d387', (end,front) => {
        for (let x = 250; x < end + 120 && x < w*80/h - 192; x += 146) {
          for (const tilt of [-.4, .4]) ellipse(ctx, x, 0, 92, 35, null, '#8258207d', 1, tilt);
          dot(ctx, x - 84, -34, 3.2, '#1b2d4e');
          dot(ctx, x - 84, 34, 3.2, '#fff8ed');
        }
        if (front > 272) {
          dot(ctx, front-40, 0, 31, '#152743');
          satellite(ctx, front-40, 0, -.4, .83);
        }
      });
    }
  };

  window.art.sun = {
    scene(ctx, w, h) {
      center(ctx, w, h);
      const blue = '#1946b0', orange = '#ff8b28', gold = '#fccc4a';
      ctx.save();
      ctx.translate(0, 16);
      ctx.scale(1, .57);
      ellipse(ctx, 0, 9, 118, 118, blue, blue, 2);
      dot(ctx, 0, 0, 118, '#fffce8');
      for (const r of [118, 113, 91, 87, 61, 17]) ellipse(ctx, 0, 0, r, r, null, blue, 1.6);
      rays(ctx, 110, 120, blue, 16, 8);
      for (let i = 0; i < 24; i++) {
        line(ctx, 18, 0, 87, 0, blue, i % 3 === 0 ? 2 : .85);
        dot(ctx, 76, 0, 2, blue);
        ctx.rotate(TAU / 24);
      }
      for (let i = 0; i < 8; i++) {
        shape(ctx, 'M0 -4 L56 0 L0 4 Z', i%2 ? gold : orange, blue, .8);
        ctx.rotate(TAU / 8);
      }
      shape(ctx, 'M-39 0 L68 -66 L103 -47 L50 0 Z', '#244db249');
      dot(ctx, 0, 0, 9, gold);
      ctx.restore();
      shape(ctx, 'M-47 16 L-22 -65 L43 16 Z', blue, blue, 1.4);
      shape(ctx, 'M-22 -65 L-12 16 H43 Z', gold, blue, 1.6);
      shape(ctx, 'M-22 -65 L-47 16 H-36 Z', '#5879dd', blue);
      for (let x = 0; x <= 28; x += 4) line(ctx, x-15, 13, x-17, 7, blue, .7);
      ctx.setLineDash([3, 4]);
      line(ctx, -22, -65, 101, 12, orange, 1.2);
      ctx.setLineDash([]);
      ctx.translate(-90, -49);
      rays(ctx, 29, 40, orange, 7, 4);
      dot(ctx, 0, 0, 18, orange);
      dot(ctx, -3, -3, 12, gold);
    },
    ground(ctx, w, h) {
      ctx.strokeStyle = '#335ba01e';
      ctx.lineWidth = 1;
      ctx.strokeRect(11, 11, w-22, h-22);
      for (const r of [90, 104, 150]) ellipse(ctx, w, 0, r, r, null, '#335ba021');
      ctx.translate(w, 0);
      rays(ctx, 102, 120, '#335ba037', 10, 5);
    },
    bar(ctx, w, h, p) {
      strip(ctx, w, h, p, '#ffd47e', (end,front) => {
        for (let x = 4; x < end; x += 6) {
          const tick = (x-4) % 30 === 0 ? 13 : 6;
          for (const s of [-1, 1]) line(ctx, x, s*40, x, s*(40-tick), '#9e4d29', .9);
        }
        if (front > 224) {
          ctx.translate(front-36, 0);
          rays(ctx, 83, 95, '#d9802355', 53, 35);
          dot(ctx, 0, 0, 23, '#fff3bc');
          dot(ctx, 0, 0, 17, '#f17c23');
        }
      });
    }
  };
})();

