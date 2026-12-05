/* 展示页逻辑：读取 data/*.json，渲染列表与文章详情 */
(function () {
  'use strict';

  var state = {
    site: Object.assign({}, BlogStore.DEFAULT_SITE),
    list: [],
    q: '',
    tag: ''
  };

  var el = {
    brandMark: document.getElementById('brandMark'),
    brandName: document.getElementById('brandName'),
    siteTitle: document.getElementById('siteTitle'),
    siteSub: document.getElementById('siteSub'),
    postCount: document.getElementById('postCount'),
    lastUpdate: document.getElementById('lastUpdate'),
    list: document.getElementById('postList'),
    empty: document.getElementById('emptyState'),
    search: document.getElementById('searchInput'),
    tagFilter: document.getElementById('tagFilter'),
    tagBlock: document.getElementById('tagBlock'),
    recentList: document.getElementById('recentList'),
    notice: document.getElementById('notice'),
    listPage: document.getElementById('list'),
    footerText: document.getElementById('footerText'),
    articleView: document.getElementById('articleView'),
    articleTitle: document.getElementById('articleTitle'),
    articleMeta: document.getElementById('articleMeta'),
    articleBody: document.getElementById('articleBody')
  };

  /* ---------- 工具 ---------- */
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return { md: '--', year: '' };
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return {
      md: p(d.getMonth() + 1) + '-' + p(d.getDate()),
      year: String(d.getFullYear()),
      full: d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'
    };
  }

  function published() {
    return state.list
      .filter(function (a) { return !a.draft; })
      .sort(function (a, b) {
        if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
        return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      });
  }

  function visible() {
    var q = state.q.trim().toLowerCase();
    return published().filter(function (a) {
      if (state.tag && a.tags.indexOf(state.tag) === -1) return false;
      if (!q) return true;
      var hay = [a.title, a.summary, a.content, a.tags.join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  /* ---------- 最近访问 ---------- */
  var RECENT_KEY = 'ljb-recent';
  var RECENT_MAX = 5;

  function readRecent() {
    try {
      var arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return x && x.id; });
    } catch (e) {
      return [];
    }
  }

  function pushRecent(id) {
    var arr = readRecent().filter(function (x) { return x.id !== id; });
    arr.unshift({ id: id, t: Date.now() });
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(arr.slice(0, 8)));
    } catch (e) { /* 隐私模式下写不进去就算了 */ }
  }

  function renderRecent() {
    if (!el.recentList) return;
    var items = [];
    readRecent().forEach(function (rec) {
      var post = state.list.filter(function (a) { return a.id === rec.id; })[0];
      if (post && !post.draft) items.push(post);
    });
    items = items.slice(0, RECENT_MAX);

    el.recentList.innerHTML = '';
    if (!items.length) {
      var tip = document.createElement('p');
      tip.className = 'recent-empty';
      tip.textContent = '读过文章后会记在这里。';
      el.recentList.appendChild(tip);
      return;
    }

    items.forEach(function (a) {
      var link = document.createElement('a');
      link.className = 'recent-item';
      link.href = '#/post/' + encodeURIComponent(a.id);
      var span = document.createElement('span');
      span.textContent = a.title;
      link.title = a.title;
      link.appendChild(span);
      el.recentList.appendChild(link);
    });
  }

  /* ---------- 渲染 ---------- */
  // HTML 里删掉或注释掉某个节点时，这里跳过即可，不该让整页崩掉
  function setText(node, text) {
    if (node) node.textContent = text;
  }

  function renderSite() {
    var s = state.site;
    document.title = s.title || s.name || '我的博客';
    setText(el.brandMark, (s.name || 'L').trim().charAt(0).toUpperCase());
    setText(el.brandName, s.name || '');
    setText(el.siteTitle, s.title || s.name || '');
    setText(el.siteSub, s.subtitle || '');
    setText(el.footerText, s.footer || ('© ' + new Date().getFullYear() + ' ' + (s.author || s.name || '')));

    // 站点外链挂在页脚，跟在「源码」后面
    var footerLinks = document.getElementById('footerLinks');
    if (footerLinks) {
      Array.prototype.slice.call(footerLinks.querySelectorAll('.ext-link, .ext-dot')).forEach(function (n) {
        n.remove();
      });
      (s.links || []).forEach(function (link) {
        if (!link || !link.url) return;
        var dot = document.createElement('span');
        dot.className = 'dot ext-dot';
        dot.textContent = '·';
        var a = document.createElement('a');
        a.className = 'ext-link';
        a.href = link.url;
        if (/^https?:/i.test(link.url)) {
          a.target = '_blank';
          a.rel = 'noopener';
        }
        a.textContent = link.label || link.url;
        footerLinks.appendChild(dot);
        footerLinks.appendChild(a);
      });
    }

    var count = published().length;
    setText(el.postCount, String(count));
    var latest = published()[0];
    setText(el.lastUpdate, latest ? fmtDate(latest.updatedAt || latest.createdAt).full : '—');

    // 页脚的两块内容都被删掉时，整条页脚也别留一条空条
    var footer = document.querySelector('.site-footer');
    if (footer && !el.footerText && !document.getElementById('footerLinks')) {
      footer.hidden = true;
    }
  }

  function renderTags() {
    if (!el.tagFilter) return;
    var tags = [];
    published().forEach(function (a) {
      a.tags.forEach(function (t) {
        if (t && tags.indexOf(t) === -1) tags.push(t);
      });
    });
    el.tagFilter.innerHTML = '';
    if (el.tagBlock) el.tagBlock.hidden = !tags.length;
    if (!tags.length) return;

    var all = document.createElement('button');
    all.type = 'button';
    all.className = 'chip' + (state.tag ? '' : ' is-active');
    all.textContent = '全部';
    all.addEventListener('click', function () { state.tag = ''; renderTags(); renderList(); });
    el.tagFilter.appendChild(all);

    tags.forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (state.tag === t ? ' is-active' : '');
      btn.textContent = '#' + t;
      btn.addEventListener('click', function () {
        state.tag = state.tag === t ? '' : t;
        renderTags();
        renderList();
      });
      el.tagFilter.appendChild(btn);
    });
  }

  function renderList() {
    if (!el.list) return;
    var items = visible();
    el.list.innerHTML = '';
    if (el.empty) el.empty.hidden = items.length > 0;

    items.forEach(function (a) {
      var d = fmtDate(a.updatedAt || a.createdAt);
      var item = document.createElement('a');
      item.className = 'post-item';
      item.href = '#/post/' + encodeURIComponent(a.id);

      var date = document.createElement('div');
      date.className = 'post-date';
      date.innerHTML = '<strong>' + d.md + '</strong><span>' + d.year + '</span>';

      var body = document.createElement('div');
      var h = document.createElement('h2');
      h.className = 'post-title';
      h.textContent = a.title;
      body.appendChild(h);

      var sum = document.createElement('p');
      sum.className = 'post-summary';
      sum.textContent = a.summary || Markdown.excerpt(a.content, 90);
      body.appendChild(sum);

      var foot = document.createElement('div');
      foot.className = 'post-foot';
      if (a.pinned) {
        var pin = document.createElement('span');
        pin.className = 'pin-flag';
        pin.textContent = '置顶';
        foot.appendChild(pin);
      }
      a.tags.forEach(function (t) {
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = '#' + t;
        foot.appendChild(tag);
      });
      if (a.tags.length || a.pinned) body.appendChild(foot);

      item.appendChild(date);
      item.appendChild(body);
      el.list.appendChild(item);
    });
  }

  function openPost(id) {
    var post = state.list.filter(function (a) { return a.id === id; })[0];
    if (el.listPage) el.listPage.hidden = true;
    if (el.articleView) el.articleView.hidden = false;

    if (!post || post.draft) {
      setText(el.articleTitle, '文章不存在');
      setText(el.articleMeta, '');
      if (el.articleBody) el.articleBody.innerHTML = '<p>这篇文章可能已经被删除，或者还没发布。</p>';
      window.scrollTo(0, 0);
      renderRecent();
      return;
    }

    pushRecent(post.id);
    renderRecent();

    var d = fmtDate(post.createdAt);
    document.title = post.title + ' · ' + (state.site.title || state.site.name);
    setText(el.articleTitle, post.title);

    var words = (post.content || '').replace(/\s/g, '').length;
    var mins = Math.max(1, Math.round(words / 350));
    var meta = [d.full, '约 ' + mins + ' 分钟', words + ' 字'];
    if (post.updatedAt && post.updatedAt !== post.createdAt) {
      meta.push('更新于 ' + fmtDate(post.updatedAt).full);
    }
    if (el.articleMeta) {
      el.articleMeta.innerHTML = '';
      meta.forEach(function (text) {
        var span = document.createElement('span');
        span.textContent = text;
        el.articleMeta.appendChild(span);
      });
      (post.tags || []).forEach(function (t) {
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = '#' + t;
        el.articleMeta.appendChild(tag);
      });
    }

    if (el.articleBody) el.articleBody.innerHTML = Markdown.render(post.content || '');
    window.scrollTo(0, 0);
  }

  function closePost() {
    if (el.articleView) el.articleView.hidden = true;
    if (el.listPage) el.listPage.hidden = false;
    document.title = state.site.title || state.site.name || '我的博客';
    window.scrollTo(0, 0);
  }

  function route() {
    var hash = decodeURIComponent(location.hash || '');
    var m = hash.match(/^#\/post\/(.+)$/);
    if (m) {
      openPost(m[1]);
    } else {
      closePost();
    }
  }

  if (el.search) {
    el.search.addEventListener('input', function () {
      state.q = el.search.value;
      renderList();
    });
  }

  window.addEventListener('hashchange', route);

  /* ---------- 加载数据 ---------- */
  function showNotice(html) {
    if (!el.notice) return;
    el.notice.innerHTML = html;
    el.notice.hidden = false;
  }

  Promise.all([BlogStore.readSite(), BlogStore.readArticles()]).then(function (res) {
    state.site = res[0].site;
    state.list = res[1].data.articles;

    if (res[1].source === 'none') {
      showNotice('没能读到 <b>data/articles.json</b>。如果是直接双击 HTML 打开的，浏览器会拦截本地读取，请在项目目录运行 <b>preview.bat</b>（或 VS Code 的 Live Server）后用 http:// 地址访问。');
    } else if (res[1].source === 'cache') {
      showNotice('当前显示的是本地缓存内容，可能不是最新版本。');
    }

    renderSite();
    renderTags();
    renderList();
    renderRecent();
    route();
  }).catch(function (err) {
    console.error('[blog] 渲染失败', err);
    showNotice('数据加载失败：' + Markdown.escapeHtml(err && err.message || err));
  });
})();