(() => {
  'use strict';

  function initSpiderManScroll() {
    const stage = document.getElementById('spidey-stage');
    const rig = document.getElementById('spidey-rig');
    const webCanvas = document.getElementById('spidey-web-canvas');
    const showcaseZone = document.getElementById('about-section');
    const portfolioZone = document.getElementById('portfolio-section');

    if (!stage || !rig || !webCanvas || (!showcaseZone && !portfolioZone)) return;

    const ctx = webCanvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const lerp = (a, b, t) => a + (b - a) * t;

    let vw = window.innerWidth || 1280;
    let vh = window.innerHeight || 800;

    const resizeCanvas = () => {
      vw = window.innerWidth || 1280;
      vh = window.innerHeight || 800;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      webCanvas.width = Math.round(vw * dpr);
      webCanvas.height = Math.round(vh * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    // Physics state
    const getHomeX = () => {
      const atHero = window.scrollY < vh * 0.45;
      if (vw < 760) return atHero ? vw * 0.78 : vw * 0.76;
      return atHero ? vw * 0.91 : vw * 0.87;
    };
    const getHomeY = () => {
      const atHero = window.scrollY < vh * 0.45;
      if (vw < 760) return atHero ? vh * 0.72 : vh * 0.56;
      return atHero ? vh * 0.68 : vh * 0.58;
    };

    let x = getHomeX();
    let y = getHomeY();
    let targetX = x;
    let targetY = y;
    let vx = 0;
    let vy = 0;
    let anchorX = vw * 0.65;
    let bankDeg = 0;
    let yaw3D = 0;
    let pitch3D = 0;
    let scale3D = 1;
    let breathePhase = 0;
    let activeDir = 'idle'; // 'idle' | 'left' | 'right' | 'up' | 'down'

    let isVisible = false;
    let lastScrollY = window.scrollY;
    let lastThwipMs = 0;
    let lastSenseMs = 0;
    let dirResetTimer = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const shootingWebs = [];
    const trailGhosts = [];
    const speedLines = [];
    const webSplats = [];

    const checkVideoZonesInView = () => {
      const heroOverlay = document.getElementById('hero-wheel-overlay');
      if (heroOverlay && heroOverlay.classList.contains('is-active')) {
        return false;
      }
      const modal = document.getElementById('vid-modal');
      if (modal && !modal.hidden) {
        return false;
      }
      return true;
    };

    const setDirectionState = (dir) => {
      if (dir !== activeDir && dir !== 'idle') {
        const now = performance.now();
        if (now - lastSenseMs > 420) {
          lastSenseMs = now;
          stage.classList.remove('is-spidey-sensing');
          void stage.offsetWidth;
          stage.classList.add('is-spidey-sensing');
        }
      }
      activeDir = dir;
      stage.dataset.spideyDir = dir;
      if (dirResetTimer) window.clearTimeout(dirResetTimer);
      if (dir !== 'idle') {
        dirResetTimer = window.setTimeout(() => {
          if (Math.hypot(vx, vy) < 75) {
            activeDir = 'idle';
            stage.dataset.spideyDir = 'idle';
          }
        }, 550);
      }
    };

    // Exact screen wrist coordinates matching outstretched double-thwip PNG pose
    const getWristPoints = () => {
      const wScale = (vw < 760 ? 100 / 156 : 1) * scale3D;
      const rad = (bankDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const toWorld = (lx, ly) => ({
        wx: x + (lx * cos - ly * sin) * wScale,
        wy: y + (lx * sin + ly * cos) * wScale,
      });
      return {
        left: toWorld(-64, -46),
        right: toWorld(64, -46),
        crown: toWorld(0, -124),
      };
    };

    const spawnWebShot = (dir, dx, dy) => {
      const now = performance.now();
      if (now - lastThwipMs < 130 || reducedMotion) return;
      lastThwipMs = now;

      const wrists = getWristPoints();
      let origin = wrists.right;
      let tx = clamp(x + 220, 28, vw - 28);
      let ty = clamp(y - 140, 28, vh - 28);

      if (dir === 'left') {
        origin = wrists.left;
        tx = clamp(x - (210 + Math.random() * 140), 22, vw - 22);
        ty = clamp(y - (80 + Math.random() * 120), 24, vh - 40);
      } else if (dir === 'right') {
        origin = wrists.right;
        tx = clamp(x + (210 + Math.random() * 140), 22, vw - 22);
        ty = clamp(y - (80 + Math.random() * 120), 24, vh - 40);
      } else if (dir === 'up') {
        origin = dx < 0 ? wrists.left : wrists.right;
        tx = clamp(x + (dx < 0 ? -90 : 90) + (Math.random() - 0.5) * 80, 24, vw - 24);
        ty = clamp(y - (210 + Math.random() * 110), 18, vh * 0.5);
      } else if (dir === 'down') {
        origin = dx >= 0 ? wrists.right : wrists.left;
        tx = clamp(x + (dx >= 0 ? 110 : -110) + (Math.random() - 0.5) * 90, 24, vw - 24);
        ty = clamp(y - (180 + Math.random() * 90), 24, vh * 0.58);
      }

      shootingWebs.push({
        ox: origin.wx,
        oy: origin.wy,
        tx,
        ty,
        life: 0,
        maxLife: 0.72,
        wobble: (Math.random() - 0.5) * 44,
        hitSplatted: false,
      });

      // Comic motion speed streaks in travel direction
      const mag = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / mag;
      const ny = dy / mag;
      for (let i = 0; i < 4; i++) {
        speedLines.push({
          x: x + (Math.random() - 0.5) * 110,
          y: y + (Math.random() - 0.5) * 160,
          vx: -nx * (340 + Math.random() * 240),
          vy: -ny * (340 + Math.random() * 240),
          len: 36 + Math.random() * 54,
          isRed: i % 2 === 0,
          life: 0,
          maxLife: 0.34,
        });
      }
    };

    /**
     * Core 4-Direction Scroll & Swipe Impulse Handler
     * Left scroll -> swings Spider-Man + web LEFT
     * Right scroll -> swings Spider-Man + web RIGHT
     * Up scroll -> zips UP along web
     * Down scroll -> dives DOWN along web
     */
    const applyDirectionalImpulse = (rawDx, rawDy) => {
      if (!isVisible) return;
      const padX = vw < 760 ? 58 : 96;
      const minX = padX;
      const maxX = Math.max(padX + 20, vw - padX);
      const minY = vw < 760 ? vh * 0.25 : vh * 0.24;
      const maxY = vw < 760 ? vh * 0.74 : vh * 0.76;

      const clampedDx = clamp(rawDx, -140, 140);
      const clampedDy = clamp(rawDy, -140, 140);

      targetX = clamp(targetX + clampedDx * 1.45, minX, maxX);
      targetY = clamp(targetY + clampedDy * 1.05, minY, maxY);

      vx = clamp(vx + clampedDx * 7.5, -1400, 1400);
      vy = clamp(vy + clampedDy * 6.5, -1200, 1200);

      let dir = activeDir;
      if (Math.abs(clampedDx) >= Math.abs(clampedDy) && Math.abs(clampedDx) > 3) {
        dir = clampedDx < 0 ? 'left' : 'right';
      } else if (Math.abs(clampedDy) > 3) {
        dir = clampedDy < 0 ? 'up' : 'down';
      }
      setDirectionState(dir);
      spawnWebShot(dir, clampedDx, clampedDy);
    };

    const syncVisibility = () => {
      const next = checkVideoZonesInView();
      if (next !== isVisible) {
        isVisible = next;
        stage.dataset.spideyActive = next ? '1' : '0';
        stage.classList.toggle('is-visible', next);
        if (next) {
          // Drop smoothly in from overhead on a silk web when reaching videos
          targetX = getHomeX();
          targetY = getHomeY();
          x = targetX;
          y = Math.min(y, -110);
          vy = 520;
          lastTs = performance.now();
          if (!rafId) rafId = window.requestAnimationFrame(tick);
        }
      }
    };

    // 1. Page Scroll (Up & Down)
    window.addEventListener(
      'scroll',
      () => {
        const curScrollY = window.scrollY;
        const dy = curScrollY - lastScrollY;
        lastScrollY = curScrollY;
        syncVisibility();
        if (isVisible && Math.abs(dy) > 0.5) {
          applyDirectionalImpulse(0, dy * 0.9);
        }
      },
      { passive: true }
    );

    // 2. Trackpad / Mouse Wheel (Left/Right horizontal deltaX, Shift+Wheel, or Vertical deltaY)
    window.addEventListener(
      'wheel',
      (e) => {
        if (!isVisible) return;
        const isHorizontal = Math.abs(e.deltaX) > 1.5 || e.shiftKey;
        const dx = e.shiftKey && Math.abs(e.deltaX) < 1.5 ? e.deltaY : e.deltaX;
        const dy = e.shiftKey ? 0 : e.deltaY;
        if (isHorizontal || Math.abs(dy) > 1.5) {
          applyDirectionalImpulse(dx * 0.95, dy * 0.38);
        }
      },
      { passive: true }
    );

    // 3. Pointer / Touch Drag & Cursor Sweep across the whole website (supports Left/Right on any mouse/touch!)
    let ptrDown = false;
    let ptrLastX = 0;
    let ptrLastY = 0;
    let ptrDragDist = 0;
    let suppressVideoClickUntil = 0;
    let hoverLastX = 0;
    let hoverLastY = 0;
    let hoverPrimed = false;

    const isGestureEligible = (target) => {
      if (!target || typeof target.closest !== 'function') return true;
      return !target.closest('.showcase-controls, #site-nav, #mobile-drawer, #vid-modal, input, textarea, select, option, button');
    };

    const isHoverSweepEligible = (target) => {
      if (!target || typeof target.closest !== 'function') return true;
      return !target.closest('.showcase-controls, #site-nav, #mobile-drawer, #vid-modal, #hero-portrait-stage, .tool-badge, input, textarea, select, button');
    };

    window.addEventListener(
      'pointerdown',
      (e) => {
        ptrLastX = e.clientX;
        ptrLastY = e.clientY;
        ptrDragDist = 0;
        if (isVisible && isGestureEligible(e.target)) {
          ptrDown = true;
        }
      },
      { passive: true }
    );

    window.addEventListener(
      'pointermove',
      (e) => {
        if (!isVisible) {
          hoverPrimed = false;
          return;
        }

        if (ptrDown) {
          const dx = e.clientX - ptrLastX;
          const dy = e.clientY - ptrLastY;
          ptrLastX = e.clientX;
          ptrLastY = e.clientY;
          ptrDragDist += Math.hypot(dx, dy);
          if (Math.hypot(dx, dy) > 1.5) {
            applyDirectionalImpulse(dx * 1.4, dy * 1.1);
          }
          return;
        }

        if (e.pointerType !== 'touch' && isHoverSweepEligible(e.target)) {
          if (!hoverPrimed) {
            hoverPrimed = true;
            hoverLastX = e.clientX;
            hoverLastY = e.clientY;
            return;
          }
          const dx = e.clientX - hoverLastX;
          const dy = e.clientY - hoverLastY;
          hoverLastX = e.clientX;
          hoverLastY = e.clientY;
          if (Math.hypot(dx, dy) > 6) {
            applyDirectionalImpulse(dx * 0.72, dy * 0.35);
          }
        } else {
          hoverPrimed = false;
        }
      },
      { passive: true }
    );

    const stopPtr = () => {
      if (ptrDown && ptrDragDist > 12) {
        suppressVideoClickUntil = performance.now() + 240;
      }
      ptrDown = false;
    };
    window.addEventListener('pointerup', stopPtr, { passive: true });
    window.addEventListener('pointercancel', stopPtr, { passive: true });
    window.addEventListener(
      'click',
      (e) => {
        if (performance.now() < suppressVideoClickUntil && isGestureEligible(e.target)) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    // 4. Keyboard Arrow Keys when outside text inputs
    window.addEventListener('keydown', (e) => {
      if (!isVisible) return;
      if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/i.test(document.activeElement.tagName)) return;
      const step = 48;
      if (e.key === 'ArrowLeft') applyDirectionalImpulse(-step, 0);
      else if (e.key === 'ArrowRight') applyDirectionalImpulse(step, 0);
      else if (e.key === 'ArrowUp') applyDirectionalImpulse(0, -step);
      else if (e.key === 'ArrowDown') applyDirectionalImpulse(0, step);
    });

    const drawHexWebSplat = (splat) => {
      if (!ctx) return;
      const alpha = clamp(1 - splat.life / splat.maxLife, 0, 1);
      const rMax = splat.r * clamp(splat.life * 7, 0.25, 1);
      ctx.save();
      ctx.translate(splat.x, splat.y);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(2)})`;
      ctx.lineWidth = 1.25;

      // 8 radial silk spokes
      const spokes = 8;
      for (let s = 0; s < spokes; s++) {
        const a = (s * Math.PI * 2) / spokes + splat.rot;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * rMax, Math.sin(a) * rMax);
        ctx.stroke();
      }
      // 3 concentric web rings
      [0.36, 0.66, 0.94].forEach((f) => {
        ctx.beginPath();
        for (let s = 0; s <= spokes; s++) {
          const a = (s * Math.PI * 2) / spokes + splat.rot;
          const px = Math.cos(a) * rMax * f;
          const py = Math.sin(a) * rMax * f;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      ctx.restore();
    };

    const tick = (now) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (!isVisible) {
        rafId = 0;
        if (ctx) ctx.clearRect(0, 0, vw, vh);
        return;
      }

      if (reducedMotion) {
        x = getHomeX();
        y = getHomeY();
        rig.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        rafId = 0;
        return;
      }

      breathePhase += dt;

      // Return gently toward home perch when idle, keeping free movement on scroll bursts
      const homeX = getHomeX();
      const homeY = getHomeY();
      targetX = lerp(targetX, homeX, 1 - Math.exp(-dt * 1.45));
      targetY = lerp(targetY, homeY, 1 - Math.exp(-dt * 1.75));

      // Spring-damper body simulation + real pendulum swing arc dip
      const springX = (targetX - x) * 18;
      const springY = (targetY - y) * 16;
      vx += springX * dt;
      vy += springY * dt;
      vx *= Math.exp(-dt * 5.2);
      vy *= Math.exp(-dt * 5.2);

      x += vx * dt;
      y += vy * dt;

      // Clamp gracefully inside viewport so character never clips horizontally
      const padX = vw < 760 ? 64 : 84;
      x = clamp(x, padX, vw - padX);
      y = clamp(y, 92, vh - 90);

      // Gravity pendulum dip when swinging horizontally away from center
      const centerOffsetNorm = clamp((x - vw * 0.5) / (vw * 0.45), -1, 1);
      const pendulumDip = (1 - centerOffsetNorm * centerOffsetNorm) * 26;
      const idleFloatY = Math.sin(breathePhase * 2.3) * 7;

      anchorX = lerp(anchorX, x - vx * 0.14, 1 - Math.exp(-dt * 4.5));

      // True 3D directional tilt & rotation matching velocity
      const targetBank = clamp(vx * 0.036, -30, 30);
      const targetYaw = clamp(vx * 0.048, -38, 38);
      const targetPitch = clamp(vy * 0.034, -22, 22);
      const speedMag = Math.hypot(vx, vy);
      const targetScale = clamp(1 + speedMag * 0.00018, 1, 1.18);

      bankDeg = lerp(bankDeg, targetBank, 1 - Math.exp(-dt * 12));
      yaw3D = lerp(yaw3D, targetYaw, 1 - Math.exp(-dt * 10));
      pitch3D = lerp(pitch3D, targetPitch, 1 - Math.exp(-dt * 10));
      scale3D = lerp(scale3D, targetScale, 1 - Math.exp(-dt * 10));

      const drawY = y + pendulumDip + idleFloatY;
      rig.style.transform =
        `translate3d(${x.toFixed(2)}px, ${drawY.toFixed(2)}px, 0px) ` +
        `scale(${scale3D.toFixed(3)}) ` +
        `rotateZ(${bankDeg.toFixed(2)}deg) ` +
        `rotateY(${yaw3D.toFixed(2)}deg) ` +
        `rotateX(${pitch3D.toFixed(2)}deg)`;

      stage.classList.toggle('is-boosted', speedMag > 260);

      // Trail echoes during viral speed bursts
      if (speedMag > 240 && Math.random() < 0.55) {
        trailGhosts.push({
          x,
          y: drawY,
          r: 22 * scale3D,
          life: 0,
          maxLife: 0.28,
          isRed: trailGhosts.length % 2 === 0,
        });
      }

      // Draw Live Braided Ceiling Silk Tether + Shooting Wrist Webs + Octagon Splats + Trails
      if (ctx) {
        ctx.clearRect(0, 0, vw, vh);

        const wrists = getWristPoints();
        const midWebX = (anchorX + wrists.crown.wx) * 0.5 - vx * 0.06;
        const midWebY = (wrists.crown.wy) * 0.5 + 18;

        // 1. Braided overhead ceiling silk tether (always attaches Spidey to top!)
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 2.0;
        ctx.shadowColor = 'rgba(130, 210, 255, 0.75)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(anchorX, -4);
        ctx.quadraticCurveTo(midWebX, midWebY, wrists.crown.wx, wrists.crown.wy + 12);
        ctx.stroke();

        // Companion thin silk braid
        ctx.strokeStyle = 'rgba(255, 224, 200, 0.52)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(anchorX + 6, -4);
        ctx.quadraticCurveTo(midWebX - 5, midWebY, wrists.crown.wx, wrists.crown.wy + 12);
        ctx.stroke();
        ctx.restore();

        // 2. Shooting directional "THWIP!" wrist webs
        for (let i = shootingWebs.length - 1; i >= 0; i--) {
          const wb = shootingWebs[i];
          wb.life += dt;
          if (wb.life >= wb.maxLife) {
            shootingWebs.splice(i, 1);
            continue;
          }
          const prog = clamp(wb.life / 0.14, 0, 1);
          const fade = clamp(1 - wb.life / wb.maxLife, 0, 1);
          const curX = lerp(wb.ox, wb.tx, prog);
          const curY = lerp(wb.oy, wb.ty, prog);
          const ctrlX = (wb.ox + curX) * 0.5 + wb.wobble * (1 - prog * 0.65);
          const ctrlY = (wb.oy + curY) * 0.5 - 16;

          if (prog >= 0.96 && !wb.hitSplatted) {
            wb.hitSplatted = true;
            webSplats.push({
              x: wb.tx,
              y: wb.ty,
              r: 22 + Math.random() * 14,
              rot: Math.random() * Math.PI,
              life: 0,
              maxLife: 0.95,
            });
          }

          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${(fade * 0.94).toFixed(2)})`;
          ctx.lineWidth = 2.2 * (0.4 + fade * 0.6);
          ctx.shadowColor = 'rgba(255, 118, 56, 0.85)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(wb.ox, wb.oy);
          ctx.quadraticCurveTo(ctrlX, ctrlY, curX, curY);
          ctx.stroke();
          ctx.restore();
        }

        // 3. Anchored geometric spiderweb splats
        for (let i = webSplats.length - 1; i >= 0; i--) {
          const sp = webSplats[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            webSplats.splice(i, 1);
            continue;
          }
          drawHexWebSplat(sp);
        }

        // 4. Viral Spider-Verse chromatic velocity ghosts
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = trailGhosts.length - 1; i >= 0; i--) {
          const g = trailGhosts[i];
          g.life += dt;
          if (g.life >= g.maxLife) {
            trailGhosts.splice(i, 1);
            continue;
          }
          const ga = (1 - g.life / g.maxLife) * 0.28;
          ctx.strokeStyle = g.isRed
            ? `rgba(255, 48, 24, ${ga.toFixed(2)})`
            : `rgba(48, 178, 255, ${ga.toFixed(2)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(g.x, g.y, g.r * 0.72, g.r * 1.32, (bankDeg * Math.PI) / 180, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 5. Kinetic directional speed lines
        for (let i = speedLines.length - 1; i >= 0; i--) {
          const sl = speedLines[i];
          sl.life += dt;
          if (sl.life >= sl.maxLife) {
            speedLines.splice(i, 1);
            continue;
          }
          sl.x += sl.vx * dt;
          sl.y += sl.vy * dt;
          const la = (1 - sl.life / sl.maxLife) * 0.65;
          const spd = Math.max(1, Math.hypot(sl.vx, sl.vy));
          ctx.strokeStyle = sl.isRed
            ? `rgba(255, 92, 42, ${la.toFixed(2)})`
            : `rgba(110, 210, 255, ${la.toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sl.x, sl.y);
          ctx.lineTo(sl.x - (sl.vx / spd) * sl.len, sl.y - (sl.vy / spd) * sl.len);
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    // Re-sync cleanly once Hero Reel Wheel dismisses or video modal opens/closes
    const heroOverlay = document.getElementById('hero-wheel-overlay');
    if (heroOverlay && typeof MutationObserver === 'function') {
      new MutationObserver(() => syncVisibility()).observe(heroOverlay, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }
    const vidModal = document.getElementById('vid-modal');
    if (vidModal && typeof MutationObserver === 'function') {
      new MutationObserver(() => syncVisibility()).observe(vidModal, {
        attributes: true,
        attributeFilter: ['hidden'],
      });
    }

    syncVisibility();

    window.__deepakSpiderMan = {
      getState: () => ({
        isVisible,
        dir: activeDir,
        x: Math.round(x),
        y: Math.round(y),
        vx: Math.round(vx),
        vy: Math.round(vy),
        bankDeg: Math.round(bankDeg * 10) / 10,
        yaw3D: Math.round(yaw3D * 10) / 10,
        pitch3D: Math.round(pitch3D * 10) / 10,
        activeWebs: shootingWebs.length,
        splats: webSplats.length,
      }),
      impulse: (dx, dy) => applyDirectionalImpulse(dx, dy),
    };
  }

  initSpiderManScroll();
})();
