# 陆吉宝的博客

纯静态个人博客：没有后端，文章和站点信息都保存在 `data/` 目录的 JSON 文件里。

## 目录

```
index.html            展示页：文章列表 + 文章详情
editor.html           编辑页：写文章、改站点信息
css/base.css          变量与基础样式（两页共用）
css/blog.css          展示页样式
css/editor.css        编辑页样式
js/markdown.js        Markdown 渲染（无第三方依赖）
js/store.js           数据读取（fetch）与生成 JSON 文件
js/theme.js           主题切换（按时间自动 + 手动）
js/index.js           展示页逻辑
js/editor.js          编辑页逻辑
data/articles.json    所有文章
data/site.json        站点名称、简介、外链、页脚
preview.bat           本地预览脚本（Windows）
```

## 本地预览

直接双击 `index.html` 时，浏览器会拦截对 `data/*.json` 的读取，页面只能读到旧缓存。请用下面任一方式打开：

1. 双击 `preview.bat`，会自动启动 `http://localhost:8080/`；
2. VS Code 装 Live Server 插件，右键 `index.html` → Open with Live Server；
3. 任意静态服务器，例如 `python -m http.server 8080`。

## 写文章

编辑页 `editor.html` 和展示页是**完全独立**的：它不读写项目里的任何文件，只负责生成 JSON，你自己决定什么时候替换。

1. 打开 `editor.html`（本地服务或直接双击都行）；
2. 已有文章会自动从 `data/articles.json` 读取；读不到就点右上角「载入 JSON」，挑一份旧文件继续改；
3. 点「＋ 新文章」，写标题、标签、摘要、正文（Markdown），`Ctrl + S` 或「保存并生成文件」；
4. 浏览器会下载 `articles.json`，把它拖到项目的 `data/` 目录，覆盖同名文件；
5. 刷新展示页，就是最新内容。

站点信息（名称、副标题、页脚、外链）在左下角「站点设置」里改，保存同样是生成 `site.json`，替换到 `data/` 即可。

需要注意：

- 保存 = 下载文件，**不会自动覆盖磁盘上的任何东西**，替换这一步要你手动做。
- 弄错了直接重新载入旧的 `data/articles.json` 重来即可，原文件在替换前不会被改动。
- 同一时间只在一个标签页里编辑，避免两份文件来回覆盖。

标记为草稿的文章只在编辑后台出现，不会显示在展示页。

## 主题

默认跟随本机时间：19:00–07:00 用深色，其余时间用浅色，跨过时间点会自动切换（页面开着也会跟着变）。

右上角按钮可以在 **自动 → 浅色 → 深色 → 自动** 之间循环，选择记在浏览器本地（`ljb-theme-mode`），两个页面共用。选过手动模式后就不再跟时间走了，切回「自动」即可恢复。

想改时间段：改 `js/theme.js` 里的 `NIGHT_START` / `NIGHT_END`，以及两个 HTML 头部内联脚本里相同的两个数字。

## 发布

```
git add .
git commit -m "new post"
git push
```

GitHub Pages 会自动构建，`https://lujibao.cn` 随即更新。

## 正文支持的 Markdown 语法

`#` 标题、`**加粗**`、`*斜体*`、`` `行内代码` ``、`-` / `1.` 列表、`>` 引用、`---` 分割线、`[链接](url)`、`![图片](url)`、``` ``` ``` 代码块。正文里的 HTML 标签会被转义，不会被执行。