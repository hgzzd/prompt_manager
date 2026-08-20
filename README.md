# 提示词管理器

本项目是一个本地离线的桌面提示词管理器。当前实现可在管理窗口新增、查看、显式编辑和永久删除提示词，并使用单一分类和多个标签组织提示词。未加密的本地资料库存放在 Electron 提供的操作系统标准应用数据目录中。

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
npm run test:ticket02
npm run test:ticket03
npm test
npm run build
```

Ticket 测试会启动真实 Electron 窗口，通过用户可见工作流测试，并为每个场景使用独立的临时应用数据目录。

## 当前范围

当前范围包含新增、查看、显式编辑、放弃未保存更改确认、永久删除确认，以及分类和标签的创建、重命名、删除与关系维护。这些写入均保持失败原子性。搜索、取用、资料库文件和平台生命周期由后续 Ticket 实现；不提供多级或多选分类、标签附加属性、自动保存、草稿、回收站、撤销、版本历史或批量操作。
