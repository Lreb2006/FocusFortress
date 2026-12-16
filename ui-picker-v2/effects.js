// Procedural Canvas & SVG Visual Engines inspired by recent.design
// Strict offline: zero external URLs, zero xmlns, respects prefers-reduced-motion
(function () {
  function isReduced() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  // 1. Mood-Reactive Dithered Pixel Border Beam (Canvas)
  function mountDitherBeam(canvas, opts) {
    if (!canvas || !canvas.getContext) return () => {};
    const o = opts || {};
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let t = 0;
    let warm = Boolean(o.warm);

    const coolPalette = ['#2DD4BF', '#38BDF8', '#818CF8', '#A855F7'];
    const warmPalette = ['#F97316', '#FB7185', '#FACC15', '#EF4444'];

    function resize() {
      const p = canvas.parentElement;
      if (!p) return;
      const w = Math.max(40, p.clientWidth);
      const h = Math.max(28, p.clientHeight);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    // Map distance s along rounded-rect perimeter to (x, y)
    function pointOnRect(s, w, h, pad) {
      const x0 = pad;
      const y0 = pad;
      const rw = Math.max(4, w - pad * 2);
      const rh = Math.max(4, h - pad * 2);
      const perim = 2 * (rw + rh);
      let d = ((s % perim) + perim) % perim;
      if (d < rw) return [x0 + d, y0];
      d -= rw;
      if (d < rh) return [x0 + rw, y0 + d];
      d -= rh;
      if (d < rw) return [x0 + rw - d, y0 + rh];
      d -= rw;
      return [x0, y0 + rh - d];
    }

    function drawFrame() {
      resize();
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const pal = warm ? warmPalette : coolPalette;
      const perim = 2 * (Math.max(4, w - 6) + Math.max(4, h - 6));
      const head = t * (warm ? 150 : 85);
      const tailLen = perim * 0.34;
      const px = o.pixelSize || 2;
      const step = px + 1;
      const count = Math.floor(tailLen / step);

      for (let i = 0; i < count; i++) {
        const ratio = 1 - i / count;
        // Bayer-like deterministic dither dropout near tail
        const hash = ((i * 73 + Math.floor(t * 18)) % 17) / 17;
        if (hash > ratio * 1.15) continue;

        const [bx, by] = pointOnRect(head - i * step, w, h, 3);
        const spread = (1 - ratio) * 5 + 1.5;
        const ox = (((i * 29) % 7) - 3) * (spread * 0.28);
        const oy = (((i * 53) % 7) - 3) * (spread * 0.28);
        const colorIdx = Math.min(pal.length - 1, Math.floor((1 - ratio) * pal.length));
        ctx.fillStyle = pal[colorIdx];
        ctx.globalAlpha = Math.min(1, ratio * 1.1);
        ctx.fillRect(Math.round(bx + ox), Math.round(by + oy), px, px);
      }
      ctx.globalAlpha = 1;
    }

    drawFrame();
    if (!o.staticMode && !isReduced()) {
      const loop = () => {
        t += 0.016;
        drawFrame();
        raf = window.requestAnimationFrame(loop);
      };
      raf = window.requestAnimationFrame(loop);
    }

    const cleanup = () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
    cleanup.setWarm = (v) => {
      warm = Boolean(v);
      if (isReduced()) drawFrame();
    };
    return cleanup;
  }

  // 2. Animated Tactile Texture Progress Bar (Canvas: drops / liquid / halftone)
  function mountTextureBar(canvas, opts) {
    if (!canvas || !canvas.getContext) return () => {};
    const o = opts || {};
    const ctx = canvas.getContext('2d');
    const pct = Math.max(0.05, Math.min(1, o.pct != null ? o.pct : 0.7));
    const variant = o.variant || 'drops'; // 'drops' | 'liquid' | 'diamond'
    let raf = 0;
    let t = 0;

    function draw() {
      const p = canvas.parentElement;
      const w = Math.max(120, (p && p.clientWidth) || o.width || 360);
      const h = Math.max(32, (p && p.clientHeight) || o.height || 52);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);

      const fillW = w * (o.value ? o.value() : pct);
      const c1 = o.c1 || '#2DD4BF';
      const c2 = o.c2 || '#10B981';

      if (variant === 'liquid') {
        const grad = ctx.createLinearGradient(0, 0, fillW, 0);
        grad.addColorStop(0, '#1D4ED8');
        grad.addColorStop(0.75, '#0EA5E9');
        grad.addColorStop(1, '#67E8F9');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(fillW - 6, 0);
        for (let y = 0; y <= h; y += 2) {
          const wave = Math.sin(y * 0.14 + t * 4.2) * 5 + Math.cos(y * 0.07 - t * 2.6) * 2.5;
          ctx.lineTo(fillW + wave, y);
        }
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fill();
      } else if (variant === 'diamond') {
        const cell = 9;
        for (let x = 4; x < fillW + 10; x += cell) {
          const edgeRatio = Math.max(0, Math.min(1, (fillW + 8 - x) / 48));
          for (let y = 4; y < h; y += cell) {
            const pulse = 0.72 + 0.28 * Math.sin(x * 0.08 + y * 0.12 - t * 3.2);
            const r = (cell * 0.42) * Math.min(1, edgeRatio * 1.25) * pulse;
            if (r < 0.8) continue;
            ctx.fillStyle = x > fillW - 22 ? '#FDBA74' : '#F97316';
            ctx.globalAlpha = Math.min(1, edgeRatio + 0.15);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-r, -r, r * 2, r * 2);
            ctx.restore();
          }
        }
        ctx.globalAlpha = 1;
      } else {
        // 'drops' pixel-grain plasma stream (inspired by Texture Progress card 1 & 5)
        const baseGrad = ctx.createLinearGradient(0, 0, fillW, 0);
        baseGrad.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
        baseGrad.addColorStop(0.75, 'rgba(45, 212, 191, 0.55)');
        baseGrad.addColorStop(1, 'rgba(168, 85, 247, 0.15)');
        ctx.fillStyle = baseGrad;
        ctx.fillRect(0, 0, Math.max(0, fillW - 14), h);

        const step = 3;
        for (let x = 0; x < fillW + 16; x += step) {
          const distFromFront = fillW - x;
          const density = distFromFront > 24 ? 0.88 : Math.max(0, (distFromFront + 16) / 40);
          for (let y = 0; y < h; y += step) {
            const n = Math.sin(x * 0.37 + t * 3.8 + Math.cos(y * 0.61 - t * 2.1) * 2.4);
            const threshold = 1 - density * 1.35;
            if (n > threshold) {
              const nearEdge = distFromFront < 18;
              ctx.fillStyle = nearEdge ? '#A7F3D0' : ((x + y) % 6 === 0 ? c1 : c2);
              ctx.globalAlpha = nearEdge ? 0.95 : 0.45 + 0.45 * ((n + 1) * 0.5);
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    draw();
    if (!o.staticMode && !isReduced()) {
      const loop = () => {
        t += 0.02;
        draw();
        raf = window.requestAnimationFrame(loop);
      };
      raf = window.requestAnimationFrame(loop);
    }
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }

  // 3. Dune Sandstone Particle Burst & Ripple on hover/click
  function mountSandRipple(btn, opts) {
    if (!btn) return () => {};
    const o = opts || {};
    let canvas = btn.querySelector('.sand-fx-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'sand-fx-canvas';
      btn.appendChild(canvas);
    }
    const ctx = canvas.getContext('2d');
    let particles = [];
    let ripples = [];
    let raf = 0;

    function spawn(cx, cy, count) {
      if (isReduced()) return;
      const w = (canvas.width = btn.clientWidth || 200);
      const h = (canvas.height = btn.clientHeight || 52);
      const x = cx != null ? cx : w / 2;
      const y = cy != null ? cy : h / 2;
      ripples.push({ x, y, r: 4, maxR: Math.max(w, h) * 0.72, alpha: 0.55 });
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 0.8 + Math.random() * 2.2;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.35,
          life: 1,
          size: 1.4 + Math.random() * 1.8
        });
      }
      if (!raf) raf = window.requestAnimationFrame(step);
    }

    function step() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ripples.forEach((rp) => {
        rp.r += 2.4;
        rp.alpha *= 0.93;
        ctx.strokeStyle = o.color || 'rgba(158, 123, 79, 0.55)';
        ctx.globalAlpha = rp.alpha;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ripples = ripples.filter((rp) => rp.alpha > 0.04 && rp.r < rp.maxR);

      particles.forEach((pt) => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.04;
        pt.life -= 0.032;
        ctx.fillStyle = o.dotColor || '#A67846';
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
      });
      particles = particles.filter((pt) => pt.life > 0);
      ctx.globalAlpha = 1;

      if (particles.length || ripples.length) {
        raf = window.requestAnimationFrame(step);
      } else {
        raf = 0;
      }
    }

    const onEnter = (e) => {
      const rect = btn.getBoundingClientRect();
      spawn(e.clientX - rect.left, e.clientY - rect.top, 18);
    };
    const onClick = (e) => {
      const rect = btn.getBoundingClientRect();
      spawn(e.clientX - rect.left || rect.width / 2, e.clientY - rect.top || rect.height / 2, 30);
    };

    btn.addEventListener('mouseenter', onEnter);
    btn.addEventListener('click', onClick);

    let autoTimer = 0;
    if (o.autoLoop && !isReduced()) {
      autoTimer = window.setInterval(() => spawn(null, null, 22), 1900);
    }

    return () => {
      btn.removeEventListener('mouseenter', onEnter);
      btn.removeEventListener('click', onClick);
      if (autoTimer) window.clearInterval(autoTimer);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }

  // 4. Soft Caustic Aurora Ring (Canvas for D8 Kinetic Aurora Chrono)
  function mountAuroraOrb(canvas, opts) {
    if (!canvas || !canvas.getContext) return () => {};
    const o = opts || {};
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let t = 0;

    function draw() {
      const w = (canvas.width = o.size || 420);
      const h = (canvas.height = o.size || 420);
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      const blobs = [
        { ang: t * 0.7, r: 112, rad: 95, col: 'rgba(56, 189, 248, 0.24)' },
        { ang: -t * 0.5 + 2.1, r: 108, rad: 105, col: 'rgba(129, 140, 248, 0.26)' },
        { ang: t * 0.4 + 4.2, r: 115, rad: 90, col: 'rgba(45, 212, 191, 0.20)' }
      ];

      blobs.forEach((b) => {
        const x = cx + Math.cos(b.ang) * 24;
        const y = cy + Math.sin(b.ang) * 24;
        const g = ctx.createRadialGradient(x, y, b.r * 0.35, x, y, b.r + b.rad * 0.55);
        g.addColorStop(0, 'rgba(6, 8, 19, 0)');
        g.addColorStop(0.52, b.col);
        g.addColorStop(1, 'rgba(6, 8, 19, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    draw();
    if (!o.staticMode && !isReduced()) {
      const loop = () => {
        t += 0.018;
        draw();
        raf = window.requestAnimationFrame(loop);
      };
      raf = window.requestAnimationFrame(loop);
    }
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }

  // 5. Golden Ratio Fibonacci Spiral & Horological Dial SVG (Golden Hour)
  function renderGoldenSpiralSVG(remMin, dailyMin, opts) {
    const o = opts || {};
    const compact = Boolean(o.compact);
    const w = compact ? 220 : 580;
    const h = compact ? 185 : 540;
    const cx = compact ? 110 : 286;
    const cy = compact ? 96 : 276;
    const R = compact ? 74 : 212;
    const pct = Math.max(0, Math.min(1, remMin / (dailyMin || 60)));
    const sweepDeg = pct * 360 - 90;
    const sweepRad = (sweepDeg * Math.PI) / 180;
    const nx = (cx + Math.cos(sweepRad) * (R - 6)).toFixed(1);
    const ny = (cy + Math.sin(sweepRad) * (R - 6)).toFixed(1);

    // 60 perimeter horological ticks + 12 serif numerals
    const ticks = [];
    const nums = [];
    for (let i = 0; i < 60; i++) {
      const deg = i * 6 - 90;
      const rad = (deg * Math.PI) / 180;
      const isMajor = i % 5 === 0;
      const rOuter = R;
      const rInner = R - (isMajor ? (compact ? 6 : 10) : (compact ? 3 : 5));
      const x1 = (cx + Math.cos(rad) * rInner).toFixed(1);
      const y1 = (cy + Math.sin(rad) * rInner).toFixed(1);
      const x2 = (cx + Math.cos(rad) * rOuter).toFixed(1);
      const y2 = (cy + Math.sin(rad) * rOuter).toFixed(1);
      const active = i <= Math.round(pct * 60);
      ticks.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${active ? 'var(--accent)' : 'rgba(255,255,255,0.28)'}" stroke-width="${isMajor ? 1.8 : 1}"/>`
      );
      if (isMajor && !compact) {
        const nr = R - 28;
        const tx = (cx + Math.cos(rad) * nr).toFixed(1);
        const ty = (cy + Math.sin(rad) * nr + 6).toFixed(1);
        const label = i === 0 ? '60' : String(i);
        nums.push(
          `<text x="${tx}" y="${ty}" text-anchor="middle" fill="${i === 0 ? '#F5BE36' : 'rgba(255,255,255,0.86)'}" font-family="Georgia, serif" font-size="${i === 0 ? 22 : 16}">${label}</text>`
        );
      }
    }

    // True mathematical Golden Ratio logarithmic spiral: r(theta) = R * phi^(-2*theta/pi)
    const gx = (cx - R).toFixed(1);
    const gy = (cy - R).toFixed(1);
    const r2 = (R / 1.6180339).toFixed(1);
    const phi = 1.6180339;
    const pts = [];
    const steps = 140;
    const maxTheta = Math.PI * 3.25;
    for (let s = 0; s <= steps; s++) {
      const th = (s / steps) * maxTheta;
      const rad = R * Math.pow(phi, (-2 * th) / Math.PI);
      const ang = th - Math.PI / 2;
      const sx = (cx + Math.cos(ang) * rad).toFixed(1);
      const sy = (cy + Math.sin(ang) * rad).toFixed(1);
      pts.push(`${s === 0 ? 'M' : 'L'} ${sx} ${sy}`);
    }
    const spiralPath = pts.join(' ');

    return `
      <svg class="golden-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <rect x="${gx}" y="${gy}" width="${(R * 2).toFixed(1)}" height="${(R * 2).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>
        <line x1="${cx}" y1="${gy}" x2="${cx}" y2="${(cy + R).toFixed(1)}" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
        <line x1="${gx}" y1="${cy}" x2="${(cx + R).toFixed(1)}" y2="${cy}" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
        <line x1="${gx}" y1="${(cy + R).toFixed(1)}" x2="${(cx + R).toFixed(1)}" y2="${gy}" stroke="rgba(255,255,255,0.12)" stroke-dasharray="3 4"/>
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="1.2"/>
        <circle cx="${cx}" cy="${cy}" r="${r2}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
        <path d="${spiralPath}" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="${compact ? 1.4 : 1.8}"/>
        ${ticks.join('')}
        ${nums.join('')}
        <g class="golden-hand" style="transform-origin:${cx}px ${cy}px">
          <line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="#F5BE36" stroke-width="${compact ? 2 : 2.4}"/>
          <circle cx="${nx}" cy="${ny}" r="${compact ? 3.5 : 5}" fill="#F5BE36"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="${compact ? 4 : 6}" fill="#FFFFFF"/>
        <circle cx="${cx}" cy="${cy}" r="${compact ? 2 : 2.8}" fill="#F5BE36"/>
        ${
          compact
            ? ''
            : `<text x="${Number(gx) + 8}" y="${Number(gy) - 10}" fill="rgba(255,255,255,0.72)" font-size="12" font-family="Cascadia Mono, Consolas, monospace">φ 1.6180339</text>
               <text x="${(cx + R - 76).toFixed(1)}" y="${Number(gy) - 10}" fill="rgba(255,255,255,0.72)" font-size="12" font-family="Cascadia Mono, Consolas, monospace">ARC ${Math.round(pct * 360)} DEG</text>`
        }
      </svg>`;
  }

  // 6. Variable-Radius 150-LPI Halftone Matrix SVG (60 discs = 60 minutes)
  function renderHalftoneMatrixSVG(remMin, dailyMin) {
    const cols = 12;
    const rows = 5;
    const cell = 28;
    const w = cols * cell + 16;
    const h = rows * cell + 16;
    const circles = [];
    for (let i = 0; i < 60; i++) {
      const rIdx = Math.floor(i / cols);
      const cIdx = i % cols;
      const cx = 8 + cIdx * cell + cell / 2;
      const cy = 8 + rIdx * cell + cell / 2;
      const isRem = i < remMin;
      const wave = 0.86 + 0.14 * Math.cos((cIdx + rIdx) * 0.45);
      const radius = isRem ? (9.8 * wave).toFixed(1) : '2.2';
      const fill = isRem ? (i === remMin - 1 ? '#FF3B1D' : '#0E0F11') : '#C6C0B4';
      circles.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}"/>`);
    }
    return `<svg class="halftone-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${circles.join('')}</svg>`;
  }

  // 7. Delicate Isometric 3-Layer Shield Line Art (Dashboard Banners inspiration)
  function renderIsometricShieldSVG() {
    return `
      <svg class="iso-art-svg" viewBox="0 0 180 128" width="168" height="120">
        <g fill="none" stroke="#2563EB" stroke-width="1.35" stroke-linejoin="round">
          <polygon points="90,18 148,46 90,74 32,46" fill="rgba(37,99,235,0.08)"/>
          <polygon points="90,42 148,70 90,98 32,70" fill="rgba(255,255,255,0.65)" stroke-dasharray="3 3"/>
          <polygon points="90,66 148,94 90,122 32,94" fill="rgba(37,99,235,0.04)"/>
          <line x1="32" y1="46" x2="32" y2="94" stroke="rgba(37,99,235,0.35)" stroke-dasharray="2 3"/>
          <line x1="148" y1="46" x2="148" y2="94" stroke="rgba(37,99,235,0.35)" stroke-dasharray="2 3"/>
          <line x1="90" y1="74" x2="90" y2="122" stroke="rgba(37,99,235,0.45)"/>
          <circle cx="90" cy="46" r="7" fill="#2563EB" stroke="none"/>
        </g>
      </svg>`;
  }

  // 8. Moody Status Face SVG (Moody Status Badges inspiration)
  function renderMoodyFaceSVG(mood) {
    if (mood === 'paused') {
      return `<svg viewBox="0 0 22 22" width="18" height="18"><circle cx="11" cy="11" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/><line x1="7.5" y1="10" x2="9.8" y2="10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><line x1="12.2" y1="10" x2="14.5" y2="10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><line x1="8.5" y1="14" x2="13.5" y2="14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    }
    return `<svg viewBox="0 0 22 22" width="18" height="18"><circle cx="11" cy="11" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8.3" cy="9.8" r="1.2" fill="currentColor"/><circle cx="13.7" cy="9.8" r="1.2" fill="currentColor"/><path d="M8.2 13.3 Q11 15.6 13.8 13.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }

  window.FF_FX = {
    mountDitherBeam,
    mountTextureBar,
    mountSandRipple,
    mountAuroraOrb,
    renderGoldenSpiralSVG,
    renderHalftoneMatrixSVG,
    renderIsometricShieldSVG,
    renderMoodyFaceSVG
  };
})();
