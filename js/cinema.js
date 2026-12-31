/* ==========================================================================
   OVERPRESSURE — optical feed, detonation cinema sequence, procedural audio
   ========================================================================== */
(function () {
  'use strict';
  var NE = (window.NE = window.NE || {});
  var P = NE.physics;

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }

  /* deterministic pseudo-random */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  var IMG = {
    fireball: new Image(),
    mature: new Image()
  };
  IMG.fireball.src = 'assets/cloud-fireball.jpg';
  IMG.mature.src = 'assets/cloud-mature.jpg';

  /* ─────────────────────────── audio ─────────────────────────── */
  var audio = (function () {
    var ctx = null, master = null, enabled = true, noiseBuf = null;
    function ensure() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = enabled ? 0.6 : 0;
        master.connect(ctx.destination);
        // 2.8 s noise buffer
        var len = Math.floor(ctx.sampleRate * 3.0);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0), last = 0;
        for (var i = 0; i < len; i++) {
          var white = Math.random() * 2 - 1;
          last = (last + 0.035 * white) / 1.035;
          d[i] = white * 0.65 + last * 2.2;
        }
        return ctx;
      } catch (e) { return null; }
    }
    function unlock() {
      var c = ensure();
      if (c && c.state === 'suspended') { c.resume().catch(function () {}); }
    }
    function setEnabled(v) {
      enabled = !!v;
      if (master && ctx) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(enabled ? 0.6 : 0, ctx.currentTime, 0.04);
      }
    }
    function isEnabled() { return enabled; }
    function click(freq, gain, dur) {
      var c = ensure(); if (!c || !enabled) return;
      unlock();
      try {
        var t0 = c.currentTime + 0.005;
        var o = c.createOscillator(), g = c.createGain();
        o.type = 'square'; o.frequency.value = freq || 640;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain || 0.025, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.045));
        o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + (dur || 0.045) + 0.02);
      } catch (e) {}
    }
    function detonate(yieldKt) {
      var c = ensure(); if (!c || !enabled) return;
      unlock();
      try {
        var t0 = c.currentTime + 0.03;
        var size = clamp(Math.log10(Math.max(yieldKt, 0.02) / 0.02 + 1) / 6.4, 0.1, 1);
        var dur = 2.3 + size * 2.1;

        // deep sub-bass boom
        var sub = c.createOscillator(), subG = c.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(74 - 22 * size, t0);
        sub.frequency.exponentialRampToValueAtTime(20, t0 + dur * 0.92);
        subG.gain.setValueAtTime(0.0001, t0);
        subG.gain.exponentialRampToValueAtTime(0.62 + 0.22 * size, t0 + 0.035);
        subG.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        sub.connect(subG); subG.connect(master);
        sub.start(t0); sub.stop(t0 + dur + 0.1);

        // rolling low-passed rumble
        var src = c.createBufferSource(); src.buffer = noiseBuf;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1500, t0);
        lp.frequency.exponentialRampToValueAtTime(70, t0 + dur * 0.75);
        lp.Q.value = 0.6;
        var ng = c.createGain();
        ng.gain.setValueAtTime(0.0001, t0);
        ng.gain.exponentialRampToValueAtTime(0.62 + 0.16 * size, t0 + 0.045);
        ng.gain.exponentialRampToValueAtTime(0.2, t0 + 0.5);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.02);
        src.connect(lp); lp.connect(ng); ng.connect(master);
        src.start(t0); src.stop(t0 + dur + 0.15);

        // initial crack / pressure snap
        var crack = c.createBufferSource(); crack.buffer = noiseBuf;
        var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
        var cg = c.createGain();
        cg.gain.setValueAtTime(0.0001, t0);
        cg.gain.exponentialRampToValueAtTime(0.24, t0 + 0.006);
        cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
        crack.connect(hp); hp.connect(cg); cg.connect(master);
        crack.start(t0); crack.stop(t0 + 0.3);
      } catch (e) {}
    }
    return { unlock: unlock, setEnabled: setEnabled, isEnabled: isEnabled, click: click, detonate: detonate };
  })();

  /* ─────────────────────────── shared drawing helpers ─────────────────────────── */
  function drawCover(ctx, img, W, H, zoom, fx, fy, dx, dy, rot) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var scale = Math.max(W / iw, H / ih) * zoom;
    var dw = iw * scale, dh = ih * scale;
    ctx.save();
    ctx.translate(W / 2 + (dx || 0), H / 2 + (dy || 0));
    if (rot) ctx.rotate(rot);
    ctx.drawImage(img, -fx * dw, -fy * dh, dw, dh);
    ctx.restore();
    return true;
  }

  function makeNoiseCanvas(size, seed) {
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var x = c.getContext('2d');
    var img = x.createImageData(size, size);
    var rnd = mulberry32(seed || 1);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.floor(rnd() * 255);
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(40 + rnd() * 80);
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  /* ─────────────────────────── state ─────────────────────────── */
  var cinemaEl, cinemaCanvas, cinemaCtx, flashEl, titleEl;
  var feedCanvas, feedCtx, feedEl, feedStatusEl, feedTimeEl, feedStateEl, feedPlaceEl;
  var skipBtn;
  var noiseTiles = [];
  var embers = [];
  var isPlaying = false, leaving = false;
  var startTime = 0, leaveAt = 4.6, totalDur = 5.35;
  var snapshot = null;
  var onRevealCb = null, onDoneCb = null;
  var revealed = false, finished = false;
  var feed = { mode: 'standby', start: 0, name: '太平洋 · 无人海域' };
  var feedLastDraw = 0;
  var rafFeed = 0;
  var DURATION_LEAVE_AT = 4.55, DURATION_TOTAL = 5.35;

  function init(opts) {
    opts = opts || {};
    onRevealCb = opts.onReveal || null;
    onDoneCb = opts.onDone || null;
    cinemaEl = document.getElementById('cinema');
    cinemaCanvas = document.getElementById('cinemaCanvas');
    cinemaCtx = cinemaCanvas.getContext('2d');
    flashEl = document.getElementById('cinemaFlash');
    titleEl = document.getElementById('cineTitle');
    feedCanvas = document.getElementById('feedCanvas');
    feedCtx = feedCanvas.getContext('2d');
    feedEl = document.getElementById('feedFrame');
    feedStatusEl = document.getElementById('feedStatus');
    feedTimeEl = document.getElementById('feedTime');
    feedStateEl = document.getElementById('feedState');
    feedPlaceEl = document.getElementById('feedPlace');
    skipBtn = document.getElementById('skipCinemaBtn');

    for (var i = 0; i < 3; i++) noiseTiles.push(makeNoiseCanvas(180, 1337 + i * 97));

    var rnd = mulberry32(20261228);
    for (var j = 0; j < 72; j++) {
      embers.push({
        ang: -Math.PI / 2 + (rnd() - 0.5) * 2.6,
        speed: 0.10 + rnd() * 0.42,
        size: 1.2 + rnd() * 3.4,
        delay: 0.18 + rnd() * 1.9,
        life: 0.7 + rnd() * 1.7,
        rise: 0.06 + rnd() * 0.22,
        drift: (rnd() - 0.5) * 0.1
      });
    }

    skipBtn.addEventListener('click', function () { skip(); });

    window.addEventListener('resize', function () {
      resizeCinema();
      resizeFeed();
    });
    resizeFeed();
    startFeedLoop();
  }

  function resizeCinema() {
    if (!cinemaCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = window.innerWidth, h = window.innerHeight;
    cinemaCanvas.width = Math.round(w * dpr);
    cinemaCanvas.height = Math.round(h * dpr);
    cinemaCanvas.style.width = w + 'px';
    cinemaCanvas.style.height = h + 'px';
  }
  function resizeFeed() {
    if (!feedCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = feedCanvas.clientWidth || 330, h = feedCanvas.clientHeight || 176;
    if (w < 2 || h < 2) return;
    feedCanvas.width = Math.round(w * dpr);
    feedCanvas.height = Math.round(h * dpr);
  }

  /* ─────────────────────────── feed (mini optical window) ─────────────────────────── */
  function startFeedLoop() {
    if (rafFeed) cancelAnimationFrame(rafFeed);
    var loop = function (now) {
      rafFeed = requestAnimationFrame(loop);
      if (now - feedLastDraw < 62) return;
      feedLastDraw = now;
      drawFeed(now);
    };
    rafFeed = requestAnimationFrame(loop);
  }

  function drawFeed(now) {
    if (!feedCtx) return;
    var w = feedCanvas.clientWidth, h = feedCanvas.clientHeight;
    if (w < 2 || h < 2) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (feedCanvas.width !== Math.round(w * dpr) || feedCanvas.height !== Math.round(h * dpr)) {
      feedCanvas.width = Math.round(w * dpr); feedCanvas.height = Math.round(h * dpr);
    }
    var ctx = feedCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#040605'; ctx.fillRect(0, 0, w, h);

    if (feed.mode === 'standby') {
      // dark, desaturated stand-by image with slow drift
      var drift = Math.sin(now / 9000) * 0.012;
      ctx.save();
      try { ctx.filter = 'grayscale(1) brightness(0.66) contrast(1.14)'; } catch (e) {}
      drawCover(ctx, IMG.mature, w, h, 1.12 + drift, 0.48, 0.43, 0, 0, 0);
      ctx.restore();
      // cool tint + dark overlay
      var og = ctx.createLinearGradient(0, 0, 0, h);
      og.addColorStop(0, 'rgba(8, 20, 22, 0.4)');
      og.addColorStop(1, 'rgba(4, 7, 6, 0.52)');
      ctx.fillStyle = og; ctx.fillRect(0, 0, w, h);
      // faint scan sweep
      var sy = ((now / 24) % (h + 40)) - 40;
      var sg = ctx.createLinearGradient(0, sy, 0, sy + 40);
      sg.addColorStop(0, 'rgba(214,255,63,0)');
      sg.addColorStop(0.5, 'rgba(214,255,63,0.07)');
      sg.addColorStop(1, 'rgba(214,255,63,0)');
      ctx.fillStyle = sg; ctx.fillRect(0, sy, w, 40);
      return;
    }

    // live feed
    var t = Math.max(0, (now - feed.start) / 1000);
    var flick = 1 + Math.sin(t * 37) * 0.012 + Math.sin(t * 91) * 0.008;
    ctx.save();
    try { ctx.filter = 'contrast(1.07) saturate(1.1) brightness(' + (0.98 * flick).toFixed(3) + ')'; } catch (e) {}
    var zoom = 1.08 + 0.035 * Math.sin(t * 0.09 + 0.6) + 0.025 * easeOutCubic(clamp(t / 6, 0, 1));
    var fbA = 1 - smoothstep(0.8, 1.7, t);
    var mtA = smoothstep(0.65, 1.75, t);
    if (mtA > 0.001) { ctx.globalAlpha = mtA; drawCover(ctx, IMG.mature, w, h, zoom, 0.48, 0.43, 0, 0, 0); }
    if (fbA > 0.001) { ctx.globalAlpha = fbA; drawCover(ctx, IMG.fireball, w, h, 1.28 + 0.05 * (1 - fbA), 0.57, 0.5, 0, 0, 0); }
    ctx.restore();

    // pulsing warm bloom
    var bloom = 0.36 * Math.exp(-t * 0.55) + 0.12 + 0.03 * Math.sin(t * 3.1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var cx = w * 0.48, cy = h * (fbA > 0.4 ? 0.5 : 0.42);
    var bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62);
    bg.addColorStop(0, 'rgba(255,238,205,' + (0.34 * bloom).toFixed(3) + ')');
    bg.addColorStop(0.35, 'rgba(255,150,70,' + (0.26 * bloom).toFixed(3) + ')');
    bg.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // grain
    var tile = noiseTiles[((Math.floor(now / 70) % noiseTiles.length) + noiseTiles.length) % noiseTiles.length];
    ctx.save();
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.11;
    var pat = ctx.createPattern(tile, 'repeat');
    ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function setFeed(mode, snap) {
    if (mode === 'live') {
      feed.mode = 'live'; feed.start = performance.now();
      if (snap) {
        feed.name = snap.target ? snap.target.name : feed.name;
        feedPlaceEl.textContent = feed.name;
      }
      feedStatusEl.textContent = 'REC / LIVE';
      feedStatusEl.classList.add('live');
      feedStateEl.textContent = 'LIVE / 推演中';
      feedTimeEl.textContent = 'T+ 00.0';
    } else {
      feed.mode = 'standby';
      if (snap && snap.target) feed.name = snap.target.name;
      feedPlaceEl.textContent = feed.name || '—';
      feedStatusEl.textContent = 'STANDBY';
      feedStatusEl.classList.remove('live');
      feedStateEl.textContent = 'NO SIGNAL / 待命';
      feedTimeEl.textContent = 'T+ 00.0';
    }
  }
  function setFeedPlace(name) {
    feed.name = name || '—';
    if (feed.mode === 'standby') feedPlaceEl.textContent = feed.name;
  }

  /* ─────────────────────────── cinema sequence ─────────────────────────── */
  function play(snap) {
    if (isPlaying) return;
    snapshot = snap;
    isPlaying = true; leaving = false; revealed = false; finished = false;
    resizeCinema();
    startTime = performance.now();
    cinemaEl.classList.remove('is-leaving');
    cinemaEl.classList.add('is-active');
    cinemaEl.setAttribute('aria-hidden', 'false');
    titleEl.classList.remove('show');
    flashEl.style.opacity = '0';
    // texts
    document.getElementById('cineWeapon').textContent = (snap.weapon.name || '').toUpperCase();
    document.getElementById('cineYield').textContent = P.formatYield(snap.eff.yieldKt);
    document.getElementById('cineHob').textContent = snap.eff.hobM > 0 ? 'HOB ' + Math.round(snap.eff.hobM).toLocaleString('en-US') + ' m' : 'SURFACE BURST';
    document.getElementById('cinePlace').textContent = snap.target.name;
    document.getElementById('cineCoord').textContent = P.formatCoord(snap.target.lat, snap.target.lon);
    document.getElementById('cineClock').textContent = 'T+ 00.00';
    document.getElementById('cineFrame').textContent = 'FRAME 0000';
    setFeed('live', snap);
    if (onFeedLive) onFeedLive(snap);
    audio.detonate(snap.eff.yieldKt);
    requestAnimationFrame(cinemaTick);
  }

  var onFeedLive = null;

  function cinemaTick(now) {
    if (!isPlaying) return;
    /* rAF timestamps can precede the performance.now() captured in play(),
       which would make t negative and index the grain tiles out of range */
    var t = Math.max(0, (now - startTime) / 1000);
    if (t >= DURATION_LEAVE_AT && !leaving) beginLeave();
    if (t >= DURATION_TOTAL) { finish(); return; }
    renderCinema(t);
    if (leaving) {
      // during fade still render a bit, but loop continues until total
    }
    requestAnimationFrame(cinemaTick);
  }

  function beginLeave() {
    if (leaving) return;
    leaving = true;
    cinemaEl.classList.add('is-leaving');
    if (!revealed) {
      revealed = true;
      if (onRevealCb) onRevealCb(snapshot);
    }
  }
  function finish() {
    if (finished) return;
    finished = true;
    if (!revealed) beginLeave();
    isPlaying = false;
    cinemaEl.classList.remove('is-active', 'is-leaving');
    cinemaEl.setAttribute('aria-hidden', 'true');
    titleEl.classList.remove('show');
    flashEl.style.opacity = '0';
    if (onDoneCb) onDoneCb(snapshot);
  }
  function skip() {
    if (!isPlaying) return;
    if (!leaving) beginLeave();
    // jump near the end of the fade
    startTime = performance.now() - (DURATION_TOTAL - 0.28) * 1000;
  }

  function renderCinema(t) {
    var ctx = cinemaCtx;
    if (!ctx) return;
    var W = cinemaCanvas.width, H = cinemaCanvas.height;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var w = W / dpr, h = H / dpr;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);

    // exposure / white-out curve (two pulses)
    var flash;
    if (t < 0.055) flash = 1;
    else if (t < 0.21) flash = 1 - (t - 0.055) / 0.155 * 0.58;
    else if (t < 0.4) flash = 0.42 + (t - 0.21) / 0.19 * 0.5;
    else flash = Math.max(0, 0.92 * Math.pow(1 - (t - 0.4) / 1.35, 2.3));
    if (flashEl) flashEl.style.opacity = clamp(flash, 0, 1).toFixed(3);

    // camera shake decays after 2.4 s
    var shake = Math.exp(-t * 1.45) * 13 + (t < 0.5 ? 5 : 0);
    var sx = (Math.sin(t * 63.1) * 0.55 + Math.sin(t * 97.3 + 1.2) * 0.45) * shake;
    var sy = (Math.sin(t * 71.7 + 0.6) * 0.55 + Math.sin(t * 113.1) * 0.45) * shake;
    var rot = Math.sin(t * 43.3) * 0.0028 * shake;

    // fireball phase (0 - ~1.7 s)
    var fbA = 1 - smoothstep(0.72, 1.62, t);
    var mtA = smoothstep(0.58, 1.72, t);
    if (mtA > 0.001) {
      var zm = lerp(1.34, 1.015, easeOutCubic(clamp((t - 0.5) / 4.2, 0, 1)));
      ctx.save();
      ctx.globalAlpha = mtA;
      drawCover(ctx, IMG.mature, w, h, zm, 0.48, 0.43, sx * 0.8, sy * 0.8 + lerp(10, 0, easeOutCubic(clamp(t / 4.2, 0, 1))), rot);
      ctx.restore();
    }
    if (fbA > 0.001) {
      var zf = lerp(1.62, 1.18, easeOutCubic(clamp(t / 1.8, 0, 1)));
      ctx.save();
      ctx.globalAlpha = fbA;
      drawCover(ctx, IMG.fireball, w, h, zf, 0.57, 0.5, sx, sy, rot);
      ctx.restore();
    }

    // warm bloom over the image
    var glowA = 0.95 * Math.exp(-t * 0.95) + 0.22;
    var gx = w * 0.5, gy = h * (fbA > 0.45 ? 0.5 : 0.42);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var bg = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.56);
    bg.addColorStop(0, 'rgba(255,244,215,' + (0.42 * glowA * (0.85 + 0.15 * Math.sin(t * 19))).toFixed(3) + ')');
    bg.addColorStop(0.22, 'rgba(255,176,90,' + (0.26 * glowA).toFixed(3) + ')');
    bg.addColorStop(0.55, 'rgba(255,96,36,' + (0.12 * glowA).toFixed(3) + ')');
    bg.addColorStop(1, 'rgba(255,70,20,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    // anamorphic streak
    var streakA = clamp(0.6 * Math.exp(-t * 1.5) + 0.08, 0, 0.65);
    var sg = ctx.createLinearGradient(0, 0, w, 0);
    sg.addColorStop(0, 'rgba(120,200,255,0)');
    sg.addColorStop(0.22, 'rgba(140,210,255,' + (0.18 * streakA).toFixed(3) + ')');
    sg.addColorStop(0.5, 'rgba(255,245,220,' + (0.75 * streakA).toFixed(3) + ')');
    sg.addColorStop(0.78, 'rgba(140,210,255,' + (0.18 * streakA).toFixed(3) + ')');
    sg.addColorStop(1, 'rgba(120,200,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, gy - 2, w, 4);
    ctx.fillRect(0, gy - 10, w, 20);
    ctx.restore();

    // embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < embers.length; i++) {
      var e = embers[i];
      var age = t - e.delay;
      if (age <= 0 || age >= e.life) continue;
      var k = age / e.life;
      var dist = e.speed * age * Math.min(w, h) * 1.2;
      var px = gx + Math.cos(e.ang) * dist + Math.sin(age * 2.2 + i) * 14;
      var py = gy + Math.sin(e.ang) * dist - e.rise * age * h * 0.55;
      var a = (1 - k) * (1 - k) * 0.9;
      var r = e.size * (1 - k * 0.45);
      var eg = ctx.createRadialGradient(px, py, 0, px, py, r * 3.2);
      eg.addColorStop(0, 'rgba(255,235,190,' + a.toFixed(3) + ')');
      eg.addColorStop(0.35, 'rgba(255,150,60,' + (a * 0.7).toFixed(3) + ')');
      eg.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(px, py, r * 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // exposure flicker + subtle lift
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,235,210,' + (0.022 + 0.012 * Math.sin(t * 47.3)).toFixed(4) + ')';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // film grain
    var tile = noiseTiles[((Math.floor(t * 24) % noiseTiles.length) + noiseTiles.length) % noiseTiles.length];
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.16 + 0.03 * Math.sin(t * 24);
    var pat = ctx.createPattern(tile, 'repeat');
    ctx.fillStyle = pat;
    ctx.translate(-((t * 733) % 180), -((t * 517) % 180));
    ctx.fillRect(0, 0, w + 180, h + 180);
    ctx.restore();

    // HUD text updates
    var clock = document.getElementById('cineClock');
    if (clock) clock.textContent = 'T+ ' + (Math.min(t, 99.99)).toFixed(2).padStart(5, '0');
    var frame = document.getElementById('cineFrame');
    if (frame) frame.textContent = 'FRAME ' + String(Math.floor(Math.min(t, 99.99) * 24)).padStart(4, '0');
    if (titleEl) {
      if (t > 0.95 && t < 3.45) titleEl.classList.add('show'); else titleEl.classList.remove('show');
    }
    // feed clock also updates live behind the overlay
    if (feed.mode === 'live' && feedTimeEl) {
      var ft = Math.max(0, (performance.now() - feed.start) / 1000);
      feedTimeEl.textContent = 'T+ ' + Math.min(ft, 99.9).toFixed(1);
    }
  }

  NE.cinema = {
    init: init,
    play: play,
    skip: skip,
    isPlaying: function () { return isPlaying; },
    setFeed: setFeed,
    setFeedPlace: setFeedPlace,
    setOnFeedLive: function (fn) { onFeedLive = fn; },
    audio: audio
  };
})();
