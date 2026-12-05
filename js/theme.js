/* 主题：按本地时间自动切换，同时保留手动切换
   - auto：19:00–07:00 用深色，其余时间用浅色，每分钟自动复查
   - light / dark：手动指定，覆盖时间规则
   - 三种状态循环：自动 → 浅色 → 深色 → 自动 */
(function (global) {
  'use strict';

  var KEY = 'ljb-theme-mode';
  var NIGHT_START = 19;
  var NIGHT_END = 7;
  var MODES = ['auto', 'light', 'dark'];
  var LABEL = { auto: '自动', light: '浅色', dark: '深色' };
  var ICON = { auto: '◐', light: '☀', dark: '☾' };

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function readMode() {
    try {
      var v = localStorage.getItem(KEY);
      if (MODES.indexOf(v) >= 0) return v;
    } catch (e) { /* 隐私模式下可能不可用 */ }
    return 'auto';
  }

  function writeMode(mode) {
    try { localStorage.setItem(KEY, mode); } catch (e) { /* ignore */ }
  }

  function clockTheme() {
    var h = new Date().getHours();
    return (h >= NIGHT_START || h < NIGHT_END) ? 'dark' : 'light';
  }

  function resolve(mode) {
    return mode === 'auto' ? clockTheme() : mode;
  }

  function paint(mode) {
    var theme = resolve(mode);
    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;

    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (btn) {
      var icon = btn.querySelector('.theme-icon');
      var label = btn.querySelector('.theme-label');
      if (icon) icon.textContent = ICON[mode];
      if (label) label.textContent = LABEL[mode];
      var tip = mode === 'auto'
        ? '主题：跟随时间（' + pad(NIGHT_START) + ':00–' + pad(NIGHT_END) + ':00 深色），点击切换'
        : '主题：' + LABEL[mode] + '，点击切换';
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
      btn.setAttribute('data-mode', mode);
    });
  }

  var mode = readMode();

  function setMode(next, remember) {
    mode = MODES.indexOf(next) >= 0 ? next : 'auto';
    if (remember !== false) writeMode(mode);
    paint(mode);
    return mode;
  }

  function cycle() {
    return setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
  }

  // 跟着时间走：每分钟对一次表，标签页切回来时也刷新
  var lastTheme = resolve(mode);
  setInterval(function () {
    var now = resolve(mode);
    if (now !== lastTheme) {
      lastTheme = now;
      paint(mode);
    }
  }, 30 * 1000);

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) paint(mode);
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    e.preventDefault();
    cycle();
  });

  // 首次上色（页面头部的内联脚本已先设过，这里同步按钮文案）
  paint(mode);

  global.Theme = {
    getMode: function () { return mode; },
    getTheme: function () { return resolve(mode); },
    setMode: setMode,
    cycle: cycle,
    NIGHT_START: NIGHT_START,
    NIGHT_END: NIGHT_END
  };
})(window);