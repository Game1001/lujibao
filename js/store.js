/* 数据层
   展示页：读取 data/*.json
   编辑页：只负责生成 JSON 文件（下载），由使用者在本地手动替换，不做任何写入 */
(function (global) {
  'use strict';

  var CACHE_PREFIX = 'cache:';

  /* ---------------- IndexedDB：只用来兜底缓存上次读到的内容 ---------------- */
  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('ljb-blog', 1);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains('kv')) {
          req.result.createObjectStore('kv');
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbGet(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('kv', 'readonly');
        var req = tx.objectStore('kv').get(key);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return undefined; });
  }

  function idbSet(key, value) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    }).catch(function () { return false; });
  }

  /* ---------------- 读取 ---------------- */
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
    // 1. 同目录 fetch（本地服务或线上）
    try {
      var res = await fetch('data/' + name, { cache: 'no-cache' });
      if (res.ok) {
        var body = await res.text();
        var obj = JSON.parse(body);
        idbSet(CACHE_PREFIX + name, body);
        return { data: obj, source: 'fetch' };
      }
    } catch (e) { /* file:// 打开时会被拦，走缓存 */ }

    // 2. 本地缓存的上一份
    var cached = await idbGet(CACHE_PREFIX + name);
    if (cached) {
      try {
        return { data: JSON.parse(cached), source: 'cache' };
      } catch (e) { /* ignore */ }
    }
    return { data: null, source: 'none' };
  }

  // 保存 = 生成文件，交给使用者自己放到 data/ 目录
  async function saveJSON(name, data) {
    var text = JSON.stringify(data, null, 2) + '\n';
    download(name, text);
    idbSet(CACHE_PREFIX + name, text);
    return { ok: true, method: 'download', fileName: name };
  }

  /* ---------------- 数据结构 ---------------- */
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