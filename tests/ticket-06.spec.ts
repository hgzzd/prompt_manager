import { expect, test } from "./application-fixture";
import type { LocalLibrary } from "../src/main/library";

test.describe.configure({ timeout: 30_000 });

test("首次空库只显示添加、导入和当前全局快捷键", async ({
  launchApplication
}) => {
  const application = await launchApplication();
  const window = await application.firstWindow();

  await expect(window.getByRole("button")).toHaveText([
    "添加第一条提示词",
    "导入资料库"
  ]);
  await expect(window.getByText("当前全局快捷键：Ctrl + Alt + P")).toBeVisible();
  await expect(window.getByText("还没有提示词")).toHaveCount(0);
  await expect(window.getByRole("region", { name: "搜索提示词" })).toBeHidden();
  await expect(window.getByRole("region", { name: "分类与标签管理" })).toBeHidden();
  await expect(window.getByRole("button", { name: "导出资料库" })).toHaveCount(0);
  await expect(window.getByText(/教程|演示数据/)).toHaveCount(0);
});

test("导入文件选择进行中忽略重复触发", async ({
  exportLibraryFile,
  clearPersistedLibrary,
  launchApplication,
  readImportSelectionCount,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  await clearPersistedLibrary();
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_IMPORT_DELAY_MS: "200"
  });
  const window = await application.firstWindow();
  const pageErrors: Error[] = [];
  window.on("pageerror", (error) => pageErrors.push(error));
  const importButton = window.getByRole("button", { name: "导入资料库" });

  await importButton.click();
  await expect(importButton).toBeDisabled();
  await importButton.dispatchEvent("click");
  await expect(
    window.getByRole("alertdialog", { name: "替换整个资料库？" })
  ).toBeVisible();
  await expect(importButton).toBeEnabled();
  expect(await readImportSelectionCount()).toBe(1);
  await expect(window.getByRole("alert")).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test("从管理窗口导出完整的带版本 JSON 资料库文件", async ({
  launchApplication,
  readExportedLibraryFile,
  seedLibrary
}) => {
  const body = "  多行正文\n**Markdown** {{占位符}}  ";
  await seedLibrary({
    categories: [
      { id: "category-used", name: "工作" },
      { id: "category-unused", name: "未使用分类" }
    ],
    tags: [
      { id: "tag-used", name: "重要" },
      { id: "tag-unused", name: "未使用标签" }
    ],
    prompts: [
      {
        id: "prompt-export",
        title: "导出测试",
        body,
        categoryId: "category-used",
        tagIds: ["tag-used"],
        createdAt: "2026-08-20T01:02:03.000Z",
        lastUsedAt: "2026-08-20T04:05:06.000Z"
      }
    ]
  });
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导出资料库" }).click();

  let source = "";
  await expect.poll(async () => {
    try {
      source = await readExportedLibraryFile();
      return true;
    } catch {
      return false;
    }
  }).toBe(true);
  const document = JSON.parse(source) as Record<string, unknown>;
  expect(
    Object.entries(document).some(
      ([key, value]) => key.toLowerCase().includes("version") && typeof value === "number"
    )
  ).toBe(true);
  expect(containsString(document, body)).toBe(true);
  await expect(window.getByText(/未加密|妥善保管/)).toHaveCount(0);
  await expect(window.getByRole("button", { name: /CSV|Markdown|选择.*导出/ })).toHaveCount(0);
});

function containsString(value: unknown, target: string): boolean {
  if (value === target) return true;
  if (Array.isArray(value)) return value.some((item) => containsString(item, target));
  if (typeof value === "object" && value !== null) {
    return Object.values(value).some((item) => containsString(item, target));
  }
  return false;
}

test("空库选择有效资料库文件后必须确认且取消保持为空", async ({
  clearPersistedLibrary,
  launchApplication,
  readExportedLibraryFile,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [
      {
        id: "cancel-source",
        title: "取消导入来源",
        body: "不会被导入",
        categoryId: null,
        tagIds: [],
        createdAt: "2026-08-20T01:00:00.000Z",
        lastUsedAt: null
      }
    ]
  });
  const sourceApplication = await launchApplication();
  const sourceWindow = await sourceApplication.firstWindow();
  await sourceWindow.getByRole("button", { name: "导出资料库" }).click();
  let exported = "";
  await expect.poll(async () => {
    try {
      exported = await readExportedLibraryFile();
      return true;
    } catch {
      return false;
    }
  }).toBe(true);
  await sourceApplication.evaluate(({ app }) => app.exit());
  await clearPersistedLibrary();
  await writeImportLibraryFile(exported);

  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "导入资料库" }).click();
  const dialog = window.getByRole("alertdialog", { name: "替换整个资料库？" });
  await expect(dialog).toContainText("导入将替换当前全部资料");
  await dialog.getByRole("button", { name: "取消" }).click();

  await expect(dialog).toBeHidden();
  await expect(window.getByRole("button")).toHaveText([
    "添加第一条提示词",
    "导入资料库"
  ]);
  expect(await readPersistedLibrary()).toEqual({
    prompts: [],
    categories: [],
    tags: []
  });
});

test("确认后将导出的完整资料库无损导入空库且不创建备份", async ({
  clearPersistedLibrary,
  launchApplication,
  listBackupFiles,
  readExportedLibraryFile,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const sourceLibrary = {
    categories: [
      { id: "category-shared", name: "AI" },
      { id: "category-unused", name: "未使用分類" }
    ],
    tags: [
      { id: "tag-shared", name: "ai" },
      { id: "tag-unused", name: "未使用タグ" }
    ],
    prompts: [
      {
        id: "prompt-multilingual",
        title: "重复标题",
        body: "  中文 English 日本語 😀\n\t**Markdown** {{name}}  ",
        categoryId: "category-shared",
        tagIds: ["tag-shared"],
        createdAt: "2026-08-20T01:02:03.000Z",
        lastUsedAt: "2026-08-20T04:05:06.000Z"
      },
      {
        id: "prompt-duplicate",
        title: "重复标题",
        body: "  中文 English 日本語 😀\n\t**Markdown** {{name}}  ",
        categoryId: null,
        tagIds: [],
        createdAt: "2026-08-19T01:02:03.000Z",
        lastUsedAt: null
      }
    ]
  };
  await seedLibrary(sourceLibrary);
  const sourceApplication = await launchApplication();
  const sourceWindow = await sourceApplication.firstWindow();
  await sourceWindow.getByRole("button", { name: "导出资料库" }).click();
  let exported = "";
  await expect.poll(async () => {
    try {
      exported = await readExportedLibraryFile();
      return true;
    } catch {
      return false;
    }
  }).toBe(true);
  await sourceApplication.evaluate(({ app }) => app.exit());
  await clearPersistedLibrary();
  await writeImportLibraryFile(exported);

  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "导入资料库" }).click();
  await window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();

  await expect(window.getByRole("article", { name: "重复标题" })).toHaveCount(2);
  expect(normalizeLibrary(await readPersistedLibrary())).toEqual(
    normalizeLibrary(sourceLibrary)
  );
  expect(await listBackupFiles()).toEqual([]);
  await expect(window.getByText(/备份路径|打开备份文件夹/)).toHaveCount(0);
});

function normalizeLibrary(library: {
  prompts: Array<{ id: string }>;
  categories: Array<{ id: string }>;
  tags: Array<{ id: string }>;
}) {
  return {
    prompts: [...library.prompts].sort((left, right) => left.id.localeCompare(right.id)),
    categories: [...library.categories].sort((left, right) => left.id.localeCompare(right.id)),
    tags: [...library.tags].sort((left, right) => left.id.localeCompare(right.id))
  };
}

test("损坏 JSON 在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  await clearPersistedLibrary();
  await writeImportLibraryFile("{损坏 JSON");
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  await expect(window.getByRole("alertdialog", { name: "替换整个资料库？" })).toBeHidden();
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("不支持的格式版本在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  const document = JSON.parse(source) as Record<string, unknown>;
  const versionEntry = Object.entries(document).find(
    ([, value]) => typeof value === "number"
  );
  expect(versionEntry).toBeDefined();
  document[versionEntry![0]] = 999;
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("不支持此资料库文件版本");
  await expect(window.getByRole("alertdialog", { name: "替换整个资料库？" })).toBeHidden();
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("无效字段类型在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  const document = JSON.parse(source);
  expect(replaceFirstValue(document, "可识别标题", 42)).toBe(true);
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  await expect(window.getByRole("alertdialog", { name: "替换整个资料库？" })).toBeHidden();
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("无效必填值在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  const document = JSON.parse(source);
  expect(replaceFirstValue(document, "可识别标题", " \t ")).toBe(true);
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  await expect(window.getByRole("alertdialog", { name: "替换整个资料库？" })).toBeHidden();
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("集合内大小写冲突在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const library = singlePromptLibrary();
  library.categories = [
    { id: "category-alpha", name: "Alpha" },
    { id: "category-beta", name: "Beta" }
  ];
  const source = await exportLibraryFile(library);
  const document = JSON.parse(source);
  expect(replaceFirstValue(document, "Beta", "alpha")).toBe(true);
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  await expect(window.getByRole("alertdialog", { name: "替换整个资料库？" })).toBeHidden();
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("损坏关系在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const library = singlePromptLibrary();
  library.categories = [{ id: "category-valid", name: "有效分类" }];
  library.prompts[0]!.categoryId = "category-valid";
  const source = await exportLibraryFile(library);
  const document = JSON.parse(source);
  expect(replaceFirstValue(document, "category-valid", "category-missing")).toBe(true);
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  await expect(window.getByRole("alertdialog", { name: "替换整个资料库？" })).toBeHidden();
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("空库导入提交失败时原子保留空库且不创建备份", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  listDataFiles,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  await clearPersistedLibrary();
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_WRITES: "1"
  });
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  await window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();

  await expect(window.getByRole("alert")).toHaveText("导入资料库失败，请重试");
  await expect(window.getByRole("button")).toHaveText([
    "添加第一条提示词",
    "导入资料库"
  ]);
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
  expect(await listBackupFiles()).toEqual([]);
  expect((await listDataFiles()).filter((name) => name.startsWith(".library-"))).toEqual([]);
  await expect(window.getByText(/备份路径|打开备份文件夹/)).toHaveCount(0);
});

test("只有组织数据也不是首次空状态并且可以整库导出", async ({
  launchApplication,
  seedLibrary
}) => {
  await seedLibrary({
    prompts: [],
    categories: [{ id: "organization-only", name: "预建分类" }],
    tags: []
  });
  const application = await launchApplication();
  const window = await application.firstWindow();

  await expect(window.getByRole("region", { name: "空资料库" })).toBeHidden();
  await expect(window.getByRole("region", { name: "分类与标签管理" })).toBeVisible();
  await expect(window.getByRole("button", { name: "导出资料库" })).toBeVisible();
  await expect(window.getByRole("button", { name: "导入资料库" })).toHaveCount(0);
});

test("确认导入时重新检查空库并拒绝覆盖确认期间的新记录", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  await clearPersistedLibrary();
  await writeImportLibraryFile(source);
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "导入资料库" }).click();
  const dialog = window.getByRole("alertdialog", { name: "替换整个资料库？" });
  await expect(dialog).toBeVisible();

  const creation = await window.evaluate(() =>
    (window as unknown as {
      promptManager: {
        createPrompt(input: {
          title: string;
          body: string;
          category: null;
          tags: unknown[];
        }): Promise<{ ok: boolean }>;
      };
    }).promptManager.createPrompt({
      title: "确认期间新建",
      body: "不能被导入覆盖",
      category: null,
      tags: []
    })
  );
  expect(creation.ok).toBe(true);
  await dialog.getByRole("button", { name: "确认导入" }).click();

  await expect(window.getByRole("alert")).toHaveText("当前资料库非空，暂不能导入");
  expect(await readPersistedLibrary()).toEqual(
    expect.objectContaining({
      prompts: [expect.objectContaining({ title: "确认期间新建" })],
      categories: [],
      tags: []
    })
  );
});

test("重复稳定身份在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const library = singlePromptLibrary();
  library.prompts.push({
    ...library.prompts[0]!,
    id: "validation-prompt-second",
    title: "第二条"
  });
  const source = await exportLibraryFile(library);
  const document = JSON.parse(source);
  expect(
    replaceFirstValue(document, "validation-prompt-second", "validation-prompt")
  ).toBe(true);
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

test("无效时间元数据在确认前被拒绝且空库不变", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  readPersistedLibrary,
  writeImportLibraryFile
}) => {
  const source = await exportLibraryFile(singlePromptLibrary());
  const document = JSON.parse(source);
  expect(
    replaceFirstValue(document, "2026-08-20T01:00:00.000Z", "不是时间")
  ).toBe(true);
  await clearPersistedLibrary();
  await writeImportLibraryFile(JSON.stringify(document));
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  expect(await readPersistedLibrary()).toEqual(emptyLibrary());
});

function emptyLibrary() {
  return { prompts: [], categories: [], tags: [] };
}

function singlePromptLibrary(): LocalLibrary {
  return {
    categories: [],
    tags: [],
    prompts: [
      {
        id: "validation-prompt",
        title: "可识别标题",
        body: "有效正文",
        categoryId: null,
        tagIds: [],
        createdAt: "2026-08-20T01:00:00.000Z",
        lastUsedAt: null
      }
    ]
  };
}

function replaceFirstValue(value: unknown, target: unknown, replacement: unknown): boolean {
  if (Array.isArray(value)) {
    const index = value.findIndex((item) => item === target);
    if (index >= 0) {
      value[index] = replacement;
      return true;
    }
    return value.some((item) => replaceFirstValue(item, target, replacement));
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      if (item === target) {
        (value as Record<string, unknown>)[key] = replacement;
        return true;
      }
      if (replaceFirstValue(item, target, replacement)) return true;
    }
  }
  return false;
}
