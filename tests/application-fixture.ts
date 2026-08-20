import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication
} from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const projectRoot = path.resolve(__dirname, "..");

type ApplicationFixture = {
  dataDirectory: string;
  launchApplication: (
    overrides?: NodeJS.ProcessEnv
  ) => Promise<ElectronApplication>;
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
