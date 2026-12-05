/* 数据层：静态页面读写 data/*.json
   优先使用 File System Access API 直接写项目文件；
   浏览器不支持或未授权时，退化为「下载 JSON 文件」手动覆盖。 */
(function (global) {
  'use strict';

  var DB_NAME = 'ljb-blog';
  var DB_STORE = 'kv';
  var DIR_KEY = 'data-dir';
  var CACHE_PREFIX = 'cache:';

  var state = { handle: null, label: '' };

  /* ---------------- IndexedDB 小工具（保存目录句柄与缓存） ---------------- */
  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(DB_STORE)) {
          req.result.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbGet(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return undefined; });
  }

  function idbSet(key, value) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(value, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    }).catch(function () { return false; });
  }

  /* ---------------- 目录连接 ---------------- */
  function canUseFS() {
    return typeof global.showDirectoryPicker === 'function' && global.isSecureContext !== false;
  }

  async function ensurePermission(handle) {
    var opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    if ((await handle.requestPermission(opts)) === 'granted') return true;
    return false;
  }

  async function resolveDataDir(root) {
    try {
      var sub = await root.getDirectoryHandle('data');
      return { handle: sub, label: root.name + '/data' };
    } catch (e) {
      return { handle: root, label: root.name };
    }
  }

  async function connect() {
    if (!canUseFS()) {
      throw new Error('当前浏览器不支持直接写文件，请用 Edge / Chrome 打开，或使用「下载 JSON」方式。');
    }
    var root = await global.showDirectoryPicker({ id: 'ljb-blog-data', mode: 'readwrite' });
    if (!(await ensurePermission(root))) {
      throw new Error('没有获得写入权限。');
    }
    var resolved = await resolveDataDir(root);
    await ensurePermission(resolved.handle);
    state.handle = resolved.handle;
    state.label = resolved.label;
    await idbSet(DIR_KEY, root);
    return state.label;
  }

  async function restore() {
    var root = await idbGet(DIR_KEY);
    if (!root) return '';
    try {
      var opts = { mode: 'readwrite' };
      // 页面加载时只复用已授权过的句柄，不弹权限框
      if ((await root.queryPermission(opts)) !== 'granted') return '';
      var resolved = await resolveDataDir(root);
      state.handle = resolved.handle;
      state.label = resolved.label;
      return state.label;
    } catch (e) {
      return '';
    }
  }

  function disconnect() {
    state.handle = null;
    state.label = '';
    idbSet(DIR_KEY, null);
  }

  /* ---------------- 读写 ---------------- */
  async function readFromDir(name) {
    if (!state.handle) return null;
    try {
      var fh = await state.handle.getFileHandle(name);
      var file = await fh.getFile();
      return await file.text();
    } catch (e) {
      return null;
    }
  }

  async function writeToDir(name, text) {
    var fh = await state.handle.getFileHandle(name, { create: true });
    var w = await fh.createWritable();
    await w.write(text);
    await w.close();
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  async function readJSON(name) {
    // 1. 已连接的目录
    if (state.handle) {
      var text = await readFromDir(name);
      if (text) {
        try {
          var parsed = JSON.parse(text);
          idbSet(CACHE_PREFIX + name, text);
          return { data: parsed, source: 'dir' };
        } catch (e) { /* 文件坏了就继续往下找 */ }
      }
    }
    // 2. 同目录 fetch（http 服务或 GitHub Pages）
    try {
      var res = await fetch('data/' + name, { cache: 'no-cache' });
      if (res.ok) {
        var body = await res.text();
        var obj = JSON.parse(body);
        idbSet(CACHE_PREFIX + name, body);
        return { data: obj, source: 'fetch' };
      }
    } catch (e) { /* file:// 打开时会被拦，走缓存 */ }
    // 3. 本地缓存兜底
    var cached = await idbGet(CACHE_PREFIX + name);
    if (cached) {
      try {
        return { data: JSON.parse(cached), source: 'cache' };
      } catch (e) { /* ignore */ }
    }
    return { data: null, source: 'none' };
  }

  async function saveJSON(name, data) {
    var text = JSON.stringify(data, null, 2) + '\n';
    if (state.handle) {
      try {
        await writeToDir(name, text);
        idbSet(CACHE_PREFIX + name, text);
        return { ok: true, method: 'dir' };
      } catch (e) {
        // 权限失效时退回下载
      }
    }
    download(name, text);
    idbSet(CACHE_PREFIX + name, text);
    return { ok: true, method: 'download' };
  }

  /* ---------------- 业务方法 ---------------- */
  var DEFAULT_SITE = {
    name: '我的博客',
    title: '我的博客',
    subtitle: '记录一些想法。',
    author: '',
    footer: '',
    links: []
  };

  function normalizeSite(site) {
    var out = Object.assign({}, DEFAULT_SITE, site || {});
    if (!Array.isArray(out.links)) out.links = [];
    return out;
  }

  function normalizeArticles(data) {
    var list = data && Array.isArray(data.articles) ? data.articles : [];
    list = list.filter(function (a) { return a && a.title; }).map(function (a, idx) {
      return {
        id: a.id || 'a-' + Date.now() + '-' + idx,
        title: a.title || '未命名',
        summary: a.summary || '',
        tags: Array.isArray(a.tags) ? a.tags : [],
        draft: !!a.draft,
        pinned: !!a.pinned,
        createdAt: a.createdAt || new Date().toISOString(),
        updatedAt: a.updatedAt || a.createdAt || new Date().toISOString(),
        content: a.content || ''
      };
    });
    return {
      updatedAt: (data && data.updatedAt) || new Date().toISOString(),
      articles: list
    };
  }

  global.BlogStore = {
    canUseFS: canUseFS,
    connect: connect,
    restore: restore,
    disconnect: disconnect,
    hasDir: function () { return !!state.handle; },
    dirLabel: function () { return state.label; },
    readSite: function () {
      return readJSON('site.json').then(function (r) {
        return { site: normalizeSite(r.data), source: r.source };
      });
    },
    readArticles: function () {
      return readJSON('articles.json').then(function (r) {
        return { data: normalizeArticles(r.data), source: r.source };
      });
    },
    saveSite: function (site) { return saveJSON('site.json', normalizeSite(site)); },
    saveArticles: function (data) { return saveJSON('articles.json', normalizeArticles(data)); },
    download: download,
    DEFAULT_SITE: DEFAULT_SITE
  };
})(window);