import { expect, test } from "./application-fixture";

test.describe.configure({ timeout: 30_000 });

test("运行中应用打开只读快捷窗口并复用统一搜索", async ({
  launchApplication,
  openQuickWindow,
  seedLibrary
}) => {
  await seedLibrary({
    categories: [{ id: "category", name: "Alpha 分类" }],
    tags: [{ id: "tag", name: "Alpha 标签" }],
    prompts: [
      prompt("body", "正文命中", "alpha 正文"),
      prompt("title", "Alpha 标题", "普通正文"),
      prompt("category", "分类命中", "普通正文", "category"),
      prompt("tag", "标签命中", "普通正文", null, ["tag"])
    ]
  });
  const application = await launchApplication();
  const managementWindow = await application.firstWindow();
  await expect(managementWindow.getByRole("button", { name: "打开快捷窗口" })).toHaveCount(0);

  const quickWindow = await openQuickWindow(application);
  await openQuickWindow(application);
  expect(
    (await Promise.all(application.windows().map((window) => window.title()))).filter(
      (title) => title === "快捷取用"
    )
  ).toHaveLength(1);
  const search = quickWindow.getByRole("searchbox", { name: "搜索提示词" });
  await expect(search).toBeFocused();
  await expect(quickWindow.getByRole("radio", { name: "全部" })).toBeChecked();
  await expect(quickWindow.getByRole("radio")).toHaveCount(4);
  await search.fill("alpha");
  await expect(quickWindow.locator(".prompt-card h2")).toHaveText([
    "标签命中",
    "分类命中",
    "Alpha 标题",
    "正文命中"
  ]);
  await expect(quickWindow.getByRole("button", { name: /保存|删除|添加/ })).toHaveCount(0);
});

test("新搜索响应返回前不能用 Enter 取用旧结果", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  seedClipboardText,
  seedLibrary
}) => {
  await seedClipboardText("搜索中哨兵");
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [
      prompt("old", "旧的首项", "不应取用", null, [], {
        createdAt: "2026-08-20T02:00:00.000Z"
      }),
      prompt("target", "目标记录", "目标正文", null, [], {
        createdAt: "2026-08-20T01:00:00.000Z"
      })
    ]
  });
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_READ_DELAY_MS: "400"
  });
  const quickWindow = await openQuickWindow(application);
  const search = quickWindow.getByRole("searchbox", { name: "搜索提示词" });
  await expect(quickWindow.getByRole("article", { name: "旧的首项" })).toBeVisible();

  await search.fill("目标记录");
  await search.press("Enter");

  expect(await readClipboardText()).toBe("搜索中哨兵");
  expect(await isQuickWindowVisible(application)).toBe(true);
  await expect(quickWindow.getByRole("article")).toHaveCount(1);
  await expect(quickWindow.getByRole("article", { name: "目标记录" })).toBeVisible();
  await search.press("Enter");
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  expect(await readClipboardText()).toBe("目标正文");
});

test("方向键选择并按 Enter 只取用完整正文然后更新时间和隐藏窗口", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  readPersistedPrompts,
  seedLibrary
}) => {
  const copiedBody = "  第二条正文\n${literal}\n结尾  ";
  await seedLibrary({
    categories: [{ id: "category", name: "不应复制的分类" }],
    tags: [{ id: "tag", name: "不应复制的标签" }],
    prompts: [
      prompt("first", "第一条标题", "第一条正文", null, [], {
        createdAt: "2026-08-20T02:00:00.000Z"
      }),
      prompt("second", "不应复制的标题", copiedBody, "category", ["tag"], {
        createdAt: "2026-08-20T01:00:00.000Z"
      })
    ]
  });
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: "2026-08-20T12:34:56.000Z"
  });
  const quickWindow = await openQuickWindow(application);
  const cards = quickWindow.getByRole("article");
  await expect(cards.nth(0)).toHaveAttribute("aria-selected", "true");

  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).press("ArrowDown");
  await expect(cards.nth(1)).toHaveAttribute("aria-selected", "true");
  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).press("Enter");

  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  expect(await readClipboardText()).toBe(copiedBody);
  expect(await readPersistedPrompts()).toEqual([
    expect.objectContaining({ title: "第一条标题", lastUsedAt: null }),
    expect.objectContaining({
      title: "不应复制的标题",
      lastUsedAt: "2026-08-20T12:34:56.000Z"
    })
  ]);
});

test("鼠标单击结果立即用完整正文覆盖剪贴板替身", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  seedClipboardText,
  seedLibrary
}) => {
  const body = "中文与 Markdown **原样**\n{{占位符}}";
  await seedClipboardText("应被覆盖的旧值");
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [prompt("mouse", "鼠标取用", body)]
  });
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: "2026-08-20T13:00:00.000Z"
  });
  const quickWindow = await openQuickWindow(application);
  await quickWindow.getByRole("article", { name: "鼠标取用" }).click();

  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  expect(await readClipboardText()).toBe(body);
});

test("剪贴板写入失败时保留窗口状态且不更新时间或覆盖旧值", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  readPersistedPrompts,
  seedClipboardText,
  seedLibrary
}) => {
  await seedClipboardText("失败前哨兵");
  await seedLibrary({
    categories: [],
    tags: [{ id: "failure-tag", name: "失败标签" }],
    prompts: [prompt("failure", "失败取用", "不能写入", null, ["failure-tag"])]
  });
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_CLIPBOARD_WRITES: "1",
    PROMPT_MANAGER_TEST_NOW: "2026-08-20T14:00:00.000Z"
  });
  const quickWindow = await openQuickWindow(application);
  await quickWindow.getByRole("radio", { name: "仅标签" }).check();
  const search = quickWindow.getByRole("searchbox", { name: "搜索提示词" });
  await search.fill("失败标签");
  await quickWindow.getByRole("article", { name: "失败取用" }).click();

  await expect(quickWindow.getByRole("alert")).toHaveText("写入剪贴板失败，请重试");
  expect(await isQuickWindowVisible(application)).toBe(true);
  await expect(search).toHaveValue("失败标签");
  await expect(quickWindow.getByRole("radio", { name: "仅标签" })).toBeChecked();
  await expect(
    quickWindow.getByRole("article", { name: "失败取用" })
  ).toHaveAttribute("aria-selected", "true");
  expect(await readClipboardText()).toBe("失败前哨兵");
  expect(await readPersistedPrompts()).toEqual([
    expect.objectContaining({ title: "失败取用", lastUsedAt: null })
  ]);
});

test("Esc、失焦与标题栏关闭不取用且重开后清空查询并保留范围", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  readPersistedPrompts,
  seedClipboardText,
  seedLibrary
}) => {
  await seedClipboardText("非取用哨兵");
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [prompt("close", "关闭测试", "不能复制")]
  });
  const application = await launchApplication();
  let quickWindow = await openQuickWindow(application);
  await quickWindow.getByRole("radio", { name: "仅提示词内容" }).check();
  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).fill("关闭");
  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).press("Escape");
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);

  quickWindow = await openQuickWindow(application);
  await expect(quickWindow.getByRole("searchbox", { name: "搜索提示词" })).toBeFocused();
  await expect(quickWindow.getByRole("searchbox", { name: "搜索提示词" })).toHaveValue("");
  await expect(
    quickWindow.getByRole("radio", { name: "仅提示词内容" })
  ).toBeChecked();
  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).fill("再次关闭");
  await application.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((window) => window.getTitle() === "快捷取用")
      ?.blur();
  });
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);

  quickWindow = await openQuickWindow(application);
  await expect(quickWindow.getByRole("searchbox", { name: "搜索提示词" })).toHaveValue("");
  await expect(
    quickWindow.getByRole("radio", { name: "仅提示词内容" })
  ).toBeChecked();
  await quickWindow.getByRole("searchbox", { name: "搜索提示词" }).fill("标题栏关闭");
  await application.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((window) => window.getTitle() === "快捷取用")
      ?.close();
  });
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);

  quickWindow = await openQuickWindow(application);
  await expect(quickWindow.getByRole("searchbox", { name: "搜索提示词" })).toHaveValue("");
  await expect(
    quickWindow.getByRole("radio", { name: "仅提示词内容" })
  ).toBeChecked();
  expect(await readClipboardText()).toBe("非取用哨兵");
  expect(await readPersistedPrompts()).toEqual([
    expect.objectContaining({ title: "关闭测试", lastUsedAt: null })
  ]);
});

test("快捷窗口打开管理窗口不会取用或修改资料", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  readPersistedPrompts,
  seedClipboardText,
  seedLibrary
}) => {
  await seedClipboardText("打开管理哨兵");
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [prompt("manage", "保持原记录", "保持原正文")]
  });
  const application = await launchApplication();
  await application.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((window) => window.getTitle() === "提示词管理")
      ?.hide();
  });
  const quickWindow = await openQuickWindow(application);
  await quickWindow.getByRole("button", { name: "打开管理窗口" }).click();

  await expect.poll(() =>
    application.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().some(
        (window) => window.getTitle() === "提示词管理" && window.isVisible()
      )
    )
  ).toBe(true);
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  expect(await readClipboardText()).toBe("打开管理哨兵");
  expect(await readPersistedPrompts()).toEqual([
    expect.objectContaining({ title: "保持原记录", lastUsedAt: null })
  ]);
});

test("管理保存与取用重叠时复制权威正文且不丢失编辑或时间", async ({
  isQuickWindowVisible,
  launchApplication,
  openQuickWindow,
  readClipboardText,
  readPersistedPrompts,
  seedLibrary
}) => {
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [prompt("concurrent", "并发记录", "旧正文")]
  });
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: "2026-08-20T15:00:00.000Z",
    PROMPT_MANAGER_TEST_WRITE_DELAY_MS: "1000"
  });
  const managementWindow = await application.firstWindow();
  await managementWindow.getByRole("article", { name: "并发记录" }).click();
  await managementWindow.getByLabel("正文").fill("编辑后的权威正文");
  await managementWindow.getByRole("button", { name: "保存" }).click();

  const quickWindow = await openQuickWindow(application);
  await quickWindow.getByRole("article", { name: "并发记录" }).click();
  await expect.poll(() => isQuickWindowVisible(application)).toBe(false);
  expect(await readClipboardText()).toBe("编辑后的权威正文");
  expect(await readPersistedPrompts()).toEqual([
    expect.objectContaining({
      title: "并发记录",
      body: "编辑后的权威正文",
      lastUsedAt: "2026-08-20T15:00:00.000Z"
    })
  ]);
});

function prompt(
  id: string,
  title: string,
  body: string,
  categoryId: string | null = null,
  tagIds: string[] = [],
  times: { createdAt?: string; lastUsedAt?: string } = {}
) {
  return {
    id,
    title,
    body,
    categoryId,
    tagIds,
    createdAt: times.createdAt ?? `2026-08-20T00:00:0${id.length}.000Z`,
    lastUsedAt: times.lastUsedAt ?? null
  };
}
