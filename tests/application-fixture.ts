import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication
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
  readPersistedPrompts: () => Promise<
    Array<{ title: string; createdAt: string; lastUsedAt: string | null }>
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
  readPersistedPrompts: async ({ dataDirectory }, use) => {
    await use(async () => {
      const source = await readFile(path.join(dataDirectory, "library.json"), "utf8");
      const library = JSON.parse(source) as {
        prompts: Array<{
          title: string;
          createdAt: string;
          lastUsedAt: string | null;
        }>;
      };
      return library.prompts;
    });
  }
});

export { expect };
