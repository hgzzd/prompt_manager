import { randomUUID } from "node:crypto";
import { app, BrowserWindow, ipcMain, type WebContents } from "electron";
import path from "node:path";
import { JsonLibraryRepository } from "./json-library-repository";
import {
  ClipboardWriteError,
  LibraryBackupError,
  PromptLibrary,
  PromptValidationError,
  type ClipboardWriter,
  type PromptInput
} from "./library";
import { searchLibrary, searchScopes, type SearchScope } from "./search";
import {
  SystemClipboardWriter,
  TestFileClipboardWriter
} from "./clipboard-writer";
import {
  ElectronLibraryFileAdapter,
  TestLibraryFileAdapter,
  type LibraryFileAdapter
} from "./library-file-adapter";
import {
  InvalidLibraryFileError,
  UnsupportedLibraryFileVersionError
} from "./library-file-format";
import { LibraryFileTransfer } from "./library-file-transfer";
import {
  ElectronLibraryBackupAdapter,
  TestLibraryBackupAdapter,
  type LibraryBackupAdapter
} from "./library-backup-adapter";

const testMode = process.env.PROMPT_MANAGER_TEST_MODE === "1";
const dataDirectory =
  testMode && process.env.PROMPT_MANAGER_DATA_DIR
    ? process.env.PROMPT_MANAGER_DATA_DIR
    : app.getPath("userData");
const fixedNow = testMode ? process.env.PROMPT_MANAGER_TEST_NOW : undefined;
const clipboardWriter: ClipboardWriter =
  testMode && process.env.PROMPT_MANAGER_TEST_CLIPBOARD_PATH
    ? new TestFileClipboardWriter(
        process.env.PROMPT_MANAGER_TEST_CLIPBOARD_PATH,
        process.env.PROMPT_MANAGER_TEST_FAIL_CLIPBOARD_WRITES === "1"
      )
    : new SystemClipboardWriter();
const library = new PromptLibrary(
  new JsonLibraryRepository(
    dataDirectory,
    testMode
      ? {
          read: process.env.PROMPT_MANAGER_TEST_FAIL_READS === "1",
          readDelayMs: Number(process.env.PROMPT_MANAGER_TEST_READ_DELAY_MS) || 0,
          write: process.env.PROMPT_MANAGER_TEST_FAIL_WRITES === "1",
          writeDelayMs: Number(process.env.PROMPT_MANAGER_TEST_WRITE_DELAY_MS) || 0
        }
      : {}
  ),
  fixedNow ? () => new Date(fixedNow) : () => new Date(),
  randomUUID,
  clipboardWriter
);
const approvedWindowCloses = new WeakSet<BrowserWindow>();
const readyManagementWindows = new WeakSet<BrowserWindow>();
let applicationQuitRequested = false;
let applicationQuitApproved = false;
let managementWindow: BrowserWindow | null = null;
let quickWindow: BrowserWindow | null = null;
let quickRetrievalInFlight = false;
const libraryFileAdapter: LibraryFileAdapter =
  testMode &&
  process.env.PROMPT_MANAGER_TEST_EXPORT_PATH &&
  process.env.PROMPT_MANAGER_TEST_IMPORT_PATH
    ? new TestLibraryFileAdapter(
        process.env.PROMPT_MANAGER_TEST_EXPORT_PATH,
        process.env.PROMPT_MANAGER_TEST_IMPORT_PATH,
        Number(process.env.PROMPT_MANAGER_TEST_IMPORT_DELAY_MS) || 0,
        process.env.PROMPT_MANAGER_TEST_IMPORT_SELECTION_COUNT_PATH
      )
    : new ElectronLibraryFileAdapter(() => managementWindow);
const backupAdapter: LibraryBackupAdapter = testMode
  ? new TestLibraryBackupAdapter(
      dataDirectory,
      fixedNow ? () => new Date(fixedNow) : () => new Date(),
      randomUUID,
      {
        failCreate: process.env.PROMPT_MANAGER_TEST_FAIL_BACKUPS === "1",
        failAfterCreate:
          process.env.PROMPT_MANAGER_TEST_FAIL_AFTER_BACKUP === "1",
        createDelayMs:
          Number(process.env.PROMPT_MANAGER_TEST_BACKUP_DELAY_MS) || 0,
        createStartedPath:
          process.env.PROMPT_MANAGER_TEST_BACKUP_STARTED_PATH,
        openedFolderPath: process.env.PROMPT_MANAGER_TEST_OPENED_BACKUP_FOLDER_PATH
      }
    )
  : new ElectronLibraryBackupAdapter(dataDirectory, () => new Date(), randomUUID);
const libraryFileTransfer = new LibraryFileTransfer(
  library,
  libraryFileAdapter,
  backupAdapter,
  randomUUID
);

ipcMain.handle("app:current-shortcut", () =>
  process.platform === "darwin" ? "Command + Option + P" : "Ctrl + Alt + P"
);

ipcMain.handle("library:load", async () => {
  try {
    return { ok: true, library: await library.loadLibrary() } as const;
  } catch {
    return { ok: false, error: "读取资料库失败，请重试" } as const;
  }
});
ipcMain.handle("library:export", async (event) => {
  try {
    if (!isManagementWindowSender(event.sender)) {
      return { ok: false, error: "无法导出资料库" } as const;
    }
    const result = await libraryFileTransfer.exportLibrary();
    return { ok: true, cancelled: result === "cancelled" } as const;
  } catch {
    return { ok: false, error: "导出资料库失败，请重试" } as const;
  }
});
ipcMain.handle("library:prepare-import", async (event) => {
  try {
    if (!isManagementWindowSender(event.sender)) {
      return { ok: false, error: "无法导入资料库" } as const;
    }
    const result = await libraryFileTransfer.prepareImport();
    return result.kind === "cancelled"
      ? ({ ok: true, cancelled: true } as const)
      : ({ ok: true, cancelled: false, token: result.token } as const);
  } catch (error) {
    if (error instanceof UnsupportedLibraryFileVersionError) {
      return { ok: false, error: "不支持此资料库文件版本" } as const;
    }
    if (error instanceof InvalidLibraryFileError) {
      return { ok: false, error: "资料库文件无效" } as const;
    }
    return { ok: false, error: "读取资料库文件失败，请重试" } as const;
  }
});
ipcMain.handle("library:cancel-import", (event, token: unknown) => {
  if (isManagementWindowSender(event.sender) && typeof token === "string") {
    libraryFileTransfer.cancelImport(token);
  }
});
ipcMain.handle("library:confirm-import", async (event, token: unknown) => {
  try {
    if (!isManagementWindowSender(event.sender) || typeof token !== "string") {
      return { ok: false, error: "无法导入资料库" } as const;
    }
    const backup = await libraryFileTransfer.confirmImport(token);
    return {
      ok: true,
      backupPath: backup?.backupPath ?? null,
      backupToken: backup?.backupToken ?? null
    } as const;
  } catch (error) {
    if (error instanceof LibraryBackupError) {
      return { ok: false, error: "创建导入备份失败，资料库未更改" } as const;
    }
    return { ok: false, error: "导入资料库失败，原资料库未更改" } as const;
  }
});
ipcMain.handle("library:open-backup-folder", async (event, token: unknown) => {
  try {
    if (!isManagementWindowSender(event.sender) || typeof token !== "string") {
      return { ok: false, error: "无法打开备份文件夹" } as const;
    }
    await libraryFileTransfer.openBackupFolder(token);
    return { ok: true } as const;
  } catch {
    return { ok: false, error: "无法打开备份文件夹" } as const;
  }
});
ipcMain.handle("library:search", async (_event, query: unknown, scope: unknown) => {
  try {
    if (typeof query !== "string" || !isSearchScope(scope)) {
      return { ok: false, error: "无法搜索提示词" } as const;
    }
    return {
      ok: true,
      results: searchLibrary(await library.loadLibrary(), query, scope)
    } as const;
  } catch {
    return { ok: false, error: "搜索失败，请重试" } as const;
  }
});
ipcMain.handle("library:create-prompt", async (_event, input: unknown) => {
  try {
    if (!isPromptInput(input)) {
      return { ok: false, error: "无法保存提示词" } as const;
    }
    const prompt = await library.createPrompt(input);
    return { ok: true, prompt } as const;
  } catch (error) {
    if (error instanceof PromptValidationError) {
      return { ok: false, error: error.userMessage } as const;
    }
    return { ok: false, error: "保存失败，请重试" } as const;
  }
});
ipcMain.handle(
  "library:update-prompt",
  async (_event, id: unknown, input: unknown) => {
    try {
      if (typeof id !== "string" || !isPromptInput(input)) {
        return { ok: false, error: "无法保存提示词" } as const;
      }
      const prompt = await library.updatePrompt(id, input);
      return { ok: true, prompt } as const;
    } catch (error) {
      if (error instanceof PromptValidationError) {
        return { ok: false, error: error.userMessage } as const;
      }
      return { ok: false, error: "保存失败，请重试" } as const;
    }
  }
);
ipcMain.handle("library:delete-prompt", async (_event, id: unknown) => {
  try {
    if (typeof id !== "string") {
      return { ok: false, error: "无法删除提示词" } as const;
    }
    await library.deletePrompt(id);
    return { ok: true } as const;
  } catch {
    return { ok: false, error: "删除失败，请重试" } as const;
  }
});
ipcMain.handle("quick-window:retrieve", async (event, id: unknown) => {
  try {
    if (!isQuickWindowSender(event.sender) || typeof id !== "string") {
      return { ok: false, error: "无法取用提示词" } as const;
    }
    quickRetrievalInFlight = true;
    await library.retrievePrompt(id);
    quickRetrievalInFlight = false;
    hideQuickWindow();
    return { ok: true } as const;
  } catch (error) {
    quickRetrievalInFlight = false;
    if (error instanceof ClipboardWriteError) {
      return { ok: false, error: "写入剪贴板失败，请重试" } as const;
    }
    return { ok: false, error: "取用失败，请重试" } as const;
  }
});
ipcMain.handle("quick-window:hide", (event) => {
  if (isQuickWindowSender(event.sender)) {
    hideQuickWindow();
  }
});
ipcMain.handle("quick-window:open-management", (event) => {
  if (isQuickWindowSender(event.sender)) {
    hideQuickWindow();
    showManagementWindow();
  }
});
ipcMain.handle(
  "library:rename-category",
  async (_event, id: unknown, name: unknown) =>
    handleOrganizationRename("分类", id, name, (validId, validName) =>
      library.renameCategory(validId, validName)
    )
);
ipcMain.handle("library:delete-category", async (_event, id: unknown) =>
  handleOrganizationDelete("分类", id, (validId) => library.deleteCategory(validId))
);
ipcMain.handle(
  "library:rename-tag",
  async (_event, id: unknown, name: unknown) =>
    handleOrganizationRename("标签", id, name, (validId, validName) =>
      library.renameTag(validId, validName)
    )
);
ipcMain.handle("library:delete-tag", async (_event, id: unknown) =>
  handleOrganizationDelete("标签", id, (validId) => library.deleteTag(validId))
);
ipcMain.on("management-window:close-response", (event, shouldClose: unknown) => {
  if (shouldClose === false) {
    applicationQuitRequested = false;
    return;
  }
  if (shouldClose !== true) {
    return;
  }
  if (applicationQuitRequested) {
    applicationQuitApproved = true;
    app.quit();
    return;
  }
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    approvedWindowCloses.add(window);
    window.close();
  }
});
ipcMain.on("management-window:ready", (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    readyManagementWindows.add(window);
  }
});

function showManagementWindow(): BrowserWindow {
  if (managementWindow && !managementWindow.isDestroyed()) {
    managementWindow.show();
    managementWindow.focus();
    return managementWindow;
  }
  const window = new BrowserWindow({
    width: 900,
    height: 640,
    title: "提示词管理",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });

  const rendererFile =
    testMode && process.env.PROMPT_MANAGER_TEST_FAIL_RENDERER_LOAD === "1"
      ? path.join(__dirname, "../renderer/missing.html")
      : path.join(__dirname, "../renderer/index.html");
  void window.loadFile(rendererFile);
  window.on("close", (event) => {
    if (
      applicationQuitApproved ||
      approvedWindowCloses.delete(window) ||
      !readyManagementWindows.has(window)
    ) {
      return;
    }
    event.preventDefault();
    window.webContents.send("management-window:close-requested");
  });
  window.on("closed", () => {
    managementWindow = null;
  });
  managementWindow = window;
  return window;
}

function showQuickWindow(): void {
  if (quickWindow && !quickWindow.isDestroyed()) {
    quickWindow.show();
    quickWindow.focus();
    quickWindow.webContents.send("quick-window:shown");
    return;
  }

  quickWindow = new BrowserWindow({
    width: 680,
    height: 520,
    title: "快捷取用",
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "quick-preload.js")
    }
  });
  quickWindow.on("close", (event) => {
    if (applicationQuitApproved) {
      return;
    }
    event.preventDefault();
    hideQuickWindow();
  });
  quickWindow.on("closed", () => {
    quickWindow = null;
  });
  quickWindow.on("blur", () => {
    if (!quickRetrievalInFlight) {
      hideQuickWindow();
    }
  });
  quickWindow.once("ready-to-show", () => {
    quickWindow?.show();
    quickWindow?.focus();
    quickWindow?.webContents.send("quick-window:shown");
  });
  void quickWindow.loadFile(path.join(__dirname, "../renderer/quick.html"));
}

function hideQuickWindow(): void {
  if (!quickWindow || quickWindow.isDestroyed()) {
    return;
  }
  quickWindow.webContents.send("quick-window:reset-query");
  quickWindow.hide();
}

function isQuickWindowSender(sender: WebContents): boolean {
  return BrowserWindow.fromWebContents(sender) === quickWindow;
}

function isManagementWindowSender(sender: WebContents): boolean {
  return BrowserWindow.fromWebContents(sender) === managementWindow;
}

void app.whenReady().then(() => {
  showManagementWindow();
});

if (testMode) {
  (app as NodeJS.EventEmitter).on(
    "prompt-manager:test-open-quick-window",
    showQuickWindow
  );
}

app.on("before-quit", (event) => {
  if (applicationQuitApproved) {
    return;
  }
  const readyWindow = BrowserWindow.getAllWindows().find((window) =>
    readyManagementWindows.has(window)
  );
  if (!readyWindow) {
    applicationQuitApproved = true;
    return;
  }
  event.preventDefault();
  applicationQuitRequested = true;
  readyWindow.webContents.send("management-window:close-requested");
});

function isPromptInput(input: unknown): input is PromptInput {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const candidate = input as Record<string, unknown>;
  return (
    typeof candidate.title === "string" &&
    typeof candidate.body === "string" &&
    (candidate.category === null || isOrganizationChoice(candidate.category)) &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every(isOrganizationChoice)
  );
}

function isOrganizationChoice(input: unknown): boolean {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const choice = input as Record<string, unknown>;
  return (
    (choice.type === "existing" && typeof choice.id === "string") ||
    (choice.type === "new" && typeof choice.name === "string")
  );
}

function isSearchScope(input: unknown): input is SearchScope {
  return typeof input === "string" && searchScopes.includes(input as SearchScope);
}

async function handleOrganizationRename(
  label: "分类" | "标签",
  id: unknown,
  name: unknown,
  rename: (id: string, name: string) => Promise<void>
) {
  try {
    if (typeof id !== "string" || typeof name !== "string") {
      return { ok: false, error: `无法重命名${label}` } as const;
    }
    await rename(id, name);
    return { ok: true } as const;
  } catch (error) {
    if (error instanceof PromptValidationError) {
      return { ok: false, error: error.userMessage } as const;
    }
    return { ok: false, error: `重命名${label}失败，请重试` } as const;
  }
}

async function handleOrganizationDelete(
  label: "分类" | "标签",
  id: unknown,
  remove: (id: string) => Promise<void>
) {
  try {
    if (typeof id !== "string") {
      return { ok: false, error: `无法删除${label}` } as const;
    }
    await remove(id);
    return { ok: true } as const;
  } catch {
    return { ok: false, error: `删除${label}失败，请重试` } as const;
  }
}
