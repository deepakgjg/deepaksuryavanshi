(() => {
  'use strict';

  const FRAME_COUNT = 360;
  const FPS = 24;
  const FRAME_DIR = './portfolio_video_frames_webp_90';

  const POSTERS = [
    './posters/poster_01_zepto.jpg',
    './posters/poster_02_mountain_dew.jpg',
    './posters/poster_03_beyond_boundaries.jpg',
    './posters/poster_04_lipton.jpg',
    './posters/poster_05_surf_excel.jpg',
    './posters/poster_06_dettol.jpg',
    './posters/poster_07_lucira_necklace.jpg',
    './posters/poster_08_softcrayons_uiux.jpg',
    './posters/poster_09_ruby_earrings.jpg',
    './posters/poster_10_data_analyst.jpg',
    './posters/poster_11_amptech_autocad.jpg',
    './posters/poster_12_graphic_design.jpg',
    './posters/poster_13_ml_ai.jpg',
  ];

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function getFramePath(idx) {
    const num = String(clamp(Math.round(idx), 0, FRAME_COUNT - 1) + 1).padStart(4, '0');
    return `${FRAME_DIR}/frame_${num}.webp`;
  }

  /* ========================================================================
     1. Progressive 360-Frame Preloader Pool
     ======================================================================== */

  const frames = Array.from({ length: FRAME_COUNT }, () => ({
    img: null,
    status: 'idle',
  }));
  const queue = [];
  let qPos = 0;
  let activeLoads = 0;

  {
    const seen = new Set([0]);
    for (let i = 12; i < FRAME_COUNT; i += 12) { seen.add(i); queue.push(i); }
    for (let i = 4; i < FRAME_COUNT; i += 4) {
      if (!seen.has(i)) { seen.add(i); queue.push(i); }
    }
    for (let i = 1; i < FRAME_COUNT; i += 1) {
      if (!seen.has(i)) { seen.add(i); queue.push(i); }
    }
  }

  function loadFrame(idx) {
    const entry = frames[idx];
    if (!entry || entry.status !== 'idle') return;
    entry.status = 'loading';
    activeLoads += 1;

    const img = new Image();
    img.decoding = 'async';
    const done = (ok) => {
      activeLoads = Math.max(0, activeLoads - 1);
      if (ok && img.naturalWidth > 0) {
        entry.img = img;
        entry.status = 'ready';
      } else {
        entry.status = 'error';
      }
      pumpFrames();
    };
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = getFramePath(idx);
  }

  function pumpFrames() {
    while (activeLoads < 6 && qPos < queue.length) {
      loadFrame(queue[qPos++]);
    }
  }

  function getNearestFrameImg(targetIdx) {
    const idx = clamp(Math.round(targetIdx), 0, FRAME_COUNT - 1);
    if (frames[idx]?.status === 'ready') return frames[idx].img;
    for (let off = 1; off < 36; off += 1) {
      if (idx + off < FRAME_COUNT && frames[idx + off]?.status === 'ready') return frames[idx + off].img;
      if (idx - off >= 0 && frames[idx - off]?.status === 'ready') return frames[idx - off].img;
    }
    return null;
  }

  loadFrame(0);
  pumpFrames();

  function drawCover(ctx, img, cw, ch) {
    const iw = img.naturalWidth || 1280;
    const ih = img.naturalHeight || 720;
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.22;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const mins = String(Math.floor(total / 60)).padStart(2, '0');
    const secs = String(total % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  /* ========================================================================
     2. Volumetric Diagonal Red/Orange Light-Beam Canvas + Hero Animated Video
     ======================================================================== */

  function setupHeroAndShowcase() {
    const beamCanvas = document.getElementById('beam-canvas');
    const heroVideoCanvas = document.getElementById('hero-video-canvas');

    const bCtx = beamCanvas?.getContext('2d');
    const hCtx = heroVideoCanvas?.getContext('2d');

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resizeCanvas = (canvas, ctx) => {
      if (!canvas || !ctx) return { w: 0, h: 0 };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    let bDim = resizeCanvas(beamCanvas, bCtx);
    let hDim = resizeCanvas(heroVideoCanvas, hCtx);

    window.addEventListener(
      'resize',
      () => {
        bDim = resizeCanvas(beamCanvas, bCtx);
        hDim = resizeCanvas(heroVideoCanvas, hCtx);
      },
      { passive: true }
    );

    // Showcase MP4 video player (#showcase-frame -> udta_teer.mp4)
    const showcaseFrameEl = document.getElementById('showcase-frame');
    const showcaseVideo = document.getElementById('showcase-video');
    const playBtn = document.getElementById('showcase-play-btn');
    const muteBtn = document.getElementById('showcase-mute-btn');
    const scrubEl = document.getElementById('showcase-scrub');
    const scrubFill = document.getElementById('showcase-scrub-fill');
    const tcEl = document.getElementById('showcase-tc');

    if (showcaseVideo) {
      const syncShowcaseUi = () => {
        const dur = Number.isFinite(showcaseVideo.duration) ? showcaseVideo.duration : 0;
        const pct = dur > 0 ? clamp((showcaseVideo.currentTime / dur) * 100, 0, 100) : 0;
        if (scrubFill) scrubFill.style.width = `${pct.toFixed(1)}%`;
        if (scrubEl) scrubEl.setAttribute('aria-valuenow', String(Math.round(pct)));
        if (tcEl) {
          tcEl.textContent = `${formatTime(showcaseVideo.currentTime)} / ${formatTime(dur || 6)}`;
        }
        if (playBtn) {
          playBtn.textContent = showcaseVideo.paused ? '▶' : '❚❚';
          playBtn.setAttribute('aria-label', showcaseVideo.paused ? 'Play showcase video' : 'Pause showcase video');
        }
        if (muteBtn) {
          muteBtn.textContent = showcaseVideo.muted ? '🔇' : '🔊';
          muteBtn.setAttribute('aria-label', showcaseVideo.muted ? 'Unmute showcase video' : 'Mute showcase video');
        }
      };

      const toggleShowcasePlay = () => {
        if (showcaseVideo.paused) {
          showcaseVideo.play().catch(() => {});
        } else {
          showcaseVideo.pause();
        }
      };

      playBtn?.addEventListener('click', toggleShowcasePlay);
      showcaseVideo.addEventListener('click', toggleShowcasePlay);

      muteBtn?.addEventListener('click', () => {
        showcaseVideo.muted = !showcaseVideo.muted;
        if (!showcaseVideo.muted && showcaseVideo.paused) {
          showcaseVideo.play().catch(() => {});
        }
        syncShowcaseUi();
      });

      showcaseVideo.addEventListener('loadedmetadata', () => {
        if (showcaseFrameEl && showcaseVideo.videoWidth && showcaseVideo.videoHeight) {
          showcaseFrameEl.style.aspectRatio = `${showcaseVideo.videoWidth} / ${showcaseVideo.videoHeight}`;
        }
        syncShowcaseUi();
      });

      ['timeupdate', 'play', 'pause', 'volumechange'].forEach((ev) => {
        showcaseVideo.addEventListener(ev, syncShowcaseUi);
      });

      if (scrubEl) {
        let dragging = false;
        const seekFromEvent = (e) => {
          const r = scrubEl.getBoundingClientRect();
          const dur = Number.isFinite(showcaseVideo.duration) ? showcaseVideo.duration : 0;
          if (r.width <= 0 || dur <= 0) return;
          const pct = clamp((e.clientX - r.left) / r.width, 0, 1);
          showcaseVideo.currentTime = pct * dur;
          syncShowcaseUi();
        };
        scrubEl.addEventListener('pointerdown', (e) => {
          dragging = true;
          scrubEl.setPointerCapture?.(e.pointerId);
          seekFromEvent(e);
        });
        scrubEl.addEventListener('pointermove', (e) => {
          if (dragging) seekFromEvent(e);
        });
        const stopDrag = () => { dragging = false; };
        scrubEl.addEventListener('pointerup', stopDrag);
        scrubEl.addEventListener('pointercancel', stopDrag);
      }

      if (reducedMotion) {
        showcaseVideo.pause();
      } else {
        showcaseVideo.play().catch(() => {});
      }
      syncShowcaseUi();
    }

    let smoothScroll = window.scrollY;
    let targetScroll = window.scrollY;
    let pointerX = 0;
    let pointerY = 0;
    let targetPx = 0;
    let targetPy = 0;
    let prevTs = 0;
    let ambientTime = 0;

    window.addEventListener('scroll', () => { targetScroll = window.scrollY; }, { passive: true });
    window.addEventListener(
      'pointermove',
      (e) => {
        targetPx = e.clientX / (window.innerWidth || 1) - 0.5;
        targetPy = e.clientY / (window.innerHeight || 1) - 0.5;
      },
      { passive: true }
    );

      const particles = Array.from({ length: 24 }, (_, idx) => ({
        x: ((idx * 173) % 100) / 100,
        y: ((idx * 293) % 100) / 100,
        r: 1.1 + (idx % 4) * 0.65,
        speed: 0.015 + (idx % 5) * 0.008,
        phase: idx * 0.9,
        alpha: 0.22 + (idx % 4) * 0.12,
      }));

      const scrollProg = document.getElementById('scroll-progress');

      const drawVolumetricBeams = (t, scrollRatio, px, py) => {
      if (!bCtx || bDim.w <= 0) return;
      const { w, h } = bDim;

      bCtx.fillStyle = '#0f0402';
      bCtx.fillRect(0, 0, w, h);

      // Top-right warm atmospheric glow
      const originX = w * (0.86 + Math.sin(t * 0.4) * 0.04 + px * 0.05);
      const originY = h * (-0.08 + Math.cos(t * 0.3) * 0.03 + py * 0.04);

      const baseGlow = bCtx.createRadialGradient(originX, originY, 10, originX, originY, Math.max(w, h) * 0.95);
      baseGlow.addColorStop(0, 'rgba(255, 107, 48, 0.55)');
      baseGlow.addColorStop(0.28, 'rgba(251, 69, 4, 0.42)');
      baseGlow.addColorStop(0.55, 'rgba(222, 4, 0, 0.2)');
      baseGlow.addColorStop(1, 'rgba(15, 4, 2, 0)');
      bCtx.fillStyle = baseGlow;
      bCtx.fillRect(0, 0, w, h);

      // Sweeping Diagonal Volumetric Light Rays (matching Vidaro Hero)
      bCtx.save();
      bCtx.globalCompositeOperation = 'screen';
      const rays = [
        { offset: -0.15, width: 0.26, alpha: 0.36, speed: 0.55, color: '251, 69, 4' },
        { offset: 0.08, width: 0.16, alpha: 0.45, speed: 0.72, color: '222, 4, 0' },
        { offset: 0.25, width: 0.34, alpha: 0.28, speed: 0.38, color: '255, 94, 49' },
        { offset: 0.48, width: 0.2, alpha: 0.22, speed: 0.62, color: '216, 66, 18' },
      ];

      rays.forEach((ray, i) => {
        const sway = Math.sin(t * ray.speed + i * 1.7 + scrollRatio * 4) * 0.06;
        const cx = w * (0.58 + ray.offset + sway + px * 0.04);
        const cy = h * 0.45;
        const beamW = w * ray.width;

        bCtx.save();
        bCtx.translate(cx, cy);
        bCtx.rotate(-0.68 + sway * 0.25);

        const g = bCtx.createLinearGradient(-beamW, 0, beamW, 0);
        g.addColorStop(0, `rgba(${ray.color}, 0)`);
        g.addColorStop(0.35, `rgba(${ray.color}, ${(ray.alpha * 0.65).toFixed(2)})`);
        g.addColorStop(0.5, `rgba(${ray.color}, ${ray.alpha.toFixed(2)})`);
        g.addColorStop(0.65, `rgba(${ray.color}, ${(ray.alpha * 0.65).toFixed(2)})`);
        g.addColorStop(1, `rgba(${ray.color}, 0)`);

        bCtx.fillStyle = g;
        bCtx.fillRect(-beamW, -h * 1.4, beamW * 2, h * 2.8);
        bCtx.restore();
      });

      // Warm cinema embers drifting through volumetric rays
      particles.forEach((pt) => {
        const pyPos = ((pt.y - t * pt.speed - scrollRatio * 0.25) % 1 + 1) % 1;
        const pxPos = pt.x + Math.sin(t * 0.45 + pt.phase) * 0.025 + px * 0.03;
        const drawX = pxPos * w;
        const drawY = pyPos * h;
        const glow = bCtx.createRadialGradient(drawX, drawY, 0, drawX, drawY, pt.r * 5);
        glow.addColorStop(0, `rgba(255, 195, 110, ${pt.alpha.toFixed(2)})`);
        glow.addColorStop(0.4, `rgba(251, 69, 4, ${(pt.alpha * 0.5).toFixed(2)})`);
        glow.addColorStop(1, 'rgba(251, 69, 4, 0)');
        bCtx.fillStyle = glow;
        bCtx.beginPath();
        bCtx.arc(drawX, drawY, pt.r * 5, 0, Math.PI * 2);
        bCtx.fill();
      });

      bCtx.restore();
    };

      const heroVisual = document.getElementById('hero-visual');
      const heroStage = document.getElementById('hero-portrait-stage');

      const tick = (ts) => {
      if (!prevTs) prevTs = ts;
      const dt = Math.min((ts - prevTs) / 1000, 0.05);
      prevTs = ts;

      if (!reducedMotion) ambientTime += dt;

      smoothScroll = lerp(smoothScroll, targetScroll, 1 - Math.exp(-10 * dt));
      pointerX = lerp(pointerX, targetPx, 1 - Math.exp(-7 * dt));
      pointerY = lerp(pointerY, targetPy, 1 - Math.exp(-7 * dt));

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollRatio = clamp(smoothScroll / maxScroll, 0, 1);

      if (scrollProg) {
        scrollProg.style.transform = `scaleX(${scrollRatio.toFixed(4)})`;
      }

      if (heroVisual && heroStage && !reducedMotion && smoothScroll < window.innerHeight * 1.4) {
        const floatY = Math.sin(ambientTime * 1.55) * 9;
        heroVisual.style.setProperty('--hx', `${(pointerX * 18).toFixed(2)}px`);
        heroVisual.style.setProperty('--hy', `${(pointerY * 12).toFixed(2)}px`);
        heroVisual.style.setProperty('--hfloat', `${floatY.toFixed(2)}px`);
        heroVisual.style.setProperty('--hry', `${(pointerX * 6).toFixed(2)}deg`);
        heroVisual.style.setProperty('--hrx', `${(-pointerY * 4.5).toFixed(2)}deg`);
      }

      // 1. Draw Hero Volumetric Beams
      if (smoothScroll < window.innerHeight * 1.4) {
        drawVolumetricBeams(ambientTime, scrollRatio, pointerX, pointerY);

        // 2. Draw Hero 360-frame animated video blended behind headline (combines ambient 24fps + scroll scrub)
        if (hCtx && hDim.w > 0) {
          const heroFrameFloat = (ambientTime * FPS * 0.85 + scrollRatio * 720) % FRAME_COUNT;
          const img = getNearestFrameImg(heroFrameFloat);
          hCtx.clearRect(0, 0, hDim.w, hDim.h);
          if (img) {
            drawCover(hCtx, img, hDim.w, hDim.h);
          }
        }
      }

      window.requestAnimationFrame(tick);
    };

    window.requestAnimationFrame(tick);
  }

  /* ========================================================================
     3. Populate Dual-Row Marquees (Row 1: 13 Posters | Row 2: Video Slots)
     ======================================================================== */

  const DESIGN_ITEMS = [
    { title: 'Zepto — Grew Wings', cat: 'Ad Creative', desc: 'High-impact key visual composite created for Zepto quick-commerce.', img: POSTERS[0], start: null },
    { title: 'Mountain Dew — Full Power', cat: 'Beverage Key Art', desc: 'Refreshing commercial poster manipulation and dynamic typography.', img: POSTERS[1], start: null },
    { title: 'Lucirá — Elegance That Speaks', cat: 'Luxury Jewelry', desc: 'Fine jewelry key visual with warm petal depth and crisp serif typography.', img: POSTERS[6], start: null },
    { title: 'Victory — Beyond Boundaries', cat: 'Editorial Visual', desc: 'Aerial perspective typography and travel storytelling composition.', img: POSTERS[2], start: null },
    { title: 'UI/UX Design Course', cat: 'Campaign Poster', desc: 'Conversion-focused educational campaign creative for Softcrayons.', img: POSTERS[7], start: null },
    { title: 'Lipton — Grown by Nature', cat: 'Product Composite', desc: 'Clean botanical product integration and natural daylight grading.', img: POSTERS[3], start: null },
    { title: 'Ruby Earrings — Glow. Own. Repeat.', cat: 'Jewelry Key Art', desc: 'Rich velvet macro jewelry compositing and luxury lighting.', img: POSTERS[8], start: null },
    { title: 'Surf Excel — Pyaar Mein Daag', cat: 'FMCG Campaign', desc: 'Expressive lifestyle storytelling composite and color grading.', img: POSTERS[4], start: null },
    { title: 'Data Analyst Salary Trends', cat: '3D Infographic', desc: '3D isometric bar chart creative and clean data storytelling.', img: POSTERS[9], start: null },
    { title: 'Dettol — Sorry Germs', cat: '3D Character Ad', desc: 'Playful 3D character compositing and sharp product storytelling.', img: POSTERS[5], start: null },
    { title: 'Placement Drive — AutoCAD 2D', cat: 'Social Banner', desc: 'Holographic CAD blueprint visual and corporate hiring layout.', img: POSTERS[10], start: null },
    { title: 'Graphic Design Course', cat: '3D Character Poster', desc: '3D stylized designer artwork showcasing creative software badges.', img: POSTERS[11], start: null },
    { title: 'ML & AI Engineer Program', cat: 'Tech Campaign', desc: 'Modern tech stack badge hierarchy and crisp studio portrait composite.', img: POSTERS[12], start: null },
  ];

  // Video Showcase Reels (with 432x768 extracted 9:16 cover images for pre-decoded Hero Wheel)
  const VIDEO_ITEMS = [
    { title: 'Edit Reel 01', cat: '0:12 Reel', desc: 'Short-form rhythmic edit by Deepak Suryavanshi.', videoSrc: './videos/video_01.mp4', coverSrc: './videos/covers/cover_01.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 02', cat: '0:10 Reel', desc: 'High-retention motion cut & transitions.', videoSrc: './videos/video_02.mp4', coverSrc: './videos/covers/cover_02.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 03', cat: '0:25 Reel', desc: 'Storytelling edit with synced sound & pacing.', videoSrc: './videos/video_03.mp4', coverSrc: './videos/covers/cover_03.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 04', cat: '0:30 Reel', desc: 'Commercial & creative edit showcase.', videoSrc: './videos/video_04.mp4', coverSrc: './videos/covers/cover_04.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 05', cat: '0:24 Reel', desc: 'Dynamic visual rhythm & stylized grading.', videoSrc: './videos/video_05.mp4', coverSrc: './videos/covers/cover_05.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 06', cat: '0:46 Reel', desc: 'Longer-cut narrative pacing & kinetic edits.', videoSrc: './videos/video_06.mp4', coverSrc: './videos/covers/cover_06.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 07', cat: '0:21 Reel', desc: 'Full HD 1080p high-impact motion showcase.', videoSrc: './videos/video_07.mp4', coverSrc: './videos/covers/cover_07.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 08', cat: '0:33 Reel', desc: 'Cinematic sequence cut & sound sync.', videoSrc: './videos/video_08.mp4', coverSrc: './videos/covers/cover_08.jpg', aspect: '9 / 16' },
    { title: 'Edit Reel 09', cat: '0:38 Reel', desc: 'Full HD creative storytelling reel.', videoSrc: './videos/video_09.mp4', coverSrc: './videos/covers/cover_09.jpg', aspect: '9 / 16' },
  ];

  function titleFromFilename(name) {
    const clean = String(name || 'Video Reel')
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    return clean.replace(/\b\w/g, (ch) => ch.toUpperCase()) || 'Video Reel';
  }

  function createMutedLoopVideo(videoSrc) {
    const vid = document.createElement('video');
    vid.muted = true;
    vid.defaultMuted = true;
    vid.setAttribute('muted', '');
    vid.loop = true;
    vid.playsInline = true;
    vid.preload = 'metadata';

    const source = document.createElement('source');
    source.src = videoSrc;
    const lowerSrc = String(videoSrc || '').toLowerCase();
    source.type = lowerSrc.endsWith('.webm')
      ? 'video/webm'
      : lowerSrc.endsWith('.mov')
        ? 'video/quicktime'
        : 'video/mp4';
    vid.appendChild(source);
    return vid;
  }

  function createViewportVideoObserver() {
    if (typeof IntersectionObserver !== 'function') return null;
    return new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const v = entry.target.querySelector('video');
          if (!v) return;
          if (entry.isIntersecting) {
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        });
      },
      { rootMargin: '380px' }
    );
  }

  function isNearViewport(el) {
    const rect = el.getBoundingClientRect();
    return (
      rect.right >= -380 &&
      rect.left <= (window.innerWidth || 1280) + 380 &&
      rect.bottom >= -380 &&
      rect.top <= (window.innerHeight || 800) + 380
    );
  }

  function renderVideoMarquee(videoTrack, items) {
    if (!videoTrack || !items.length) return;
    videoTrack.innerHTML = '';

    // Repeat items cleanly so half-track stays filled on 1920px+ screens for seamless -50% loop
    const half = [];
    while (half.length < 8) {
      half.push(...items);
    }
    videoTrack.style.animationDuration = `${Math.max(40, Math.round(half.length * 5.2))}s`;

    const videoObserver = createViewportVideoObserver();

    [...half, ...half].forEach((item) => {
      const card = document.createElement('div');
      card.className = 'video-slot-card';
      if (item.aspect) card.style.aspectRatio = item.aspect;

      const vid = createMutedLoopVideo(item.videoSrc);
      card.appendChild(vid);

      const overlay = document.createElement('div');
      overlay.innerHTML = `
        <div class="video-slot-scrim" aria-hidden="true"></div>
        <span class="video-slot-play" aria-hidden="true">▶</span>
        <div class="video-slot-meta">
          <strong>${item.title}</strong>
          <span class="reel-tag">${item.cat}</span>
        </div>
      `;
      while (overlay.firstChild) card.appendChild(overlay.firstChild);

      const tagEl = card.querySelector('.video-slot-meta .reel-tag');
      vid.addEventListener('loadedmetadata', () => {
        if (vid.videoWidth && vid.videoHeight) {
          card.style.aspectRatio = `${vid.videoWidth} / ${vid.videoHeight}`;
        }
        if (item.autoCat && Number.isFinite(vid.duration) && tagEl) {
          item.cat = `${formatTime(vid.duration).replace(/^0/, '')} Reel`;
          tagEl.textContent = item.cat;
        }
        if (!videoObserver || isNearViewport(card)) {
          vid.play().catch(() => {});
        }
      });

      card.addEventListener('click', () => openModal(item));
      videoTrack.appendChild(card);
      if (videoObserver) videoObserver.observe(card);
    });
  }

  function renderFeaturedVideos(featGrid, items) {
    if (!featGrid || !items.length) return;
    featGrid.innerHTML = '';

    const preferredOrder = [
      './videos/video_07.mp4',
      './videos/video_09.mp4',
      './videos/video_05.mp4',
      './videos/video_08.mp4',
      './videos/video_06.mp4',
      './videos/video_01.mp4',
    ];
    const bySrc = new Map(items.map((it) => [it.videoSrc, it]));
    const picked = [];
    preferredOrder.forEach((src) => {
      const match = bySrc.get(src);
      if (match) picked.push(match);
    });
    items.forEach((it) => {
      if (picked.length < 6 && !picked.includes(it)) picked.push(it);
    });

    const videoObserver = createViewportVideoObserver();

    picked.slice(0, 6).forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'feat-card';
      card.setAttribute('data-reveal', '');
      card.style.setProperty('--reveal-delay', `${(idx % 3) * 85}ms`);

      const thumb = document.createElement('div');
      thumb.className = 'feat-thumb';
      if (item.aspect) thumb.style.aspectRatio = item.aspect;

      const vid = createMutedLoopVideo(item.videoSrc);
      thumb.appendChild(vid);

      const overlay = document.createElement('div');
      overlay.innerHTML = `
        <div class="feat-scrim" aria-hidden="true"></div>
        <span class="feat-dur">${item.cat}</span>
        <span class="feat-play-pill" aria-hidden="true">▶</span>
      `;
      while (overlay.firstChild) thumb.appendChild(overlay.firstChild);

      const body = document.createElement('div');
      body.className = 'feat-body';
      body.innerHTML = `
        <h3>${item.title}</h3>
        <p>${item.desc}</p>
      `;

      const durBadge = thumb.querySelector('.feat-dur');
      vid.addEventListener('loadedmetadata', () => {
        if (vid.videoWidth && vid.videoHeight) {
          thumb.style.aspectRatio = `${vid.videoWidth} / ${vid.videoHeight}`;
        }
        if (item.autoCat && Number.isFinite(vid.duration) && durBadge) {
          durBadge.textContent = `${formatTime(vid.duration).replace(/^0/, '')} Reel`;
        }
        if (!videoObserver || isNearViewport(card)) {
          vid.play().catch(() => {});
        }
      });

      card.appendChild(thumb);
      card.appendChild(body);
      card.addEventListener('click', () => openModal(item));
      featGrid.appendChild(card);

      if (videoObserver) videoObserver.observe(card);
    });

    setupScrollRevealAndTilt(featGrid);
  }

  function populateTracksAndProjects() {
    const designTrack = document.getElementById('design-marquee-track');
    if (designTrack) {
      [...DESIGN_ITEMS, ...DESIGN_ITEMS].forEach((item) => {
        const card = document.createElement('div');
        card.className = 'reel-card';
        card.innerHTML = `
          <img src="${item.img}" alt="${item.title}" loading="lazy" />
          <div class="reel-vignette" aria-hidden="true"></div>
          <div class="reel-meta">
            <strong>${item.title}</strong>
            <span class="reel-tag">${item.cat}</span>
          </div>
        `;
        card.addEventListener('click', () => openModal(item));
        designTrack.appendChild(card);
      });
    }

    let resolvedVideoItems = [...VIDEO_ITEMS];
    window.__deepakPortfolio = {
      getVideos: () => resolvedVideoItems,
      openModal,
    };

    const featGrid = document.getElementById('projects-grid');
    if (featGrid) {
      const presetBySrc = new Map(VIDEO_ITEMS.map((v) => [v.videoSrc, v]));
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 1200) : 0;

      const applyVideoItems = (list) => {
        resolvedVideoItems = list;
        renderFeaturedVideos(featGrid, list);
        window.dispatchEvent(new CustomEvent('deepak:videos-ready', { detail: list }));
      };

      const isLocalDev = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '');
      if (!isLocalDev) {
        applyVideoItems(VIDEO_ITEMS);
      } else {
        fetch('./api/videos', ctrl ? { signal: ctrl.signal } : undefined)
          .then((res) => (res.ok ? res.json() : null))
          .then((files) => {
            window.clearTimeout(timer);
            if (!Array.isArray(files) || files.length === 0) {
              applyVideoItems(VIDEO_ITEMS);
              return;
            }
            const resolved = files.map((f) => {
              const preset = presetBySrc.get(f.src);
              if (preset) return preset;
              const numMatch = String(f.file || '').match(/(\d{2})/);
              return {
                title: titleFromFilename(f.file),
                cat: 'MP4 Reel',
                autoCat: true,
                desc: 'Custom video edit uploaded to Deepak Suryavanshi portfolio.',
                videoSrc: f.src,
                coverSrc: numMatch ? `./videos/covers/cover_${numMatch[1]}.jpg` : './videos/covers/cover_01.jpg',
                aspect: '9 / 16',
              };
            });
            applyVideoItems(resolved);
          })
          .catch(() => {
            window.clearTimeout(timer);
            applyVideoItems(VIDEO_ITEMS);
          });
      }
    }
  }

  /* ========================================================================
     4. Lightbox / 24FPS Video Player Modal
     ======================================================================== */

  const modalEl = document.getElementById('vid-modal');
  const vmTitle = document.getElementById('vm-title');
  const vmCat = document.getElementById('vm-cat');
  const vmDesc = document.getElementById('vm-desc');
  const vmImg = document.getElementById('vm-img');
  const vmVideo = document.getElementById('vm-video');
  const vmPlayer = document.getElementById('vm-player');
  const vmPlay = document.getElementById('vm-play');
  const vmTrack = document.getElementById('vm-track');
  const vmFill = document.getElementById('vm-fill');
  const vmTc = document.getElementById('vm-tc');

  let vmPlaying = false;
  let vmRaf = 0;
  let vmTs = 0;
  let vmFrame = 0;
  let vmStart = 0;
  let vmEnd = 119;
  let vmLastIdx = -1;

  function syncModalFrame() {
    const span = Math.max(1, vmEnd - vmStart);
    const local = vmFrame - vmStart;
    if (vmFill) vmFill.style.width = `${clamp((local / span) * 100, 0, 100).toFixed(1)}%`;
    if (vmTc) {
      const c = String(Math.round(local / FPS)).padStart(2, '0');
      const t = String(Math.round(span / FPS)).padStart(2, '0');
      vmTc.textContent = `00:${c} / 00:${t}`;
    }
    const idx = Math.round(vmFrame);
    if (idx !== vmLastIdx && vmImg) {
      const loaded = frames[idx];
      vmImg.src = loaded?.status === 'ready' ? loaded.img.src : getFramePath(idx);
      vmLastIdx = idx;
    }
  }

  function stopModalReel() {
    vmPlaying = false;
    if (vmRaf) window.cancelAnimationFrame(vmRaf);
    vmRaf = 0;
    vmTs = 0;
    if (vmPlay) vmPlay.textContent = '▶';
    if (vmVideo) {
      vmVideo.pause();
    }
  }

  function stepModalReel(ts) {
    if (!vmPlaying) return;
    if (!vmTs) vmTs = ts;
    const dt = Math.min((ts - vmTs) / 1000, 0.08);
    vmTs = ts;
    vmFrame += dt * FPS;
    if (vmFrame > vmEnd) vmFrame = vmStart;
    syncModalFrame();
    vmRaf = window.requestAnimationFrame(stepModalReel);
  }

  function openModal(item) {
    if (!modalEl) return;
    stopModalReel();
    vmLastIdx = -1;

    if (vmTitle) vmTitle.textContent = item.title;
    if (vmCat) vmCat.textContent = item.cat.toUpperCase();
    if (vmDesc) vmDesc.textContent = item.desc;

    if (item.videoSrc && vmVideo) {
      if (vmImg) vmImg.hidden = true;
      if (vmPlayer) vmPlayer.hidden = true;
      vmVideo.hidden = false;
      vmVideo.src = item.videoSrc;
      vmVideo.currentTime = 0;
      vmVideo.play().catch(() => {});
    } else {
      if (vmVideo) vmVideo.hidden = true;
      if (vmImg) vmImg.hidden = false;
      const isFrameVideo = item.start !== null && item.start !== undefined;
      if (vmPlayer) vmPlayer.hidden = !isFrameVideo;

      if (isFrameVideo) {
        vmStart = item.start;
        vmEnd = item.end;
        vmFrame = vmStart;
        syncModalFrame();
        vmPlaying = true;
        if (vmPlay) vmPlay.textContent = '❚❚';
        vmRaf = window.requestAnimationFrame(stepModalReel);
      } else if (vmImg) {
        vmImg.src = item.img || getFramePath(item.frame || 0);
      }
    }

    modalEl.hidden = false;
  }

  function closeModal() {
    stopModalReel();
    if (vmVideo) {
      vmVideo.removeAttribute('src');
      vmVideo.load();
    }
    if (modalEl) modalEl.hidden = true;
  }

  document.getElementById('vm-close')?.addEventListener('click', closeModal);

  modalEl?.addEventListener('click', (e) => {
    if (e.target === modalEl) {
      closeModal();
    }
  });

  vmPlay?.addEventListener('click', () => {
    if (vmPlaying) {
      stopModalReel();
    } else {
      vmPlaying = true;
      if (vmPlay) vmPlay.textContent = '❚❚';
      vmTs = 0;
      vmRaf = window.requestAnimationFrame(stepModalReel);
    }
  });

  vmTrack?.addEventListener('click', (e) => {
    const r = vmTrack.getBoundingClientRect();
    if (r.width <= 0) return;
    vmFrame = vmStart + clamp((e.clientX - r.left) / r.width, 0, 1) * (vmEnd - vmStart);
    syncModalFrame();
  });

  /* ========================================================================
     5. Stats Count-Up, Testimonial Carousel, FAQ, Forms & Navigation
     ======================================================================== */

  function setupInteractions() {
    // Nav scroll background + mobile drawer
    const nav = document.getElementById('site-nav');
    const burger = document.getElementById('nav-burger');
    const drawer = document.getElementById('mobile-drawer');

    const syncNav = () => {
      if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 30);
    };
    window.addEventListener('scroll', syncNav, { passive: true });
    syncNav();

    burger?.addEventListener('click', () => {
      const open = drawer.hidden;
      drawer.hidden = !open;
      burger.setAttribute('aria-expanded', String(open));
    });

    drawer?.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        drawer.hidden = true;
        burger?.setAttribute('aria-expanded', 'false');
      });
    });

    // Animated stats count-up
    const statsGrid = document.getElementById('stats-grid');
    if (statsGrid && typeof IntersectionObserver === 'function') {
      let ran = false;
      const obs = new IntersectionObserver(
        (entries) => {
          if (!entries[0].isIntersecting || ran) return;
          ran = true;
          obs.disconnect();
          statsGrid.querySelectorAll('.stat-num[data-count]').forEach((el) => {
            const target = Number(el.dataset.count || 0);
            const suffix = el.dataset.suffix || '';
            const start = performance.now();
            const dur = 1200;
            const step = (now) => {
              const p = clamp((now - start) / dur, 0, 1);
              const eased = 1 - Math.pow(1 - p, 3);
              el.textContent = `${Math.round(target * eased)}${suffix}`;
              if (p < 1) window.requestAnimationFrame(step);
            };
            window.requestAnimationFrame(step);
          });
        },
        { threshold: 0.3 }
      );
      obs.observe(statsGrid);
    }

    // Testimonial 3-slide carousel
    const quotes = [
      '"Deepak transformed our content, boosting engagement, views, and audience retention."',
      '"Professional editing and graphic design that increased video reach and campaign CTR significantly."',
      '"Outstanding video editing and fast turnaround that helped grow our brand faster with creative content."',
    ];
    const quoteEl = document.getElementById('testi-quote');
    const dots = Array.from(document.querySelectorAll('.testi-dot'));
    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        const idx = Number(dot.dataset.slide || 0);
        dots.forEach((d) => d.classList.toggle('is-active', d === dot));
        if (quoteEl) {
          quoteEl.style.opacity = '0';
          window.setTimeout(() => {
            quoteEl.textContent = quotes[idx];
            quoteEl.style.opacity = '1';
          }, 160);
        }
      });
    });

    // Single-open FAQ accordion
    const faqItems = Array.from(document.querySelectorAll('.faq-item'));
    faqItems.forEach((item) => {
      const btn = item.querySelector('.faq-q');
      const body = item.querySelector('.faq-a');
      const plus = item.querySelector('.faq-plus');

      btn?.addEventListener('click', () => {
        const wasOpen = item.classList.contains('is-open');
        faqItems.forEach((other) => {
          other.classList.remove('is-open');
          other.querySelector('.faq-q')?.setAttribute('aria-expanded', 'false');
          const ob = other.querySelector('.faq-a');
          if (ob) ob.hidden = true;
          const op = other.querySelector('.faq-plus');
          if (op) op.textContent = '+';
        });

        if (!wasOpen) {
          item.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
          if (body) body.hidden = false;
          if (plus) plus.textContent = '−';
        }
      });
    });

    // Copy toasts
    const showToast = (msg) => {
      const t = document.getElementById('toast-msg');
      if (!t) return;
      t.textContent = msg;
      t.hidden = false;
      window.clearTimeout(showToast._id);
      showToast._id = window.setTimeout(() => { t.hidden = true; }, 2200);
    };

    document.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const txt = btn.dataset.copy;
        if (!txt) return;
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(txt).then(() => showToast(`Copied: ${txt}`)).catch(() => showToast(txt));
        } else {
          showToast(txt);
        }
      });
    });

    // Contact form
    document.getElementById('c-submit-btn')?.addEventListener('click', () => {
      const name = document.getElementById('c-name')?.value.trim() || 'Client';
      const contact = document.getElementById('c-contact')?.value.trim() || '';
      const service = document.getElementById('c-service')?.value || 'Video Editing';
      const msg = document.getElementById('c-message')?.value.trim() || '';
      const status = document.getElementById('c-status');

      if (status) {
        status.textContent = `Prepared inquiry for ${service}. Opening your email client...`;
      }
      const subject = encodeURIComponent(`Collaboration Inquiry: ${service} — ${name}`);
      const body = encodeURIComponent(`Name: ${name}\nContact: ${contact}\nService: ${service}\n\n${msg}`);
      window.location.href = `mailto:hello@deepaksuryavanshi.com?subject=${subject}&body=${body}`;
    });

    // Newsletter form
    document.getElementById('news-form')?.addEventListener('submit', () => {
      const email = document.getElementById('news-email')?.value.trim();
      const helper = document.getElementById('news-helper');
      if (!email) {
        showToast('Enter an email address first');
        return;
      }
      if (helper) helper.textContent = `Subscribed ${email} — thanks for joining Deepak's updates!`;
      showToast('Subscribed to updates!');
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl && !modalEl.hidden) {
        closeModal();
      }
    });
  }

  let revealObserver = null;

  function setupScrollRevealAndTilt(scope = document) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;

    if (scope === document) {
      const targets = document.querySelectorAll(
        '.split-header, .center-header, .showcase-frame, .stat-card, .tools-strip, .exp-3d-stage, .exp-craft-panel, .service-card, .compare-card, .conic-glow-wrap, .pricing-card, .faq-item, .cta-banner-card, .contact-card'
      );
      targets.forEach((el, idx) => {
        if (!el.hasAttribute('data-reveal')) {
          el.setAttribute('data-reveal', '');
          el.style.setProperty('--reveal-delay', `${(idx % 4) * 75}ms`);
        }
      });
    }

    const revealNodes = scope.querySelectorAll('[data-reveal]:not(.is-revealed)');
    if (reducedMotion || typeof IntersectionObserver !== 'function') {
      revealNodes.forEach((el) => {
        el.classList.add('is-revealed', 'tilt-ready');
      });
    } else {
      if (!revealObserver) {
        revealObserver = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                const target = entry.target;
                target.classList.add('is-revealed');
                window.setTimeout(() => target.classList.add('tilt-ready'), 850);
                revealObserver.unobserve(target);
              }
            });
          },
          { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
        );
      }
      revealNodes.forEach((el) => revealObserver.observe(el));
    }

    if (finePointer && !reducedMotion) {
      const cards = scope.querySelectorAll('.service-card, .stat-card, .feat-card, .pricing-card, .compare-card');
      cards.forEach((card) => {
        if (card.dataset.tiltBound === '1') return;
        card.dataset.tiltBound = '1';
        card.classList.add('interactive-tilt');

        card.addEventListener('pointermove', (e) => {
          const r = card.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const x = clamp((e.clientX - r.left) / r.width, 0, 1);
          const y = clamp((e.clientY - r.top) / r.height, 0, 1);
          const rx = (0.5 - y) * 5.2;
          const ry = (x - 0.5) * 5.2;
          card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
          card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
          card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
          card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        });

        card.addEventListener('pointerleave', () => {
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        });
      });
    }
  }

  let cachedFireTextures = null;

  function getFireSpriteTextures() {
    if (cachedFireTextures) return cachedFireTextures;

    const makeRadialSprite = (size, stops) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const gCtx = c.getContext('2d');
      if (!gCtx) return c;
      const half = size * 0.5;
      const grad = gCtx.createRadialGradient(half, half, 0, half, half, half);
      stops.forEach(([pos, col]) => grad.addColorStop(pos, col));
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, size, size);
      return c;
    };

    cachedFireTextures = {
      flameCoreTex: makeRadialSprite(64, [
        [0, 'rgba(255, 255, 240, 0.95)'],
        [0.22, 'rgba(255, 224, 102, 0.72)'],
        [0.52, 'rgba(255, 118, 12, 0.34)'],
        [0.82, 'rgba(210, 24, 0, 0.09)'],
        [1, 'rgba(180, 10, 0, 0)'],
      ]),
      flameTongueTex: makeRadialSprite(96, [
        [0, 'rgba(255, 185, 48, 0.78)'],
        [0.35, 'rgba(251, 78, 6, 0.52)'],
        [0.7, 'rgba(195, 18, 0, 0.18)'],
        [1, 'rgba(120, 4, 0, 0)'],
      ]),
      smokeTex: makeRadialSprite(96, [
        [0, 'rgba(24, 17, 15, 0.42)'],
        [0.45, 'rgba(36, 26, 23, 0.22)'],
        [1, 'rgba(20, 14, 12, 0)'],
      ]),
    };

    return cachedFireTextures;
  }

  function createBurnSampler(imgEl, options) {
    if (!imgEl || !imgEl.complete || !imgEl.naturalWidth) return null;
    const sampleWidth = (options && options.sampleWidth) || 240;
    const fadeBottom = Boolean(options && options.fadeBottom);

    const sw = sampleWidth;
    const sh = Math.max(1, Math.round(sw * (imgEl.naturalHeight / imgEl.naturalWidth)));
    const workCanvas = document.createElement('canvas');
    workCanvas.width = sw;
    workCanvas.height = sh;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) return null;

    workCtx.drawImage(imgEl, 0, 0, sw, sh);
    try {
      const snap = workCtx.getImageData(0, 0, sw, sh);
      const origData = new Uint8ClampedArray(snap.data);
      if (fadeBottom) {
        for (let y = 0; y < sh; y++) {
          const ny = y / sh;
          if (ny > 0.78) {
            const fade = Math.max(0, 1 - (ny - 0.78) / 0.22);
            for (let x = 0; x < sw; x++) {
              const o = (y * sw + x) * 4 + 3;
              origData[o] = Math.round(origData[o] * fade);
            }
          }
        }
      }

      const workImgData = workCtx.createImageData(sw, sh);
      const burnThresh = new Float32Array(sw * sh);
      for (let y = 0; y < sh; y++) {
        const ny = y / sh;
        for (let x = 0; x < sw; x++) {
          const nx = x / sw;
          // Multi-harmonic organic licking-flame contour sweeping UPWARD from bottom (1.0 -> 0.0)
          const licks =
            Math.sin(nx * 22.0 + ny * 3.0) * 0.055 +
            Math.cos(nx * 41.0 - ny * 11.0) * 0.032 +
            Math.sin((nx - ny) * 58.0) * 0.018;
          burnThresh[y * sw + x] = (1.0 - ny) * 0.8 + Math.abs(nx - 0.5) * 0.14 + licks;
        }
      }

      return { sw, sh, origData, burnThresh, workCanvas, workCtx, workImgData };
    } catch {
      return null;
    }
  }

  function runBurnToAshAnimation(cfg) {
    const {
      canvas,
      ctx,
      sampler,
      cw,
      ch,
      drawX,
      drawY,
      drawW,
      drawH,
      durationMs,
      scaleFactor,
      isActive,
      onRestoreReady,
      onComplete,
    } = cfg;

    const { sw, sh, origData, burnThresh, workCanvas, workCtx, workImgData } = sampler;
    const { flameCoreTex, flameTongueTex, smokeTex } = getFireSpriteTextures();
    const isCompact = sw < 180;
    const sc = clamp(scaleFactor || 1, 0.38, 1.0);

    canvas.width = Math.round(cw);
    canvas.height = Math.round(ch);

    const flames = [];
    const smokes = [];
    const sparks = [];
    const ashParticles = [];

    const startLine = -0.12;
    const endLine = 1.15;
    let prevLine = startLine;
    const burnStart = performance.now();
    let prevFrame = burnStart;
    let restored = false;

    const stepBurn = (now) => {
      if (!isActive()) return;
      const dt = Math.min((now - prevFrame) / 1000, 0.05);
      prevFrame = now;

      const elapsed = now - burnStart;
      const t = clamp(elapsed / durationMs, 0, 1);
      const curLine = lerp(startLine, endLine, t);

      const out = workImgData.data;
      let flameQuota = isCompact ? 18 : 22;
      let smokeQuota = isCompact ? 5 : 7;
      let sparkQuota = isCompact ? 14 : 16;
      let ashQuota = isCompact ? 34 : 44;
      const burnSpawnProb = isCompact ? 0.34 : 0.16;
      const flameEdgeProb = isCompact ? 0.095 : 0.025;

      for (let i = 0; i < sw * sh; i++) {
        const o = i * 4;
        const a = origData[o + 3];
        if (a === 0) {
          out[o + 3] = 0;
          continue;
        }

        const th = burnThresh[i];
        const diff = th - curLine;

        if (diff <= 0) {
          out[o + 3] = 0;
          if (th > prevLine && Math.random() < burnSpawnProb) {
            const pxIdx = i % sw;
            const pyIdx = Math.floor(i / sw);
            const px = drawX + (pxIdx / sw) * drawW;
            const py = drawY + (pyIdx / sh) * drawH;

            if (ashQuota > 0 && Math.random() < 0.74) {
              ashQuota -= 1;
              const isFlake = Math.random() < 0.78;
              ashParticles.push({
                x: px + (Math.random() - 0.5) * 6 * sc,
                y: py + (Math.random() - 0.5) * 6 * sc,
                vx: (Math.random() - 0.5) * (isCompact ? 56 : 42),
                vy: (isCompact ? 26 : 18) + Math.random() * (isCompact ? 54 : 68),
                size: isFlake
                  ? clamp((1.8 + Math.random() * 3.4) * (isCompact ? 0.78 : 1), 1.3, 4.8)
                  : clamp((1.1 + Math.random() * 2.0) * (isCompact ? 0.85 : 1), 1.0, 3.0),
                rot: Math.random() * Math.PI * 2,
                vrot: (Math.random() - 0.5) * 7,
                flutter: Math.random() * Math.PI * 2,
                heat: 0.95,
                life: 0,
                maxLife: (isCompact ? 1.05 : 1.55) + Math.random() * (isCompact ? 0.95 : 1.4),
                shade: 46 + Math.floor(Math.random() * 72),
                isFlake,
              });
            }

            if (sparkQuota > 0 && Math.random() < 0.28) {
              sparkQuota -= 1;
              sparks.push({
                x: px,
                y: py,
                px,
                py,
                vx: (Math.random() - 0.5) * 95 * sc,
                vy: -(90 + Math.random() * 175) * sc,
                life: 0,
                maxLife: 0.3 + Math.random() * 0.42,
                size: Math.max(1.0, (1.2 + Math.random() * 1.9) * (isCompact ? 0.8 : 1)),
              });
            }
          }
        } else if (diff < 0.032) {
          out[o] = Math.round(origData[o] * 0.1);
          out[o + 1] = Math.round(origData[o + 1] * 0.06);
          out[o + 2] = Math.round(origData[o + 2] * 0.05);
          out[o + 3] = a;
        } else if (diff < 0.095) {
          const f = 1 - (diff - 0.032) / 0.063;
          out[o] = Math.min(255, Math.round(lerp(origData[o], 255, f * 0.96)));
          out[o + 1] = Math.min(255, Math.round(lerp(origData[o + 1], f > 0.55 ? 225 : 95, f * 0.95)));
          out[o + 2] = Math.min(255, Math.round(lerp(origData[o + 2], f > 0.78 ? 140 : 10, f * 0.92)));
          out[o + 3] = a;

          if (flameQuota > 0 && Math.random() < flameEdgeProb) {
            flameQuota -= 1;
            const pxIdx = i % sw;
            const pyIdx = Math.floor(i / sw);
            const px = drawX + (pxIdx / sw) * drawW;
            const py = drawY + (pyIdx / sh) * drawH;
            flames.push({
              x: px + (Math.random() - 0.5) * 14 * sc,
              y: py + (Math.random() - 0.5) * 10 * sc,
              vx: (Math.random() - 0.5) * 32 * sc,
              vy: -(95 + Math.random() * 145) * (isCompact ? 0.62 : 1),
              w: (22 + Math.random() * 34) * sc,
              h: (44 + Math.random() * 68) * sc,
              curl: Math.random() * Math.PI * 2,
              life: 0,
              maxLife: (isCompact ? 0.26 : 0.34) + Math.random() * 0.3,
              isCore: Math.random() < 0.44,
            });

            if (smokeQuota > 0 && Math.random() < 0.4) {
              smokeQuota -= 1;
              smokes.push({
                x: px + (Math.random() - 0.5) * 18 * sc,
                y: py - 14 * sc,
                vx: (Math.random() - 0.5) * 26 * sc,
                vy: -(62 + Math.random() * 68) * (isCompact ? 0.65 : 1),
                size: (38 + Math.random() * 52) * sc,
                life: 0,
                maxLife: 0.72 + Math.random() * 0.62,
              });
            }
          }
        } else {
          out[o] = origData[o];
          out[o + 1] = origData[o + 1];
          out[o + 2] = origData[o + 2];
          out[o + 3] = a;
        }
      }

      prevLine = curLine;
      ctx.clearRect(0, 0, cw, ch);

      if (t < 1) {
        workCtx.putImageData(workImgData, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(workCanvas, drawX, drawY, drawW, drawH);
      }

      if (!restored && t >= 0.86) {
        restored = true;
        if (onRestoreReady) onRestoreReady();
      }

      for (let sIdx = smokes.length - 1; sIdx >= 0; sIdx--) {
        const sm = smokes[sIdx];
        sm.life += dt;
        if (sm.life >= sm.maxLife) {
          smokes.splice(sIdx, 1);
          continue;
        }
        const sp = sm.life / sm.maxLife;
        sm.x += (sm.vx + Math.sin(sm.life * 4.0) * 18 * sc) * dt;
        sm.y += sm.vy * dt;
        const curSize = sm.size * (0.7 + sp * 1.15);
        ctx.save();
        ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.65;
        ctx.drawImage(smokeTex, sm.x - curSize * 0.5, sm.y - curSize * 0.5, curSize, curSize);
        ctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let fIdx = flames.length - 1; fIdx >= 0; fIdx--) {
        const fl = flames[fIdx];
        fl.life += dt;
        if (fl.life >= fl.maxLife) {
          flames.splice(fIdx, 1);
          continue;
        }
        const fp = fl.life / fl.maxLife;
        fl.x += (fl.vx + Math.sin(fl.life * 13.0 + fl.curl) * 40 * sc) * dt;
        fl.y += fl.vy * dt;
        const shrink = 1.0 - fp * 0.55;
        const fw = fl.w * shrink;
        const fh = fl.h * (0.85 + fp * 0.55);
        ctx.globalAlpha = Math.sin(Math.min(1, fp * 1.15) * Math.PI) * (fl.isCore ? 0.92 : 0.78);
        ctx.drawImage(fl.isCore ? flameCoreTex : flameTongueTex, fl.x - fw * 0.5, fl.y - fh * 0.72, fw, fh);
      }

      for (let k = sparks.length - 1; k >= 0; k--) {
        const sp = sparks[k];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(k, 1);
          continue;
        }
        sp.px = sp.x;
        sp.py = sp.y;
        sp.vx += (Math.random() - 0.5) * 220 * sc * dt;
        sp.vy += 45 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const alpha = 1 - sp.life / sp.maxLife;
        ctx.strokeStyle = `rgba(255, ${Math.round(145 + alpha * 100)}, 40, ${alpha.toFixed(2)})`;
        ctx.lineWidth = sp.size;
        ctx.beginPath();
        ctx.moveTo(sp.px, sp.py);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
      }
      ctx.restore();

      for (let p = ashParticles.length - 1; p >= 0; p--) {
        const pt = ashParticles[p];
        pt.life += dt;
        if (pt.life >= pt.maxLife || pt.y > ch + 14) {
          ashParticles.splice(p, 1);
          continue;
        }
        pt.vy += (isCompact ? 115 : 155) * dt;
        pt.vx += Math.sin(pt.life * 6.5 + pt.flutter) * (isCompact ? 28 : 34) * dt;
        pt.vx *= 0.982;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vrot * dt;
        pt.heat = Math.max(0, pt.heat - dt * 1.9);

        const fadeAlpha = clamp(1 - pt.life / pt.maxLife, 0, 1);
        const tumbleX = 0.45 + 0.55 * Math.abs(Math.cos(pt.life * 7.0 + pt.flutter));
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.scale(tumbleX, 1);
        if (pt.heat > 0.22) {
          const gVal = Math.round(75 + pt.heat * 145);
          ctx.fillStyle = `rgba(255, ${gVal}, 24, ${(fadeAlpha * 0.95).toFixed(2)})`;
        } else {
          const s = pt.shade;
          ctx.fillStyle = `rgba(${s}, ${Math.max(0, s - 6)}, ${Math.max(0, s - 10)}, ${(fadeAlpha * 0.92).toFixed(2)})`;
        }
        if (pt.isFlake) {
          ctx.beginPath();
          ctx.moveTo(-pt.size * 0.7, -pt.size * 0.25);
          ctx.lineTo(pt.size * 0.4, -pt.size * 0.55);
          ctx.lineTo(pt.size * 0.75, pt.size * 0.25);
          ctx.lineTo(-pt.size * 0.35, pt.size * 0.5);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (t < 1 || flames.length > 0 || smokes.length > 0 || sparks.length > 0 || ashParticles.length > 0) {
        cfg.onRaf(window.requestAnimationFrame(stepBurn));
      } else {
        onComplete();
      }
    };

    return window.requestAnimationFrame(stepBurn);
  }

  function setupHeroBurnVfx() {
    const heroVisual = document.getElementById('hero-visual');
    const stage = document.getElementById('hero-portrait-stage');
    const vrImg = document.getElementById('hero-img-vr');
    const burnCanvas = document.getElementById('hero-burn-canvas');
    if (!heroVisual || !stage || !vrImg || !burnCanvas) return;

    const bCtx = burnCanvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let state = 'idle'; // 'idle' | 'vr' | 'burning'
    heroVisual.dataset.heroState = state;
    let heatTimer = 0;
    let burnTimer = 0;
    let burnRaf = 0;
    let sampler = null;

    const ensureSampler = () => {
      if (!sampler) {
        sampler = createBurnSampler(vrImg, { sampleWidth: 280, fadeBottom: true });
      }
      return sampler;
    };

    if (vrImg.complete && vrImg.naturalWidth > 0) {
      ensureSampler();
    } else {
      vrImg.addEventListener('load', ensureSampler, { once: true });
    }

    const clearTimers = () => {
      if (heatTimer) window.clearTimeout(heatTimer);
      if (burnTimer) window.clearTimeout(burnTimer);
      heatTimer = 0;
      burnTimer = 0;
    };

    const resetToIdle = () => {
      clearTimers();
      if (burnRaf) window.cancelAnimationFrame(burnRaf);
      burnRaf = 0;
      state = 'idle';
      heroVisual.dataset.heroState = state;
      heroVisual.classList.remove('is-vr-active', 'is-heating', 'is-burning', 'is-base-restoring');
      if (bCtx) bCtx.clearRect(0, 0, burnCanvas.width, burnCanvas.height);
    };

    const startBurnPhase = () => {
      clearTimers();
      if (state !== 'vr') return;
      const activeSampler = ensureSampler();

      if (reducedMotion || !bCtx || !activeSampler) {
        resetToIdle();
        return;
      }

      state = 'burning';
      heroVisual.dataset.heroState = state;
      heroVisual.classList.remove('is-heating');
      heroVisual.classList.add('is-burning');

      const cw = Math.max(1, burnCanvas.clientWidth || stage.clientWidth * 1.24);
      const ch = Math.max(1, burnCanvas.clientHeight || stage.clientHeight * 1.48);

      const stageW = cw / 1.24;
      const stageH = ch / 1.48;
      const stageX = cw * (0.12 / 1.24);
      const stageY = ch * (0.18 / 1.48);
      const imgAspect = activeSampler.sw / activeSampler.sh;
      const stageAspect = stageW / stageH;
      let drawW = stageW;
      let drawH = stageH;
      if (imgAspect > stageAspect) {
        drawH = stageW / imgAspect;
      } else {
        drawW = stageH * imgAspect;
      }
      const drawX = stageX + (stageW - drawW) * 0.5;
      const drawY = stageY + (stageH - drawH) * 0.5;

      burnRaf = runBurnToAshAnimation({
        canvas: burnCanvas,
        ctx: bCtx,
        sampler: activeSampler,
        cw,
        ch,
        drawX,
        drawY,
        drawW,
        drawH,
        durationMs: 2250,
        scaleFactor: 1.0,
        isActive: () => state === 'burning',
        onRaf: (id) => { burnRaf = id; },
        onRestoreReady: () => {
          heroVisual.classList.add('is-base-restoring');
        },
        onComplete: resetToIdle,
      });
    };

    const activateVrSequence = () => {
      if (state !== 'idle') return;
      state = 'vr';
      heroVisual.dataset.heroState = state;
      heroVisual.classList.add('is-vr-active');
      clearTimers();

      heatTimer = window.setTimeout(() => {
        if (state === 'vr') heroVisual.classList.add('is-heating');
      }, 3100);

      burnTimer = window.setTimeout(startBurnPhase, 4000);
    };

    stage.addEventListener('mouseenter', activateVrSequence);

    stage.addEventListener('mouseleave', () => {
      if (state === 'vr') {
        resetToIdle();
      }
    });

    stage.addEventListener('click', () => {
      if (state === 'idle') activateVrSequence();
    });

    stage.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && state === 'idle') {
        e.preventDefault();
        activateVrSequence();
      }
    });
  }

  function setupToolLogosFireVfx() {
    const badges = Array.from(document.querySelectorAll('.tool-badge'));
    if (!badges.length) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    badges.forEach((badge) => {
      const img = badge.querySelector('.tool-img');
      const wrap = badge.querySelector('.tool-icon-wrap');
      const canvas = badge.querySelector('.tool-burn-canvas');
      if (!img || !wrap || !canvas) return;

      const ctx = canvas.getContext('2d');
      let state = 'idle'; // 'idle' | 'burning'
      let sampler = null;
      let rafId = 0;
      let restoreClearTimer = 0;

      badge.dataset.toolState = state;

      const ensureSampler = () => {
        if (!sampler) {
          sampler = createBurnSampler(img, { sampleWidth: 112, fadeBottom: false });
        }
        return sampler;
      };

      if (img.complete && img.naturalWidth > 0) {
        ensureSampler();
      } else {
        img.addEventListener('load', ensureSampler, { once: true });
      }

      const finishBurn = () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = 0;
        if (restoreClearTimer) window.clearTimeout(restoreClearTimer);
        state = 'idle';
        badge.dataset.toolState = state;
        badge.classList.remove('is-tool-burning');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

        restoreClearTimer = window.setTimeout(() => {
          badge.classList.remove('is-tool-restoring');
          restoreClearTimer = 0;
        }, 720);
      };

      const igniteTool = () => {
        if (state !== 'idle') return;
        const activeSampler = ensureSampler();
        if (reducedMotion || !ctx || !activeSampler) {
          badge.classList.add('is-tool-restoring');
          if (restoreClearTimer) window.clearTimeout(restoreClearTimer);
          restoreClearTimer = window.setTimeout(() => {
            badge.classList.remove('is-tool-restoring');
            restoreClearTimer = 0;
          }, 520);
          return;
        }

        const boxW = wrap.offsetWidth || 82;
        const boxH = wrap.offsetHeight || 82;
        const cw = Math.max(120, Math.round(canvas.offsetWidth || boxW + 136));
        const ch = Math.max(160, Math.round(canvas.offsetHeight || boxH + 230));
        const imgAspect = activeSampler.sw / activeSampler.sh;
        const boxAspect = boxW / boxH;
        let drawW = boxW;
        let drawH = boxH;
        if (imgAspect > boxAspect) {
          drawH = boxW / imgAspect;
        } else {
          drawW = boxH * imgAspect;
        }
        const drawX = (wrap.offsetLeft - canvas.offsetLeft) + (boxW - drawW) * 0.5;
        const drawY = (wrap.offsetTop - canvas.offsetTop) + (boxH - drawH) * 0.5;

        if (restoreClearTimer) {
          window.clearTimeout(restoreClearTimer);
          restoreClearTimer = 0;
        }

        state = 'burning';
        badge.dataset.toolState = state;
        badge.classList.remove('is-tool-restoring');
        badge.classList.add('is-tool-burning');

        rafId = runBurnToAshAnimation({
          canvas,
          ctx,
          sampler: activeSampler,
          cw,
          ch,
          drawX,
          drawY,
          drawW,
          drawH,
          durationMs: 1280,
          scaleFactor: clamp(drawH / 165, 0.42, 0.72),
          isActive: () => state === 'burning',
          onRaf: (id) => { rafId = id; },
          onRestoreReady: () => {
            badge.classList.add('is-tool-restoring');
          },
          onComplete: finishBurn,
        });
      };

      badge.addEventListener('mouseenter', igniteTool);
      badge.addEventListener('click', igniteTool);
      badge.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && state === 'idle') {
          e.preventDefault();
          igniteTool();
        }
      });
    });
  }

  function setupExperienceVfx() {
    const section = document.getElementById('experience');
    const canvas = document.getElementById('exp-vfx-canvas');
    if (!section) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;

    // 1. Deep multi-layer 3D parallax card tilt (--rx, --ry, --mx, --my)
    if (finePointer && !reducedMotion) {
      const deepTargets = [
        ...Array.from(section.querySelectorAll('.exp-card-3d')).map((el) => ({ el, maxDeg: 9.5 })),
        ...Array.from(section.querySelectorAll('.exp-craft-panel')).map((el) => ({ el, maxDeg: 4.0 })),
      ];

      deepTargets.forEach(({ el, maxDeg }) => {
        if (el.dataset.expTiltBound === '1') return;
        el.dataset.expTiltBound = '1';

        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const nx = clamp((e.clientX - r.left) / r.width, 0, 1);
          const ny = clamp((e.clientY - r.top) / r.height, 0, 1);
          const rx = (0.5 - ny) * (maxDeg * 2);
          const ry = (nx - 0.5) * (maxDeg * 2);
          el.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
          el.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
          el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
          el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        });

        el.addEventListener('pointerleave', () => {
          el.style.setProperty('--rx', '0deg');
          el.style.setProperty('--ry', '0deg');
        });
      });
    }

    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-defined local geometry for true 3D wireframe polyhedrons (cubes & octahedrons)
    const CUBE_VERTS = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    ];
    const CUBE_EDGES = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    const OCTA_VERTS = [
      [0, -1.35, 0], [1.25, 0, 0], [0, 0, 1.25], [-1.25, 0, 0], [0, 0, -1.25], [0, 1.35, 0],
    ];
    const OCTA_EDGES = [
      [0, 1], [0, 2], [0, 3], [0, 4],
      [5, 1], [5, 2], [5, 3], [5, 4],
      [1, 2], [2, 3], [3, 4], [4, 1],
    ];

    const isNarrow = window.innerWidth < 760;
    const shapeCount = isNarrow ? 5 : 9;
    const orbCount = isNarrow ? 18 : 34;

    const shapes = Array.from({ length: shapeCount }, (_, idx) => ({
      kind: idx % 2 === 0 ? 'octa' : 'cube',
      x: (Math.random() - 0.5) * 2.1,
      y: (Math.random() - 0.5) * 1.9,
      z: 140 + Math.random() * 520,
      size: 26 + Math.random() * 34,
      rx: Math.random() * Math.PI * 2,
      ry: Math.random() * Math.PI * 2,
      rz: Math.random() * Math.PI * 2,
      vrx: (Math.random() - 0.5) * 0.55,
      vry: (Math.random() - 0.5) * 0.65,
      vrz: (Math.random() - 0.5) * 0.35,
      vy: -(0.025 + Math.random() * 0.035),
      driftPhase: Math.random() * Math.PI * 2,
    }));

    const orbs = Array.from({ length: orbCount }, () => ({
      x: (Math.random() - 0.5) * 2.2,
      y: (Math.random() - 0.5) * 2.0,
      z: 80 + Math.random() * 620,
      r: 2.2 + Math.random() * 3.8,
      vy: -(0.03 + Math.random() * 0.06),
      vx: (Math.random() - 0.5) * 0.025,
      pulse: Math.random() * Math.PI * 2,
      isHot: Math.random() < 0.45,
    }));

    const shockwaves = [];
    let pointerX = -9999;
    let pointerY = -9999;
    let pointerActive = false;
    let smoothScrollShift = 0;
    let lastScrollY = window.scrollY;
    let w = 0;
    let h = 0;
    let rafId = 0;
    let isVisible = false;
    let lastTs = performance.now();

    const resizeCanvas = () => {
      const rect = section.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    if (finePointer) {
      section.addEventListener('pointermove', (e) => {
        const rect = section.getBoundingClientRect();
        pointerX = e.clientX - rect.left;
        pointerY = e.clientY - rect.top;
        pointerActive = true;
      });
      section.addEventListener('pointerleave', () => {
        pointerActive = false;
      });
      section.addEventListener('click', (e) => {
        if (reducedMotion) return;
        const rect = section.getBoundingClientRect();
        shockwaves.push({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          r: 10,
          maxR: 260,
          life: 0,
          maxLife: 0.72,
        });
      });
    }

    const projectVertex = (vx, vy, vz, obj, camShiftX, camShiftY, focal) => {
      const cx = Math.cos(obj.rx);
      const sx = Math.sin(obj.rx);
      const cy = Math.cos(obj.ry);
      const sy = Math.sin(obj.ry);
      const cz = Math.cos(obj.rz);
      const sz = Math.sin(obj.rz);

      // Rotate around X -> Y -> Z in 3D space
      const y1 = vy * cx - vz * sx;
      const z1 = vy * sx + vz * cx;
      const x2 = vx * cy + z1 * sy;
      const z2 = -vx * sy + z1 * cy;
      const x3 = x2 * cz - y1 * sz;
      const y3 = x2 * sz + y1 * cz;

      const worldX = obj.x * w * 0.54 + x3 * obj.size + camShiftX * (320 / (obj.z + 180));
      const worldY = obj.y * h * 0.54 + y3 * obj.size + camShiftY * (240 / (obj.z + 180));
      const scale = focal / (focal + obj.z + z2 * obj.size);

      return {
        sx: w * 0.5 + worldX * scale,
        sy: h * 0.5 + worldY * scale,
        scale,
      };
    };

    const drawFrame = (now) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const scrollDelta = window.scrollY - lastScrollY;
      lastScrollY = window.scrollY;
      smoothScrollShift = lerp(smoothScrollShift, clamp(scrollDelta * 0.35, -36, 36), 0.14);

      ctx.clearRect(0, 0, w, h);
      const focal = Math.max(420, w * 0.52);
      const normMouseX = pointerActive ? (pointerX / Math.max(1, w) - 0.5) * 2 : 0;
      const normMouseY = pointerActive ? (pointerY / Math.max(1, h) - 0.5) * 2 : 0;
      const camShiftX = -normMouseX * 48;
      const camShiftY = -normMouseY * 36 + smoothScrollShift;

      const projectedOrbs = [];

      // 1. 3D Bokeh Embers + Magnetic Cursor Pull
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        if (!reducedMotion) {
          o.y += (o.vy - smoothScrollShift * 0.0012) * dt;
          o.x += o.vx * dt;
          o.pulse += dt * 2.4;
          if (o.y < -1.08) o.y = 1.08;
          if (o.y > 1.08) o.y = -1.08;
          if (o.x < -1.15) o.x = 1.15;
          if (o.x > 1.15) o.x = -1.15;
        }

        const scale = focal / (focal + o.z);
        let sx = w * 0.5 + (o.x * w * 0.54 + camShiftX * (280 / (o.z + 160))) * scale;
        let sy = h * 0.5 + (o.y * h * 0.54 + camShiftY * (240 / (o.z + 160))) * scale;

        if (pointerActive && !reducedMotion) {
          const dx = pointerX - sx;
          const dy = pointerY - sy;
          const dist = Math.hypot(dx, dy);
          if (dist < 220 && dist > 1) {
            const pull = (1 - dist / 220) * 14 * scale;
            sx += (dx / dist) * pull;
            sy += (dy / dist) * pull;
            projectedOrbs.push({ sx, sy, dist, scale });
          }
        }

        const glowAlpha = (0.28 + 0.25 * Math.sin(o.pulse)) * clamp(scale * 1.15, 0.25, 0.95);
        const rad = Math.max(1.2, o.r * scale * 1.45);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = o.isHot
          ? `rgba(255, 168, 76, ${glowAlpha.toFixed(2)})`
          : `rgba(251, 69, 4, ${(glowAlpha * 0.88).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Magnetic Neural Energy Threads around Cursor
      if (pointerActive && projectedOrbs.length > 0 && !reducedMotion) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineWidth = 1;
        for (let i = 0; i < projectedOrbs.length; i++) {
          const node = projectedOrbs[i];
          const alpha = (1 - node.dist / 220) * 0.36;
          ctx.strokeStyle = `rgba(255, 138, 61, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(pointerX, pointerY);
          ctx.lineTo(node.sx, node.sy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Rotating 3D Wireframe Polyhedrons (Depth-projected Cubes & Octahedrons)
      for (let i = 0; i < shapes.length; i++) {
        const sh = shapes[i];
        if (!reducedMotion) {
          sh.rx += sh.vrx * dt;
          sh.ry += sh.vry * dt;
          sh.rz += sh.vrz * dt;
          sh.y += (sh.vy - smoothScrollShift * 0.0008) * dt;
          sh.driftPhase += dt * 0.9;
          sh.x += Math.sin(sh.driftPhase) * 0.012 * dt;
          if (sh.y < -1.12) sh.y = 1.12;
          if (sh.y > 1.12) sh.y = -1.12;
        }

        const verts = sh.kind === 'octa' ? OCTA_VERTS : CUBE_VERTS;
        const edges = sh.kind === 'octa' ? OCTA_EDGES : CUBE_EDGES;
        const pts = verts.map(([vx, vy, vz]) => projectVertex(vx, vy, vz, sh, camShiftX, camShiftY, focal));

        const depthAlpha = clamp(1.15 - sh.z / 720, 0.14, 0.48);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = sh.kind === 'octa'
          ? `rgba(255, 146, 68, ${depthAlpha.toFixed(2)})`
          : `rgba(251, 69, 4, ${(depthAlpha * 0.85).toFixed(2)})`;
        ctx.lineWidth = clamp(1.25 * (pts[0] ? pts[0].scale : 1), 0.75, 1.8);

        ctx.beginPath();
        for (let e = 0; e < edges.length; e++) {
          const a = pts[edges[e][0]];
          const b = pts[edges[e][1]];
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
        }
        ctx.stroke();

        // Crisp Glowing Vertex Nodes
        ctx.fillStyle = `rgba(255, 224, 178, ${(depthAlpha * 1.1).toFixed(2)})`;
        for (let v = 0; v < pts.length; v++) {
          ctx.beginPath();
          ctx.arc(pts[v].sx, pts[v].sy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Expanding Interactive 3D Shockwaves on Click
      for (let s = shockwaves.length - 1; s >= 0; s--) {
        const sw = shockwaves[s];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          shockwaves.splice(s, 1);
          continue;
        }
        const sp = sw.life / sw.maxLife;
        const rad = lerp(10, sw.maxR, 1 - Math.pow(1 - sp, 3));
        const alpha = (1 - sp) * 0.55;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255, 148, 66, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2.0 * (1 - sp * 0.6);
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, rad, rad * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (!reducedMotion && isVisible) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const startLoop = () => {
      if (reducedMotion) {
        drawFrame(performance.now());
        return;
      }
      if (!rafId && isVisible) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    if (typeof IntersectionObserver === 'function') {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            isVisible = entry.isIntersecting;
            if (isVisible) {
              resizeCanvas();
              startLoop();
            } else {
              stopLoop();
            }
          });
        },
        { threshold: 0.02, rootMargin: '140px 0px' }
      );
      obs.observe(section);
    } else {
      isVisible = true;
      startLoop();
    }
  }

  function init() {
    populateTracksAndProjects();
    setupHeroAndShowcase();
    setupHeroBurnVfx();
    setupToolLogosFireVfx();
    setupExperienceVfx();
    setupInteractions();
    setupScrollRevealAndTilt();
  }

  init();
})();
