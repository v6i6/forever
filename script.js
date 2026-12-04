(() => {
  'use strict';

  const canvas = document.getElementById('bouquet-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const CODE_TOKENS = [
    '{', '}', '[', ']', ';', '=', '*', '#', '@', '%', '&', '/', '0', '1',
    'var', 'if', 'for'
  ];
  const SINGLE_TOKENS = ['{', '}', '[', ']', ';', '=', '*', '#', '@', '%', '&', '/', '0', '1'];
  const DUST_TOKENS = ['+', '.'];
  const GREEN_SHADES = ['#2e7d32', '#4caf50', '#9ccc65'];

  // Timeline constants (seconds)
  const TIMELINE = {
    introFadeDur: 1.55,
    splitStart: 2.85,
    splitDur: 1.85,
    bouquetStart: 3.15,
    foreverStart: 4.75,
    foreverDur: 1.45
  };

  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const inv = 1 - clamp(t, 0, 1);
    return 1 - inv * inv * inv;
  }

  function easeInOutCubic(t) {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function easeOutBack(t) {
    const x = clamp(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function pickToken(rng, allowWords = true) {
    if (!allowWords || rng() < 0.85) {
      return SINGLE_TOKENS[(rng() * SINGLE_TOKENS.length) | 0];
    }
    return CODE_TOKENS[(rng() * CODE_TOKENS.length) | 0];
  }

  function cubicPoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    return {
      x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
    };
  }

  function cubicTangent(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const dx =
      3 * u * u * (p1.x - p0.x) +
      6 * u * t * (p2.x - p1.x) +
      3 * t * t * (p3.x - p2.x);
    const dy =
      3 * u * u * (p1.y - p0.y) +
      6 * u * t * (p2.y - p1.y) +
      3 * t * t * (p3.y - p2.y);
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixColor(c1, c2, t) {
    const k = clamp(t, 0, 1);
    const r = Math.round(lerp(c1[0], c2[0], k));
    const g = Math.round(lerp(c1[1], c2[1], k));
    const b = Math.round(lerp(c1[2], c2[2], k));
    return `rgb(${r},${g},${b})`;
  }

  const RGB_DEEP_BURGUNDY = hexToRgb('#7a0934');
  const RGB_CRIMSON = hexToRgb('#c2185b');
  const RGB_VIBRANT_PINK = hexToRgb('#ff4081');
  const RGB_CORAL_RED = hexToRgb('#ff5e6c');
  const RGB_PEACH = hexToRgb('#ffab91');
  const RGB_WARM_GOLD = hexToRgb('#ffd573');
  const RGB_VEIN_CORE = hexToRgb('#ffeef5');
  const RGB_VEIN_GOLD = hexToRgb('#ffe082');

  const RGB_WORD_CORE = hexToRgb('#fff5f9');
  const RGB_WORD_PINK = hexToRgb('#ff8cb6');
  const RGB_WORD_ROSE = hexToRgb('#ec2c74');
  const RGB_WORD_GOLD = hexToRgb('#ffd07b');

  const RGB_FOREVER_CORE = hexToRgb('#fff8ec');
  const RGB_FOREVER_GOLD = hexToRgb('#ffd479');
  const RGB_FOREVER_ROSE = hexToRgb('#ff7aa8');

  // Offscreen measurement context for exact responsive word width ratios
  const measureCtx = document.createElement('canvas').getContext('2d');
  const NAME_FONT_FAMILY = '"Segoe UI", "Helvetica Neue", Arial, system-ui, sans-serif';
  const FOREVER_FONT_FAMILY = 'Georgia, "Palatino Linotype", "Times New Roman", serif';

  function measureWidthRatio(text, fontStyle, scaleX = 1) {
    const refSize = 100;
    measureCtx.font = `${fontStyle} ${refSize}px ${text === 'forever' ? FOREVER_FONT_FAMILY : NAME_FONT_FAMILY}`;
    return (measureCtx.measureText(text).width * scaleX) / refSize;
  }

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    startTime: null,
    dust: [],
    stems: [],
    leaves: [],
    flowers: [],
    names: [],
    foreverTitle: null,
    layout: null
  };

  function computeLayout(w, h) {
    const aspect = w / Math.max(h, 1);
    const isNarrow = w < 760 || aspect < 0.92;
    const baseX = w * 0.5;
    const dockReserve = isNarrow ? 76 : 86;
    const baseY = h - dockReserve;

    const dareenRatio = measureWidthRatio('DAREEN', '800', isNarrow ? 0.9 : 0.96);
    const azzamRatio = measureWidthRatio('AZZAM', '800', isNarrow ? 0.9 : 0.96);
    const maxNameRatio = Math.max(dareenRatio, azzamRatio);
    const foreverRatio = measureWidthRatio('forever', 'italic 700', 1);

    // Phase 1 centered intro sizing (fits cleanly inside 84% of viewport width)
    const introFontSize = clamp(
      Math.min(w * 0.84 / maxNameRatio, h * 0.125),
      34,
      108
    );
    const introCenterY = h * 0.44;
    const introRowGap = introFontSize * 1.24;

    if (isNarrow) {
      // Mobile portrait layout:
      // Row 1 (top center): "forever"
      // Row 2 (left / right): "DAREEN" on left, "AZZAM" on right
      // Center-bottom: lily bouquet strictly below Row 2 and clear of side edges
      const edgePad = clamp(w * 0.036, 12, 22);
      const midGap = clamp(w * 0.045, 16, 28);
      const sideColWidth = Math.max((w - edgePad * 2 - midGap) * 0.5, 80);

      const sideFontSize = clamp(
        Math.min(sideColWidth / maxNameRatio, h * 0.068),
        22,
        54
      );
      const foreverFontSize = clamp(
        Math.min((w * 0.68) / foreverRatio, h * 0.074),
        28,
        56
      );

      const foreverY = clamp(h * 0.072, foreverFontSize * 0.6 + 12, h * 0.11);
      const foreverBottom = foreverY + foreverFontSize * 0.55;

      const sideY = foreverBottom + sideFontSize * 0.65 + clamp(h * 0.02, 12, 22);
      const namesBottom = sideY + sideFontSize * 0.55;

      const leftCx = edgePad + sideColWidth * 0.5;
      const rightCx = w - edgePad - sideColWidth * 0.5;

      const safeTop = Math.max(namesBottom + clamp(h * 0.025, 16, 28), h * 0.24);
      const safeHalfW = Math.min(w * 0.44, (baseY - safeTop) * 0.54);
      const availBouquetH = Math.max(baseY - safeTop, 180);
      const flowerScale = clamp(Math.min(w / 460, availBouquetH / 470), 0.5, 0.9);
      const petalPad = 74 * flowerScale;

      return {
        isNarrow,
        scaleX: 0.9,
        baseX,
        baseY,
        safeTop,
        flowerTopY: safeTop + petalPad,
        flowerBottomY: baseY,
        bouquetSpanX: Math.max(safeHalfW - petalPad * 0.85, 52),
        safeHalfW,
        flowerScale,
        dareen: {
          text: 'DAREEN',
          introCx: baseX,
          introCy: introCenterY - introRowGap * 0.5,
          introSize: introFontSize,
          settledCx: leftCx,
          settledCy: sideY,
          settledSize: sideFontSize,
          side: 'left'
        },
        azzam: {
          text: 'AZZAM',
          introCx: baseX,
          introCy: introCenterY + introRowGap * 0.5,
          introSize: introFontSize,
          settledCx: rightCx,
          settledCy: sideY,
          settledSize: sideFontSize,
          side: 'right'
        },
        forever: {
          text: 'forever',
          cx: baseX,
          cy: foreverY,
          size: foreverFontSize
        }
      };
    }

    // Desktop / Landscape layout:
    // Center top: "forever"
    // Center mid-bottom: lily bouquet
    // Left flank: "DAREEN" | Right flank: "AZZAM"
    const edgePad = clamp(w * 0.028, 22, 48);
    const gutter = clamp(w * 0.026, 22, 42);

    const foreverFontSize = clamp(
      Math.min((w * 0.34) / foreverRatio, h * 0.095),
      38,
      78
    );
    const foreverY = clamp(h * 0.1, foreverFontSize * 0.6 + 14, h * 0.14);
    const foreverBottom = foreverY + foreverFontSize * 0.55;

    const safeTop = Math.max(foreverBottom + clamp(h * 0.025, 16, 30), h * 0.18);
    const availBouquetH = Math.max(baseY - safeTop, 220);
    const safeHalfW = Math.min(w * 0.21, availBouquetH * 0.48);
    const flowerScale = clamp(Math.min(w / 1200, availBouquetH / 560), 0.66, 1.18);
    const petalPad = 74 * flowerScale;

    // Side columns are strictly outside [baseX - safeHalfW - gutter, baseX + safeHalfW + gutter]
    const sideColWidth = Math.max(baseX - safeHalfW - gutter - edgePad, 90);
    const sideFontSize = clamp(
      Math.min(sideColWidth / maxNameRatio, h * 0.115),
      26,
      82
    );

    const leftCx = edgePad + sideColWidth * 0.5;
    const rightCx = w - edgePad - sideColWidth * 0.5;
    const sideY = lerp(safeTop, baseY, 0.44);

    return {
      isNarrow,
      scaleX: 0.96,
      baseX,
      baseY,
      safeTop,
      flowerTopY: safeTop + petalPad,
      flowerBottomY: baseY,
      bouquetSpanX: Math.max(safeHalfW - petalPad * 0.85, 80),
      safeHalfW,
      flowerScale,
      dareen: {
        text: 'DAREEN',
        introCx: baseX,
        introCy: introCenterY - introRowGap * 0.5,
        introSize: introFontSize,
        settledCx: leftCx,
        settledCy: sideY,
        settledSize: sideFontSize,
        side: 'left'
      },
      azzam: {
        text: 'AZZAM',
        introCx: baseX,
        introCy: introCenterY + introRowGap * 0.5,
        introSize: introFontSize,
        settledCx: rightCx,
        settledCy: sideY,
        settledSize: sideFontSize,
        side: 'right'
      },
      forever: {
        text: 'forever',
        cx: baseX,
        cy: foreverY,
        size: foreverFontSize
      }
    };
  }

  function buildDust(w, h, rng) {
    const count = clamp(Math.round((w * h) / 11500), 65, 145);
    const dustColors = ['#ffffff', '#ffd6e7', '#ffe29a', '#ff9ec2'];
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({
        x: rng() * w,
        y: rng() * h,
        vx: (rng() - 0.5) * 4.5,
        vy: -2 - rng() * 5,
        char: DUST_TOKENS[(rng() * DUST_TOKENS.length) | 0],
        color: dustColors[(rng() * dustColors.length) | 0],
        size: rng() < 0.35 ? 11 : 9,
        baseAlpha: 0.1 + rng() * 0.34,
        twinkleSpeed: 1.2 + rng() * 2.8,
        phase: rng() * Math.PI * 2
      });
    }
    return items;
  }

  function buildBouquet(layout, rng) {
    const { baseX, baseY, flowerTopY, bouquetSpanX, safeHalfW, flowerScale } = layout;
    const stemSpanH = Math.max(baseY - flowerTopY, 120);

    // 7 lily stems arranged in a balanced, layered bouquet silhouette
    const specs = [
      { nx: 0.0, ny: 0.0, ctrl1: -0.05, ctrl2: 0.04, scale: 1.04, tiltX: 0.0, tiltY: -0.14, rot: 0.15, delay: 0.0, growDur: 1.45 },
      { nx: -0.52, ny: 0.16, ctrl1: -0.14, ctrl2: -0.38, scale: 0.95, tiltX: -0.22, tiltY: -0.06, rot: 0.52, delay: 0.14, growDur: 1.4 },
      { nx: 0.52, ny: 0.15, ctrl1: 0.14, ctrl2: 0.38, scale: 0.96, tiltX: 0.22, tiltY: -0.05, rot: -0.42, delay: 0.18, growDur: 1.4 },
      { nx: -0.94, ny: 0.34, ctrl1: -0.26, ctrl2: -0.7, scale: 0.86, tiltX: -0.32, tiltY: 0.08, rot: 0.85, delay: 0.28, growDur: 1.35 },
      { nx: 0.94, ny: 0.35, ctrl1: 0.26, ctrl2: 0.7, scale: 0.86, tiltX: 0.32, tiltY: 0.08, rot: -0.78, delay: 0.32, growDur: 1.35 },
      { nx: -0.32, ny: 0.37, ctrl1: -0.08, ctrl2: -0.25, scale: 0.92, tiltX: -0.14, tiltY: 0.18, rot: 0.28, delay: 0.42, growDur: 1.28 },
      { nx: 0.33, ny: 0.39, ctrl1: 0.08, ctrl2: 0.26, scale: 0.9, tiltX: 0.16, tiltY: 0.2, rot: -0.24, delay: 0.46, growDur: 1.28 }
    ];

    const stems = [];
    const flowers = [];

    specs.forEach((sp, idx) => {
      const p0 = { x: baseX + (rng() - 0.5) * 12, y: baseY };
      const p3 = {
        x: baseX + sp.nx * bouquetSpanX,
        y: flowerTopY + sp.ny * stemSpanH
      };
      const p1 = {
        x: baseX + sp.ctrl1 * bouquetSpanX,
        y: lerp(baseY, p3.y, 0.36)
      };
      const p2 = {
        x: baseX + sp.ctrl2 * bouquetSpanX,
        y: lerp(baseY, p3.y, 0.72)
      };

      const stemLength = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      const steps = clamp(Math.round(stemLength / 6.5), 22, 68);
      const particles = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const pt = cubicPoint(p0, p1, p2, p3, t);
        const tan = cubicTangent(p0, p1, p2, p3, t);
        const norm = { x: -tan.y, y: tan.x };

        const strands = t < 0.3 ? 3 : 2;
        for (let s = 0; s < strands; s++) {
          const offsetScale = (s - (strands - 1) * 0.5) * (3.1 - t * 1.1);
          const shadeIdx = s === 0 ? 0 : s === strands - 1 && rng() > 0.35 ? 2 : 1;
          particles.push({
            t,
            x: pt.x + norm.x * offsetScale + (rng() - 0.5) * 1.5,
            y: pt.y + norm.y * offsetScale + (rng() - 0.5) * 1.5,
            char: pickToken(rng, false),
            color: GREEN_SHADES[shadeIdx],
            size: t < 0.25 ? 10 : 9,
            alpha: 0.72 + rng() * 0.28,
            flickerRate: 3 + rng() * 6,
            phase: rng() * Math.PI * 2,
            swayWeight: Math.pow(t, 1.35)
          });
        }
      }

      const stemDelay = TIMELINE.bouquetStart + sp.delay;
      stems.push({
        p0,
        p1,
        p2,
        p3,
        delay: stemDelay,
        growDur: sp.growDur,
        swayPhase: idx * 0.9,
        particles
      });

      const bloomStart = stemDelay + sp.growDur * 0.88;
      flowers.push(
        buildLilyFlower(
          p3.x,
          p3.y,
          sp.scale * flowerScale,
          sp.tiltX,
          sp.tiltY,
          sp.rot,
          bloomStart,
          idx,
          rng
        )
      );
    });

    const leafSpecs = [
      { stemIdx: 3, attachT: 0.22, dir: -1, len: 0.42, curve: 0.32, width: 14, delay: 0.3 },
      { stemIdx: 4, attachT: 0.24, dir: 1, len: 0.42, curve: 0.3, width: 14, delay: 0.34 },
      { stemIdx: 1, attachT: 0.36, dir: -1, len: 0.36, curve: 0.26, width: 12, delay: 0.52 },
      { stemIdx: 2, attachT: 0.38, dir: 1, len: 0.36, curve: 0.26, width: 12, delay: 0.55 },
      { stemIdx: 5, attachT: 0.16, dir: -1, len: 0.34, curve: 0.4, width: 13, delay: 0.44 },
      { stemIdx: 6, attachT: 0.18, dir: 1, len: 0.34, curve: 0.38, width: 13, delay: 0.47 },
      { stemIdx: 0, attachT: 0.46, dir: -1, len: 0.28, curve: 0.22, width: 10, delay: 0.68 },
      { stemIdx: 0, attachT: 0.52, dir: 1, len: 0.27, curve: 0.22, width: 10, delay: 0.72 },
      { stemIdx: 3, attachT: 0.54, dir: -1, len: 0.25, curve: 0.2, width: 9, delay: 0.8 },
      { stemIdx: 4, attachT: 0.55, dir: 1, len: 0.25, curve: 0.2, width: 9, delay: 0.84 }
    ];

    const leaves = leafSpecs.map((ls, idx) => {
      const stem = stems[ls.stemIdx];
      const root = cubicPoint(stem.p0, stem.p1, stem.p2, stem.p3, ls.attachT);
      const leafLen = Math.min(stemSpanH * ls.len, safeHalfW * 0.92);
      const tipX = clamp(
        root.x + ls.dir * leafLen * 0.86,
        baseX - safeHalfW * 0.98,
        baseX + safeHalfW * 0.98
      );
      const tipY = root.y - leafLen * (0.5 - ls.curve * 0.42);
      const c1 = {
        x: root.x + ls.dir * leafLen * 0.35,
        y: root.y - leafLen * 0.55
      };
      const c2 = {
        x: lerp(root.x, tipX, 0.76),
        y: root.y - leafLen * (0.58 - ls.curve * 0.32)
      };

      const rows = clamp(Math.round(leafLen / 6.5), 14, 42);
      const particles = [];
      for (let i = 0; i <= rows; i++) {
        const u = i / rows;
        const spine = cubicPoint(root, c1, c2, { x: tipX, y: tipY }, u);
        const tan = cubicTangent(root, c1, c2, { x: tipX, y: tipY }, u);
        const norm = { x: -tan.y, y: tan.x };

        const halfW = ls.width * flowerScale * Math.pow(Math.sin(u * Math.PI), 0.72) * (1 - 0.15 * u);
        const acrossCount = Math.max(1, Math.round(halfW / 3.8));

        for (let j = -acrossCount; j <= acrossCount; j++) {
          const v = acrossCount === 0 ? 0 : j / acrossCount;
          const offset = v * halfW;
          let shade = GREEN_SHADES[1];
          if (Math.abs(v) < 0.22) {
            shade = GREEN_SHADES[2];
          } else if (v * ls.dir > 0.45 || u > 0.82) {
            shade = GREEN_SHADES[0];
          } else if (rng() < 0.25) {
            shade = GREEN_SHADES[2];
          }

          particles.push({
            u,
            x: spine.x + norm.x * offset + (rng() - 0.5) * 1.4,
            y: spine.y + norm.y * offset + (rng() - 0.5) * 1.4,
            char: pickToken(rng, u > 0.2 && u < 0.75 && Math.abs(v) < 0.4),
            color: shade,
            size: Math.abs(v) < 0.2 ? 10 : 9,
            alpha: 0.62 + (1 - Math.abs(v) * 0.4) * 0.35,
            flickerRate: 2.5 + rng() * 5,
            phase: rng() * Math.PI * 2,
            swayWeight: Math.pow(ls.attachT, 1.2) + u * 0.45
          });
        }
      }

      return {
        delay: TIMELINE.bouquetStart + ls.delay,
        growDur: 1.0,
        swayPhase: stem.swayPhase + idx * 0.15,
        particles
      };
    });

    return { stems, leaves, flowers };
  }

  function buildLilyFlower(cx, cy, scale, tiltX, tiltY, rotOffset, bloomStart, idx, rng) {
    const petalLen = 68 * scale;
    const petalMaxW = 15.8 * scale;
    const particles = [];
    const stamens = [];

    for (let p = 0; p < 6; p++) {
      const isInner = p % 2 === 1;
      const angle = rotOffset + (p * Math.PI) / 3;
      const pLen = petalLen * (isInner ? 0.93 : 1.04);
      const pMaxW = petalMaxW * (isInner ? 0.92 : 1.03);

      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      const perpX = -dirY;
      const perpY = dirX;

      const foreshorten = 1 - 0.24 * Math.abs(dirX * tiltX + dirY * tiltY);
      const depthBias = dirY * 0.45 + (isInner ? 0.35 : -0.25) + dirX * tiltX * 0.3;

      const uSteps = Math.max(14, Math.round(pLen / 3.6));
      for (let ui = 1; ui <= uSteps; ui++) {
        const u = ui / uSteps;
        const widthFactor = Math.pow(Math.sin(u * Math.PI), 0.72) * (1 - 0.26 * u);
        const halfW = pMaxW * widthFactor;
        const vCount = Math.max(1, Math.round(halfW / 3.4));

        for (let vi = -vCount; vi <= vCount; vi++) {
          const v = vCount === 0 ? 0 : vi / vCount;
          const distAlong = u * pLen * foreshorten;
          const arch = Math.sin(u * Math.PI) * 6.5 * scale * (dirX >= 0 ? 1 : -1) * 0.35;
          const distAcross = v * halfW;

          const px = cx + dirX * distAlong + perpX * (distAcross + arch) + tiltX * u * 10 * scale;
          const py = cy + dirY * distAlong + perpY * (distAcross + arch) + tiltY * u * 8 * scale;

          const edgeRatio = Math.abs(v);
          const isVein = edgeRatio < 0.16 && u < 0.88;
          let color;
          let size = 9 * clamp(scale, 0.72, 1.15);
          let alpha = 0.86;

          if (isVein) {
            color =
              u < 0.42
                ? mixColor(RGB_VEIN_CORE, RGB_VIBRANT_PINK, u * 0.6)
                : mixColor(RGB_VEIN_CORE, RGB_VEIN_GOLD, (u - 0.42) * 1.4);
            size += 1.2;
            alpha = 0.98;
          } else if (u < 0.24) {
            color = mixColor(RGB_DEEP_BURGUNDY, RGB_CRIMSON, u / 0.24);
          } else if (u < 0.56) {
            const k = (u - 0.24) / 0.32;
            const baseMid = mixColor(RGB_CRIMSON, isInner ? RGB_VIBRANT_PINK : RGB_CORAL_RED, k);
            color =
              edgeRatio > 0.72
                ? mixColor(RGB_VIBRANT_PINK, RGB_PEACH, (edgeRatio - 0.72) / 0.28)
                : baseMid;
          } else if (u < 0.82) {
            const k = (u - 0.56) / 0.26;
            color =
              edgeRatio > 0.6
                ? mixColor(RGB_PEACH, RGB_WARM_GOLD, k * 0.85)
                : mixColor(RGB_CORAL_RED, RGB_PEACH, k);
          } else {
            const k = (u - 0.82) / 0.18;
            color = mixColor(RGB_PEACH, RGB_WARM_GOLD, k);
          }

          if (!isVein && u > 0.18 && u < 0.48 && edgeRatio < 0.58 && rng() < 0.12) {
            color = '#580624';
          }

          particles.push({
            u,
            depth: depthBias + u * 0.15 + (isVein ? 0.2 : 0),
            ox: px - cx,
            oy: py - cy,
            char: isVein ? (rng() < 0.5 ? '*' : ';') : pickToken(rng, u > 0.25 && u < 0.75),
            color,
            size: Math.round(size),
            alpha,
            isVein,
            flickerRate: 4 + rng() * 7,
            phase: rng() * Math.PI * 2
          });
        }
      }
    }

    for (let s = 0; s < 6; s++) {
      const ang = rotOffset + ((s + 0.5) * Math.PI) / 3 + (rng() - 0.5) * 0.16;
      const sLen = petalLen * (0.42 + rng() * 0.14);
      const steps = 6;
      for (let k = 1; k <= steps; k++) {
        const u = k / steps;
        const curve = Math.sin(u * Math.PI * 0.85) * 4.5 * scale;
        const sx = Math.cos(ang) * sLen * u - Math.sin(ang) * curve + tiltX * u * 9 * scale;
        const sy = Math.sin(ang) * sLen * u + Math.cos(ang) * curve + tiltY * u * 7 * scale;
        const isAnther = k >= steps - 1;
        stamens.push({
          u,
          ox: sx,
          oy: sy,
          char: isAnther ? (k === steps ? '@' : '*') : rng() < 0.5 ? '=' : ';',
          color: isAnther ? '#ffe082' : '#ffca64',
          size: isAnther
            ? Math.round(12 * clamp(scale, 0.78, 1.15))
            : Math.round(9 * clamp(scale, 0.78, 1.15)),
          alpha: isAnther ? 1 : 0.88,
          isAnther,
          flickerRate: 5 + rng() * 6,
          phase: rng() * Math.PI * 2
        });
      }
    }

    particles.sort((a, b) => a.depth - b.depth);

    return {
      cx,
      cy,
      scale,
      bloomStart,
      bloomDur: 1.35,
      swayPhase: idx * 0.9,
      particles,
      stamens
    };
  }

  /**
   * Sample any word ("DAREEN", "AZZAM", or "forever") into normalized code-art particles.
   * Coordinates (lx, ly) are normalized by sampleFontSize so words can smoothly resize during transitions.
   */
  function sampleCodeWord(options, rng) {
    const {
      text,
      sampleFontSize,
      fontStyle,
      fontFamily,
      scaleX = 1,
      strokeBoost = 0,
      theme = 'rose',
      stepPx = 3
    } = options;

    const offCanvas = document.createElement('canvas');
    const octx = offCanvas.getContext('2d');
    const fontStr = `${fontStyle} ${Math.round(sampleFontSize)}px ${fontFamily}`;
    octx.font = fontStr;
    const measuredW = octx.measureText(text).width * scaleX;

    const pad = Math.ceil(sampleFontSize * 0.35);
    const offW = Math.max(64, Math.ceil(measuredW + pad * 2));
    const offH = Math.max(48, Math.ceil(sampleFontSize * 1.45));
    offCanvas.width = offW;
    offCanvas.height = offH;

    octx.clearRect(0, 0, offW, offH);
    octx.save();
    octx.translate(offW * 0.5, offH * 0.52);
    octx.scale(scaleX, 1);
    octx.font = fontStr;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillStyle = '#ffffff';
    if (strokeBoost > 0) {
      octx.lineWidth = sampleFontSize * strokeBoost;
      octx.strokeStyle = '#ffffff';
      octx.strokeText(text, 0, 0);
    }
    octx.fillText(text, 0, 0);
    octx.restore();

    const imgData = octx.getImageData(0, 0, offW, offH).data;
    const step = clamp(Math.round(stepPx), 2, 5);
    const probeR = Math.max(2, Math.round(sampleFontSize * 0.032));
    const particles = [];

    function alphaAt(px, py) {
      if (px < 0 || py < 0 || px >= offW || py >= offH) return 0;
      return imgData[(py * offW + px) * 4 + 3];
    }

    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]
    ];

    for (let y = 0; y < offH; y += step) {
      for (let x = 0; x < offW; x += step) {
        if (alphaAt(x, y) < 120) continue;

        let coreHits = 0;
        for (let d = 0; d < dirs.length; d++) {
          const nx = Math.round(x + dirs[d][0] * probeR);
          const ny = Math.round(y + dirs[d][1] * probeR);
          if (alphaAt(nx, ny) > 120) coreHits++;
        }
        const coreRatio = clamp(coreHits / 8, 0, 1);

        const jitterX = (rng() - 0.5) * step * 0.45;
        const jitterY = (rng() - 0.5) * step * 0.45;
        const lx = (x - offW * 0.5 + jitterX) / sampleFontSize;
        const ly = (y - offH * 0.52 + jitterY) / sampleFontSize;

        const normX = clamp(x / offW, 0, 1);
        const normY = clamp(y / offH, 0, 1);

        let color;
        if (theme === 'forever') {
          if (coreRatio > 0.62) {
            color = mixColor(RGB_FOREVER_GOLD, RGB_FOREVER_CORE, (coreRatio - 0.62) / 0.38);
          } else {
            color = mixColor(RGB_FOREVER_ROSE, RGB_FOREVER_GOLD, 0.35 + (1 - normY) * 0.55);
          }
        } else {
          if (coreRatio > 0.62) {
            color = mixColor(RGB_WORD_PINK, RGB_WORD_CORE, (coreRatio - 0.62) / 0.38);
          } else if (coreRatio > 0.25) {
            const mid = mixColor(RGB_WORD_ROSE, RGB_WORD_PINK, (coreRatio - 0.25) / 0.37);
            color =
              normY > 0.64
                ? mixColor(RGB_WORD_ROSE, RGB_WORD_GOLD, (normY - 0.64) * 0.95)
                : mid;
          } else {
            color = mixColor(RGB_WORD_ROSE, RGB_WORD_GOLD, 0.35 + normY * 0.65);
          }
        }

        particles.push({
          lx,
          ly,
          normX,
          normY,
          introScatterX: (rng() - 0.5) * 42,
          introScatterY: (rng() - 0.5) * 32 - 12,
          splitOffset: rng() * 0.22,
          appearOffset: normX * 0.55 + rng() * 0.35,
          char: pickToken(rng, coreRatio > 0.5 && rng() < 0.16),
          color,
          coreRatio,
          unitGlyph: (step * (coreRatio > 0.55 ? 2.1 : 1.9)) / sampleFontSize,
          baseAlpha: 0.72 + coreRatio * 0.28,
          flickerRate: 3.5 + rng() * 6,
          glintRate: 0.6 + rng() * 1.3,
          phase: rng() * Math.PI * 2
        });
      }
    }

    return particles;
  }

  function rebuildScene() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));

    if (w === state.width && h === state.height && dpr === state.dpr && state.layout) {
      return;
    }

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    state.width = w;
    state.height = h;
    state.dpr = dpr;

    const rng = createRng(20261204);
    const layout = computeLayout(w, h);
    state.layout = layout;
    state.dust = buildDust(w, h, rng);

    const bouquet = buildBouquet(layout, rng);
    state.stems = bouquet.stems;
    state.leaves = bouquet.leaves;
    state.flowers = bouquet.flowers;

    // Sample DAREEN and AZZAM once at high resolution so they smoothly scale/glide from Phase 1 -> Phase 2
    state.names = [layout.dareen, layout.azzam].map((spec, idx) => {
      const sampleSize = Math.max(spec.introSize, spec.settledSize, 60);
      const stepPx = clamp(Math.round(sampleSize / 26), 2, 4);
      return {
        ...spec,
        idx,
        particles: sampleCodeWord(
          {
            text: spec.text,
            sampleFontSize: sampleSize,
            fontStyle: '800',
            fontFamily: NAME_FONT_FAMILY,
            scaleX: layout.scaleX,
            strokeBoost: 0,
            theme: 'rose',
            stepPx
          },
          rng
        )
      };
    });

    // Sample "forever" for Phase 3 top title
    const fSpec = layout.forever;
    const fSampleSize = Math.max(fSpec.size, 52);
    state.foreverTitle = {
      ...fSpec,
      particles: sampleCodeWord(
        {
          text: fSpec.text,
          sampleFontSize: fSampleSize,
          fontStyle: 'italic 700',
          fontFamily: FOREVER_FONT_FAMILY,
          scaleX: 1,
          strokeBoost: 0.024,
          theme: 'forever',
          stepPx: clamp(Math.round(fSampleSize / 24), 2, 3)
        },
        rng
      )
    };
  }

  function drawGlowBackdrop(t) {
    const { layout } = state;
    if (!layout) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Intro / Side Name Glows
    const introFade = easeOutCubic(t / 1.4);
    const splitT = easeInOutCubic((t - TIMELINE.splitStart) / TIMELINE.splitDur);

    if (introFade > 0.01) {
      [layout.dareen, layout.azzam].forEach((spec) => {
        const cx = lerp(spec.introCx, spec.settledCx, splitT);
        const cy = lerp(spec.introCy, spec.settledCy, splitT);
        const size = lerp(spec.introSize, spec.settledSize, splitT);
        const rx = size * 2.1;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        grad.addColorStop(0, `rgba(255, 130, 180, ${0.075 * introFade})`);
        grad.addColorStop(0.55, `rgba(255, 195, 120, ${0.03 * introFade})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
      });
    }

    // Bouquet warm crimson/rose glow (fades in during Phase 2)
    const bouquetFade = easeOutCubic((t - TIMELINE.bouquetStart) / 2.0);
    if (bouquetFade > 0.01) {
      const bx = layout.baseX;
      const by = lerp(layout.flowerTopY, layout.baseY, 0.34);
      const br = Math.max(layout.safeHalfW * 1.15, 120);
      const bGrad = ctx.createRadialGradient(bx, by, 8, bx, by, br);
      bGrad.addColorStop(0, `rgba(255, 64, 129, ${0.095 * bouquetFade})`);
      bGrad.addColorStop(0.55, `rgba(180, 24, 92, ${0.045 * bouquetFade})`);
      bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    }

    // "forever" top title warm gold & rose glow (fades in during Phase 3)
    const foreverFade = easeOutCubic((t - TIMELINE.foreverStart) / TIMELINE.foreverDur);
    if (foreverFade > 0.01) {
      const fx = layout.forever.cx;
      const fy = layout.forever.cy;
      const fr = layout.forever.size * 2.4;
      const fGrad = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
      fGrad.addColorStop(0, `rgba(255, 212, 121, ${0.11 * foreverFade})`);
      fGrad.addColorStop(0.5, `rgba(255, 122, 168, ${0.055 * foreverFade})`);
      fGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fGrad;
      ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
    }

    ctx.restore();
  }

  function renderFrame(now) {
    if (state.startTime === null) {
      state.startTime = now;
    }
    const t = (now - state.startTime) / 1000;
    const { width, height, dpr } = state;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let lastFont = '';
    const setFont = (px, bold = false) => {
      const f = `${bold ? '700' : '500'} ${px}px ui-monospace, "Cascadia Code", "Fira Code", Consolas, monospace`;
      if (f !== lastFont) {
        ctx.font = f;
        lastFont = f;
      }
    };

    // 1. Twinkling star/code dust background
    for (let i = 0; i < state.dust.length; i++) {
      const d = state.dust[i];
      const dx = ((d.x + d.vx * t) % width + width) % width;
      const dy = ((d.y + d.vy * t) % height + height) % height;
      const twinkle = 0.45 + 0.55 * Math.sin(t * d.twinkleSpeed + d.phase);
      ctx.globalAlpha = d.baseAlpha * twinkle;
      ctx.fillStyle = d.color;
      setFont(d.size);
      ctx.fillText(d.char, dx, dy);
    }

    drawGlowBackdrop(t);

    // 2. Growing green stems (Phase 2)
    for (let s = 0; s < state.stems.length; s++) {
      const stem = state.stems[s];
      const rawProg = (t - stem.delay) / stem.growDur;
      if (rawProg <= 0) continue;
      const prog = easeOutCubic(rawProg);
      const sway = Math.sin(t * 0.95 + stem.swayPhase) * 6.0 * prog;

      for (let i = 0; i < stem.particles.length; i++) {
        const p = stem.particles[i];
        if (p.t > prog) continue;
        const tipFade = clamp((prog - p.t) * 14, 0, 1);
        const flicker = 0.72 + 0.28 * Math.sin(t * p.flickerRate + p.phase);
        const charIdx = Math.floor(t * p.flickerRate * 0.45 + p.phase);
        const sym =
          flicker < 0.55 && charIdx % 5 === 0
            ? SINGLE_TOKENS[(charIdx + i) % SINGLE_TOKENS.length]
            : p.char;

        ctx.globalAlpha = p.alpha * tipFade * flicker;
        ctx.fillStyle = p.color;
        setFont(p.size);
        ctx.fillText(sym, p.x + sway * p.swayWeight, p.y);
      }
    }

    // 3. Long curved leaves (Phase 2)
    for (let l = 0; l < state.leaves.length; l++) {
      const leaf = state.leaves[l];
      const rawProg = (t - leaf.delay) / leaf.growDur;
      if (rawProg <= 0) continue;
      const prog = easeOutCubic(rawProg);
      const sway = Math.sin(t * 0.95 + leaf.swayPhase) * 6.0;

      for (let i = 0; i < leaf.particles.length; i++) {
        const p = leaf.particles[i];
        if (p.u > prog) continue;
        const tipFade = clamp((prog - p.u) * 12, 0, 1);
        const flicker = 0.7 + 0.3 * Math.sin(t * p.flickerRate + p.phase);
        ctx.globalAlpha = p.alpha * tipFade * flicker;
        ctx.fillStyle = p.color;
        setFont(p.size);
        ctx.fillText(p.char, p.x + sway * p.swayWeight, p.y);
      }
    }

    // 4. Blooming 6-petaled lilies (Phase 2)
    for (let f = 0; f < state.flowers.length; f++) {
      const fl = state.flowers[f];
      const rawBloom = (t - fl.bloomStart) / fl.bloomDur;
      if (rawBloom <= 0) continue;

      const bloomScale = easeOutBack(Math.min(rawBloom, 1));
      const openRatio = easeOutCubic(rawBloom);
      const sway = Math.sin(t * 0.95 + fl.swayPhase) * 6.0;
      const breath = 1 + Math.sin(t * 1.4 + fl.swayPhase) * 0.018;

      for (let i = 0; i < fl.particles.length; i++) {
        const p = fl.particles[i];
        if (p.u > openRatio * 1.05) continue;
        const unfold = clamp((openRatio * 1.05 - p.u) * 6, 0, 1);
        const rScale = (0.18 + 0.82 * bloomScale) * breath;
        const px = fl.cx + sway + p.ox * rScale;
        const py = fl.cy + p.oy * rScale;

        const flicker = 0.68 + 0.32 * Math.sin(t * p.flickerRate + p.phase);
        const glint = p.isVein && Math.sin(t * 2.4 + p.phase) > 0.88;
        const charIdx = Math.floor(t * p.flickerRate * 0.4 + p.phase);
        const sym = glint
          ? '*'
          : charIdx % 11 === 0
          ? SINGLE_TOKENS[(charIdx + i) % SINGLE_TOKENS.length]
          : p.char;

        ctx.globalAlpha = p.alpha * unfold * flicker;
        ctx.fillStyle = glint ? '#ffffff' : p.color;
        setFont(p.size, p.isVein);
        ctx.fillText(sym, px, py);
      }

      if (openRatio > 0.25) {
        const stProg = easeOutCubic((openRatio - 0.25) / 0.75);
        for (let i = 0; i < fl.stamens.length; i++) {
          const st = fl.stamens[i];
          if (st.u > stProg) continue;
          const sx = fl.cx + sway + st.ox * stProg;
          const sy = fl.cy + st.oy * stProg;
          const pulse = 0.74 + 0.26 * Math.sin(t * st.flickerRate + st.phase);
          ctx.globalAlpha = st.alpha * pulse;
          ctx.fillStyle = st.color;
          setFont(st.size, st.isAnther);
          ctx.fillText(st.char, sx, sy);
        }
      }
    }

    // 5. Phase 1 -> Phase 2 Names: "DAREEN" (center -> left) & "AZZAM" (center -> right)
    for (let n = 0; n < state.names.length; n++) {
      const word = state.names[n];
      const floatY = Math.sin(t * 1.1 + n * 1.7) * 2.0;

      for (let i = 0; i < word.particles.length; i++) {
        const p = word.particles[i];
        const rawAppear = (t - p.appearOffset * 0.75) / TIMELINE.introFadeDur;
        if (rawAppear <= 0) continue;

        const appear = easeOutCubic(rawAppear);
        const splitProg = easeInOutCubic((t - TIMELINE.splitStart - p.splitOffset) / TIMELINE.splitDur);

        const curCx = lerp(word.introCx, word.settledCx, splitProg);
        const curCy = lerp(word.introCy, word.settledCy, splitProg);
        const curSize = lerp(word.introSize, word.settledSize, splitProg);

        const invAppear = 1 - appear;
        const px = curCx + p.lx * curSize + p.introScatterX * invAppear;
        const py = curCy + p.ly * curSize + p.introScatterY * invAppear + floatY * splitProg;

        const shimmer = 0.68 + 0.32 * Math.sin(t * p.flickerRate + p.phase);
        const glintWave = Math.sin(t * p.glintRate + p.phase * 2.1 + p.normX * 4.5);
        const isGlint = glintWave > 0.94;

        const tick = Math.floor(t * p.flickerRate * 0.35 + p.phase);
        const sym = isGlint
          ? tick % 2 === 0 ? '*' : '#'
          : tick % 9 === 0
          ? SINGLE_TOKENS[(tick + i) % SINGLE_TOKENS.length]
          : p.char;

        const glyphSize = clamp(Math.round(p.unitGlyph * curSize) + (isGlint ? 1 : 0), 6, 13);
        ctx.globalAlpha = clamp(p.baseAlpha * appear * shimmer * (isGlint ? 1.2 : 1), 0, 1);
        ctx.fillStyle = isGlint ? '#fff7e6' : p.color;
        setFont(glyphSize, p.coreRatio > 0.6 || isGlint);
        ctx.fillText(sym, px, py);
      }
    }

    // 6. Phase 3 Top Title: "forever" centered above bouquet
    if (state.foreverTitle && t > TIMELINE.foreverStart) {
      const fTitle = state.foreverTitle;
      const floatY = Math.sin(t * 1.05 + 0.7) * 1.8;

      for (let i = 0; i < fTitle.particles.length; i++) {
        const p = fTitle.particles[i];
        const startAt = TIMELINE.foreverStart + p.appearOffset * 0.85;
        const rawAppear = (t - startAt) / TIMELINE.foreverDur;
        if (rawAppear <= 0) continue;

        const appear = easeOutCubic(rawAppear);
        const inv = 1 - appear;
        const px = fTitle.cx + p.lx * fTitle.size + p.introScatterX * 0.45 * inv;
        const py = fTitle.cy + p.ly * fTitle.size - 10 * inv + floatY;

        const shimmer = 0.7 + 0.3 * Math.sin(t * p.flickerRate + p.phase);
        const glintWave = Math.sin(t * p.glintRate + p.phase * 1.9 + p.normX * 5.0);
        const isGlint = glintWave > 0.93;

        const tick = Math.floor(t * p.flickerRate * 0.35 + p.phase);
        const sym = isGlint
          ? tick % 2 === 0 ? '*' : '+'
          : tick % 10 === 0
          ? SINGLE_TOKENS[(tick + i) % SINGLE_TOKENS.length]
          : p.char;

        const glyphSize = clamp(Math.round(p.unitGlyph * fTitle.size) + (isGlint ? 1 : 0), 6, 11);
        ctx.globalAlpha = clamp(p.baseAlpha * appear * shimmer * (isGlint ? 1.25 : 1), 0, 1);
        ctx.fillStyle = isGlint ? '#fffdf5' : p.color;
        setFont(glyphSize, p.coreRatio > 0.55 || isGlint);
        ctx.fillText(sym, px, py);
      }
    }

    ctx.globalAlpha = 1;
    requestAnimationFrame(renderFrame);
  }

  // ---------------------------------------------------------------------------
  // Music Controller: immediate autoplay + mobile gesture fallback + event sync
  // ---------------------------------------------------------------------------
  function initMusicPlayer() {
    const audio = document.getElementById('bg-music');
    const toggleBtn = document.getElementById('music-toggle');
    const labelEl = toggleBtn.querySelector('.music-label');

    const LABEL_PLAY = '🎵 Play Music';
    const LABEL_PAUSE = '⏸ Pause Music';

    let userManuallyPaused = false;
    let fallbackBound = false;

    function syncUI(isPlaying) {
      toggleBtn.classList.toggle('is-playing', isPlaying);
      toggleBtn.setAttribute('aria-pressed', String(isPlaying));
      toggleBtn.setAttribute('aria-label', isPlaying ? 'Pause Music' : 'Play Music');
      labelEl.textContent = isPlaying ? LABEL_PAUSE : LABEL_PLAY;
    }

    function removeGestureFallbacks() {
      if (!fallbackBound) return;
      fallbackBound = false;
      window.removeEventListener('pointerdown', handleGestureFallback, true);
      window.removeEventListener('touchstart', handleGestureFallback, true);
      window.removeEventListener('click', handleGestureFallback, true);
      window.removeEventListener('keydown', handleGestureFallback, true);
    }

    async function attemptPlay() {
      if (!audio.paused) {
        syncUI(true);
        removeGestureFallbacks();
        return true;
      }
      try {
        await audio.play();
        syncUI(true);
        removeGestureFallbacks();
        return true;
      } catch {
        syncUI(!audio.paused);
        return false;
      }
    }

    function handleGestureFallback(event) {
      if (userManuallyPaused) {
        removeGestureFallbacks();
        return;
      }
      if (event.target && event.target.closest && event.target.closest('#music-toggle')) {
        return;
      }
      attemptPlay();
    }

    function bindGestureFallbacks() {
      if (fallbackBound) return;
      fallbackBound = true;
      window.addEventListener('pointerdown', handleGestureFallback, { capture: true, passive: true });
      window.addEventListener('touchstart', handleGestureFallback, { capture: true, passive: true });
      window.addEventListener('click', handleGestureFallback, { capture: true });
      window.addEventListener('keydown', handleGestureFallback, { capture: true });
    }

    toggleBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      if (audio.paused) {
        userManuallyPaused = false;
        attemptPlay();
      } else {
        userManuallyPaused = true;
        removeGestureFallbacks();
        audio.pause();
      }
    });

    // Always keep button state strictly synced with real <audio> events
    audio.addEventListener('play', () => {
      syncUI(true);
      removeGestureFallbacks();
    });
    audio.addEventListener('playing', () => {
      syncUI(true);
      removeGestureFallbacks();
    });
    audio.addEventListener('pause', () => syncUI(false));
    audio.addEventListener('ended', () => syncUI(false));
    audio.addEventListener('error', () => syncUI(false));

    bindGestureFallbacks();
    syncUI(!audio.paused);

    // Attempt immediate autoplay on DOMContentLoaded and window load
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        if (!userManuallyPaused) attemptPlay();
      }, { once: true });
    } else {
      attemptPlay();
    }

    window.addEventListener('load', () => {
      if (!userManuallyPaused && audio.paused) {
        attemptPlay();
      }
    }, { once: true });
  }

  let resizeTimer = null;
  function scheduleRebuild() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(rebuildScene, 40);
  }

  window.addEventListener('resize', scheduleRebuild);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(scheduleRebuild);
    ro.observe(canvas);
  }

  rebuildScene();
  initMusicPlayer();
  requestAnimationFrame(renderFrame);
})();
