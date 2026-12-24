/* Motion Studio on snicker-kit, the shared snicker02 desktop controls (its own copy in kit/, with the Simple / My setup / Full setups). Every panel
   section becomes a kit section (a floating palette on desktop, a tab on phones); the kit turns its sliders, toggles,
   lists and colours into compact fields that drive the original inputs, so main.js keeps working as it is.
   MIT License, Copyright (c) 2026 Brad Stefanov (snicker02) */
const $ = (id) => document.getElementById(id);

function save(canvas, o) {
  return new Promise((res, rej) => canvas.toBlob((b) => {
    if (!b) { rej(new Error('encode failed')); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'motion-studio.' + o.ext;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); res();
  }, o.mime, o.quality));
}

function start() {
  if (!window.SnickerKit) {
    document.body.insertAdjacentHTML('afterbegin', '<p style="padding:30px;font:15px system-ui;color:#ddd;background:#111;margin:0">The controls (kit/snicker-kit.js) did not load.</p>');
    return;
  }
  const M = window.motionStudio;
  const ICONS = { time: 'anim', flow: 'warp', depth: 'camera', light: 'light', pins: 'pin', particles: 'sparkle',
    fog: 'ghost', rays: 'light', glitch: 'post', brush: 'brush', video: 'render' };
  const sections = [...document.querySelectorAll('#panel > section.sec')].map((s) => ({
    id: s.dataset.sec, title: s.querySelector('h3').textContent.trim(), icon: ICONS[s.dataset.sec] || 'dot', el: s,
  }));
  // what Simple and My setup show: fields and button rows carry their own names (main.js)
  const B = M.pic.btn, on = 'On the picture', TOP = 'Top bar';
  // Save in Simple asks one thing: the moving picture or a still one
  const strip = document.createElement('div'); strip.className = 'sb-strip'; strip.hidden = true; $('view').append(strip);
  const size = (long, even) => { const a = M.aspect(), w = a >= 1 ? long : long * a, h = a >= 1 ? long / a : long, r = (v) => (even ? 2 * Math.round(v / 2) : Math.round(v)); return [r(w), r(h)]; };
  const choice = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { strip.hidden = true; if (fn) fn(); }; strip.append(b); };
  choice('Save video', () => M.recordVideo('mp4', ...size(1920, true)));
  choice('Save picture', async () => { const [w, h] = size(2880); try { await save(await M.renderStill(w, h), { ext: 'png', mime: 'image/png' }); kit.toast('Saved ' + w + ' × ' + h); } catch (e) { kit.toast('Saving did not work: ' + e.message); } });
  choice('Cancel');
  for (const t of ['pointerdown', 'wheel', 'dblclick']) strip.addEventListener(t, (e) => e.stopPropagation());
  const levels = {
    simple: ['top.undo', 'top.export', 'bar.photo', 'bar.looks', 'bar.more', 'bar.evolve', 'bar.surprise', 'bar.play', 'bar.view'],
    labels: { export: 'Save' },
    save: () => { strip.hidden = !strip.hidden; },
    items: [
      { id: 'bar.photo', label: 'Your photo', group: on, tip: 'Pick a photo to bring to life', els: [B.photo] },
      { id: 'bar.looks', label: 'Looks', group: on, tip: 'Ready-made movements, shown on your photo', els: [B.looks] },
      { id: 'bar.more', label: 'More like this', group: on, tip: 'Eight variations to pick from', els: [B.more] },
      { id: 'bar.evolve', label: 'Evolve', group: on, tip: 'Change it a little', els: [B.evolve] },
      { id: 'bar.surprise', label: 'Surprise me', group: on, tip: 'A brand-new movement', els: [B.surprise] },
      { id: 'bar.play', label: 'Play and pause', group: on, tip: 'Stops the movement', els: [B.play] },
      { id: 'bar.view', label: 'Reset view', group: on, tip: 'Shows once you have zoomed in', els: [B.view] },
      { id: 'hint', label: 'What dragging does', group: on, tip: 'In the corner', els: [$('hint')] },
      { id: 'top.modes', label: 'View, Mask, Depth, Pins', group: TOP, tip: 'Paint what moves, paint the depth map, place pins', els: [$('modeSeg')] },
      { id: 'top.master', label: 'Animations on and off', group: TOP, tip: 'All of them at once', els: [$('btnMaster')] },
      { id: 'top.play', label: 'Pause', group: TOP, tip: 'The same as on the picture', els: [$('btnPlay')] },
      { id: 'top.guide', label: 'Guide', group: TOP, tip: 'How to use the current mode', els: [$('btnHelp')] },
    ],
    note: false,   // a look sets dozens of values: "hidden in use" would always be on
    onChange: () => { strip.hidden = true; M.shown(); },
  };
  const kit = window.SnickerKit.create({
    app: 'Motion Studio', levels, version: M.VERSION,
    viewer: $('view'),
    sections,
    presets: Object.keys(M.PRESETS).map((name) => ({ name, run: () => M.applyPreset(name) })), presetFiles: false,
    history: { undo: () => M.undo(), redo: () => M.redo(), state: () => ({ undo: M.canUndo(), redo: M.canRedo() }), keys: false },
    actions: {
      open: () => M.open(),
      random: () => M.randomize(),
      reset: () => M.resetAll(),
      shelf: window.SnickerShelf ? () => $('shelfBtn').click() : null,
    },
    export: {
      formats: ['png', 'jpg', 'webp'], maxSize: 8192,
      source: () => M.size(),
      aspect: () => M.aspect(),
      run: async (o) => {
        try { await save(await M.renderStill(o.w, o.h), o); kit.toast('Saved ' + o.w + ' × ' + o.h); }
        catch (e) { kit.toast('Export failed: ' + e.message); }
      },
      extra: [
        { label: 'Record loop · MP4', run: (o) => M.recordVideo('mp4', o.w, o.h) },
        { label: 'Record loop · WebM', run: (o) => M.recordVideo('webm', o.w, o.h) },
      ],
    },
    keys: [['1 – 4', 'View / Mask / Depth / Pins mode'], ['Space', 'Play / pause'], ['M', 'All animations on / off'],
      ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'], ['Wheel / pinch', 'Zoom the picture'], ['Right-drag / two fingers', 'Pan']],
    about: 'Turns a still photo into a seamless looping animation. Flow warp, depth parallax, puppet pins, relief lighting, particles, fog, rays and glitch all repeat a whole number of times per loop, so an exported loop has no seam. Paint a warp mask to choose what moves, and a depth map for 3D parallax. Created with help from Claude AI.',
  });
  window.__kit = kit;
  M.onHistory(() => kit.syncHistory());
  M.setToast((m) => kit.toast(m));
  ['modeSeg', 'btnMaster', 'btnPlay', 'btnHelp'].forEach((id) => kit.addTop($(id)));
  document.body.append($('tut'));   // the guide floats above the kit's palettes
  $('top').hidden = true; $('app').hidden = true;
  kit.syncHistory(); M.shown();
}
(function wait(n) { if (window.motionStudio || n > 400) start(); else setTimeout(() => wait(n + 1), 25); })(0);
