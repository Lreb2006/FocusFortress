(() => {
  const art = window.art;
  const circle = Math.PI * 2;
  function random(seed) {
    return () => (seed = seed * 16807 % 2147483647) / 2147483647;
  }
  function dot(c, x, y, radius, color) {
    c.beginPath();
    c.arc(x, y, radius, 0, circle);
    c.fillStyle = color;
    c.fill();
  }
  function center(c, w, h) {
    c.translate(w / 2, h / 2);
    const ratio = Math.min(w / 340, h / 190);
    c.scale(ratio, ratio);
    c.translate(-170, -95);
  }
  function brush(c, color, width, d) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  }
  const grains = new Map();
  function specks(c, w, h, density, colors, max = 1.1) {
    // Texture tiles stay fixed when the window is resized or the quota changes.
    const key = colors.join() + density + max;
    if (!grains.has(key)) {
      const tile = document.createElement('canvas');
      tile.width = 266;
      tile.height = 238;
      const g = tile.getContext('2d');
      g.scale(2, 2);
      const rnd = random(523);
      for (let i = 0; i < 133 * 119 * density; i++) {
        const size = .28 + max * rnd();
        g.fillStyle = colors[Math.floor(rnd() * colors.length)];
        g.fillRect(133 * rnd(), 119 * rnd(), size, size);
      }
      grains.set(key, tile);
    }
    c.save();
    c.scale(.5,.5);
    c.fillStyle = c.createPattern(grains.get(key), 'repeat');
    c.fillRect(0,0,w * 2,h * 2);
    c.restore();
  }
  const petalPath = new Path2D('M0 0 C-4 -2 -7 -8 -2.1 -10.5 L0 -9 L1.6 -10.7 C6.7 -9 5 -3 0 0Z');
  function petal(c, x, y, radius, angle, ink) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(radius / 10, radius / 10);
    c.fillStyle = ink;
    c.fill(petalPath);
    c.restore();
  }
  function bloom(c, x, y, r, rnd, color) {
    const a = rnd() * circle;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(1, .7 + rnd() * .35);
    for (let i = 0; i < 5; i++) {
      petal(c, 0, 0, r * (.89 + .2 * rnd()), i * circle / 5, color);
    }
    dot(c, 0, 0, .23 * r, '#d53b6199');
    if (r > 5) {
      for (let i = 0; i < 8; i++) {
        c.rotate(circle / 8);
        c.fillStyle = '#b13751aa';
        c.fillRect(0, 0, .45, .43 * r);
        dot(c, 0, .43 * r, .55, '#a96e32');
      }
    }
    c.restore();
  }
  const pinks = ['#ef7192','#ff96ab','#f8afbd','#ffccd3','#ffe1dc','#fff2ec'];
  function scatterPetals(c, x, y, w, h, count, rnd) {
    for (let i = 0; i < count; i++) {
      petal(c, x + rnd() * w, y + rnd() * h, 2 + 6 * rnd(), rnd() * circle, pinks[Math.floor(rnd() * 4)]);
    }
  }
  art.sakura = {
    scene(c, w, h) {
      c.save();
      center(c, w, h);
      const rnd = random(4172);
      // A crooked trunk with exposed bark underneath the two flower layers.
      const clusters = [
        [65,95,31,18],[87,73,25,16],[107,83,26,16],[127,52,26,13],
        [142,78,26,14],[155,39,34,18],[193,32,24,15],[210,52,37,17],
        [244,60,30,16],[271,79,29,15],[216,87,25,18],[197,72,20,13],
        [112,104,17,13],[161,59,20,14],[252,94,15,14]
      ];
      for (const [x,y,rx,ry] of clusters) {
        for (let i = 0; i < 40; i++) {
          const angle = rnd() * circle;
          dot(c,x + Math.cos(angle) * rx * rnd(),y + Math.sin(angle) * ry * rnd(),3 + rnd() * 7, i % 3 ? '#f2799959' : '#f8becc94');
        }
      }
      c.fillStyle = '#552b35';
      c.fill(new Path2D('M130 170 Q155 167 163 137 L133 111 L114 91 L84 78 L117 86 L145 109 Q134 84 151 42 Q142 85 154 102 L170 118 L184 108 Q208 83 210 53 Q215 79 206 90 L240 73 L211 94 L190 117 L177 136 L179 156 Q182 165 202 170 L175 168 L164 172 Z'));
      brush(c,'#9d6055',2,'M147 168 Q179 147 161 121 L125 95 M176 129 L205 92 M161 163 L168 145');
      const twigs = [
        'M155 118 L127 109 L110 91 L83 96 L64 84 M105 92 L97 68 L81 62',
        'M144 96 L139 75 L116 68 L105 49 M140 82 L155 47 L150 28',
        'M187 116 Q187 93 179 82 L183 58 L169 39 M182 66 L197 45 L196 27',
        'M184 113 L202 105 L228 101 L243 86 L276 78 L291 67 M226 101 L248 107 L268 101',
        'M205 89 L215 62 L212 39 L218 31 M217 62 L241 54 L258 38',
        'M92 94 L61 101 L52 116 M111 92 L110 111 L125 123'
      ];
      for (const twig of twigs) brush(c, '#77414b', 1.5, twig);
      for (const [x,y,rx,ry] of clusters) {
        for (let i = 0; i < 46; i++) {
          const a = rnd() * circle, k = Math.sqrt(rnd());
          const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k;
          const index = Math.floor(rnd() * 4 + (py < y ? 2 : 0));
          if (i % 5 === 0) bloom(c, px, py, 3 + rnd() * 5, rnd, pinks[index]);
          else petal(c, px, py, 3 + rnd() * 6, a, pinks[index]);
        }
      }
      for (let i = 0; i < 430; i++) {
        const r = rnd() ** 2;
        dot(c,167 + (rnd() - .5) * (22 + r * 195),170 - r * 7 + rnd() * 5,rnd() * 1.3, i % 3 ? '#f892a0a8' : '#ad435f69');
      }
      scatterPetals(c, 24, 114, 106, 55, 9, rnd);
      scatterPetals(c, 211, 115, 85, 47, 9, rnd);
      scatterPetals(c, 276, 25, 52, 92, 6, rnd);
      c.restore();
    },
    ground(c, w, h) {
      c.save();
      specks(c, w, h, .025, ['#95493810','#eba68720','#e8406f16']);
      const rnd = random(7135);
      c.globalAlpha = .55;
      scatterPetals(c, w * .82, 10, w * .17, h * .15, 7, rnd);
      scatterPetals(c, 2, h * .7, w * .05, h * .28, 5, rnd);
      c.restore();
    },
    bar(c,w,h,p) {
      if (p <= 0) return;
      c.save();
      const end = w * p;
      const rnd = random(19012);
      c.fillStyle = '#f7bdc7';
      c.fillRect(0, 0, end, h);
      specks(c, end, h, .09, ['#c148622b','#ffffff77']);
      const depth = Math.min(end, w * .42);
      c.globalAlpha = .88;
      for (let i = 0; i < depth * .5; i++) {
        const k = rnd(), x = end - k * depth, y = rnd() * h;
        c.globalAlpha = Math.min(1, 1.2 - k, x / 275);
        if (i % 6 === 0) bloom(c, x, y, 5 + rnd() * 9, rnd, pinks[i % 5]);
        else petal(c,x,y,3 + rnd() * 8, rnd() * circle, pinks[i % 5]);
      }
      c.globalAlpha = .93;
      scatterPetals(c,end - 4,0,38,h,13,rnd);
      c.restore();
    }
  };

  // Raised edges are paired with an offset highlight, like grooves in raked sand.
  function rakedLines(c, w, h, opacity) {
    c.save();
    c.globalAlpha = opacity;
    c.scale(w / 800, h / 80);
    for(let i = -7; i <= 10; i++) {
      const y = i * 7;
      const path = new Path2D('M0 ' + y + ' c135 -28 210 75 330 29 s180 -45 263 -15 s144 5 207 -26');
      c.strokeStyle = '#8b521d';
      c.lineWidth = 1.2;
      c.stroke(path);
      c.translate(0,1.4);
      c.strokeStyle = '#fff8df';
      c.lineWidth = 1.6;
      c.stroke(path);
      c.translate(0,-1.4);
    }
    c.restore();
  }
  let sandMedallion;
  function relief() {
    const tile = document.createElement('canvas');
    tile.width = 510;
    tile.height = 285;
    const g = tile.getContext('2d');
    const image = g.createImageData(tile.width, tile.height);
    const rnd = random(9714);
    const size = 1.5;
    const red = [232,204,203], green = [208,151,137], blue = [163,74,47];
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) {
        const u = (x - tile.width / 2) / size;
        const v = (y - tile.height / 2) / size;
        const radius = Math.sqrt(u * u + v * v);
        const outer = Math.sqrt((u / 160) ** 2 + ((v + 17 * Math.sin(u / 50)) / 89) ** 2);
        if (outer > 1.04) continue;
        const grain = (rnd() + rnd() + rnd() - 1.5) * 44;
        const groove = Math.sin((radius + .38 * grain / 44) * 1.24);
        const wind = Math.sin((v + 26 * Math.sin((u + 50) / 64)) * 1.17);
        const shade = (u * .5 + v) / Math.max(1, radius);
        let light = 0, base = 0;
        if (radius < 39) {
          base = 2;
          light = -shade * 22 + 26 * Math.sin(radius / 9) + grain;
          if (radius > 36) light += 80 * shade;
          if (rnd() > .96) light += 78;
        } else {
          const blend = Math.max(0, Math.min(1, (radius - 71) / 8));
          light = 16 * groove * shade * (1 - blend) + 13 * wind * blend + grain * .65;
          if (radius < 44) light -= 42 * shade * (44 - radius) / 5;
          if (radius > 65 && radius < 69) base = 1;
          if (radius > 80) light -= 10 * Math.cos(.07 * u - .04 * v);
        }
        const i = (x + y * tile.width) * 4;
        image.data[i] = red[base] + light;
        image.data[i+1] = green[base] + light;
        image.data[i+2] = blue[base] + light;
        image.data[i+3] = 255 * Math.min(1, (1.05 - outer) * 4.8 + grain / 70);
      }
    }
    g.putImageData(image, 0, 0);
    return tile;
  }
  art.sand = {
    scene(c, w, h) {
      c.save();
      center(c, w, h);
      if (!sandMedallion) sandMedallion = relief();
      c.drawImage(sandMedallion, 0, 0, 340, 190);
      const rnd = random(191);
      for (let i = 0; i < 2700; i++) {
        const a = rnd() * circle, r = rnd() * 26 + 63;
        const x = Math.cos(a) * r * 1.8;
        const y = Math.sin(a) * r - 17 * Math.sin(x / 50);
        dot(c,170 + x,95 + y, .25 + .8 * rnd(), i % 4 ? '#a76e2274' : '#fffbed');
      }
      c.restore();
    },
    ground(c, w, h) {
      c.save();
      rakedLines(c, w, h * .65, .055);
      specks(c, w, h, .12, ['#8b530a23','#e5ad3f55','#ffffffbb']);
      c.restore();
    },
    bar(c,w,h,p) {
      if (p <= 0) return;
      c.save();
      const end = w * p;
      const rnd = random(1213);
      c.fillStyle = '#eac17e';
      c.fillRect(0,0,end,h);
      c.save();
      c.beginPath();
      c.rect(0,0,end,h);
      c.clip();
      rakedLines(c,w,h,.3);
      specks(c,end,h,.54,['#73481146','#9d621343','#ffd46499','#fffde392']);
      c.restore();
      for (let i = 0; i < h * 22; i++) {
        const y = rnd() * h;
        const offset = (rnd() ** 4 - .15) * (10 + 25 * Math.sin(y / h * Math.PI));
        dot(c,end + offset,y,.27 + rnd() * 1.25, i % 3 ? '#b37e35ad' : '#ffdd93');
      }
      c.restore();
    }
  };

  function koi(c, x, y, width, angle, warm) {
    const rnd = random(331);
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(width / 211,width / 211);
    const keys = 'V*+<>\u25e6=;?#';
    const body = new Path2D('M-104 0 Q-95 -22 -56 -28 L-62 -40 Q-33 -41 -5 -28 Q15 -23 44 -7 Q68 -9 105 -37 Q103 -11 80 0 Q91 5 104 26 Q72 26 45 7 L-4 23 Q-29 46 -50 44 L-40 29 Q-88 26 -104 0');
    c.font = 'bold 5.2px Arial';
    c.textAlign = 'center';
    // Build the silhouette out of individually lit keycaps.
    for (let row = -7; row <= 7; row++) {
      for (let col = -17; col <= 17; col++) {
        const px = col * 6, py = row * 6;
        c.save();
        c.resetTransform();
        const inside = c.isPointInPath(body, px, py);
        c.restore();
        if (!inside) continue;
        const light = Math.max(.2, 1 - Math.abs(py) / 50 - .18 * rnd() - Math.max(0, px) / 260);
        const spot = Math.sin(px / 17 + py / 11) - Math.cos(py / 10) + .5 * rnd();
        const tone = warm ? '#ff9a61' : '#60e6ed';
        c.globalAlpha = light;
        c.fillStyle = spot > -.5 ? tone : '#f6faf8';
        c.fillRect(px - 2.5,py - 2.5,5,5);
        c.fillStyle = '#0c293e';
        c.fillText(keys[Math.floor(rnd() * keys.length)],px,py + 1.8);
      }
    }
    c.globalAlpha = 1;
    dot(c,-76,-5,5,'#daf5ff');
    dot(c,-76,-5,3,'#082336');
    c.restore();
  }
  art.fish = {
    scene(c,w,h) {
      c.save();
      center(c,w,h);
      koi(c,140,71,190,-.26,false);
      koi(c,216,138,123,Math.PI - .28,true);
      const rnd = random(7019);
      for (let i = 0; i < 26; i++) {
        const x = i % 2 ? 37 : 284;
        c.beginPath();
        c.arc(x + rnd() * 37,12 + rnd() * 92,1 + rnd() * 3,0,circle);
        c.strokeStyle = '#7edee776';
        c.stroke();
      }
      c.restore();
    },
    ground(c,w,h) {
      c.save();
      specks(c,w,h,.004,['#93dbfc45','#bde2f340','#51b5c631'],1.5);
      c.restore();
    },
    bar(c,w,h,p) {
      if (p <= 0) return;
      c.save();
      const end = w * p;
      const rnd = random(7134);
      c.beginPath();
      c.moveTo(0,0);
      for (let y = 0; y < h + 1; y++) c.lineTo(end + Math.sin(y / h * circle) * 5,y);
      c.lineTo(0,h);
      c.closePath();
      c.clip();
      c.fillStyle = '#105066';
      c.fillRect(0,0,w,h);
      for(let i = 0; i < end * .5; i++) {
        const x = rnd() * end, y = rnd() * h;
        c.fillStyle = rnd() < .6 ? '#2c91a873' : '#66f4ff4d';
        c.fillRect(x,y,2.5,2.5);
      }
      for(let i = 0; i < 6; i++) {
        c.beginPath();
        c.moveTo(0,h * .5);
        for(let x = 1; x <= w; x+=2) c.lineTo(x,h * (.47 + .4 * Math.sin(x * .016 + i * .33)));
        c.strokeStyle = '#70efff27';
        c.stroke();
      }
      if(end > 290) koi(c,motifEnd(end,w) - 72,h / 2,Math.min(h * 1.25,126),Math.PI,false);
      c.restore();
    }
  };
})();
