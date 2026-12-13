// The game renders every screen inside #app. Keep the audio graph outside it.
(() => {
  const root = new URL("audio/", document.currentScript.src);
  const storageKey = "magul.audio.v1";
  const defaults = { music: 25, effects: 60, musicOn: true, effectsOn: true };
  const settings = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const [key, value] of Object.entries(defaults)) {
      const stored = saved?.[key];
      if (typeof stored !== typeof value) continue;
      settings[key] = typeof stored === "number" ? Math.max(0, Math.min(100, stored)) : stored;
    }
  } catch {}

  const music = new Audio();
  music.loop = true;
  music.preload = "none";
  const buffers = new Map();
  const lastPlayed = new Map();
  const voices = new Set();
  let context, musicGain, effectsGain, pauseTimer;
  let activated = false, musicFailed = false, musicNeedsFade = false;
  let leaving = false, primed = false;
  let lifecycle = 0;
  const foreground = () => !leaving && !document.hidden;
  const musicWanted = () => activated && foreground() && settings.musicOn && settings.music > 0 && !musicFailed;

  music.addEventListener("error", () => { musicFailed = true; });
  music.addEventListener("playing", () => {
    if (!musicGain || !musicNeedsFade) return;
    musicNeedsFade = false;
    if (!musicWanted()) return;
    musicGain.gain.cancelScheduledValues(context.currentTime);
    musicGain.gain.setValueAtTime(0, context.currentTime);
    applyGain(musicGain, settings.music / 100);
  });

  function applyGain(node, value) {
    const now = context.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(value, now, 0.045);
  }

  function syncMusic() {
    clearTimeout(pauseTimer);
    const wanted = musicWanted();
    const volume = wanted ? settings.music / 100 : 0;
    if (musicGain) applyGain(musicGain, wanted && (music.paused || musicNeedsFade) ? 0 : volume);
    else {
      music.volume = volume;
      music.muted = !wanted;
    }
    if (!wanted) {
      if (!foreground() || !musicGain) music.pause();
      else if (!music.paused) pauseTimer = setTimeout(() => {
        if (!musicWanted()) music.pause();
      }, 230);
      return;
    }
    if (!music.getAttribute("src")) music.src = new URL("bgm/bgm_magul.mp3?v=original_score", root);
    if (music.paused) {
      musicNeedsFade = Boolean(musicGain);
      music.play().catch(() => {});
    }
  }

  function load(name) {
    if (!buffers.has(name)) {
      buffers.set(name, fetch(new URL("sfx/" + name + ".mp3", root))
        .then(response => {
          if (!response.ok) throw new Error("Sound asset unavailable");
          return response.arrayBuffer();
        })
        .then(data => context.decodeAudioData(data))
        .catch(() => null));
    }
    return buffers.get(name);
  }

  function activate() {
    if (!foreground()) return;
    activated = true;
    if (!context) {
      try {
        const AudioGraph = window.AudioContext || window.webkitAudioContext;
        context = new AudioGraph();
        effectsGain = context.createGain();
        effectsGain.gain.value = settings.effectsOn ? settings.effects / 100 : 0;
        effectsGain.connect(context.destination);
        const gain = context.createGain();
        gain.gain.value = 0;
        gain.connect(context.destination);
        context.createMediaElementSource(music).connect(gain);
        musicGain = gain;
      } catch {}
    }
    if (context && context.state !== "running") context.resume().catch(() => {});
    syncMusic();
    preload();
  }

  function preload() {
    if (!primed && effectsGain && settings.effectsOn && settings.effects > 0) {
      primed = true;
      for (const name of ["click", "dice", "sword", "impact", "paper", "encounter"]) load(name);
    }
  }

  async function play(name, level = 1, rate = 1) {
    if (!activated || !effectsGain || !foreground() || !settings.effectsOn || !settings.effects) return;
    const started = performance.now();
    if (started - (lastPlayed.get(name) ?? -Infinity) < 75) return;
    lastPlayed.set(name, started);
    const version = lifecycle;
    const buffer = await load(name);
    if (!buffer || version !== lifecycle || !foreground() || !settings.effectsOn || !settings.effects ||
        context.state !== "running" || performance.now() - started > 450 || voices.size >= 8) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate * (0.98 + Math.random() * 0.04);
    gain.gain.value = level;
    source.connect(gain);
    gain.connect(effectsGain);
    voices.add(source);
    source.onended = () => {
      voices.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start();
  }

  function stopEffects() {
    lifecycle++;
    for (const source of voices) source.stop();
    voices.clear();
  }

  function visibilityChanged() {
    if (!activated) return;
    if (!foreground()) stopEffects();
    else if (context && context.state !== "running") context.resume().catch(() => {});
    syncMusic();
  }

  document.addEventListener("pointerdown", event => {
    if (event.isTrusted && event.pointerType === "mouse") activate();
  }, true);
  document.addEventListener("pointerup", event => {
    if (event.isTrusted && event.pointerType !== "mouse") activate();
  }, true);
  document.addEventListener("keydown", event => {
    if (event.isTrusted && !event.repeat) activate();
  }, true);
  document.addEventListener("click", event => {
    if (!event.isTrusted) return;
    activate();
    const target = event.target.closest("button, summary");
    if (target?.closest("#app") && !target.disabled &&
        !target.closest('[aria-disabled="true"]') &&
        !target.matches('[data-act], [aria-haspopup="dialog"], [data-battle-status]')) play("click", 0.68);
  }, true);
  document.addEventListener("visibilitychange", visibilityChanged);
  window.addEventListener("pagehide", () => { leaving = true; visibilityChanged(); });
  window.addEventListener("pageshow", () => { leaving = false; visibilityChanged(); });

  function bindSettings(form) {
    function render() {
      for (const key of ["music", "effects"]) {
        form.elements[key].value = settings[key];
        form.elements[key + "On"].checked = settings[key + "On"];
        form.elements[key + "Value"].value = settings[key] + "%";
      }
    }
    render();
    form.addEventListener("input", event => {
      const input = event.target;
      if (!Object.hasOwn(defaults, input.name)) return;
      settings[input.name] = input.type === "checkbox" ? input.checked : input.valueAsNumber;
      try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch {}
      render();
      if (effectsGain) applyGain(effectsGain, settings.effectsOn ? settings.effects / 100 : 0);
      if (!settings.effectsOn || !settings.effects) stopEffects();
      preload();
      syncMusic();
    });
    form.elements.effects.addEventListener("change", () => play("click", 0.68));
    form.elements.effectsOn.addEventListener("change", () => play("click", 0.68));
  }

  window.MagulAudio = { play, bindSettings };
})();
