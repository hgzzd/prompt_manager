import { expect, test } from "./application-fixture";

test("首次启动显示简体中文管理窗口且没有演示数据", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await expect(window).toHaveTitle("提示词管理");
  await expect(window.getByRole("heading", { name: "提示词管理" })).toBeVisible();
  await expect(window.getByText("还没有提示词")).toHaveCount(0);
  await expect(window.getByRole("button", { name: "添加第一条提示词" })).toBeVisible();
  await expect(window.getByText(/教程|演示|示例提示词/)).toHaveCount(0);
});

test("显式保存提示词时整理标题并逐字符保留正文", async ({
  launchApplication,
  readPersistedPrompts
}) => {
  const createdAt = "2026-08-20T10:00:00.000Z";
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: createdAt
  });
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题").fill("  周报助手  ");
  const body = "  # 周报\n{{name}}\t\n保留尾部  ";
  await window.getByLabel("正文").fill(body);
  await window.getByRole("button", { name: "保存" }).click();

  const prompt = window.getByRole("article", { name: "周报助手" });
  await expect(prompt.getByRole("heading", { name: "周报助手" })).toBeVisible();
  await expect(prompt.locator("pre")).toHaveText(body, { useInnerText: false });
  await expect(window.getByText("还没有提示词")).toHaveCount(0);

  await expect(readPersistedPrompts()).resolves.toEqual([
    expect.objectContaining({
      title: "周报助手",
      createdAt,
      lastUsedAt: null
    })
  ]);
});

test("拒绝去除首尾空格后为空的标题", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题").fill(" \t ");
  await window.getByLabel("正文").fill("有效正文");
  await window.getByRole("button", { name: "保存" }).click();

  await expect(window.getByRole("alert")).toHaveText("标题不能为空");
  await expect(window.getByRole("article")).toHaveCount(0);
});

test("拒绝只包含空白字符的正文", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题").fill("有效标题");
  await window.getByLabel("正文").fill(" \t\n ");
  await window.getByRole("button", { name: "保存" }).click();

  await expect(window.getByRole("alert")).toHaveText("正文不能为空");
  await expect(window.getByRole("article")).toHaveCount(0);
});

test("允许保存标题和正文完全重复的提示词", async ({ launchApplication }) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题").fill("重复内容");
  await window.getByLabel("正文").fill("相同正文");
  await window.getByRole("button", { name: "保存" }).click();

  await window.getByRole("button", { name: "添加提示词", exact: true }).click();
  await window.getByLabel("标题").fill("重复内容");
  await window.getByLabel("正文").fill("相同正文");
  await window.getByRole("button", { name: "保存" }).click();

  await expect(window.getByRole("article", { name: "重复内容" })).toHaveCount(2);
});

test("保存的提示词在应用重启后仍然存在", async ({ launchApplication }) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题").fill("跨重启保留");
  await firstWindow.getByLabel("正文").fill("第一行\n  第二行  ");
  await firstWindow.getByRole("button", { name: "保存" }).click();
  await expect(firstWindow.getByRole("article", { name: "跨重启保留" })).toBeVisible();
  await firstRun.close();

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  const prompt = secondWindow.getByRole("article", { name: "跨重启保留" });
  await expect(prompt).toBeVisible();
  await expect(prompt.locator("pre")).toHaveText("第一行\n  第二行  ", {
    useInnerText: false
  });
});

test("持久化失败显示中文错误且重启后没有部分保存", async ({ launchApplication }) => {
  const seedRun = await launchApplication();
  const seedWindow = await seedRun.firstWindow();
  await seedWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await seedWindow.getByLabel("标题").fill("原有提示词");
  await seedWindow.getByLabel("正文").fill("原有正文");
  await seedWindow.getByRole("button", { name: "保存" }).click();
  await seedRun.close();

  const failingRun = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_WRITES: "1"
  });
  const failingWindow = await failingRun.firstWindow();
  await failingWindow.getByRole("button", { name: "添加提示词", exact: true }).click();
  await failingWindow.getByLabel("标题").fill("不应保存");
  await failingWindow.getByLabel("正文").fill("失败正文");
  await failingWindow.getByRole("button", { name: "保存" }).click();

  await expect(failingWindow.getByRole("alert")).toHaveText("保存失败，请重试");
  await expect(failingWindow.getByRole("article", { name: "原有提示词" })).toBeVisible();
  await expect(failingWindow.getByRole("article", { name: "不应保存" })).toHaveCount(0);
  await failingWindow.getByRole("button", { name: "取消" }).click();
  await failingRun.close();

  const verificationRun = await launchApplication();
  const verificationWindow = await verificationRun.firstWindow();
  await expect(
    verificationWindow.getByRole("article", { name: "原有提示词" })
  ).toBeVisible();
  await expect(
    verificationWindow.getByRole("article", { name: "不应保存" })
  ).toHaveCount(0);
});

test("启动读取资料库失败时显示简洁中文错误", async ({ launchApplication }) => {
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_READS: "1"
  });
  const window = await application.firstWindow();
  await expect(window.getByRole("alert")).toHaveText("读取资料库失败，请重试");
  await expect(window.getByRole("article")).toHaveCount(0);
});
