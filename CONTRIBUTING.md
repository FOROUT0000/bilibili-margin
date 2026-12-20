# 贡献指南

感谢你对 MARGIN（映间）的关注！本项目是一个基于 TypeScript 的 Edge / Chrome / Firefox 浏览器扩展（Manifest V3），欢迎任何形式的贡献。

## 开发环境要求

- Node.js 22（README 中说明的推荐版本）
- npm（随 Node.js 自带）

## 构建与运行

```bash
npm ci
npm run build
```

构建结果位于 `dist/` 目录，可直接作为"解压扩展包"方式加载到浏览器中进行调试（Chrome/Edge 打开 `chrome://extensions` 或 `edge://extensions`，开启开发者模式，加载 `dist/` 目录）。

每次给维护者交付新的本地试用包时，以上一次交付的版本为基准递增末位版本号，同步更新扩展显示版本、清单版本、npm 包与锁文件，并在更新日志中记录试用内容。

正式版按 GitHub 上一次已发布的正式版本递增。在独立工作目录同步清单、npm 包和锁文件，并将上次正式发布以来的改动合并为当期中英文公告。本地试用包保留自己的版本号；试用记录仅进入试用包的公告历史。

打包发布用的 zip 文件：

```bash
npm run pack
```

该命令会生成 `margin.zip`，用于浏览器扩展商店提审或手动安装。

### Chrome 网上应用店

在 Chrome 开发者后台的**现有扩展**上传 Release 中的 `margin.zip` 即可手动提审。Firefox 使用另一份包。

要启用正式版自动提审，请按 [Chrome Web Store API v2 文档](https://developer.chrome.com/docs/webstore/using-api) 开启 API 并授权 `https://www.googleapis.com/auth/chromewebstore`，在仓库的 Actions Secrets 中配置 `CWS_PUBLISHER_ID`、`CWS_EXTENSION_ID`、`CWS_CLIENT_ID`、`CWS_CLIENT_SECRET` 和 `CWS_REFRESH_TOKEN`。请勿把凭据写入源码、日志或 Issue。

仅发布 `v*` 标签且 GitHub Release 成功后运行。未配置时跳过，配置不完整时单独报错。脚本校验标签和包内版本，在上一版待审时停止，等待上传完成后提交审核。商店沿用现有可见范围，审核通过后发布。可用 `node --test tests/chrome-publish.mjs` 离线验证。

## 开发版与稳定版

日常改动从 `dev` 开分支，提交 PR 时将目标设为 `dev`。合入后 Actions 运行构建与冒烟回归，用户可按 [README 的尝鲜说明](README.md#开发版尝鲜) 安装对应提交的制品。

维护者根据反馈决定观察期，通常为几天至一两周。试用反馈已处理、回归通过后，开 `dev` → `main` PR 集中纳入稳定改动。沿用上述正式版编号与双语公告规范，运行 `npm run check:release`，在验证过的 `main` 提交上打 `v<manifest.version>` 标签，由现有流程创建 GitHub Release 并向商店提审。影响正常使用的紧急问题可从 `main` 开修复分支，向 `main` 提 PR，验证后提前发版，再将修复合回 `dev`。

## Development and stable releases

Branch from `dev` for routine changes and select `dev` as the PR base. Each push to `dev` runs the build and smoke suites and provides [installable previews](README.en.md#try-a-development-build).

Allow time for feedback, typically a few days to a week or two depending on what changed. Once feedback is addressed and regression checks pass, open a PR from `dev` into `main` to promote the tested changes together. Increment from the previous stable release, align the manifest, npm package and lockfile, consolidate the Chinese and English release notes, and run `npm run check:release`. Tag the verified commit on `main` with `v<manifest.version>` to publish through the existing GitHub Release and store workflows. For an urgent fix affecting normal use, branch from `main`, open a PR against `main`, verify and release early, then merge the fix back into `dev`.

## 提交前自查清单

- [ ] 代码可以通过 `npm run build` 正常构建，无报错
- [ ] 本地在浏览器中加载 `dist/` 目录验证功能是否符合预期（首页/搜索/视频页等相关改动需手动验证对应页面）
- [ ] 没有引入不必要的新依赖或网络请求
- [ ] 改动涉及隐私/权限变化时，同步更新 `README.md` / `SECURITY.md` 相关说明
- [ ] Commit message 清晰描述改动内容

## 代码规范

项目使用 TypeScript、CSS 以及 Shadow DOM 实现页面模块，构建基于 Vite。目前未发现仓库内公开的 lint/format 配置文档，建议：

- 遵循现有代码的文件组织和命名风格；
- 新增模块尽量保持与现有 Shadow DOM 封装方式一致，避免污染 Bilibili 原生页面的全局样式/脚本；
- 涉及 service worker 的改动需格外注意生命周期和权限范围。

## 如何提 Issue / PR

1. 提 Issue 前请先搜索是否已有相同反馈，避免重复。
2. Bug 报告请使用仓库提供的 Issue 模板，尽量提供浏览器类型/版本、复现步骤和截图。
3. 提交 PR 前请确保已完成上面的"提交前自查清单"。
4. PR 描述中请关联对应的 Issue（如有），并说明改动的动机和影响范围。
