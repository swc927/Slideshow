// AuraSlides Pro Tweak  single IIFE  clean
(() => {
  "use strict";

  const els = {
    fileInput: document.getElementById("fileInput"),
    musicInput: document.getElementById("musicInput"),
    totalMin: document.getElementById("totalMin"),
    totalSec: document.getElementById("totalSec"),
    aspect: document.getElementById("aspect"),
    resolution: document.getElementById("resolution"),
    fps: document.getElementById("fps"),
    transition: document.getElementById("transition"),
    transitionType: document.getElementById("transitionType"),
    transitionCurve: document.getElementById("transitionCurve"),
    kbIntensity: document.getElementById("kbIntensity"),
    captionScale: document.getElementById("captionScale"),
    useFileName: document.getElementById("useFileName"),
    slidesList: document.getElementById("slidesList"),
    stage: document.getElementById("stage"),
    previewBtn: document.getElementById("previewBtn"),
    stopBtn: document.getElementById("stopBtn"),
    renderBtn: document.getElementById("renderBtn"),
    downloadLink: document.getElementById("downloadLink"),
    autoDurations: document.getElementById("autoDurations"),
    fillFromNames: document.getElementById("fillFromNames"),
    clearSlides: document.getElementById("clearSlides"),
    preset1080: document.getElementById("preset1080"),
    preset4k: document.getElementById("preset4k"),
    preset8k: document.getElementById("preset8k"),
    progressBar: document.getElementById("progressBar"),
    progressText: document.getElementById("progressText"),
  };

  const state = {
    slides: [], // { url, img, originalName, caption, duration, textPreset, captionPos }
    perSlide: 2.5,
    fps: 30,
    width: 1920,
    height: 1080,
    playing: false,
    chunks: [],
    cancelRender: false,
    audioEl: null,
    audioUrl: null,
  };

  // helpers
  const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const cubic = (t) => {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const applyCurve = (t, which) =>
    which === "linear"
      ? clamp(t, 0, 1)
      : which === "cubic"
      ? cubic(t)
      : smooth(t);

  function parseTotalSeconds() {
    const m = parseInt(els.totalMin.value || "0", 10) || 0;
    const s = parseInt(els.totalSec.value || "0", 10) || 0;
    return Math.max(0, m * 60 + s);
  }
  function fmt(sec) {
    const total = Math.max(0, Math.round(sec));
    const mm = Math.floor(total / 60);
    const ss = total % 60;
    return `${mm}:${String(ss).padStart(2, "0")}`;
  }
  function updateLengthInfo(totalPlanned, totalEstimated) {
    const el = document.getElementById("lengthInfo");
    if (!el) return;
    el.textContent = `Planned ${fmt(totalPlanned)}    Estimated ${fmt(
      totalEstimated
    )}`;
  }

  const parseRes = (str) => {
    const [w, h] = str.split("x").map((n) => parseInt(n.trim(), 10));
    return { w, h };
  };

  function fileNameToCaption(name) {
    return decodeURIComponent(name)
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();
  }

  function handleFiles(files) {
    const arr = Array.from(files || []);
    if (!arr.length) return;
    const newSlides = arr.map((file) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      const originalName = file.name || "image";
      return {
        url,
        img,
        originalName,
        caption: els.useFileName.checked ? fileNameToCaption(originalName) : "",
        duration: state.perSlide,
        textPreset: "fadeUp",
        captionPos: "bottom",
      };
    });
    state.slides.push(...newSlides);
    Promise.all(
      newSlides.map(
        (sl) =>
          new Promise((res) => {
            sl.img.onload = () => res();
            sl.img.onerror = () => res();
          })
      )
    ).then(() => {
      computeDurations();
      sizeStage();
    });
  }

  function fillCaptionsFromNames() {
    state.slides.forEach((sl) => {
      if (!sl.caption || sl.caption.trim() === "") {
        const name = sl.originalName || "image";
        sl.caption = fileNameToCaption(name);
      }
    });
    paintSlidesList();
  }

  // correct duration maths: no transition baked into per slide time
  function computeDurations() {
    const total = parseTotalSeconds();
    const n = Math.max(1, state.slides.length);
    const s = total / n;
    const base = Math.max(0.5, s);
    state.perSlide = base;
    state.slides.forEach((sl) => (sl.duration = base));
    paintSlidesList();
    try {
      updateLengthInfo(total, base * n);
    } catch {}
    try {
      engine.buildTimeline();
    } catch {}
  }

  function handleMusic(file) {
    if (!file) {
      state.audioEl = null;
      if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
      state.audioUrl = null;
      return;
    }
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.src = state.audioUrl;
    audio.crossOrigin = "anonymous";
    audio.preload = "auto";
    state.audioEl = audio;
  }

  function sizeStage() {
    const { w, h } = parseRes(els.resolution.value);
    state.width = w;
    state.height = h;
    els.stage.width = w;
    els.stage.height = h;
  }

  function paintSlidesList() {
    const list = els.slidesList;
    list.innerHTML = "";
    if (!state.slides.length) {
      list.innerHTML =
        '<p class="hint">Upload images to begin. Captions are empty by default. Tick "Use file name as caption on import" or click "Fill captions from file names".</p>';
      return;
    }
    state.slides.forEach((sl, i) => {
      const card = document.createElement("div");
      card.className = "slide-card";
      const img = document.createElement("img");
      img.className = "slide-thumb";
      img.src = sl.url;
      img.alt = `Slide ${i + 1}`;

      const body = document.createElement("div");
      body.className = "slide-body";

      const cap = document.createElement("input");
      cap.type = "text";
      cap.value = sl.caption;
      cap.placeholder = "Caption text (optional)";
      cap.addEventListener("input", (e) => (sl.caption = e.target.value));

      const row1 = document.createElement("div");
      row1.className = "slide-row";
      const dur = document.createElement("input");
      dur.type = "number";
      dur.min = "0.5";
      dur.step = "0.1";
      dur.value = sl.duration.toFixed(1);
      dur.addEventListener(
        "input",
        (e) =>
          (sl.duration = clamp(parseFloat(e.target.value || "2"), 0.5, 999))
      );
      const preset = document.createElement("select");
      ["fadeUp", "typeWriter", "subtle"].forEach((p) => {
        const op = document.createElement("option");
        op.value = p;
        op.textContent = p;
        if (p === sl.textPreset) op.selected = true;
        preset.appendChild(op);
      });
      preset.addEventListener(
        "change",
        (e) => (sl.textPreset = e.target.value)
      );
      row1.appendChild(dur);
      row1.appendChild(preset);

      const row2 = document.createElement("div");
      row2.className = "slide-row";
      const pos = document.createElement("select");
      ["top", "centre", "bottom"].forEach((p) => {
        const op = document.createElement("option");
        op.value = p;
        op.textContent = p;
        if (p === sl.captionPos) op.selected = true;
        pos.appendChild(op);
      });
      pos.addEventListener("change", (e) => (sl.captionPos = e.target.value));
      const upBtn = document.createElement("button");
      upBtn.className = "btn secondary";
      upBtn.textContent = "Up";
      const downBtn = document.createElement("button");
      downBtn.className = "btn secondary";
      downBtn.textContent = "Down";
      const delBtn = document.createElement("button");
      delBtn.className = "btn danger";
      delBtn.textContent = "Delete";
      upBtn.onclick = () => {
        if (i > 0) {
          [state.slides[i - 1], state.slides[i]] = [
            state.slides[i],
            state.slides[i - 1],
          ];
          paintSlidesList();
        }
      };
      downBtn.onclick = () => {
        if (i < state.slides.length - 1) {
          [state.slides[i + 1], state.slides[i]] = [
            state.slides[i],
            state.slides[i + 1],
          ];
          paintSlidesList();
        }
      };
      delBtn.onclick = () => {
        state.slides.splice(i, 1);
        paintSlidesList();
      };

      row2.appendChild(pos);
      row2.appendChild(upBtn);
      row2.appendChild(downBtn);
      row2.appendChild(delBtn);

      body.appendChild(cap);
      body.appendChild(row1);
      body.appendChild(row2);
      card.appendChild(img);
      card.appendChild(body);
      list.appendChild(card);
    });
  }

  function pickAspectSize() {
    const asp = els.aspect.value;
    let { w, h } = parseRes(els.resolution.value);
    const [ax, ay] = asp.split(":").map(Number);
    const target = ax / ay;
    const cur = w / h;
    if (Math.abs(cur - target) > 0.001) {
      h = Math.round(w / target);
    }
    els.resolution.value = `${w}x${h}`;
    sizeStage();
  }

  // timeline and renderer
  class Engine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.timeline = [];
      this.total = 0;
      this.req = null;
      this.startTs = null;
      this.time = 0;
    }

    buildTimeline() {
      const n = state.slides.length;
      const fps = parseInt(els.fps.value, 10);

      if (n === 0) {
        this.timeline = [];
        this.total = 0;
        this.totalFrames = 0;
        this.totalQuantised = 0;
        updateLengthInfo(parseTotalSeconds(), 0);
        return;
      }

      const planned = parseTotalSeconds();
      const tBase = Math.max(0, parseFloat(els.transition.value || "0"));

      // initial guess with no overlap
      let s = Math.max(0.5, planned / n);

      // clamp transition to at most eighty percent of a slide
      let trans = Math.min(tBase, planned);
      let transSafe = Math.min(trans, s * 0.8);

      // recompute s so the end time still equals the plan after overlap
      s = Math.max(0.5, (planned + (n - 1) * transSafe) / n);

      // tighten once more in case the new s reduces the cap
      transSafe = Math.min(trans, s * 0.8);

      // build the timeline
      let cur = 0;
      this.timeline = state.slides.map((sl, idx) => {
        const overlap = idx < n - 1 ? transSafe : 0;
        const start = cur;
        const end = start + s;
        cur += s - overlap;
        return { i: idx, start, end, dur: s, trans: overlap };
      });

      // make UI show what the file will actually be
      this.total = planned;
      this.totalFrames = Math.ceil(this.total * fps);
      this.totalQuantised = this.totalFrames / fps;
      updateLengthInfo(planned, this.totalQuantised);
    }

    draw(t) {
      const ctx = this.ctx;
      const W = this.canvas.width,
        H = this.canvas.height;

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#0a0f15";
      ctx.fillRect(0, 0, W, H);
      if (!state.slides.length) return;

      let segIdx = 0;
      for (let k = 0; k < this.timeline.length; k++) {
        const s = this.timeline[k];
        if (t >= s.start && t < s.end) {
          segIdx = k;
          break;
        }
        if (t >= this.timeline[this.timeline.length - 1].end) {
          segIdx = this.timeline.length - 1;
          break;
        }
      }
      const seg = this.timeline[segIdx];
      const next = this.timeline[segIdx + 1];

      const fOut = clamp((t - seg.start) / seg.dur, 0, 1);
      this.drawImageKenBurns(
        state.slides[seg.i].img,
        seg.i,
        cubic(fOut),
        parseInt(els.kbIntensity.value, 10) / 100
      );
      this.drawCaption(state.slides[seg.i], fOut, W, H, true);

      if (next && seg.trans > 0) {
        const overlapStart = seg.end - seg.trans;
        const x = clamp((t - overlapStart) / seg.trans, 0, 1);
        const fIn = clamp((t - next.start) / next.dur, 0, 1);
        const curve = applyCurve(x, els.transitionCurve.value);
        const type = els.transitionType.value;

        if (type === "dissolve" || type === "cross") {
          const gamma = type === "dissolve" ? Math.pow(curve, 1.6) : curve;
          ctx.save();
          ctx.globalAlpha = gamma;
          this.drawImageKenBurns(
            state.slides[next.i].img,
            next.i,
            cubic(fIn),
            parseInt(els.kbIntensity.value, 10) / 100
          );
          ctx.restore();
          this.drawCaption(state.slides[next.i], fIn, W, H, false, gamma);
        } else {
          const half = 0.5;
          const outA = 1 - clamp(x / half, 0, 1);
          const inA = clamp((x - half) / half, 0, 1);

          ctx.save();
          ctx.globalAlpha = outA;
          this.drawImageKenBurns(
            state.slides[seg.i].img,
            seg.i,
            cubic(fOut),
            parseInt(els.kbIntensity.value, 10) / 100
          );
          ctx.restore();

          ctx.save();
          ctx.fillStyle = `rgba(0,0,0,${1 - outA - inA})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = inA;
          this.drawImageKenBurns(
            state.slides[next.i].img,
            next.i,
            cubic(fIn),
            parseInt(els.kbIntensity.value, 10) / 100
          );
          ctx.restore();

          this.drawCaption(state.slides[next.i], fIn, W, H, false, inA);
        }
      }
    }

    drawImageKenBurns(img, idx, f, intensity) {
      const ctx = this.ctx;
      const W = this.canvas.width,
        H = this.canvas.height;
      if (!img || !img.width) return;

      const canvasAR = W / H;
      const imgAR = img.width / img.height;
      let dw, dh;
      if (imgAR > canvasAR) {
        dh = H;
        dw = img.width * (H / img.height);
      } else {
        dw = W;
        dh = img.height * (W / img.width);
      }

      const dir = idx % 2 === 0 ? 1 : -1;
      const i = intensity || 0.6;
      const scaleStart = 1.02;
      const scaleEnd = 1.12 * i + 1.02 * (1 - i);
      const scale = lerp(scaleStart, scaleEnd, f);
      const panX = lerp(dir * 0.04, -dir * 0.04, f) * W * i;
      const panY = lerp(-0.02, 0.02, f) * H * i;

      const cw = dw * scale,
        ch = dh * scale;
      const cx = (W - cw) / 2 + panX;
      const cy = (H - ch) / 2 + panY;

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, cx, cy, cw, ch);
      ctx.restore();

      const grd = ctx.createRadialGradient(
        W / 2,
        H / 2,
        Math.min(W, H) * 0.2,
        W / 2,
        H / 2,
        Math.max(W, H) * 0.7
      );
      grd.addColorStop(0, "rgba(0,0,0,0)");
      grd.addColorStop(1, "rgba(0,0,0,0.25)");
      ctx.save();
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    drawCaption(slide, f, W, H, isOutgoing, overrideAlpha) {
      if (!slide.caption) return;
      const ctx = this.ctx;
      const scale = parseInt(els.captionScale.value, 10) / 100;
      const pad = Math.round(H * 0.06);

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 ${Math.round(
        H * 0.06 * scale
      )}px system-ui, Segoe UI, Roboto, sans-serif`;

      const fadeIn = 0.3,
        fadeOut = 0.3;
      const alphaIn = smooth(Math.min(1, f / fadeIn));
      const alphaOut = smooth(Math.min(1, (1 - f) / fadeOut));
      let alpha = Math.min(alphaIn, alphaOut);
      if (typeof overrideAlpha === "number")
        alpha = Math.min(alpha, overrideAlpha);
      if (isOutgoing && alpha < 0.2) alpha = 0.2;

      const yOff = lerp(24, 0, smooth(Math.min(1, f / fadeIn)));

      let drawText = slide.caption;
      if (slide.textPreset === "typeWriter") {
        const letters = Math.max(
          1,
          Math.floor(drawText.length * clamp((f - 0.05) / 0.7, 0, 1))
        );
        drawText = drawText.slice(0, letters);
      }

      let y;
      if (slide.captionPos === "top") y = pad + yOff;
      else if (slide.captionPos === "centre") y = H / 2 + yOff;
      else y = H - pad + yOff;

      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(112,255,248,0.5)";
      ctx.shadowBlur = H * 0.02;
      ctx.fillText(drawText, W / 2, y);
      ctx.shadowColor = "rgba(255,112,249,0.5)";
      ctx.shadowBlur = H * 0.025;
      ctx.fillText(drawText, W / 2, y);
      ctx.lineWidth = Math.max(2, H * 0.004);
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.strokeText(drawText, W / 2, y);
      ctx.restore();
    }

    startPreview() {
      this.buildTimeline();
      if (this.total <= 0) return;
      state.playing = true;
      this.startTs = null;
      this.time = 0;
      const step = (now) => {
        if (!this.startTs) this.startTs = now;
        const dt = (now - this.startTs) / 1000;
        this.startTs = now;
        this.time += dt;
        if (!state.playing || this.time > this.total) {
          state.playing = false;
          cancelAnimationFrame(this.req);
          return;
        }
        this.draw(this.time);
        this.req = requestAnimationFrame(step);
      };
      this.req = requestAnimationFrame(step);
    }

    stop() {
      state.playing = false;
      if (this.req) cancelAnimationFrame(this.req);
      this.req = null;
    }

    async renderToVideo() {
      this.buildTimeline();
      if (this.total <= 0) {
        alert("Please add slides first");
        return;
      }

      // prepare capture and optional audio
      const fps = parseInt(els.fps.value, 10);
      const canvasStream = els.stage.captureStream(fps);

      let mixed;
      if (state.audioEl) {
        try {
          const ctxA = new (window.AudioContext || window.webkitAudioContext)();
          const src = ctxA.createMediaElementSource(state.audioEl);
          const dest = ctxA.createMediaStreamDestination();
          src.connect(dest);
          src.connect(ctxA.destination);
          state.audioEl.currentTime = 0;
          state.audioEl.play();
          mixed = new MediaStream([
            canvasStream.getVideoTracks()[0],
            dest.stream.getAudioTracks()[0],
          ]);
        } catch (err) {
          console.warn("Audio mixing failed, video only", err);
          mixed = canvasStream;
        }
      } else {
        mixed = canvasStream;
      }

      // choose a supported mime
      let mime = "video/webm;codecs=vp9,opus";
      if (!MediaRecorder.isTypeSupported(mime))
        mime = "video/webm;codecs=vp8,opus";
      if (!MediaRecorder.isTypeSupported(mime)) mime = "video/webm";

      // create recorder
      const rec = new MediaRecorder(mixed, {
        mimeType: mime,
        videoBitsPerSecond: Math.min(30000000, state.width * state.height * 3),
      });

      state.chunks = [];
      state.cancelRender = false;
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size) state.chunks.push(e.data);
      };
      const done = new Promise((res) => (rec.onstop = res));
      rec.start();

      // UI
      els.downloadLink.classList.add("disabled");
      els.progressText.textContent = "Rendering";
      els.progressBar.style.width = "0%";

      // frame indexed render loop to avoid drift
      const totalFrames = Number.isFinite(this.totalFrames)
        ? this.totalFrames
        : Math.round(this.total * fps); // change to Math.ceil if you never want to be short

      let k = 0;
      const frameInterval = 1000 / fps;
      let last = performance.now();
      const nextFrame = () =>
        new Promise((r) => requestAnimationFrame(() => r()));

      // clear stage once
      const ctx = this.ctx;
      ctx.fillStyle = "#0a0f15";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      while (k < totalFrames && rec.state === "recording") {
        const now = performance.now();
        const elapsed = now - last;

        if (elapsed >= frameInterval - 0.5) {
          const t = k / fps; // exact timeline time for this frame
          this.draw(t);
          k += 1;
          last += frameInterval;

          const p = Math.min(100, Math.round((k / totalFrames) * 100));
          els.progressBar.style.width = p + "%";
          els.progressText.textContent = `Rendering ${p}% at ${fps} fps`;
        }
        await nextFrame();
      }

      rec.stop();
      await done;
      if (state.audioEl) {
        try {
          state.audioEl.pause();
        } catch {}
      }

      const blob = new Blob(state.chunks, {
        type: rec.mimeType || "video/webm",
      });
      const url = URL.createObjectURL(blob);
      els.downloadLink.href = url;
      els.downloadLink.classList.remove("disabled");
      els.progressText.textContent = "Done";
    }
  }

  const engine = new Engine(els.stage);

  // wire up
  els.fileInput.addEventListener("change", (e) => handleFiles(e.target.files));
  els.musicInput.addEventListener("change", (e) =>
    handleMusic(e.target.files[0])
  );
  els.aspect.addEventListener("change", pickAspectSize);
  els.resolution.addEventListener("change", sizeStage);
  els.fps.addEventListener(
    "change",
    () => (state.fps = parseInt(els.fps.value, 10))
  );
  els.transition.addEventListener("input", computeDurations);
  els.totalMin.addEventListener("input", computeDurations);
  els.totalSec.addEventListener("input", computeDurations);
  els.captionScale.addEventListener("input", () => {});
  els.kbIntensity.addEventListener("input", () => {});
  els.autoDurations.addEventListener("click", (e) => {
    e.preventDefault();
    computeDurations();
  });
  els.fillFromNames.addEventListener("click", (e) => {
    e.preventDefault();
    fillCaptionsFromNames();
  });
  els.clearSlides.addEventListener("click", (e) => {
    e.preventDefault();
    state.slides = [];
    paintSlidesList();
  });
  els.previewBtn.addEventListener("click", (e) => {
    e.preventDefault();
    engine.startPreview();
  });
  els.stopBtn.addEventListener("click", (e) => {
    e.preventDefault();
    engine.stop();
  });
  els.renderBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    await engine.renderToVideo();
  });

  // presets
  els.preset1080.addEventListener("click", (e) => {
    e.preventDefault();
    els.aspect.value = "16:9";
    els.resolution.value = "1920x1080";
    els.fps.value = "30";
    sizeStage();
  });
  els.preset4k.addEventListener("click", (e) => {
    e.preventDefault();
    els.aspect.value = "16:9";
    els.resolution.value = "3840x2160";
    els.fps.value = "30";
    sizeStage();
  });
  els.preset8k.addEventListener("click", (e) => {
    e.preventDefault();
    els.aspect.value = "16:9";
    els.resolution.value = "7680x4320";
    els.fps.value = "30";
    sizeStage();
  });

  // init
  sizeStage();
  paintSlidesList();
})();
