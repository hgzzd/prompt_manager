import path from "node:path";
import { expect, test } from "./application-fixture";
import type { LocalLibrary } from "../src/main/library";

test.describe.configure({ timeout: 30_000 });

test("确认后先备份并原子替换非空资料库", async ({
  dataDirectory,
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithPrompt("current", "替换前提示词", "原资料库正文");
  const replacement = libraryWithPrompt("replacement", "替换后提示词", "新资料库正文");
  const source = await exportLibraryFile(replacement);
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: "2026-08-21T04:05:06.789Z"
  });
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  const dialog = window.getByRole("alertdialog", { name: "替换整个资料库？" });
  await expect(dialog).toContainText("导入将替换当前全部资料");
  await dialog.getByRole("button", { name: "确认导入" }).click();

  await expect(window.getByRole("article", { name: "替换后提示词" })).toBeVisible();
  await expect(window.getByRole("article", { name: "替换前提示词" })).toHaveCount(0);
  expect(await readPersistedLibrary()).toEqual(replacement);
  const backups = await listBackupFiles();
  expect(backups).toHaveLength(1);
  expect(backups[0]).toMatch(/2026-08-21T04-05-06-789Z.*\.json$/);
  await expect(
    window.getByText(path.join(dataDirectory, "backups", backups[0]!))
  ).toBeVisible();

  await application.evaluate(({ app }) => app.exit());
  const restarted = await launchApplication();
  const restartedWindow = await restarted.firstWindow();
  await expect(
    restartedWindow.getByRole("article", { name: "替换后提示词" })
  ).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(replacement);
});

function libraryWithPrompt(id: string, title: string, body: string): LocalLibrary {
  return {
    categories: [],
    tags: [],
    prompts: [
      {
        id,
        title,
        body,
        categoryId: null,
        tagIds: [],
        createdAt: "2026-08-20T01:00:00.000Z",
        lastUsedAt: null
      }
    ]
  };
}

test("成功替换生成可再次导入的完整备份并可打开专用文件夹", async ({
  clearPersistedLibrary,
  dataDirectory,
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readBackupLibraryFile,
  readOpenedBackupFolder,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithOrganizations("current-complete", "完整旧资料库");
  const replacement = libraryWithPrompt("replacement-open", "打开路径后", "新正文");
  const source = await exportLibraryFile(replacement);
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: "2026-08-21T05:06:07.890Z"
  });
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  await window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();
  await expect(window.getByRole("region", { name: "导入结果" })).toBeVisible();
  const backupName = (await listBackupFiles())[0]!;
  const backupSource = await readBackupLibraryFile(backupName);
  await window.getByRole("button", { name: "打开备份文件夹" }).click();
  await expect.poll(readOpenedBackupFolder).toBe(path.join(dataDirectory, "backups"));

  await application.evaluate(({ app }) => app.exit());
  await clearPersistedLibrary();
  await writeImportLibraryFile(backupSource);
  const restoreApplication = await launchApplication();
  const restoreWindow = await restoreApplication.firstWindow();
  await restoreWindow.getByRole("button", { name: "导入资料库" }).click();
  await restoreWindow.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();
  await expect(
    restoreWindow.getByRole("article", { name: "完整旧资料库" })
  ).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(current);
});

function libraryWithOrganizations(id: string, title: string): LocalLibrary {
  return {
    categories: [{ id: `${id}-category`, name: "旧分类" }],
    tags: [{ id: `${id}-tag`, name: "旧标签" }],
    prompts: [
      {
        id,
        title,
        body: "  旧正文\n**Markdown**  ",
        categoryId: `${id}-category`,
        tagIds: [`${id}-tag`],
        createdAt: "2026-08-18T01:00:00.000Z",
        lastUsedAt: "2026-08-20T02:00:00.000Z"
      }
    ]
  };
}

for (const kind of ["category", "tag"] as const) {
  test(`${kind === "category" ? "只有分类" : "只有标签"}也按非空资料库备份后替换`, async ({
    exportLibraryFile,
    launchApplication,
    listBackupFiles,
    readPersistedLibrary,
    seedLibrary,
    writeImportLibraryFile
  }) => {
    const current = organizationOnlyLibrary(kind);
    const replacement = libraryWithPrompt(
      `replacement-${kind}`,
      `${kind} 替换后`,
      "新正文"
    );
    const source = await exportLibraryFile(replacement);
    await seedLibrary(current);
    await writeImportLibraryFile(source);
    const application = await launchApplication();
    const window = await application.firstWindow();

    await window.getByRole("button", { name: "导入资料库" }).click();
    await window.getByRole("alertdialog", { name: "替换整个资料库？" })
      .getByRole("button", { name: "确认导入" })
      .click();

    await expect(
      window.getByRole("article", { name: `${kind} 替换后` })
    ).toBeVisible();
    expect(await readPersistedLibrary()).toEqual(replacement);
    expect(await listBackupFiles()).toHaveLength(1);
  });
}

test("取消替换保持非空资料库且不创建备份", async ({
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithOrganizations("cancel-current", "取消前资料");
  const source = await exportLibraryFile(
    libraryWithPrompt("cancel-replacement", "不应导入", "不应写入")
  );
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  const dialog = window.getByRole("alertdialog", { name: "替换整个资料库？" });
  await expect(dialog).toContainText("替换当前全部资料");
  await dialog.getByRole("button", { name: "取消" }).click();

  expect(await readPersistedLibrary()).toEqual(current);
  expect(await listBackupFiles()).toEqual([]);
  await application.evaluate(({ app }) => app.exit());
  const restarted = await launchApplication();
  await expect(
    (await restarted.firstWindow()).getByRole("article", { name: "取消前资料" })
  ).toBeVisible();
});

function organizationOnlyLibrary(kind: "category" | "tag"): LocalLibrary {
  return {
    prompts: [],
    categories: kind === "category" ? [{ id: "only-category", name: "只有分类" }] : [],
    tags: kind === "tag" ? [{ id: "only-tag", name: "只有标签" }] : []
  };
}

test("备份创建失败时完整保留原资料库且不残留备份", async ({
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithOrganizations("backup-failure-current", "备份失败前");
  const source = await exportLibraryFile(
    libraryWithPrompt("backup-failure-source", "机密导入标记", "机密导入原文")
  );
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_BACKUPS: "1"
  });
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  await window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();

  await expect(window.getByRole("alert")).toHaveText(
    "创建导入备份失败，资料库未更改"
  );
  await expect(window.getByText("机密导入原文")).toHaveCount(0);
  expect(await readPersistedLibrary()).toEqual(current);
  expect(await listBackupFiles()).toEqual([]);
  await application.evaluate(({ app }) => app.exit());
  const restarted = await launchApplication();
  await expect(
    (await restarted.firstWindow()).getByRole("article", { name: "备份失败前" })
  ).toBeVisible();
});

test("替换提交失败时保留原资料库和已完成的可用备份", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  listDataFiles,
  readBackupLibraryFile,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithOrganizations("commit-failure-current", "提交失败前");
  const source = await exportLibraryFile(
    libraryWithPrompt("commit-failure-source", "提交失败来源", "不能部分写入")
  );
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_WRITES: "1"
  });
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  await window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();

  await expect(window.getByRole("alert")).toHaveText(
    "导入资料库失败，原资料库未更改"
  );
  expect(await readPersistedLibrary()).toEqual(current);
  const backups = await listBackupFiles();
  expect(backups).toHaveLength(1);
  expect(backups.some((name) => name.endsWith(".tmp"))).toBe(false);
  expect((await listDataFiles()).some((name) => name.endsWith(".tmp"))).toBe(false);
  await expect(window.getByRole("region", { name: "导入结果" })).toBeHidden();

  const backupSource = await readBackupLibraryFile(backups[0]!);
  await application.evaluate(({ app }) => app.exit());
  const restartedApplication = await launchApplication();
  await expect(
    (await restartedApplication.firstWindow()).getByRole("article", {
      name: "提交失败前"
    })
  ).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(current);
  await restartedApplication.evaluate(({ app }) => app.exit());
  await clearPersistedLibrary();
  await writeImportLibraryFile(backupSource);
  const restoreApplication = await launchApplication();
  const restoreWindow = await restoreApplication.firstWindow();
  await restoreWindow.getByRole("button", { name: "导入资料库" }).click();
  await restoreWindow.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();
  await expect(
    restoreWindow.getByRole("article", { name: "提交失败前" })
  ).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(current);
});

test("备份完成后发生故障时保留原资料库和完整备份", async ({
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readBackupLibraryFile,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithOrganizations("after-backup-current", "备份后故障前");
  const source = await exportLibraryFile(
    libraryWithPrompt("after-backup-source", "备份后故障来源", "不能替换")
  );
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_FAIL_AFTER_BACKUP: "1"
  });
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();
  await window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();

  await expect(window.getByRole("alert")).toHaveText(
    "创建导入备份失败，资料库未更改"
  );
  expect(await readPersistedLibrary()).toEqual(current);
  const backups = await listBackupFiles();
  expect(backups).toHaveLength(1);
  const backupSource = await readBackupLibraryFile(backups[0]!);
  expect(backupSource).toContain("备份后故障前");
  expect(backupSource).not.toContain("备份后故障来源");
  await expect(window.getByRole("region", { name: "导入结果" })).toBeHidden();
  await application.evaluate(({ app }) => app.exit());
  const restartedApplication = await launchApplication();
  await expect(
    (await restartedApplication.firstWindow()).getByRole("article", {
      name: "备份后故障前"
    })
  ).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(current);
});

test("非空资料库遇到无效文件时在确认和备份前拒绝", async ({
  launchApplication,
  listBackupFiles,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithOrganizations("invalid-current", "无效导入前");
  await seedLibrary(current);
  await writeImportLibraryFile("{导入原文绝密标记");
  const application = await launchApplication();
  const window = await application.firstWindow();

  await window.getByRole("button", { name: "导入资料库" }).click();

  await expect(window.getByRole("alert")).toHaveText("资料库文件无效");
  await expect(
    window.getByRole("alertdialog", { name: "替换整个资料库？" })
  ).toBeHidden();
  await expect(window.getByText("导入原文绝密标记")).toHaveCount(0);
  expect(await readPersistedLibrary()).toEqual(current);
  expect(await listBackupFiles()).toEqual([]);
});

test("确认时备份选择文件后新增的最新权威资料库", async ({
  clearPersistedLibrary,
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readBackupLibraryFile,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithPrompt("latest-current", "原有记录", "旧正文");
  const replacement = libraryWithPrompt("latest-source", "导入记录", "导入正文");
  const source = await exportLibraryFile(replacement);
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_NOW: "2026-08-21T06:07:08.901Z"
  });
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
      title: "确认前新增",
      body: "也必须进入备份",
      category: null,
      tags: []
    })
  );
  expect(creation.ok).toBe(true);
  await dialog.getByRole("button", { name: "确认导入" }).click();
  await expect(window.getByRole("article", { name: "导入记录" })).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(replacement);

  const backupSource = await readBackupLibraryFile((await listBackupFiles())[0]!);
  await application.evaluate(({ app }) => app.exit());
  await clearPersistedLibrary();
  await writeImportLibraryFile(backupSource);
  const restoreApplication = await launchApplication();
  const restoreWindow = await restoreApplication.firstWindow();
  await restoreWindow.getByRole("button", { name: "导入资料库" }).click();
  await restoreWindow.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" })
    .click();
  await expect(restoreWindow.getByRole("article", { name: "原有记录" })).toBeVisible();
  await expect(
    restoreWindow.getByRole("article", { name: "确认前新增" })
  ).toBeVisible();
  expect((await readPersistedLibrary()).prompts).toHaveLength(2);
});

test("备份和替换期间的资料 mutation 串行执行且不丢失", async ({
  backupHasStarted,
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readBackupLibraryFile,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithPrompt("queued-current", "排队前旧记录", "旧正文");
  const replacement = libraryWithPrompt("queued-source", "排队后导入记录", "导入正文");
  const source = await exportLibraryFile(replacement);
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_BACKUP_DELAY_MS: "300",
    PROMPT_MANAGER_TEST_NOW: "2026-08-21T07:08:09.012Z"
  });
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "导入资料库" }).click();
  const dialog = window.getByRole("alertdialog", { name: "替换整个资料库？" });
  await dialog.getByRole("button", { name: "确认导入" }).click();
  await expect.poll(backupHasStarted).toBe(true);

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
      title: "备份期间排队新增",
      body: "必须保留在替换后的资料库",
      category: null,
      tags: []
    })
  );
  expect(creation.ok).toBe(true);
  await expect.poll(async () => (await readPersistedLibrary()).prompts.length).toBe(2);
  const finalLibrary = await readPersistedLibrary();
  expect(finalLibrary.prompts.map((prompt) => prompt.title).sort()).toEqual([
    "备份期间排队新增",
    "排队后导入记录"
  ]);

  const backupSource = await readBackupLibraryFile((await listBackupFiles())[0]!);
  expect(backupSource).not.toContain("备份期间排队新增");
  expect(backupSource).toContain("排队前旧记录");
});

test("重复确认只执行一次替换并创建一个备份", async ({
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithPrompt("repeat-current", "重复确认前", "旧正文");
  const replacement = libraryWithPrompt("repeat-source", "重复确认后", "新正文");
  const source = await exportLibraryFile(replacement);
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication({
    PROMPT_MANAGER_TEST_BACKUP_DELAY_MS: "200"
  });
  const window = await application.firstWindow();
  const pageErrors: Error[] = [];
  window.on("pageerror", (error) => pageErrors.push(error));
  await window.getByRole("button", { name: "导入资料库" }).click();
  const confirm = window.getByRole("alertdialog", { name: "替换整个资料库？" })
    .getByRole("button", { name: "确认导入" });

  await confirm.click();
  await confirm.dispatchEvent("click");

  await expect(window.getByRole("article", { name: "重复确认后" })).toBeVisible();
  expect(await readPersistedLibrary()).toEqual(replacement);
  expect(await listBackupFiles()).toHaveLength(1);
  expect(pageErrors).toEqual([]);
});

test("有未保存更改时先确认放弃才允许进入整库替换", async ({
  exportLibraryFile,
  launchApplication,
  listBackupFiles,
  readPersistedLibrary,
  seedLibrary,
  writeImportLibraryFile
}) => {
  const current = libraryWithPrompt("dirty-current", "脏表单原记录", "原正文");
  const source = await exportLibraryFile(
    libraryWithPrompt("dirty-source", "脏表单导入来源", "新正文")
  );
  await seedLibrary(current);
  await writeImportLibraryFile(source);
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("article", { name: "脏表单原记录" }).click();
  await window.getByLabel("标题").fill("尚未保存的修改");

  await window.getByRole("button", { name: "导入资料库" }).click();

  const discard = window.getByRole("alertdialog", { name: "放弃未保存更改？" });
  await expect(discard).toBeVisible();
  await expect(
    window.getByRole("alertdialog", { name: "替换整个资料库？" })
  ).toBeHidden();
  await discard.getByRole("button", { name: "返回编辑" }).click();
  await expect(window.getByLabel("标题")).toHaveValue("尚未保存的修改");

  await window.getByRole("button", { name: "导入资料库" }).click();
  await discard.getByRole("button", { name: "放弃更改" }).click();
  const importDialog = window.getByRole("alertdialog", { name: "替换整个资料库？" });
  await expect(importDialog).toBeVisible();
  await importDialog.getByRole("button", { name: "取消" }).click();
  expect(await readPersistedLibrary()).toEqual(current);
  expect(await listBackupFiles()).toEqual([]);
});
