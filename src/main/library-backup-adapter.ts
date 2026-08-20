import { randomUUID } from "node:crypto";
import { mkdir, open, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { shell } from "electron";

export type BackupReceipt = {
  filePath: string;
  folderPath: string;
};

export interface LibraryBackupAdapter {
  create(document: string): Promise<BackupReceipt>;
  openFolder(folderPath: string): Promise<void>;
}

type BackupControls = {
  failCreate?: boolean;
  failAfterCreate?: boolean;
  createDelayMs?: number;
  createStartedPath?: string;
  openedFolderPath?: string;
};

export class ElectronLibraryBackupAdapter implements LibraryBackupAdapter {
  constructor(
    private readonly dataDirectory: string,
    private readonly now: () => Date,
    private readonly createId: () => string = randomUUID
  ) {}

  create(document: string): Promise<BackupReceipt> {
    return createBackup(
      this.dataDirectory,
      document,
      this.now(),
      this.createId()
    );
  }

  async openFolder(folderPath: string): Promise<void> {
    const error = await shell.openPath(folderPath);
    if (error) throw new Error(error);
  }
}

export class TestLibraryBackupAdapter implements LibraryBackupAdapter {
  constructor(
    private readonly dataDirectory: string,
    private readonly now: () => Date,
    private readonly createId: () => string,
    private readonly controls: BackupControls = {}
  ) {}

  create(document: string): Promise<BackupReceipt> {
    return this.createControlledBackup(document);
  }

  private async createControlledBackup(document: string): Promise<BackupReceipt> {
    if (this.controls.createStartedPath) {
      await writeFile(this.controls.createStartedPath, "started", "utf8");
    }
    if (this.controls.createDelayMs) {
      await new Promise((resolve) =>
        setTimeout(resolve, this.controls.createDelayMs)
      );
    }
    const receipt = await createBackup(
      this.dataDirectory,
      document,
      this.now(),
      this.createId(),
      this.controls.failCreate
    );
    if (this.controls.failAfterCreate) {
      throw new Error("simulated failure after backup");
    }
    return receipt;
  }

  async openFolder(folderPath: string): Promise<void> {
    if (!this.controls.openedFolderPath) return;
    await writeFile(this.controls.openedFolderPath, folderPath, "utf8");
  }
}

async function createBackup(
  dataDirectory: string,
  document: string,
  createdAt: Date,
  id: string,
  failBeforeRename = false
): Promise<BackupReceipt> {
  const folderPath = path.join(dataDirectory, "backups");
  await mkdir(folderPath, { recursive: true });
  const timestamp = createdAt.toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(
    folderPath,
    `prompt-library-backup-${timestamp}-${id}.json`
  );
  const temporaryPath = path.join(folderPath, `.backup-${id}.tmp`);
  try {
    const file = await open(temporaryPath, "wx");
    try {
      await file.writeFile(document, "utf8");
      await file.sync();
    } finally {
      await file.close();
    }
    if (failBeforeRename) {
      throw new Error("simulated backup failure");
    }
    await rename(temporaryPath, filePath);
    return { filePath, folderPath };
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}
