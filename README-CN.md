# NextAI Translator

Windows 桌面翻译工具。首次使用时，在设置中录制快捷键并保存，随后即可在其他应用选中文本并翻译。

## 功能

-   全局快捷键翻译选中文本
-   快速翻译浮层优先读取选区，也可读取支持 Windows UI 自动化的应用中鼠标下的单词和所在行
-   截图 OCR 翻译
-   写作模式：输入时把译文写入任意输入框
-   朗读播放
-   支持多家 LLM 服务商与免费机器翻译引擎
-   自动更新与 NSIS 安装包

## 开发

```bash
pnpm install
pnpm dev        # Tauri 开发壳，带热更新
pnpm test       # 单元测试
pnpm build      # 打包，安装包输出到 release/
pnpm release <version> [notes]   # 签名发布产物输出到 release/v<version>/
```

建议使用 Node 22、pnpm 9.1.3、Rust stable、MSVC 和 WebView2。

## 更新

推送 `vX.Y.Z` 标签后，Windows 工作流会运行测试、构建并发布签名安装包及 `latest.json`。仓库需配置 `TAURI_SIGNING_PRIVATE_KEY`，如有密码，另设 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。

应用从本仓库的 releases 检查更新。更新签名私钥位于 `src-tauri/keys/updater.key`，请勿提交、务必备份——丢失后将无法再发布自动更新。

## 许可证

AGPL-3.0
