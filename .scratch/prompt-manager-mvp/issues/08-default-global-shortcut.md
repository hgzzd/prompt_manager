# 08: 用默认全局快捷键驱动唯一快捷窗口

**What to build:** 默认全局快捷键可以从其他应用唤起、关闭或重新聚焦唯一快捷窗口，并将新打开的窗口放到当前活动显示器中央。先以平台边界替身证明状态契约，真实系统能力留给平台认证。

**Blocked by:** 05: 通过快捷窗口完成取用闭环。

**Status:** resolved

- [x] Windows 默认快捷键为 `Ctrl + Alt + P`，macOS 默认为 `Command + Option + P`；应用只持有一个全局快捷键和一个快捷窗口。
- [x] 快捷窗口未显示时触发快捷键会打开窗口并聚焦搜索框；已在前台时再次触发只关闭窗口且不取用；失焦但仍显示时触发会将原窗口带回前台。
- [x] 每次新打开的快捷窗口位于当前活动显示器中央，不创建重复快捷窗口或重复资料库持有者。
- [x] 默认快捷键注册失败时显示简洁中文错误，不伪装为注册成功。
- [x] 自动化从运行中应用边界使用可控平台替身验证状态转换；真实系统注册、焦点和活动显示器行为留给平台产物认证，并留下可复现的验证命令和结果。

## Comments

- 运行中应用接缝：`npm run test:ticket08`，7/7 通过；覆盖 Windows/macOS 默认组合、唯一窗口三态转换、最新活动显示器居中，以及注册返回失败/抛错。
- 兼容回归：`npm run test:ticket05`，8/8 通过；Ticket 03 重命名竞态用例以 `--repeat-each=3` 连续 3/3 通过。
- 完整门禁：`npm test` 77/77，`npm run typecheck`、`npm run build`、`git diff --check` 均通过。Electron 自动化窗口保持原生隐藏，不显示或激活到用户前台。
- 首轮 Standards/Spec 审查发现并修复：当前树已移除并忽略包含会话内容的 `rollout-*.jsonl`；`main` 已从 `7d037b5` 重写为干净提交，远端 0 PR、0 fork、0 分支或标签引用旧提交，本地不可达对象已清除；并用 `hidden | background | foreground` 平台状态替身直接证明失焦窗口被重新带到前台。GitHub API 仍可按旧 SHA 读取缓存视图，依据 GitHub 官方流程需由账号持有人通过 Support 门户申请服务器垃圾回收与缓存清除。
- 最终复审：Standards 0 个硬性违反（保留 1 个非阻塞的测试 harness 深化建议），Spec 0 findings；显式状态证据为 `hidden → foreground → background → foreground`。
- 本 Ticket 不声称替代真实平台认证。默认快捷键系统注册、真实焦点和活动显示器仍由 Windows/macOS 产物认证执行；应用行为可用上述命令复现。
