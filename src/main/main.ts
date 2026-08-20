import { randomUUID } from "node:crypto";
import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { JsonLibraryRepository } from "./json-library-repository";
import {
  PromptLibrary,
  PromptValidationError,
  type PromptInput
} from "./library";
import { searchLibrary, searchScopes, type SearchScope } from "./search";

const testMode = process.env.PROMPT_MANAGER_TEST_MODE === "1";
const dataDirectory =
  testMode && process.env.PROMPT_MANAGER_DATA_DIR
    ? process.env.PROMPT_MANAGER_DATA_DIR
    : app.getPath("userData");
const fixedNow = testMode ? process.env.PROMPT_MANAGER_TEST_NOW : undefined;
const library = new PromptLibrary(
  new JsonLibraryRepository(
    dataDirectory,
    testMode
      ? {
          read: process.env.PROMPT_MANAGER_TEST_FAIL_READS === "1",
          write: process.env.PROMPT_MANAGER_TEST_FAIL_WRITES === "1",
          writeDelayMs: Number(process.env.PROMPT_MANAGER_TEST_WRITE_DELAY_MS) || 0
        }
      : {}
  ),
  fixedNow ? () => new Date(fixedNow) : () => new Date(),
  randomUUID
);
const approvedWindowCloses = new WeakSet<BrowserWindow>();
const readyManagementWindows = new WeakSet<BrowserWindow>();
let applicationQuitRequested = false;
let applicationQuitApproved = false;

ipcMain.handle("library:load", async () => {
  try {
    return { ok: true, library: await library.loadLibrary() } as const;
  } catch {
    return { ok: false, error: "读取资料库失败，请重试" } as const;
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

function openManagementWindow(): BrowserWindow {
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
  return window;
}

void app.whenReady().then(() => {
  openManagementWindow();
});

app.on("before-quit", (event) => {
  if (applicationQuitApproved) {
    return;
  }
  const readyWindow = BrowserWindow.getAllWindows().find((window) =>
    readyManagementWindows.has(window)
  );
  if (!readyWindow) {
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
