/* Motion Studio on snicker-kit, the shared snicker02 desktop controls (loaded from the site root). Every panel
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
    document.body.insertAdjacentHTML('afterbegin', '<p style="padding:30px;font:15px system-ui;color:#ddd;background:#111;margin:0">The shared controls (snicker-kit.js) did not load from snicker02.github.io.</p>');
    return;
  }
  const M = window.motionStudio;
  const ICONS = { time: 'anim', flow: 'warp', depth: 'camera', light: 'light', pins: 'pin', particles: 'sparkle',
    fog: 'ghost', rays: 'light', glitch: 'post', brush: 'brush', video: 'render' };
  const sections = [...document.querySelectorAll('#panel > section.sec')].map((s) => ({
    id: s.dataset.sec, title: s.querySelector('h3').textContent.trim(), icon: ICONS[s.dataset.sec] || 'dot', el: s,
  }));
  const kit = window.SnickerKit.create({
    app: 'Motion Studio', version: M.VERSION,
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
  kit.syncHistory();
}
(function wait(n) { if (window.motionStudio || n > 400) start(); else setTimeout(() => wait(n + 1), 25); })(0);
