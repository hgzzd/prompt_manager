import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import type { LibraryRepository, LocalLibrary } from "./library";

const emptyLibrary = (): LocalLibrary => ({ prompts: [] });

export class JsonLibraryRepository implements LibraryRepository {
  private readonly libraryPath: string;

  constructor(
    private readonly dataDirectory: string,
    private readonly failures: { read?: boolean; write?: boolean } = {}
  ) {
    this.libraryPath = path.join(dataDirectory, "library.json");
  }

  async load(): Promise<LocalLibrary> {
    if (this.failures.read) {
      throw new Error("simulated persistence failure");
    }
    try {
      const source = await readFile(this.libraryPath, "utf8");
      return JSON.parse(source) as LocalLibrary;
    } catch (error) {
      if (isMissingFile(error)) {
        return emptyLibrary();
      }
      throw error;
    }
  }

  async replace(library: LocalLibrary): Promise<void> {
    await mkdir(this.dataDirectory, { recursive: true });
    const temporaryPath = path.join(
      this.dataDirectory,
      `.library-${randomUUID()}.tmp`
    );

    try {
      const file = await open(temporaryPath, "wx");
      try {
        await file.writeFile(JSON.stringify(library), "utf8");
        await file.sync();
      } finally {
        await file.close();
      }

      if (this.failures.write) {
        throw new Error("simulated persistence failure");
      }

      await rename(temporaryPath, this.libraryPath);
    } catch (error) {
      await rm(temporaryPath, { force: true });
      throw error;
    }
  }
}

function isMissingFile(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
