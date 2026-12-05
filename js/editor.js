/* 编辑后台逻辑：编辑文章与站点信息，写回 data/*.json */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var app = {
    site: Object.assign({}, BlogStore.DEFAULT_SITE),
    list: [],
    current: null,
    isNew: true,
    dirty: false,
    view: 'split'
  };

  /* ---------------- 小工具 ---------------- */
  function toast(msg, isError) {
    var box = $('toast');
    box.textContent = msg;
    box.classList.toggle('is-error', !!isError);
    box.hidden = false;
    requestAnimationFrame(function () { box.classList.add('is-show'); });
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      box.classList.remove('is-show');
      setTimeout(function () { box.hidden = true; }, 260);
    }, isError ? 4200 : 2600);
  }

  function localISO(date) {
    // 用本地中午 12 点生成时间，避免时区换算把日期挪走
    var d = date || new Date();
    var local = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
    return local.toISOString();
  }

  function toDateInput(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d)) d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function parseTags(text) {
    var out = [];
    String(text || '').split(/[,，、;；]+/).forEach(function (t) {
      t = t.trim().replace(/^#/, '');
      if (t && out.indexOf(t) === -1) out.push(t);
    });
    return out;
  }

  function genId() {
    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return 'a-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
      Math.random().toString(36).slice(2, 6);
  }

  function shortDate(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '—';
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }

  /* ---------------- 状态 ---------------- */
  function setDirty(v) {
    app.dirty = v;
    var hint = $('statusHint');
    hint.textContent = v ? '有未保存的修改' : 'Ctrl + S 保存';
    hint.classList.toggle('is-dirty', v);
  }

  function setDirState(label) {
    var el = $('dirState');
    if (label) {
      el.textContent = '已连接 ' + label;
      el.classList.add('is-on');
      $('connectBtn').textContent = '更换目录';
    } else {
      el.textContent = BlogStore.canUseFS() ? '未连接数据目录' : '浏览器不支持直接写入';
      el.classList.remove('is-on');
    }
  }

  /* ---------------- 侧栏 ---------------- */
  function renderSide() {
    var box = $('sideList');
    box.innerHTML = '';
    var list = app.list.slice().sort(function (a, b) {
      return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
    });
    $('sideCount').textContent = list.length ? list.length + ' 篇' : '';

    if (!list.length) {
      var tip = document.createElement('p');
      tip.className = 'empty';
      tip.style.fontSize = '13px';
      tip.style.padding = '20px 8px';
      tip.textContent = '还没有文章';
      box.appendChild(tip);
      return;
    }

    list.forEach(function (a) {
      var item = document.createElement('div');
      item.className = 'side-item' +
        (app.current && !app.isNew && app.current.id === a.id ? ' is-active' : '');

      var title = document.createElement('div');
      title.className = 'side-title';
      title.textContent = a.title || '未命名';
      item.appendChild(title);

      var meta = document.createElement('div');
      meta.className = 'side-meta';
      var date = document.createElement('span');
      date.textContent = shortDate(a.updatedAt || a.createdAt);
      meta.appendChild(date);
      if (a.draft) {
        var badge = document.createElement('span');
        badge.className = 'badge-draft';
        badge.textContent = '草稿';
        meta.appendChild(badge);
      }
      if (a.pinned) {
        var pin = document.createElement('span');
        pin.className = 'badge-pin';
        pin.textContent = '★';
        meta.appendChild(pin);
      }
      item.appendChild(meta);

      item.addEventListener('click', function () { selectArticle(a.id); });
      box.appendChild(item);
    });
  }

  /* ---------------- 表单填充 / 读取 ---------------- */
  function fillForm(a) {
    $('postPane').hidden = false;
    $('sitePane').hidden = true;

    var article = a || {
      id: '', title: '', summary: '', tags: [], content: '',
      draft: false, pinned: false, createdAt: localISO(), updatedAt: localISO()
    };

    $('titleInput').value = article.title || '';
    $('tagInput').value = (article.tags || []).join(', ');
    $('dateInput').value = toDateInput(article.createdAt);
    $('draftInput').checked = !!article.draft;
    $('pinInput').checked = !!article.pinned;
    $('summaryInput').value = article.summary || '';
    $('contentInput').value = article.content || '';
    $('idHint').textContent = article.id ? 'id: ' + article.id : '新文章（保存后生成 id）';
    $('crumb').textContent = article.title || '新文章';
    $('deleteBtn').disabled = !article.id;

    renderPreview();
    setDirty(false);
    updateCrumb();
  }

  function readForm() {
    var content = $('contentInput').value;
    var dateVal = $('dateInput').value;
    var createdAt = app.current && app.current.createdAt ? app.current.createdAt : localISO();
    if (dateVal) {
      var parts = dateVal.split('-').map(Number);
      createdAt = localISO(new Date(parts[0], parts[1] - 1, parts[2]));
    }
    return {
      id: (app.current && app.current.id) || genId(),
      title: $('titleInput').value.trim(),
      summary: $('summaryInput').value.trim() || Markdown.excerpt(content, 80),
      tags: parseTags($('tagInput').value),
      draft: $('draftInput').checked,
      pinned: $('pinInput').checked,
      createdAt: createdAt,
      updatedAt: new Date().toISOString(),
      content: content
    };
  }

  function updateCrumb() {
    $('crumb').textContent = $('titleInput').value.trim() || '新文章';
  }

  function renderPreview() {
    $('preview').innerHTML = Markdown.render($('contentInput').value);
  }

  var previewTimer = null;
  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 120);
  }

  /* ---------------- 选择 / 新建 ---------------- */
  function confirmDiscard() {
    return !app.dirty || confirm('当前有未保存的修改，确定放弃吗？');
  }

  function selectArticle(id) {
    if (app.current && !app.isNew && app.current.id === id) {
      $('sitePane').hidden = true;
      $('postPane').hidden = false;
      updateCrumb();
      renderSide();
      return;
    }
    if (!confirmDiscard()) return;
    var found = app.list.filter(function (a) { return a.id === id; })[0];
    if (!found) return;
    app.current = found;
    app.isNew = false;
    fillForm(found);
    renderSide();
  }

  function newArticle() {
    if (!confirmDiscard()) return;
    app.current = null;
    app.isNew = true;
    fillForm(null);
    $('titleInput').focus();
    renderSide();
  }

  /* ---------------- 保存 ---------------- */
  function persist() {
    return BlogStore.saveArticles({
      updatedAt: new Date().toISOString(),
      articles: app.list
    }).then(function (res) {
      return res;
    });
  }

  function saveArticle() {
    var article = readForm();
    if (!article.title) {
      toast('先给文章起个标题吧', true);
      $('titleInput').focus();
      return;
    }

    var idx = -1;
    for (var i = 0; i < app.list.length; i++) {
      if (app.list[i].id === article.id) { idx = i; break; }
    }
    if (idx >= 0) app.list[idx] = article;
    else app.list.unshift(article);

    app.current = article;
    app.isNew = false;
    $('idHint').textContent = 'id: ' + article.id;
    $('deleteBtn').disabled = false;

    persist().then(function (res) {
      setDirty(false);
      renderSide();
      updateCrumb();
      if (res.method === 'dir') {
        toast('已写入 data/articles.json');
      } else {
        toast('浏览器不支持直接写文件，已下载 articles.json，请覆盖到项目 data 目录');
      }
    }).catch(function (err) {
      toast('保存失败：' + (err && err.message || err), true);
    });
  }

  function deleteArticle() {
    if (!app.current || app.isNew) return;
    if (!confirm('确定删除《' + ($('titleInput').value || '未命名') + '》吗？删除后会立即写回数据文件。')) return;

    var id = app.current.id;
    app.list = app.list.filter(function (a) { return a.id !== id; });

    persist().then(function () {
      toast('已删除');
      app.current = null;
      app.isNew = true;
      if (app.list.length) {
        app.current = app.list[0];
        app.isNew = false;
        fillForm(app.current);
      } else {
        fillForm(null);
      }
      renderSide();
    });
  }

  /* ---------------- 站点设置 ---------------- */
  function fillSiteForm() {
    var s = app.site;
    $('siteName').value = s.name || '';
    $('siteTitle').value = s.title || '';
    $('siteSubtitle').value = s.subtitle || '';
    $('siteAuthor').value = s.author || '';
    $('siteFooter').value = s.footer || '';
    $('siteLinks').value = (s.links || []).map(function (l) {
      return (l.label || '') + ' ' + (l.url || '');
    }).join('\n');
  }

  function saveSite() {
    var links = [];
    $('siteLinks').value.split('\n').forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var m = line.match(/^(\S+)\s+(\S+)$/);
      if (m) links.push({ label: m[1], url: m[2] });
      else if (/^https?:\/\//i.test(line)) links.push({ label: line, url: line });
    });

    var site = {
      name: $('siteName').value.trim(),
      title: $('siteTitle').value.trim(),
      subtitle: $('siteSubtitle').value.trim(),
      author: $('siteAuthor').value.trim(),
      footer: $('siteFooter').value.trim(),
      links: links
    };

    BlogStore.saveSite(site).then(function (res) {
      app.site = site;
      $('siteStatus').textContent = res.method === 'dir'
        ? '已写入 data/site.json · ' + new Date().toLocaleTimeString()
        : '已下载 site.json，请覆盖到 data 目录';
      toast(res.method === 'dir' ? '站点设置已保存' : '已下载 site.json，请覆盖到项目 data 目录');
    }).catch(function (err) {
      toast('保存失败：' + (err && err.message || err), true);
    });
  }

  function showSitePane() {
    if (!confirmDiscard()) return;
    $('postPane').hidden = true;
    $('sitePane').hidden = false;
    $('crumb').textContent = '站点设置';
    fillSiteForm();
  }

  function showPostPane() {
    if (app.current) fillForm(app.current);
    else fillForm(null);
    $('sitePane').hidden = true;
    $('postPane').hidden = false;
  }

  /* ---------------- 数据加载 ---------------- */
  function loadAll() {
    return Promise.all([BlogStore.readSite(), BlogStore.readArticles()]).then(function (res) {
      app.site = res[0].site;
      app.list = res[1].data.articles;
      fillSiteForm();
      renderSide();

      if (app.list.length) {
        app.current = app.list[0];
        app.isNew = false;
        fillForm(app.current);
        renderSide();
      } else {
        fillForm(null);
      }

      if (res[1].source === 'none') {
        toast('没读到 data/articles.json：请用本地服务打开（preview.bat），或点「导入 JSON」手动载入', true);
      } else if (res[1].source === 'cache') {
        toast('当前是本地缓存副本，连接数据目录后可读到真实文件');
      }
    });
  }

  /* ---------------- 事件绑定 ---------------- */
  $('newBtn').addEventListener('click', newArticle);
  $('saveBtn').addEventListener('click', saveArticle);
  $('deleteBtn').addEventListener('click', deleteArticle);
  $('siteBtn').addEventListener('click', showSitePane);
  $('saveSiteBtn').addEventListener('click', saveSite);

  $('postPane').addEventListener('click', function (e) {
    if ($('sitePane').hidden) return;
    if (e.target.closest('button')) return;
    $('sitePane').hidden = true;
    $('postPane').hidden = false;
    updateCrumb();
  });

  ['titleInput', 'tagInput', 'summaryInput', 'contentInput', 'dateInput'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      setDirty(true);
      if (id === 'titleInput') updateCrumb();
      if (id === 'contentInput') schedulePreview();
    });
    $(id).addEventListener('change', function () { setDirty(true); });
  });

  ['draftInput', 'pinInput'].forEach(function (id) {
    $(id).addEventListener('change', function () { setDirty(true); });
  });

  $('viewTabs').addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    app.view = btn.dataset.view;
    Array.prototype.forEach.call($('viewTabs').children, function (b) {
      b.classList.toggle('is-active', b === btn);
    });
    $('workbench').className = 'workbench view-' + app.view;
    if (app.view === 'preview') renderPreview();
  });

  $('connectBtn').addEventListener('click', function () {
    if (app.dirty && !confirm('连接目录后会重新读取文件，当前未保存的修改会丢失，继续吗？')) return;
    BlogStore.connect().then(function (label) {
      setDirState(label);
      setDirty(false);
      return loadAll().then(function () {
        toast('已连接 ' + label + '，保存将直接写入文件');
      });
    }).catch(function (err) {
      if (err && (err.name === 'AbortError')) return;
      toast(err && err.message || '连接失败', true);
    });
  });

  $('importBtn').addEventListener('click', function () { $('importFile').click(); });

  $('importFile').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var arr = Array.isArray(data) ? data : data.articles;
        if (!Array.isArray(arr)) throw new Error('文件里没有 articles 数组');
        if (!confirm('导入 ' + arr.length + ' 篇文章？当前列表会被替换。')) return;
        app.list = arr.map(function (a, i) {
          return Object.assign({ tags: [] }, a, { id: a.id || ('a-import-' + i) });
        });
        app.current = app.list[0] || null;
        app.isNew = !app.current;
        fillForm(app.current);
        renderSide();
        setDirty(true);
        toast('已导入，点保存写入文件');
      } catch (err) {
        toast('解析失败：' + err.message, true);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });

  $('exportBtn').addEventListener('click', function () {
    BlogStore.download('articles.json', JSON.stringify({
      updatedAt: new Date().toISOString(),
      articles: app.list
    }, null, 2) + '\n');
    setTimeout(function () {
      BlogStore.download('site.json', JSON.stringify(app.site, null, 2) + '\n');
    }, 700);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!$('sitePane').hidden) saveSite();
      else saveArticle();
    }
  });

  window.addEventListener('beforeunload', function (e) {
    if (!app.dirty) return;
    e.preventDefault();
    e.returnValue = '';
  });

  /* ---------------- 启动 ---------------- */
  BlogStore.restore().then(function (label) {
    if (label) setDirState(label);
    return loadAll();
  }).catch(function (err) {
    toast('加载失败：' + (err && err.message || err), true);
  });
})();