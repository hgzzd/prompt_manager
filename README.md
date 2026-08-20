# 提示词管理器

本项目是一个本地离线的桌面提示词管理器。当前实现从管理窗口保存提示词，并将未加密的本地资料库存放在 Electron 提供的操作系统标准应用数据目录中。

## 开发命令

要求 Node.js 22 与 npm。

```bash
npm install
npm run dev
```

## 验证命令

```bash
npm run typecheck
npm run test:ticket01
npm test
npm run build
```

`npm run test:ticket01` 会启动真实 Electron 窗口，通过用户可见工作流测试，并为每个场景使用独立的临时应用数据目录。

## 当前范围

Ticket 01 只包含新增提示词、字段校验、正文保真、重复数据、创建元数据、真实本地持久化、重启保留和保存失败原子性。查看/编辑/删除、分类、标签、搜索、取用、资料库文件和平台生命周期由后续 Ticket 实现。
