/* 轻量 Markdown 渲染：标题、列表、引用、代码块、行内样式、链接、图片、分割线
   先转义 HTML，再解析，避免文章内容注入标签 */
(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function inline(text) {
    var codes = [];
    var src = escapeHtml(text);

    // 行内代码先抽出来，避免被后续规则影响
    src = src.replace(/`([^`]+)`/g, function (_, code) {
      codes.push('<code>' + code + '</code>');
      return '\u0000' + (codes.length - 1) + '\u0000';
    });

    src = src.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, src2) {
      return '<img src="' + src2 + '" alt="' + alt + '" loading="lazy">';
    });
    src = src.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
      var ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : '';
      return '<a href="' + href + '"' + ext + '>' + label + '</a>';
    });
    src = src.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    src = src.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    src = src.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    src = src.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    src = src.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      return codes[Number(i)];
    });
    return src;
  }

  function render(md) {
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    var out = [];
    var i = 0;

    function flushParagraph(buf) {
      if (!buf.length) return;
      out.push('<p>' + buf.map(inline).join('<br>') + '</p>');
      buf.length = 0;
    }

    var para = [];

    while (i < lines.length) {
      var line = lines[i];

      // 代码块
      if (/^\s*```/.test(line)) {
        flushParagraph(para);
        var lang = line.replace(/^\s*```/, '').trim();
        var body = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) {
          body.push(lines[i]);
          i++;
        }
        i++;
        out.push(
          '<pre><code' + (lang ? ' class="lang-' + escapeHtml(lang) + '"' : '') + '>' +
          escapeHtml(body.join('\n')) + '</code></pre>'
        );
        continue;
      }

      // 空行
      if (/^\s*$/.test(line)) {
        flushParagraph(para);
        i++;
        continue;
      }

      // 分割线
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        flushParagraph(para);
        out.push('<hr>');
        i++;
        continue;
      }

      // 标题
      var h = line.match(/^\s*(#{1,6})\s+(.*)$/);
      if (h) {
        flushParagraph(para);
        var level = h[1].length;
        out.push('<h' + level + '>' + inline(h[2]) + '</h' + level + '>');
        i++;
        continue;
      }

      // 引用
      if (/^\s*>\s?/.test(line)) {
        flushParagraph(para);
        var quote = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + render(quote.join('\n')) + '</blockquote>');
        continue;
      }

      // 无序列表
      if (/^\s*[-*+]\s+/.test(line)) {
        flushParagraph(para);
        var ul = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          ul.push('<li>' + inline(lines[i].replace(/^\s*[-*+]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul>' + ul.join('') + '</ul>');
        continue;
      }

      // 有序列表
      if (/^\s*\d+[.)]\s+/.test(line)) {
        flushParagraph(para);
        var ol = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          ol.push('<li>' + inline(lines[i].replace(/^\s*\d+[.)]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol>' + ol.join('') + '</ol>');
        continue;
      }

      para.push(line);
      i++;
    }

    flushParagraph(para);
    return out.join('\n');
  }

  // 从正文里取一段纯文本，用于自动生成摘要
  function excerpt(md, limit) {
    var text = String(md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[#>*_`~-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    limit = limit || 90;
    return text.length > limit ? text.slice(0, limit) + '…' : text;
  }

  global.Markdown = { render: render, excerpt: excerpt, escapeHtml: escapeHtml };
})(window);