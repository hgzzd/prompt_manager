import type { Category, LocalLibrary, Prompt } from "./library";

const currentFormatVersion = 1;

export class InvalidLibraryFileError extends Error {
  constructor() {
    super("invalid library file");
    this.name = "InvalidLibraryFileError";
  }
}

export class UnsupportedLibraryFileVersionError extends Error {
  constructor() {
    super("unsupported library file version");
    this.name = "UnsupportedLibraryFileVersionError";
  }
}

export function encodeLibraryFile(library: LocalLibrary): string {
  return JSON.stringify({ formatVersion: currentFormatVersion, library });
}

export function decodeLibraryFile(source: string): LocalLibrary {
  let document: unknown;
  try {
    document = JSON.parse(source);
  } catch {
    throw new InvalidLibraryFileError();
  }
  if (!isRecord(document)) throw new InvalidLibraryFileError();
  if (typeof document.formatVersion !== "number") {
    throw new InvalidLibraryFileError();
  }
  if (document.formatVersion !== currentFormatVersion) {
    throw new UnsupportedLibraryFileVersionError();
  }
  if (!hasExactKeys(document, ["formatVersion", "library"])) {
    throw new InvalidLibraryFileError();
  }
  if (!isRecord(document.library)) throw new InvalidLibraryFileError();
  if (!hasExactKeys(document.library, ["prompts", "categories", "tags"])) {
    throw new InvalidLibraryFileError();
  }
  const { prompts, categories, tags } = document.library;
  if (!Array.isArray(prompts) || !Array.isArray(categories) || !Array.isArray(tags)) {
    throw new InvalidLibraryFileError();
  }
  const library = {
    prompts: prompts.map(parsePrompt),
    categories: categories.map(parseOrganization),
    tags: tags.map(parseOrganization)
  };
  assertUnique(library.prompts.map((prompt) => prompt.id));
  assertUnique(library.categories.map((category) => category.id));
  assertUnique(library.tags.map((tag) => tag.id));
  assertUnique(library.categories.map((category) => category.name.toLowerCase()));
  assertUnique(library.tags.map((tag) => tag.name.toLowerCase()));
  const categoryIds = new Set(library.categories.map((category) => category.id));
  const tagIds = new Set(library.tags.map((tag) => tag.id));
  for (const prompt of library.prompts) {
    assertUnique(prompt.tagIds);
    if (prompt.categoryId !== null && !categoryIds.has(prompt.categoryId)) {
      throw new InvalidLibraryFileError();
    }
    if (prompt.tagIds.some((tagId) => !tagIds.has(tagId))) {
      throw new InvalidLibraryFileError();
    }
  }
  return library;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return (
    actual.length === expected.length &&
    actual.every((key, index) => key === expected[index])
  );
}

function parsePrompt(value: unknown): Prompt {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      "id",
      "title",
      "body",
      "categoryId",
      "tagIds",
      "createdAt",
      "lastUsedAt"
    ]) ||
    !isNonBlankString(value.id) ||
    !isStoredName(value.title) ||
    typeof value.body !== "string" ||
    value.body.trim().length === 0 ||
    (value.categoryId !== null && typeof value.categoryId !== "string") ||
    !isStringArray(value.tagIds) ||
    !isCanonicalTimestamp(value.createdAt) ||
    (value.lastUsedAt !== null && !isCanonicalTimestamp(value.lastUsedAt))
  ) {
    throw new InvalidLibraryFileError();
  }
  return {
    id: value.id,
    title: value.title,
    body: value.body,
    categoryId: value.categoryId,
    tagIds: value.tagIds,
    createdAt: value.createdAt,
    lastUsedAt: value.lastUsedAt
  };
}

function parseOrganization(value: unknown): Category {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ["id", "name"]) ||
    !isNonBlankString(value.id) ||
    !isStoredName(value.name)
  ) {
    throw new InvalidLibraryFileError();
  }
  return { id: value.id, name: value.name };
}

function isNonBlankString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStoredName(value: unknown): value is string {
  return isNonBlankString(value) && value === value.trim();
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isCanonicalTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

function assertUnique(values: string[]): void {
  if (new Set(values).size !== values.length) {
    throw new InvalidLibraryFileError();
  }
}
