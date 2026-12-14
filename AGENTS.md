# AGENTS.md

给接手这个项目的人或 AI agent 看的交接说明。面向用户的说明在 [README.md](README.md)（日文）。本文件只写干活需要知道、但光看代码不容易发现的东西。

## 这是什么

「すみだ五彩」2026 年艺术节的**非官方**作品地图。收录 152 件作品、124 个会场，覆盖官方 135 个企划。提供日文、简体中文、繁体中文、英文四种语言。另有一个「群组」功能：用户用 6 位数字码建立个人档案，在群组里共享收藏。

- 前端：纯 HTML/CSS/JS，没有框架，也没有打包工具。
- 后端：一个 Cloudflare Worker（`worker/api.mjs`）加 D1（SQLite）。
- 本地开发：用 Node 内置的 `node:sqlite` 模拟 D1，不需要 Cloudflare 账号。
- 运行时只依赖一个 npm 包：`opencc-js`，用来把简体转成繁体。

## 30 秒上手

需要 Node.js 24 或更高版本（已在 Windows + Node 26.15.0 上验证）。

```
npm ci --ignore-scripts
npm test        # 构建，然后跑全部检查
npm start       # 构建，然后在 http://127.0.0.1:8766/ 启动
```

- `npm start` 不会热重载，改完代码要重启。
- 直接双击打开 HTML 的话，API 和多语言都用不了。
- 在 Windows PowerShell 里如果 `npm.ps1` 被禁止运行，改用 `npm.cmd`。
- `start.cmd` 是给最终用户用的双击启动脚本。

**交付标准：`npm test` 全部 PASS。** 从全新 clone 开始验证过，可以通过。

## 目录地图

| 路径 | 是什么 | 改法 |
|---|---|---|
| `dist/*.html` `*.css` `*.js` | **源代码**，名字虽叫 dist，但要手改 | 直接编辑；别删整个 `dist/` |
| `dist/data.json` | 作品和会场数据 | **由 `build_data.py` 生成**，见下文 |
| `dist/coverage.json` `coverage.html` | 官方 135 个企划的核对报告 | 由 `build_official.py` 生成（`build_data.py` 会调用它） |
| `dist/server/index.js` | 构建产物（gitignored） | 由 `npm run build` 生成，不要手改 |
| `scripts/build-worker.mjs` | 把 `dist/` 和多语言版本打包进 Worker | |
| `scripts/localize.mjs` | 生成 `/en/`、`/zh-Hans/`、`/zh-Hant/` 三个语言版本 | |
| `scripts/locales/*.json` | 翻译词典 | 见「多语言」 |
| `worker/api.mjs` | 静态资源路由和 `/api/*` | |
| `drizzle/0000_groups.sql` | D1 表结构（profiles、sessions、groups…） | 新增迁移文件，不要改旧文件 |
| `scripts/dev-server.mjs` `local-db.mjs` | 本地服务器和 D1 模拟层 | 数据存在 `.local/preview.sqlite`（gitignored） |
| `check.js` `scripts/check-*.mjs/.cjs` | 测试 | |
| `build_data.py` `build_official.py` | 生成数据的 Python 脚本 | |
| `official_catalog.json` | 抓取来的官方企划一览（135 条） | 只当输入用 |
| `jinno_evidence.json` | 神野先生帖子中推荐作品的依据 | 只当输入用 |

## 数据怎么改（最容易踩坑）

`dist/data.json` 由 `build_data.py` 生成，**不要直接手改**：下一次有人跑脚本，手改的内容就被覆盖了。

- 作品写在 `build_data.py` 里的 `work(...)` 调用中，会场写在 `venue(...)` 调用中。改完之后在项目根目录执行：
  ```
  python build_data.py
  ```
- 脚本用相对路径，必须在项目根目录里运行。不要用 `python -I`，否则找不到同目录下的 `build_official` 模块。
- 在 Windows 上重新生成后，`data.json` 文件末尾的换行会有差异，这是正常现象。除此之外应该零差异。可以用这个零差异的结果确认环境没问题。
- 只有 `kind == '明確な鑑賞勧奨'` 的作品会标记为 `jinno=True`（推荐）。`pick` 和 `memo` 字段会在发布前被删掉。
- `source` 必须是 `https://sumida-artfest.jp/...` 开头的链接，`check.js` 会检查。

**数量写死在测试里。** 增删作品时，下面这些地方要一起改：

- `scripts/build-worker.mjs`：`assert.equal(ids.length,152)`
- `check.js`：官方企划数 135、作品编号 `J1–J37` 和 `K1–K18`，以及若干条具体作品的开馆判断
- `scripts/check-locales.mjs`：135 个企划、11 篇帖子、4 个推荐等数量
- `scripts/localize.mjs` 和 `build_data.py`：说明文字里也写着「135 项／29+18+21+67」

## 多语言

- 日文是唯一的原文。`scripts/locales/*.json` 的格式是 `"日文原文": ["简体中文", "English"]`。
- 繁体中文不需要手写，构建时由 OpenCC 从简体自动转换。
- **缺少翻译时不会报错**。`localize.mjs` 里的 `t()` 找不到对应的键时，会原样返回日文。所以只要改了任何日文文字（HTML、JS 字符串、data.json），就要去 locales 里补上或改掉对应的键。然后打开 `/en/` 和 `/zh-Hans/`，用眼睛确认没有残留日文。
- 访问 `/en`（不带斜杠）会重定向到 `/en/`，测试里覆盖了这一点。

## 写死的日期

这个地图是为 2026 年 12 月 13 日的一次活动做的：

- `dist/app.js` 中默认日期是 `2026-12-13`，有两处（`meetingDay()` 和 `reset()`）。
- 日期下拉框的范围是 `2026-09-04` 到 `2027-02-21`（`app.js` 第 6 行附近）。
- `data.json` 的 `checked` 是 `2026-12-09`，即数据核对日期。

改成别的活动或别的年份时，这些地方都要改。

## 后端和安全

- API：`/api/me`、`/api/profile/{create,open,close}`、`/api/groups/{create,join}`、`/api/favorites/import`。
- 会话用 `sumida_session` cookie（HttpOnly、SameSite=Strict），数据库里只存 token 的哈希值。
- 写操作要求带 `X-Sumida-Request: 1` 请求头，并检查 `Origin`（CSRF 防护）。另外有按 IP 的限流（`CF-Connecting-IP`）。
- 6 位数字码只是简单的身份识别，不是密码，不要用它存敏感信息。
- `scripts/check-groups.mjs` 覆盖了多用户、撞码、CSRF、限流和原子导入。改 API 之后一定要跑。

## 代码风格

现有代码写得很紧凑：长单行、短变量名、很少换行。**保持现有风格**，不要顺手格式化整个文件，否则 diff 会变得没法看。不要引入框架、打包工具或新依赖，除非确实必要。

## 发布

- **GitHub：** https://github.com/KnightK9915/SumidaArtMapUnofficial ，默认分支 `main`。
- **打包 Release：**
  1. 把仓库内容（不含 `.git`、`node_modules`、`.local`、`dist/server`）放进 `SumidaArtMapUnofficial-<版本>/` 目录，压成 zip。1.0.0 的 zip 就是这个结构。
  2. 同时更新 `package.json` 和 README 标题里的版本号。
  3. 执行 `gh release create v<版本> <zip>`。
- **zip 不提交进 git。**
- **部署到 Cloudflare（可选）：** 按 README 的「新規公開」操作。`wrangler.toml` 是 gitignored 的，从 `wrangler.example.toml` 复制一份再填 `database_id`。**不要把 `wrangler.toml`、`.env*`、`.dev.vars*` 或 `.local/` 提交进 git 或打进 zip。**

## 内容和版权

这是非官方项目。作品简介、神野先生帖子的引用和地图瓦片都来自第三方。新增内容时要写明出处（`source` 字段），不要大段照抄原文。不要放进任何真实用户的个人数据。
