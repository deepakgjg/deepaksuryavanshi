(() => {
  'use strict';

  /* ========================================================================
     1. WHEEL CONSTANTS, EASING & POSE ENGINE
     ======================================================================== */

  const CARD_COUNT = 34;
  const VISIBLE_HALF_ARC_DEG = 100;
  const PLAY_HALF_ARC_DEG = 40;

  const DEAL_DURATION_MS = 2600;
  const LIFT_DURATION_MS = 1900;
  const HEADLINE_REVEAL_MS = 1000;
  const POST_LIFT_SHOWCASE_MS = 5200;
  const DRIFT_DEG_PER_SEC = 7;

  const BASE_PIVOT_Y = 500;
  const LIFTED_PIVOT_Y = 814;
  const BASE_RADIUS = 580;
  const LIFTED_RADIUS = 1010;
  const DEAL_START_LOW_PX = 140;
  const DEAL_SWEEP_RIGHT_DEG = 70;
  const LIFT_OPEN_TURN_LEFT_DEG = -28;
  const LIFT_CARD_SCALE = 1.35;
  const LIFT_SCENE_SCALE = 1.14;
  const LIFT_SCENE_ROTATE_X_DEG = 12;

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const r2 = (n) => Math.round(n * 100) / 100;
  const r3 = (n) => Math.round(n * 1000) / 1000;

  function wrap180(deg) {
    return (((deg + 180) % 360) + 360) % 360 - 180;
  }

  function easeOutCubic(t) {
    const u = clamp(t, 0, 1);
    return 1 - Math.pow(1 - u, 3);
  }

  // Exact CSS cubic-bezier(x1, y1, x2, y2) solver (matches cubic-bezier(.5, 0, .15, 1))
  function solveCubicBezier(x, x1, y1, x2, y2) {
    const tClamp = clamp(x, 0, 1);
    if (tClamp <= 0 || tClamp >= 1) return tClamp;

    const sampleX = (u) => (((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u + 3 * x1) * u;
    const sampleY = (u) => (((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u + 3 * y1) * u;
    const sampleDX = (u) => (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;

    let lo = 0;
    let hi = 1;
    let u = tClamp;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(u) - tClamp;
      if (Math.abs(err) < 1e-6) return sampleY(u);
      const dx = sampleDX(u);
      if (Math.abs(dx) < 1e-6) break;
      if (err > 0) hi = u;
      else lo = u;
      u -= err / dx;
      if (u < lo || u > hi) u = (lo + hi) * 0.5;
    }
    for (let i = 0; i < 12; i++) {
      const curX = sampleX(u);
      if (Math.abs(curX - tClamp) < 1e-6) break;
      if (curX < tClamp) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
    return sampleY(u);
  }

  /**
   * 1) POSE CODE FOR ONE CARD
   * Applies ONE transform string in exact order:
   * translate3d(0, pivotY, depth) -> rotateZ(angle) -> translate3d(0, -radius, 0) -> rotateY(flip) -> scale(s)
   * Symmetric negative Z depth keeps top card layered cleanly over neighbors.
   */
  function computeCardPose(cardMeta, deal, easedLift, wheelTurnDeg, forceVisibleAll = false) {
    const slice = clamp((deal - cardMeta.order * 0.6) / 0.4, 0, 1);
    const p = easeOutCubic(slice);

    const dealSweep = (1 - p) * DEAL_SWEEP_RIGHT_DEG;
    const liftTurn = LIFT_OPEN_TURN_LEFT_DEG * easedLift;
    const angle = cardMeta.homeAngle + dealSweep + liftTurn + wheelTurnDeg;

    const distFromTop = wrap180(angle);
    const absDist = Math.abs(distFromTop);

    if (!forceVisibleAll && (absDist > VISIBLE_HALF_ARC_DEG || deal <= 0.001)) {
      return { visible: false, absDist };
    }

    const basePivotY = lerp(BASE_PIVOT_Y, LIFTED_PIVOT_Y, easedLift);
    const pivotY = basePivotY + (1 - p) * DEAL_START_LOW_PX;

    const baseRadius = lerp(BASE_RADIUS, LIFTED_RADIUS, easedLift);
    const radius = lerp(0, baseRadius, p);

    const flip = lerp(180, 0, p);
    const cardScale = lerp(0.7, 1.0, p) * lerp(1.0, LIFT_CARD_SCALE, easedLift);
    const depth = -(absDist * 0.48);

    const transform =
      `translate3d(0px, ${r2(pivotY)}px, ${r2(depth)}px) ` +
      `rotateZ(${r3(angle)}deg) ` +
      `translate3d(0px, ${r2(-radius)}px, 0px) ` +
      `rotateY(${r2(flip)}deg) ` +
      `scale(${r3(cardScale)})`;

    return {
      visible: absDist <= VISIBLE_HALF_ARC_DEG,
      absDist,
      transform,
    };
  }

  /* ========================================================================
     2. HERO VIDEO WHEEL CONTROLLER (Deal -> Lift -> World/Video -> Auto-Exit)
     ======================================================================== */

  function initHeroVideoWheel() {
    const overlay = document.getElementById('hero-wheel-overlay');
    const frame = document.getElementById('wheel-frame');
    const scene = document.getElementById('wheel-scene');
    const deck = document.getElementById('wheel-deck');
    const sky = document.getElementById('wheel-sky');
    const clouds = document.getElementById('wheel-clouds');
    const headline = document.getElementById('wheel-headline');
    const loaderPill = document.getElementById('wheel-loader-pill');
    const progressText = document.getElementById('wheel-progress-text');
    const skipBtn = document.getElementById('wheel-skip-btn');
    const replayBtn = document.getElementById('hero-wheel-replay');

    if (!overlay || !frame || !scene || !deck) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const DEFAULT_VIDEOS = Array.from({ length: 9 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return {
        title: `Edit Reel ${n}`,
        cat: 'Vertical Reel',
        desc: 'Short-form video edit & motion storytelling by Deepak Suryavanshi.',
        videoSrc: `./videos/video_${n}.mp4`,
        coverSrc: `./videos/covers/cover_${n}.jpg`,
        aspect: '9 / 16',
      };
    });

    const getSourceVideos = () => {
      const list = window.__deepakPortfolio?.getVideos?.();
      if (Array.isArray(list) && list.length > 0) {
        return list.map((item, idx) => {
          const fallbackCover = `./videos/covers/cover_${String((idx % 9) + 1).padStart(2, '0')}.jpg`;
          return {
            ...item,
            coverSrc: item.coverSrc || fallbackCover,
          };
        });
      }
      return DEFAULT_VIDEOS;
    };

    let sourceVideos = getSourceVideos();
    let cards = [];
    let rafId = 0;

    // Reactive motion & gesture state
    let phase = 'loading'; // 'loading' | 'deal' | 'lift' | 'turning' | 'exited'
    let assetsReady = false;
    let deal = 0;
    let lift = 0;
    let easedLift = 0;
    let dealStartMs = 0;
    let liftStartMs = 0;
    let lastTickMs = 0;

    let driftDeg = 0;
    let targetOffsetDeg = 0;
    let visibleOffsetDeg = 0;
    let dragVelocityDegPerSec = 0;

    let headlineShown = false;
    let autoExitTimerMs = 0;
    let frameScale = 1;
    let cachedSceneTransform = '';
    let cachedSkyOpacity = '';
    let cachedCloudsOpacity = '';
    let cachedCloudsTransform = '';

    let isDragging = false;
    let activePointerId = null;
    let dragStartX = 0;
    let dragLastX = 0;
    let dragLastMoveMs = 0;
    let dragDistPx = 0;
    let suppressClickUntil = 0;

    const measureFrameScale = () => {
      const fw = frame.clientWidth || window.innerWidth || 1280;
      const fh = frame.clientHeight || window.innerHeight || 800;
      if (fw < 760) {
        frameScale = clamp(Math.min(fw / 640, fh / 960), 0.44, 0.85);
      } else {
        frameScale = clamp(Math.min(fw / 1220, fh / 980), 0.56, 1.24);
      }
    };

    const setPhase = (nextPhase) => {
      phase = nextPhase;
      overlay.dataset.wheelPhase = nextPhase;
    };

    const pauseAllWheelVideos = () => {
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (!c.videoEl.paused) {
          c.videoEl.pause();
        }
        if (c.cache.playing) {
          c.cache.playing = false;
          c.el.classList.remove('is-video-playing');
        }
        if (c.cache.pe !== 'none') {
          c.cache.pe = 'none';
          c.el.style.pointerEvents = 'none';
        }
        if (c.cache.vis !== 'hidden') {
          c.cache.vis = 'hidden';
          c.el.style.visibility = 'hidden';
        }
      }
    };

    const revealHeaderAndHeadline = () => {
      document.body.classList.remove('wheel-intro-locking');
      if (!headlineShown && headline) {
        headlineShown = true;
        headline.classList.add('is-shown');
        headline.removeAttribute('aria-hidden');
      }
    };

    const dismissWheel = (reason = 'auto') => {
      if (phase === 'exited') return;
      setPhase('exited');
      overlay.dataset.exitReason = reason;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isDragging = false;
      activePointerId = null;
      frame.classList.remove('is-dragging');
      pauseAllWheelVideos();
      document.body.classList.remove('wheel-intro-locking');
      overlay.classList.remove('is-active');
      overlay.classList.add('is-exiting');
      overlay.setAttribute('aria-hidden', 'true');
    };

    /**
     * Builds the 34 vertical video cards (ONLY videos from workspace) + Ink Serif Back Face
     */
    const buildDeck = () => {
      deck.innerHTML = '';
      sourceVideos = getSourceVideos();
      const totalVids = sourceVideos.length;
      const stride = totalVids === 9 ? 4 : Math.max(1, totalVids - 2);

      cards = Array.from({ length: CARD_COUNT }, (_, i) => {
        const item = sourceVideos[(i * stride) % totalVids];
        const homeAngle = (i * 360) / CARD_COUNT;
        const absHome = Math.abs(wrap180(homeAngle));
        const order = absHome / 180;

        const el = document.createElement('a');
        el.className = 'wheel-card';
        el.href = '#portfolio-section';
        el.setAttribute('aria-label', `Play ${item.title} (${item.cat || 'Vertical Reel'})`);
        el.style.visibility = 'hidden';

        el.innerHTML = `
          <div class="wheel-card-face wheel-card-face--front">
            <img class="wheel-cover" src="${item.coverSrc}" alt="" decoding="async" />
            <video class="wheel-video" muted loop playsinline preload="none"></video>
            <div class="wheel-card-scrim" aria-hidden="true"></div>
            <div class="wheel-card-label" aria-hidden="true">
              <strong>${item.title}</strong>
              <span>${item.cat || 'Reel'}</span>
            </div>
          </div>
          <div class="wheel-card-face wheel-card-face--back" aria-hidden="true">
            <div class="wheel-monogram-frame">
              <span class="wheel-monogram">DS</span>
            </div>
          </div>
          <span class="sr-only">Open ${item.title} video showcase</span>
        `;

        const imgEl = el.querySelector('.wheel-cover');
        const videoEl = el.querySelector('.wheel-video');
        videoEl.muted = true;
        videoEl.defaultMuted = true;
        videoEl.dataset.src = item.videoSrc;

        const cache = {
          vis: 'hidden',
          tf: '',
          pe: 'none',
          playing: false,
          videoBoundSrc: false,
          shouldPlay: false,
        };

        // 4A) ZERO-BLACK-FRAME VIDEO REVEAL: opacity 0 -> 1 only on playing event
        videoEl.addEventListener('playing', () => {
          if (cache.shouldPlay && phase !== 'exited') {
            cache.playing = true;
            el.classList.add('is-video-playing');
          }
        });

        // 4B) CLICK HANDLER: Drag must NEVER trigger a card's link click
        el.addEventListener('click', (e) => {
          e.preventDefault();
          if (performance.now() < suppressClickUntil || dragDistPx > 6) {
            return;
          }
          if (window.__deepakPortfolio?.openModal) {
            dismissWheel('card-click');
            window.__deepakPortfolio.openModal(item);
          }
        });

        deck.appendChild(el);
        return { index: i, item, homeAngle, order, el, imgEl, videoEl, cache };
      });
    };

    /**
     * 2) THE DEAL ASSETS LOADER: Decode every cover with img.decode() BEFORE Deal starts
     */
    const preloadAndDecodeCovers = async () => {
      assetsReady = false;
      const seenSrc = new Map();
      cards.forEach((c) => {
        if (!seenSrc.has(c.item.coverSrc)) {
          seenSrc.set(c.item.coverSrc, c.imgEl);
        }
      });

      const uniqueEntries = Array.from(seenSrc.entries());
      let decodedCount = 0;

      const updateLoader = () => {
        const coverPct = uniqueEntries.length > 0 ? Math.round((decodedCount / uniqueEntries.length) * 100) : 100;
        const dealPct = Math.round(deal * 100);
        const pct = phase === 'loading' ? Math.min(95, coverPct) : Math.max(coverPct, dealPct);
        if (progressText) {
          progressText.textContent = assetsReady && deal >= 1
            ? '34 Video Reels Ready'
            : `Loading Reel Covers ${pct}%`;
        }
      };

      updateLoader();

      await Promise.all(
        cards.map(async (c) => {
          const img = c.imgEl;
          try {
            if (typeof img.decode === 'function') {
              await img.decode();
            } else if (!img.complete) {
              await new Promise((resolve) => {
                img.addEventListener('load', resolve, { once: true });
                img.addEventListener('error', resolve, { once: true });
              });
            }
          } catch {
            // Still count settled covers cleanly without stalling entrance
          }
          if (seenSrc.get(c.item.coverSrc) === img) {
            decodedCount += 1;
            updateLoader();
          }
        })
      );

      decodedCount = uniqueEntries.length;
      assetsReady = true;
      updateLoader();
    };

    /**
     * 4C) VIDEO PLAYBACK GATING: After lift > 0.6, cards within ±40° play; others pause
     */
    const syncCardVideo = (card, visible, absDist) => {
      const shouldPlay =
        phase !== 'exited' &&
        !reducedMotionQuery.matches &&
        lift > 0.6 &&
        visible &&
        absDist <= PLAY_HALF_ARC_DEG;

      if (shouldPlay === card.cache.shouldPlay) return;
      card.cache.shouldPlay = shouldPlay;

      if (shouldPlay) {
        if (!card.cache.videoBoundSrc) {
          card.cache.videoBoundSrc = true;
          card.videoEl.src = card.videoEl.dataset.src || '';
        }
        card.videoEl.play().catch(() => {});
      } else {
        card.videoEl.pause();
        if (card.cache.playing) {
          card.cache.playing = false;
          card.el.classList.remove('is-video-playing');
        }
      }
    };

    const writeWorldAndScene = () => {
      const sceneScale = frameScale * lerp(1.0, LIFT_SCENE_SCALE, easedLift);
      const sceneRotX = LIFT_SCENE_ROTATE_X_DEG * easedLift;
      const sceneTf = `scale(${r3(sceneScale)}) rotateX(${r2(sceneRotX)}deg)`;
      if (sceneTf !== cachedSceneTransform) {
        cachedSceneTransform = sceneTf;
        scene.style.transform = sceneTf;
      }

      const skyOp = String(r3(clamp(easedLift * 1.15, 0, 1)));
      if (sky && skyOp !== cachedSkyOpacity) {
        cachedSkyOpacity = skyOp;
        sky.style.opacity = skyOp;
      }

      const cloudsOp = String(r3(clamp(easedLift * 2.1, 0, 1)));
      const cloudsTf = `translate3d(0px, ${r2((1 - easedLift) * 150)}px, 0px)`;
      if (clouds) {
        if (cloudsOp !== cachedCloudsOpacity) {
          cachedCloudsOpacity = cloudsOp;
          clouds.style.opacity = cloudsOp;
        }
        if (cloudsTf !== cachedCloudsTransform) {
          cachedCloudsTransform = cloudsTf;
          clouds.style.transform = cloudsTf;
        }
      }
    };

    const writeCardsFrame = () => {
      const wheelTurnDeg = -driftDeg + visibleOffsetDeg;
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const pose = computeCardPose(c, deal, easedLift, wheelTurnDeg);
        const vis = pose.visible ? 'visible' : 'hidden';
        const pe = pose.visible ? 'auto' : 'none';

        if (c.cache.vis !== vis) {
          c.cache.vis = vis;
          c.el.style.visibility = vis;
        }
        if (c.cache.pe !== pe) {
          c.cache.pe = pe;
          c.el.style.pointerEvents = pe;
        }
        if (pose.visible && c.cache.tf !== pose.transform) {
          c.cache.tf = pose.transform;
          c.el.style.transform = pose.transform;
        }

        syncCardVideo(c, pose.visible, pose.absDist);
      }
    };

    /**
     * SINGLE requestAnimationFrame LOOP FOR ALL 34 CARDS + DEAL + LIFT + GESTURES
     */
    const tick = (now) => {
      if (phase === 'exited') return;
      const dt = Math.min((now - lastTickMs) / 1000, 0.05);
      lastTickMs = now;

      // THE DEAL: linear 2.6s once covers are decoded
      if (phase === 'deal') {
        deal = clamp((now - dealStartMs) / DEAL_DURATION_MS, 0, 1);
        if (progressText) {
          progressText.textContent = `Dealing Reel Deck ${Math.round(deal * 100)}%`;
        }
        if (deal >= 1 && assetsReady) {
          setPhase('lift');
          liftStartMs = now;
          loaderPill?.classList.add('is-done');
          if (progressText) progressText.textContent = '34 Video Reels Active';
        }
      }

      // THE LIFT: 1.9s cubic-bezier(.5, 0, .15, 1) ONLY after deal finished & assets ready
      if (phase === 'lift') {
        const liftElapsed = now - liftStartMs;
        lift = clamp(liftElapsed / LIFT_DURATION_MS, 0, 1);
        easedLift = solveCubicBezier(lift, 0.5, 0, 0.15, 1);

        if (liftElapsed >= HEADLINE_REVEAL_MS) {
          revealHeaderAndHeadline();
        }
        if (lift >= 1) {
          setPhase('turning');
          autoExitTimerMs = 0;
        }
      }

      // Continuous left-turning drift (7 deg/s scaled smoothly by easedLift, same direction!)
      if ((phase === 'lift' || phase === 'turning') && !reducedMotionQuery.matches) {
        driftDeg += DRIFT_DEG_PER_SEC * dt * easedLift;
      }

      // Gesture velocity decay & exponential target-angle follow
      if (!isDragging) {
        if (Math.abs(dragVelocityDegPerSec) > 0.02) {
          targetOffsetDeg += dragVelocityDegPerSec * dt;
          dragVelocityDegPerSec *= Math.exp(-dt * 3.2);
        } else {
          dragVelocityDegPerSec = 0;
        }
      }
      visibleOffsetDeg += (targetOffsetDeg - visibleOffsetDeg) * (1 - Math.exp(-dt * 9));

      writeWorldAndScene();
      writeCardsFrame();

      // Auto-dismiss ("hesro section me aana chiye phir hat jana chiye") once showcased calmly
      if (phase === 'turning' && !reducedMotionQuery.matches) {
        const modalOpen = Boolean(document.getElementById('vid-modal') && !document.getElementById('vid-modal').hidden);
        if (isDragging || Math.abs(dragVelocityDegPerSec) > 2 || modalOpen) {
          autoExitTimerMs = 0;
        } else {
          autoExitTimerMs += dt * 1000;
          if (autoExitTimerMs >= POST_LIFT_SHOWCASE_MS) {
            dismissWheel('auto-complete');
            return;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startWheelSequence = async () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }

      measureFrameScale();
      buildDeck();

      driftDeg = 0;
      targetOffsetDeg = 0;
      visibleOffsetDeg = 0;
      dragVelocityDegPerSec = 0;
      autoExitTimerMs = 0;
      headlineShown = false;
      cachedSceneTransform = '';
      cachedSkyOpacity = '';
      cachedCloudsOpacity = '';
      cachedCloudsTransform = '';

      headline?.classList.remove('is-shown');
      headline?.setAttribute('aria-hidden', 'true');
      loaderPill?.classList.remove('is-done');
      overlay.classList.remove('is-exiting');
      overlay.classList.add('is-active');
      overlay.removeAttribute('aria-hidden');

      if (reducedMotionQuery.matches) {
        // With prefers-reduced-motion: jump both motion values to 1; nothing moves on its own
        deal = 1;
        lift = 1;
        easedLift = 1;
        assetsReady = true;
        setPhase('turning');
        document.body.classList.remove('wheel-intro-locking');
        revealHeaderAndHeadline();
        if (progressText) progressText.textContent = '34 Video Reels';
        writeWorldAndScene();
        writeCardsFrame();
        return;
      }

      document.body.classList.add('wheel-intro-locking');
      deal = 0;
      lift = 0;
      easedLift = 0;
      setPhase('loading');
      writeWorldAndScene();

      // Pre-decode all cover images BEFORE the deal begins so no card pops in mid-flight
      await preloadAndDecodeCovers();
      if (phase === 'exited') return;

      const now = performance.now();
      dealStartMs = now;
      lastTickMs = now;
      setPhase('deal');
      rafId = window.requestAnimationFrame(tick);
    };

    /* ======================================================================
       3. GESTURES (Drag, Swipe, Wheel -> target angle + inertia decay)
       ====================================================================== */

    const getPxPerDeg = () => Math.max(2.6, 4.4 * frameScale);

    frame.addEventListener('pointerdown', (e) => {
      if (phase === 'exited' || e.button > 0) return;
      if (e.target.closest('.wheel-hud-bar')) return;
      isDragging = true;
      activePointerId = e.pointerId;
      dragStartX = e.clientX;
      dragLastX = e.clientX;
      dragLastMoveMs = performance.now();
      dragDistPx = 0;
      dragVelocityDegPerSec = 0;
      autoExitTimerMs = 0;
      frame.classList.add('is-dragging');
      frame.setPointerCapture?.(e.pointerId);
    });

    frame.addEventListener('pointermove', (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      const now = performance.now();
      const dx = e.clientX - dragLastX;
      const dtSec = Math.max(0.004, (now - dragLastMoveMs) / 1000);
      dragDistPx = Math.max(dragDistPx, Math.abs(e.clientX - dragStartX));

      const deltaDeg = dx / getPxPerDeg();
      targetOffsetDeg += deltaDeg;
      dragVelocityDegPerSec = clamp(deltaDeg / dtSec, -420, 420);

      dragLastX = e.clientX;
      dragLastMoveMs = now;
      autoExitTimerMs = 0;
    });

    const handlePointerRelease = (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      const pauseDurationMs = performance.now() - dragLastMoveMs;
      // Ignore release velocity if pointer paused > 80ms before release
      if (pauseDurationMs > 80) {
        dragVelocityDegPerSec = 0;
      }
      if (dragDistPx > 6) {
        suppressClickUntil = performance.now() + 260;
      }
      isDragging = false;
      activePointerId = null;
      frame.classList.remove('is-dragging');
    };

    frame.addEventListener('pointerup', handlePointerRelease);
    frame.addEventListener('pointercancel', handlePointerRelease);

    let scrollExitAccum = 0;
    overlay.addEventListener(
      'wheel',
      (e) => {
        if (phase === 'exited' || reducedMotionQuery.matches) return;
        const primaryDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(primaryDelta) < 1) return;

        e.preventDefault();
        targetOffsetDeg -= primaryDelta * 0.14;
        autoExitTimerMs = 0;

        if (phase === 'turning' && e.deltaY > 0) {
          scrollExitAccum += e.deltaY;
          if (scrollExitAccum > 360) {
            scrollExitAccum = 0;
            dismissWheel('scroll-down');
          }
        }
      },
      { passive: false }
    );

    /* ======================================================================
       4. ACCESSIBILITY, ESCAPES & REPLAY BUTTON
       ====================================================================== */

    skipBtn?.addEventListener('click', () => dismissWheel('skip-button'));

    window.addEventListener('keydown', (e) => {
      if (phase === 'exited') return;
      if (e.key === 'Escape' || e.key === 'Tab') {
        dismissWheel(e.key === 'Escape' ? 'escape' : 'tab');
      }
    });

    document.querySelectorAll('#site-nav a, #mobile-drawer a').forEach((link) => {
      link.addEventListener('click', () => {
        if (phase !== 'exited') dismissWheel('nav-link');
      });
    });

    replayBtn?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      startWheelSequence();
    });

    window.addEventListener(
      'resize',
      () => {
        measureFrameScale();
        if (phase !== 'exited') {
          writeWorldAndScene();
        }
      },
      { passive: true }
    );

    window.addEventListener(
      'scroll',
      () => {
        if (phase !== 'exited' && window.scrollY > (window.innerHeight || 800) * 0.55) {
          dismissWheel('scroll-away');
        }
      },
      { passive: true }
    );

    window.addEventListener('deepak:videos-ready', () => {
      const currentKey = sourceVideos.map((v) => v.videoSrc).join('|');
      const latestKey = getSourceVideos().map((v) => v.videoSrc).join('|');
      if (phase !== 'exited' && currentKey !== latestKey) {
        startWheelSequence();
      }
    });

    // Expose clean API for debugging & automated browser verification
    window.__deepakHeroWheel = {
      getState: () => ({
        phase,
        deal: r3(deal),
        lift: r3(lift),
        easedLift: r3(easedLift),
        driftDeg: r2(driftDeg),
        targetOffsetDeg: r2(targetOffsetDeg),
        visibleOffsetDeg: r2(visibleOffsetDeg),
        cardCount: cards.length,
        assetsReady,
      }),
      dismiss: (reason) => dismissWheel(reason || 'api'),
      replay: () => startWheelSequence(),
      computeCardPose,
    };

    startWheelSequence();
  }

  initHeroVideoWheel();
})();
