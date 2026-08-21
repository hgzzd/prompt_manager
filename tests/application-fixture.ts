import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from "@playwright/test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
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
  blurQuickWindow: (application: ElectronApplication) => Promise<void>;
  hideManagementWindow: (application: ElectronApplication) => Promise<void>;
  isManagementWindowVisible: (
    application: ElectronApplication
  ) => Promise<boolean>;
  triggerGlobalShortcut: (application: ElectronApplication) => Promise<void>;
  readRegisteredShortcut: () => Promise<string>;
  setQuickWindowForeground: (
    application: ElectronApplication,
    foreground: boolean
  ) => Promise<void>;
  readQuickWindowPresentationState: (
    application: ElectronApplication
  ) => Promise<"hidden" | "background" | "foreground" | "unavailable">;
  setActiveDisplayWorkArea: (
    application: ElectronApplication,
    workArea: { x: number; y: number; width: number; height: number }
  ) => Promise<void>;
  readQuickWindowPlacements: () => Promise<
    Array<{ x: number; y: number; width: number; height: number }>
  >;
  isQuickWindowVisible: (application: ElectronApplication) => Promise<boolean>;
  readClipboardText: () => Promise<string | null>;
  seedClipboardText: (text: string) => Promise<void>;
  readExportedLibraryFile: () => Promise<string>;
  writeImportLibraryFile: (source: string) => Promise<void>;
  readImportSelectionCount: () => Promise<number>;
  clearPersistedLibrary: () => Promise<void>;
  readPersistedLibrary: () => Promise<LocalLibrary>;
  listBackupFiles: () => Promise<string[]>;
  readBackupLibraryFile: (name: string) => Promise<string>;
  readOpenedBackupFolder: () => Promise<string>;
  backupHasStarted: () => Promise<boolean>;
  listDataFiles: () => Promise<string[]>;
  exportLibraryFile: (library: LocalLibrary) => Promise<string>;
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
          PROMPT_MANAGER_TEST_EXPORT_PATH: path.join(
            dataDirectory,
            "exported-library.json"
          ),
          PROMPT_MANAGER_TEST_IMPORT_PATH: path.join(
            dataDirectory,
            "import-library.json"
          ),
          PROMPT_MANAGER_TEST_IMPORT_SELECTION_COUNT_PATH: path.join(
            dataDirectory,
            "import-selection-count.txt"
          ),
          PROMPT_MANAGER_TEST_OPENED_BACKUP_FOLDER_PATH: path.join(
            dataDirectory,
            "opened-backup-folder.txt"
          ),
          PROMPT_MANAGER_TEST_BACKUP_STARTED_PATH: path.join(
            dataDirectory,
            "backup-started.txt"
          ),
          PROMPT_MANAGER_TEST_REGISTERED_SHORTCUT_PATH: path.join(
            dataDirectory,
            "registered-shortcut.txt"
          ),
          PROMPT_MANAGER_TEST_WINDOW_PLACEMENTS_PATH: path.join(
            dataDirectory,
            "window-placements.json"
          ),
          ...overrides
        }
      });
      const closeElectronApplication = application.close.bind(application);
      application.close = async () => {
        await application
          .evaluate(({ app }) => app.exit())
          .catch(() => undefined);
        await closeElectronApplication().catch(() => undefined);
      };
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
      await expect.poll(() => readTestWindowVisibility(application, "quick")).toBe(true);
      for (const window of application.windows()) {
        if ((await window.title()) === "快捷取用") {
          return window;
        }
      }
      throw new Error("quick window did not open");
    });
  },
  blurQuickWindow: async ({}, use) => {
    await use(async (application) => {
      await application.evaluate(({ app }) => {
        app.emit("prompt-manager:test-blur-quick-window");
      });
    });
  },
  hideManagementWindow: async ({}, use) => {
    await use(async (application) => {
      await application.evaluate(({ app }) => {
        app.emit("prompt-manager:test-hide-management-window");
      });
    });
  },
  isManagementWindowVisible: async ({}, use) => {
    await use((application) => readTestWindowVisibility(application, "management"));
  },
  triggerGlobalShortcut: async ({}, use) => {
    await use(async (application) => {
      await application.evaluate(({ app }) => {
        app.emit("prompt-manager:test-trigger-global-shortcut");
      });
    });
  },
  readRegisteredShortcut: async ({ dataDirectory }, use) => {
    await use(() =>
      readFile(path.join(dataDirectory, "registered-shortcut.txt"), "utf8")
    );
  },
  setQuickWindowForeground: async ({}, use) => {
    await use(async (application, foreground) => {
      await application.evaluate(({ app }, value) => {
        app.emit("prompt-manager:test-set-quick-window-foreground", value);
      }, foreground);
    });
  },
  readQuickWindowPresentationState: async ({}, use) => {
    await use((application) =>
      application.evaluate(({ app }) =>
        new Promise<"hidden" | "background" | "foreground" | "unavailable">(
          (resolve) => {
            const handled = app.emit(
              "prompt-manager:test-read-quick-window-presentation-state",
              resolve
            );
            if (!handled) resolve("unavailable");
          }
        )
      )
    );
  },
  setActiveDisplayWorkArea: async ({}, use) => {
    await use(async (application, workArea) => {
      await application.evaluate(({ app }, value) => {
        app.emit("prompt-manager:test-set-active-display-work-area", value);
      }, workArea);
    });
  },
  readQuickWindowPlacements: async ({ dataDirectory }, use) => {
    await use(async () =>
      JSON.parse(
        await readFile(path.join(dataDirectory, "window-placements.json"), "utf8")
      )
    );
  },
  isQuickWindowVisible: async ({}, use) => {
    await use((application) => readTestWindowVisibility(application, "quick"));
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
  readExportedLibraryFile: async ({ dataDirectory }, use) => {
    await use(() =>
      readFile(path.join(dataDirectory, "exported-library.json"), "utf8")
    );
  },
  writeImportLibraryFile: async ({ dataDirectory }, use) => {
    await use((source) =>
      writeFile(path.join(dataDirectory, "import-library.json"), source, "utf8")
    );
  },
  readImportSelectionCount: async ({ dataDirectory }, use) => {
    await use(async () =>
      Number(
        await readFile(
          path.join(dataDirectory, "import-selection-count.txt"),
          "utf8"
        )
      )
    );
  },
  clearPersistedLibrary: async ({ dataDirectory }, use) => {
    await use(() =>
      writeFile(
        path.join(dataDirectory, "library.json"),
        JSON.stringify({ prompts: [], categories: [], tags: [] }),
        "utf8"
      )
    );
  },
  readPersistedLibrary: async ({ dataDirectory }, use) => {
    await use(async () =>
      JSON.parse(
        await readFile(path.join(dataDirectory, "library.json"), "utf8")
      ) as LocalLibrary
    );
  },
  listBackupFiles: async ({ dataDirectory }, use) => {
    await use(async () => {
      try {
        return await readdir(path.join(dataDirectory, "backups"));
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") {
          return [];
        }
        throw error;
      }
    });
  },
  readBackupLibraryFile: async ({ dataDirectory }, use) => {
    await use((name) =>
      readFile(path.join(dataDirectory, "backups", name), "utf8")
    );
  },
  readOpenedBackupFolder: async ({ dataDirectory }, use) => {
    await use(() =>
      readFile(path.join(dataDirectory, "opened-backup-folder.txt"), "utf8")
    );
  },
  backupHasStarted: async ({ dataDirectory }, use) => {
    await use(async () => {
      try {
        return (
          await readFile(path.join(dataDirectory, "backup-started.txt"), "utf8")
        ) === "started";
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") {
          return false;
        }
        throw error;
      }
    });
  },
  listDataFiles: async ({ dataDirectory }, use) => {
    await use(() => readdir(dataDirectory));
  },
  exportLibraryFile: async (
    { launchApplication, readExportedLibraryFile, seedLibrary },
    use
  ) => {
    await use(async (library) => {
      await seedLibrary(library);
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
      await application.evaluate(({ app }) => app.exit());
      return source;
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

async function readTestWindowVisibility(
  application: ElectronApplication,
  windowType: "management" | "quick"
): Promise<boolean> {
  return application.evaluate(({ app }, type) =>
    new Promise<boolean>((resolve) => {
      app.emit(`prompt-manager:test-read-${type}-window-visible`, resolve);
    }), windowType
  );
}
