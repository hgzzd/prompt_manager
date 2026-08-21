import type { ElectronApplication } from "@playwright/test";
import { expect, test } from "./application-fixture";

test("Windows 默认全局快捷键从运行中应用打开唯一快捷窗口", async ({
  launchApplication,
  readRegisteredShortcut,
  triggerGlobalShortcut
}) => {
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_PLATFORM: "win32"
  });
  const managementWindow = await application.firstWindow();

  await expect(managementWindow.getByText("当前全局快捷键：Ctrl + Alt + P")).toBeVisible();
  expect(await readRegisteredShortcut()).toBe("Control+Alt+P");
  await triggerGlobalShortcut(application);
  await expect.poll(async () =>
    Promise.all(application.windows().map((window) => window.title()))
  ).toContain("快捷取用");

  const windows = application.windows();
  const titles = await Promise.all(windows.map((window) => window.title()));
  const quickWindow = windows[titles.indexOf("快捷取用")];
  expect(quickWindow).toBeDefined();
  await expect(
    quickWindow!.getByRole("searchbox", { name: "搜索提示词" })
  ).toBeFocused();
  expect(
    (await Promise.all(application.windows().map((window) => window.title()))).filter(
      (title) => title === "快捷取用"
    )
  ).toHaveLength(1);
});

test("macOS 默认全局快捷键使用对应平台组合并打开快捷窗口", async ({
  launchApplication,
  readRegisteredShortcut,
  triggerGlobalShortcut
}) => {
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_PLATFORM: "darwin"
  });
  const managementWindow = await application.firstWindow();

  await expect(
    managementWindow.getByText("当前全局快捷键：Command + Option + P")
  ).toBeVisible();
  expect(await readRegisteredShortcut()).toBe("Command+Option+P");
  await triggerGlobalShortcut(application);
  await expect.poll(async () =>
    Promise.all(application.windows().map((window) => window.title()))
  ).toContain("快捷取用");
});

test("快捷窗口位于前台时再次触发只关闭且不取用", async ({
  isQuickWindowVisible,
  launchApplication,
  readClipboardText,
  readPersistedLibrary,
  seedClipboardText,
  seedLibrary,
  triggerGlobalShortcut
}) => {
  await seedClipboardText("快捷键关闭前哨兵");
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [
      {
        id: "toggle",
        title: "快捷键关闭",
        body: "不能被取用",
        categoryId: null,
        tagIds: [],
        createdAt: "2026-08-21T00:00:00.000Z",
        lastUsedAt: null
      }
    ]
  });
  const application = await launchApplication();
  await application.firstWindow();
  await triggerGlobalShortcut(application);
  const quickWindow = await findQuickWindow(application);
  await expect.poll(() => isQuickWindowVisible(application)).toBe(true);
  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).fill("关闭");

  await triggerGlobalShortcut(application);

  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  expect(await readClipboardText()).toBe("快捷键关闭前哨兵");
  expect((await readPersistedLibrary()).prompts[0]?.lastUsedAt).toBeNull();

  await triggerGlobalShortcut(application);
  await expect.poll(() => isQuickWindowVisible(application)).toBe(true);
  await expect(
    quickWindow.getByRole("searchbox", { name: "搜索提示词" })
  ).toHaveValue("");
  expect(await quickWindowCount(application)).toBe(1);
});

test("快捷窗口可见但不在前台时触发会重新聚焦原窗口", async ({
  isQuickWindowVisible,
  launchApplication,
  readQuickWindowPresentationState,
  setQuickWindowForeground,
  triggerGlobalShortcut
}) => {
  const application = await launchApplication();
  await application.firstWindow();
  await expect.poll(() => readQuickWindowPresentationState(application)).toBe(
    "hidden"
  );
  await triggerGlobalShortcut(application);
  const quickWindow = await findQuickWindow(application);
  await expect.poll(() => isQuickWindowVisible(application)).toBe(true);
  await expect.poll(() => readQuickWindowPresentationState(application)).toBe(
    "foreground"
  );
  const search = quickWindow.getByRole("searchbox", { name: "搜索提示词" });
  await search.fill("保持当前查询");
  await quickWindow.getByRole("button", { name: "打开管理窗口" }).focus();
  await setQuickWindowForeground(application, false);
  await expect.poll(() => readQuickWindowPresentationState(application)).toBe(
    "background"
  );

  await triggerGlobalShortcut(application);

  await expect.poll(() => isQuickWindowVisible(application)).toBe(true);
  await expect.poll(() => readQuickWindowPresentationState(application)).toBe(
    "foreground"
  );
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("保持当前查询");
  expect(await quickWindowCount(application)).toBe(1);
});

test("每次从隐藏状态打开都在最新活动显示器工作区中央", async ({
  isQuickWindowVisible,
  launchApplication,
  readQuickWindowPlacements,
  setActiveDisplayWorkArea,
  triggerGlobalShortcut
}) => {
  const application = await launchApplication();
  await application.firstWindow();
  await setActiveDisplayWorkArea(application, {
    x: -1600,
    y: 40,
    width: 1200,
    height: 900
  });

  await triggerGlobalShortcut(application);
  await expect.poll(() => isQuickWindowVisible(application)).toBe(true);
  await expect.poll(async () => (await readQuickWindowPlacements()).at(-1)).toEqual(
    { x: -1340, y: 230, width: 680, height: 520 }
  );

  await triggerGlobalShortcut(application);
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  await setActiveDisplayWorkArea(application, {
    x: 800,
    y: -100,
    width: 1600,
    height: 1000
  });
  await triggerGlobalShortcut(application);

  await expect.poll(() => isQuickWindowVisible(application)).toBe(true);
  await expect.poll(async () => (await readQuickWindowPlacements()).at(-1)).toEqual(
    { x: 1260, y: 140, width: 680, height: 520 }
  );
  expect(await quickWindowCount(application)).toBe(1);
});

test("默认全局快捷键注册失败时显示中文错误且触发无效", async ({
  launchApplication,
  triggerGlobalShortcut
}) => {
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_SHORTCUT_REGISTRATION_FAILURE: "return-false"
  });
  const managementWindow = await application.firstWindow();

  await expect(managementWindow.getByRole("alert")).toHaveText(
    "注册全局快捷键失败，请检查快捷键是否被占用"
  );
  await triggerGlobalShortcut(application);
  await expect.poll(() => quickWindowCount(application)).toBe(0);
});

test("默认全局快捷键注册抛错时规范化为同一失败状态", async ({
  launchApplication,
  triggerGlobalShortcut
}) => {
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_SHORTCUT_REGISTRATION_FAILURE: "throw"
  });
  const managementWindow = await application.firstWindow();

  await expect(managementWindow.getByRole("alert")).toHaveText(
    "注册全局快捷键失败，请检查快捷键是否被占用"
  );
  await triggerGlobalShortcut(application);
  await expect.poll(() => quickWindowCount(application)).toBe(0);
});

async function findQuickWindow(application: ElectronApplication) {
  await expect.poll(async () =>
    Promise.all(application.windows().map((window) => window.title()))
  ).toContain("快捷取用");
  const windows = application.windows();
  const titles = await Promise.all(windows.map((window) => window.title()));
  return windows[titles.indexOf("快捷取用")]!;
}

async function quickWindowCount(
  application: ElectronApplication
): Promise<number> {
  const titles = await Promise.all(application.windows().map((window) => window.title()));
  return titles.filter((title) => title === "快捷取用").length;
}
