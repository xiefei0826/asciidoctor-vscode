# 同步官方更新（个人 fork 说明）

本仓库是 [asciidoctor/asciidoctor-vscode](https://github.com/asciidoctor/asciidoctor-vscode) 的个人定制 fork。
为了长期接收官方更新，仓库使用两个远程：

| 远程 | 地址 | 用途 |
| --- | --- | --- |
| `origin` | `git@github.com:xiefei0826/asciidoctor-vscode.git` | 你自己的仓库，可读可写 |
| `upstream` | `git@github.com:asciidoctor/asciidoctor-vscode.git` | 官方仓库，只读（push 已禁用） |

分支约定：

| 分支 | 内容 | 说明 |
| --- | --- | --- |
| `main` | 与官方完全一致 | 只做快进合并，不直接改动 |
| `custom` | 个人定制 | 日常开发、打包都在这条分支上 |

> 定制内容集中在 `custom` 分支，冲突只会出现在 `custom` 上，`main` 永远能无冲突跟进官方。

## 同步官方更新

每次官方发布新提交后，执行：

```bash
# 1. 拉取官方最新提交
git fetch upstream

# 2. 更新镜像分支 main
git switch main
git merge --ff-only upstream/main
git push origin main

# 3. 把官方更新合并到定制分支
git switch custom
git merge main
```

如果没有冲突，直接推送：

```bash
git push origin custom
```

## 处理冲突

合并 `main` 到 `custom` 时如果出现冲突，按以下步骤处理：

1. 用编辑器或 `git status` 查看冲突文件，逐处合并；保留官方改动的同时保留个人定制。
2. 标记解决并提交：
   ```bash
   git add <冲突文件>
   git commit
   ```
3. 验证改动的正确性，确认无误再推送：
   ```bash
   npm run typecheck
   npm run test:unit
   npx @biomejs/biome check
   npm run package
   ```
4. 推送：
   ```bash
   git push origin custom
   ```

如果需要放弃本次合并，重新执行：

```bash
git merge --abort
```

### 常见冲突点

- `package.json`、`package-lock.json`：依赖版本（mermaid 13、`@plantuml/core`、`@mermaid-js/layout-elk` 等）。
- `CHANGELOG.md`：在 `Unreleased` 中追加条目，与官方条目共存即可。
- `src/features/asciidoctor/registryExtensions.ts`：开启 Kroki 时 mermaid 与 plantuml 均走 Kroki。
- `src/features/preview/asciidoctorWebViewConverter.ts`、`src/features/preview/krokiDiagram.ts`、`src/features/preview/mermaid.ts`：mermaid 13 预渲染与 `lineHops: 'arc'`。
- `src/commands/exportAsPDF.ts`、`src/features/asciidoctor/mermaidPdf.ts`：PDF 导出用内置 Mermaid 13 预渲染 `[mermaid]` 块。
- `tasks/copy-mermaid.mjs`、`tasks/copy-assets.mjs`：跨平台复制资源与 ELK 布局打包。
- `docs/`、`package.nls*.json`：与上述行为相关的文档和提示文案。

## 日常开发与重新打包

定制改动直接提交到 `custom`：

```bash
git switch custom
# 修改代码
git add -A
git commit -m "custom: ..."
git push origin custom
```

打包并安装本地 VSIX（Windows 下如果 `npm` 被 PowerShell 执行策略拦截，使用 `npm.cmd`）：

```bash
npm install
npm run package
code --install-extension asciidoctor-vscode-<version>.vsix --force
```

生成的 VSIX 位于仓库根目录（例如 `asciidoctor-vscode-4.3.2-dev.vsix`，`<version>` 即 `package.json` 中的 `version`）。

## 附：在另一台机器上重新克隆

```bash
git clone git@github.com:xiefei0826/asciidoctor-vscode.git
cd asciidoctor-vscode
git remote add upstream git@github.com:asciidoctor/asciidoctor-vscode.git
git remote set-url --push upstream no_push
git fetch upstream
git switch custom
npm install
```
