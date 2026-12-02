---
'@u1in/loom-core': patch
'@u1in/loom-plugin-install-doc': patch
---

本地构建无需设置 `installDoc: false`。缺少 `baseUrl` 和安装来源时，安装文档插件静默跳过。已配置的发布地址或显式安装来源继续用于生成安装文档。
