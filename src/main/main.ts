import { randomUUID } from "node:crypto";
import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { JsonLibraryRepository } from "./json-library-repository";
import {
  PromptLibrary,
  PromptValidationError,
  type CreatePromptInput
} from "./library";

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
          write: process.env.PROMPT_MANAGER_TEST_FAIL_WRITES === "1"
        }
      : {}
  ),
  fixedNow ? () => new Date(fixedNow) : () => new Date(),
  randomUUID
);

ipcMain.handle("library:list-prompts", async () => {
  try {
    return { ok: true, prompts: await library.listPrompts() } as const;
  } catch {
    return { ok: false, error: "读取资料库失败，请重试" } as const;
  }
});
ipcMain.handle("library:create-prompt", async (_event, input: unknown) => {
  try {
    if (!isCreatePromptInput(input)) {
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

  void window.loadFile(path.join(__dirname, "../renderer/index.html"));
  return window;
}

void app.whenReady().then(() => {
  openManagementWindow();
});

function isCreatePromptInput(input: unknown): input is CreatePromptInput {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const candidate = input as Record<string, unknown>;
  return typeof candidate.title === "string" && typeof candidate.body === "string";
}
