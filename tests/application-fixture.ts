import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { LocalLibrary } from "../src/main/library";

const projectRoot = path.resolve(__dirname, "..");

type ApplicationFixture = {
  dataDirectory: string;
  launchApplication: (
    overrides?: NodeJS.ProcessEnv
  ) => Promise<ElectronApplication>;
  seedLibrary: (library: LocalLibrary) => Promise<void>;
  openQuickWindow: (application: ElectronApplication) => Promise<Page>;
  isQuickWindowVisible: (application: ElectronApplication) => Promise<boolean>;
  readClipboardText: () => Promise<string | null>;
  seedClipboardText: (text: string) => Promise<void>;
  readPersistedPrompts: () => Promise<
    Array<{
      id: string;
      title: string;
      body: string;
      categoryId: string | null;
      tagIds: string[];
      createdAt: string;
      lastUsedAt: string | null;
    }>
  >;
};

export const test = base.extend<ApplicationFixture>({
  dataDirectory: async ({}, use) => {
    const dataDirectory = await mkdtemp(path.join(tmpdir(), "prompt-manager-"));
    await use(dataDirectory);
    await rm(dataDirectory, { recursive: true, force: true });
  },
  launchApplication: async ({ dataDirectory }, use) => {
    const applications: ElectronApplication[] = [];

    await use(async (overrides = {}) => {
      const application = await electron.launch({
        args: [projectRoot],
        env: {
          ...process.env,
          PROMPT_MANAGER_TEST_MODE: "1",
          PROMPT_MANAGER_DATA_DIR: dataDirectory,
          PROMPT_MANAGER_TEST_CLIPBOARD_PATH: path.join(
            dataDirectory,
            "clipboard-write.txt"
          ),
          ...overrides
        }
      });
      applications.push(application);
      return application;
    });

    for (const application of applications.reverse()) {
      await application
        .evaluate(({ app }) => app.exit())
        .catch(() => undefined);
      await application.close().catch(() => undefined);
    }
  },
  seedLibrary: async ({ dataDirectory }, use) => {
    await use(async (library) => {
      await mkdir(dataDirectory, { recursive: true });
      await writeFile(
        path.join(dataDirectory, "library.json"),
        JSON.stringify(library),
        "utf8"
      );
    });
  },
  openQuickWindow: async ({}, use) => {
    await use(async (application) => {
      await application.evaluate(({ app }) => {
        app.emit("prompt-manager:test-open-quick-window");
      });
      await expect.poll(async () =>
        Promise.all(application.windows().map((window) => window.title()))
      ).toContain("快捷取用");
      await expect.poll(() =>
        application.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().some(
            (window) => window.getTitle() === "快捷取用" && window.isVisible()
          )
        )
      ).toBe(true);
      for (const window of application.windows()) {
        if ((await window.title()) === "快捷取用") {
          return window;
        }
      }
      throw new Error("quick window did not open");
    });
  },
  isQuickWindowVisible: async ({}, use) => {
    await use((application) =>
      application.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().some(
          (window) => window.getTitle() === "快捷取用" && window.isVisible()
        )
      )
    );
  },
  readClipboardText: async ({ dataDirectory }, use) => {
    await use(async () => {
      try {
        return await readFile(path.join(dataDirectory, "clipboard-write.txt"), "utf8");
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") {
          return null;
        }
        throw error;
      }
    });
  },
  seedClipboardText: async ({ dataDirectory }, use) => {
    await use(async (text) => {
      await mkdir(dataDirectory, { recursive: true });
      await writeFile(path.join(dataDirectory, "clipboard-write.txt"), text, "utf8");
    });
  },
  readPersistedPrompts: async ({ dataDirectory }, use) => {
    await use(async () => {
      const source = await readFile(path.join(dataDirectory, "library.json"), "utf8");
      const library = JSON.parse(source) as {
        prompts: Array<{
          id: string;
          title: string;
          body: string;
          categoryId: string | null;
          tagIds: string[];
          createdAt: string;
          lastUsedAt: string | null;
        }>;
      };
      return library.prompts;
    });
  }
});

export { expect };
