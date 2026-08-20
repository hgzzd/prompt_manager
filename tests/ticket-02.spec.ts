import { expect, test } from "./application-fixture";

test.describe.configure({ timeout: 30_000 });

test("管理界面尚未就绪时仍可关闭窗口", async ({ launchApplication }) => {
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_RENDERER_LOAD: "1"
  });
  const window = await application.firstWindow();
  const windowClosed = window.waitForEvent("close");

  await application.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.close()
  );

  await windowClosed;
});

test("选择提示词进入直接可编辑表单并显示原值", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题").fill("待维护提示词");
  await window.getByLabel("正文").fill("原始正文\n第二行");
  await window.getByRole("button", { name: "保存" }).click();

  await window.getByRole("article", { name: "待维护提示词" }).click();

  await expect(window.getByRole("heading", { name: "编辑提示词" })).toBeVisible();
  await expect(window.getByLabel("标题")).toHaveValue("待维护提示词");
  await expect(window.getByLabel("正文")).toHaveValue("原始正文\n第二行");
});

test("只有显式保存编辑才会跨重启保留新值", async ({ launchApplication }) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题").fill("编辑前");
  await firstWindow.getByLabel("正文").fill("旧正文");
  await firstWindow.getByRole("button", { name: "保存" }).click();

  await firstWindow.getByRole("article", { name: "编辑前" }).click();
  await firstWindow.getByLabel("标题").fill("编辑后");
  await firstWindow.getByLabel("正文").fill("  新正文\n第二行  ");
  await firstWindow.getByRole("button", { name: "保存" }).click();
  await expect(firstWindow.getByRole("article", { name: "编辑前" })).toHaveCount(0);
  await firstRun.close();

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  const prompt = secondWindow.getByRole("article", { name: "编辑后" });
  await expect(prompt).toHaveCount(1);
  await expect(prompt.locator("pre")).toHaveText("  新正文\n第二行  ", {
    useInnerText: false
  });
});

test("取消编辑会放弃暂存更改且不会自动保存", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题").fill("原始标题");
  await window.getByLabel("正文").fill("原始正文");
  await window.getByRole("button", { name: "保存" }).click();

  await window.getByRole("article", { name: "原始标题" }).click();
  await window.getByLabel("标题", { exact: true }).fill("未保存标题");
  await window.getByLabel("正文").fill("未保存正文");
  await window.getByRole("button", { name: "取消" }).click();

  await window.getByRole("article", { name: "原始标题" }).click();
  await expect(window.getByLabel("标题", { exact: true })).toHaveValue("原始标题");
  await expect(window.getByLabel("正文")).toHaveValue("原始正文");
});

test("切换提示词前确认是否放弃脏表单", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题", { exact: true }).fill("第一条");
  await window.getByLabel("正文").fill("第一条正文");
  await window.getByRole("button", { name: "保存" }).click();
  await window.getByRole("button", { name: "添加提示词", exact: true }).click();
  await window.getByLabel("标题", { exact: true }).fill("第二条");
  await window.getByLabel("正文").fill("第二条正文");
  await window.getByRole("button", { name: "保存" }).click();

  await window.getByRole("article", { name: "第一条" }).click();
  await window.getByLabel("正文").fill("未保存草稿");
  await window.getByRole("article", { name: "第二条" }).click();

  const confirmation = window.getByRole("alertdialog", { name: "放弃未保存更改？" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "返回编辑" }).click();
  await expect(window.getByLabel("正文")).toHaveValue("未保存草稿");

  await window.getByRole("article", { name: "第二条" }).click();
  await confirmation.getByRole("button", { name: "放弃更改" }).click();
  await expect(window.getByLabel("标题", { exact: true })).toHaveValue("第二条");
  await expect(window.getByLabel("正文")).toHaveValue("第二条正文");
});

test("关闭窗口前确认是否放弃脏表单", async ({ launchApplication }) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题", { exact: true }).fill("关闭确认");
  await firstWindow.getByLabel("正文").fill("持久化正文");
  await firstWindow.getByRole("button", { name: "保存" }).click();
  await firstWindow.getByRole("article", { name: "关闭确认" }).click();
  await firstWindow.getByLabel("正文").fill("未保存草稿");

  await firstRun.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  const confirmation = firstWindow.getByRole("alertdialog", {
    name: "放弃未保存更改？"
  });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "返回编辑" }).click();
  await expect(firstWindow.getByLabel("正文")).toHaveValue("未保存草稿");

  await firstRun.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  const windowClosed = firstWindow.waitForEvent("close");
  await confirmation.getByRole("button", { name: "放弃更改" }).click();
  await windowClosed;

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  await secondWindow.getByRole("article", { name: "关闭确认" }).click();
  await expect(secondWindow.getByLabel("正文")).toHaveValue("持久化正文");
});

test("退出应用前确认是否放弃脏表单", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题", { exact: true }).fill("退出确认");
  await window.getByLabel("正文").fill("持久化正文");
  await window.getByRole("button", { name: "保存" }).click();
  await window.getByRole("article", { name: "退出确认" }).click();
  await window.getByLabel("正文").fill("未保存草稿");

  await application.evaluate(({ app }) => app.quit());
  const confirmation = window.getByRole("alertdialog", {
    name: "放弃未保存更改？"
  });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "返回编辑" }).click();
  await expect(window.getByLabel("正文")).toHaveValue("未保存草稿");

  await application.evaluate(({ app }) => app.quit());
  const windowClosed = window.waitForEvent("close");
  await confirmation.getByRole("button", { name: "放弃更改" }).click();
  await windowClosed;
});

test("删除提示词需要确认且确认后永久生效", async ({ launchApplication }) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题", { exact: true }).fill("待删除");
  await firstWindow.getByLabel("正文").fill("删除正文");
  await firstWindow.getByRole("button", { name: "保存" }).click();
  await firstWindow.getByRole("article", { name: "待删除" }).click();

  await firstWindow.getByRole("button", { name: "删除提示词" }).click();
  const confirmation = firstWindow.getByRole("alertdialog", {
    name: "永久删除提示词？"
  });
  await confirmation.getByRole("button", { name: "取消删除" }).click();
  await expect(firstWindow.getByRole("article", { name: "待删除" })).toBeVisible();

  await firstWindow.getByRole("button", { name: "删除提示词" }).click();
  await confirmation.getByRole("button", { name: "永久删除" }).click();
  await expect(firstWindow.getByRole("article", { name: "待删除" })).toHaveCount(0);
  await expect(firstWindow.getByText("还没有提示词")).toHaveCount(0);
  await expect(
    firstWindow.getByRole("button", { name: "添加第一条提示词" })
  ).toBeVisible();
  await firstRun.close();

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  await expect(secondWindow.getByRole("article", { name: "待删除" })).toHaveCount(0);
  await expect(secondWindow.getByText("还没有提示词")).toHaveCount(0);
  await expect(
    secondWindow.getByRole("button", { name: "添加第一条提示词" })
  ).toBeVisible();
  await expect(secondWindow.getByText(/回收站|撤销|版本历史/)).toHaveCount(0);
});

test("编辑保存失败显示中文错误且不暴露部分修改", async ({ launchApplication }) => {
  const seedRun = await launchApplication();
  const seedWindow = await seedRun.firstWindow();
  await seedWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await seedWindow.getByLabel("标题", { exact: true }).fill("原记录");
  await seedWindow.getByLabel("正文").fill("原正文");
  await seedWindow.getByRole("button", { name: "保存" }).click();
  await seedRun.close();

  const failingRun = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_WRITES: "1"
  });
  const failingWindow = await failingRun.firstWindow();
  await failingWindow.getByRole("article", { name: "原记录" }).click();
  await failingWindow.getByLabel("标题", { exact: true }).fill("失败修改");
  await failingWindow.getByRole("button", { name: "保存" }).click();
  await expect(failingWindow.getByRole("alert")).toHaveText("保存失败，请重试");
  await expect(failingWindow.getByRole("article", { name: "原记录" })).toBeVisible();
  await expect(failingWindow.getByRole("article", { name: "失败修改" })).toHaveCount(0);
  await failingWindow.getByRole("button", { name: "取消" }).click();
  await failingRun.close();

  const verificationRun = await launchApplication();
  const verificationWindow = await verificationRun.firstWindow();
  await verificationWindow.getByRole("article", { name: "原记录" }).click();
  await expect(verificationWindow.getByLabel("标题", { exact: true })).toHaveValue(
    "原记录"
  );
});

test("编辑无效字段会被拒绝且原记录保持不变", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题", { exact: true }).fill("有效标题");
  await window.getByLabel("正文").fill("有效正文");
  await window.getByRole("button", { name: "保存" }).click();
  await window.getByRole("article", { name: "有效标题" }).click();

  await window.getByLabel("标题", { exact: true }).fill("  \t  ");
  await window.getByRole("button", { name: "保存" }).click();
  await expect(window.getByRole("alert")).toHaveText("标题不能为空");

  await window.getByLabel("标题", { exact: true }).fill("有效标题");
  await window.getByLabel("正文").fill(" \n\t ");
  await window.getByRole("button", { name: "保存" }).click();
  await expect(window.getByRole("alert")).toHaveText("正文不能为空");

  await window.getByRole("button", { name: "取消" }).click();
  await window.getByRole("article", { name: "有效标题" }).click();
  await expect(window.getByLabel("正文")).toHaveValue("有效正文");
});

test("删除失败显示中文错误且重启后记录完整保留", async ({ launchApplication }) => {
  const seedRun = await launchApplication();
  const seedWindow = await seedRun.firstWindow();
  await seedWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await seedWindow.getByLabel("标题", { exact: true }).fill("不可删除");
  await seedWindow.getByLabel("正文").fill("保留正文");
  await seedWindow.getByRole("button", { name: "保存" }).click();
  await seedRun.close();

  const failingRun = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_WRITES: "1"
  });
  const failingWindow = await failingRun.firstWindow();
  await failingWindow.getByRole("article", { name: "不可删除" }).click();
  await failingWindow.getByRole("button", { name: "删除提示词" }).click();
  await failingWindow.getByRole("button", { name: "永久删除" }).click();
  await expect(failingWindow.getByRole("alert")).toHaveText("删除失败，请重试");
  await expect(failingWindow.getByRole("article", { name: "不可删除" })).toBeVisible();
  await failingRun.close();

  const verificationRun = await launchApplication();
  const verificationWindow = await verificationRun.firstWindow();
  const prompt = verificationWindow.getByRole("article", { name: "不可删除" });
  await expect(prompt).toBeVisible();
  await expect(prompt.locator("pre")).toHaveText("保留正文");
});
