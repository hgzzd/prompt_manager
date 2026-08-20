import type { LocalLibrary, Prompt } from "./library";

export const searchScopes = ["all", "tags", "categories", "content"] as const;
export type SearchScope = (typeof searchScopes)[number];
export type SearchField = "tag" | "category" | "title" | "body";
export type HighlightSegment = { text: string; matched: boolean };

export type PromptSearchResult = {
  prompt: Prompt;
  matchedField: SearchField | null;
  title: HighlightSegment[];
  category: { name: string; text: HighlightSegment[] } | null;
  tags: Array<{ name: string; text: HighlightSegment[] }>;
  bodySummary: HighlightSegment[];
};

const fieldPriority: Record<SearchScope, SearchField[]> = {
  all: ["tag", "category", "title", "body"],
  tags: ["tag"],
  categories: ["category"],
  content: ["title", "body"]
};

export function searchLibrary(
  library: LocalLibrary,
  rawQuery: string,
  scope: SearchScope
): PromptSearchResult[] {
  const query = rawQuery.trim();
  const fields = fieldPriority[scope];
  const categoryById = new Map(library.categories.map((item) => [item.id, item]));
  const tagById = new Map(library.tags.map((item) => [item.id, item]));

  return library.prompts
    .map((prompt) => {
      const category = prompt.categoryId ? categoryById.get(prompt.categoryId) ?? null : null;
      const tags = prompt.tagIds.flatMap((id) => {
        const tag = tagById.get(id);
        return tag ? [tag] : [];
      });
      const matchedField = query
        ? fields.find((field) => fieldMatches(field, prompt, category?.name, tags.map((tag) => tag.name), query)) ?? null
        : null;
      if (query && matchedField === null) {
        return null;
      }
      return {
        prompt,
        matchedField,
        title: highlightText(prompt.title, query),
        category: category
          ? {
              name: category.name,
              text: highlightText(category.name, query)
            }
          : null,
        tags: tags.map((tag) => ({
          name: tag.name,
          text: highlightText(tag.name, query)
        })),
        bodySummary: summarizeBody(prompt.body, query)
      } satisfies PromptSearchResult;
    })
    .filter((result): result is PromptSearchResult => result !== null)
    .sort((left, right) => {
      if (query) {
        const priority = fields.indexOf(left.matchedField!) - fields.indexOf(right.matchedField!);
        if (priority !== 0) {
          return priority;
        }
      }
      return compareRecency(left.prompt, right.prompt);
    });
}

function fieldMatches(
  field: SearchField,
  prompt: Prompt,
  categoryName: string | undefined,
  tagNames: string[],
  query: string
): boolean {
  if (field === "tag") {
    return tagNames.some((name) => literalIndex(name, query) >= 0);
  }
  if (field === "category") {
    return categoryName !== undefined && literalIndex(categoryName, query) >= 0;
  }
  return literalIndex(field === "title" ? prompt.title : prompt.body, query) >= 0;
}

function compareRecency(left: Prompt, right: Prompt): number {
  if (left.lastUsedAt && right.lastUsedAt) {
    return right.lastUsedAt.localeCompare(left.lastUsedAt);
  }
  if (left.lastUsedAt) {
    return -1;
  }
  if (right.lastUsedAt) {
    return 1;
  }
  return right.createdAt.localeCompare(left.createdAt);
}

function literalIndex(text: string, query: string): number {
  return foldEnglishCase(text).indexOf(foldEnglishCase(query));
}

function foldEnglishCase(text: string): string {
  return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

function highlightText(text: string, query: string): HighlightSegment[] {
  if (query.length === 0) {
    return [{ text, matched: false }];
  }
  const segments: HighlightSegment[] = [];
  let offset = 0;
  while (offset < text.length) {
    const relativeIndex = literalIndex(text.slice(offset), query);
    if (relativeIndex < 0) {
      segments.push({ text: text.slice(offset), matched: false });
      break;
    }
    const index = offset + relativeIndex;
    if (index > offset) {
      segments.push({ text: text.slice(offset, index), matched: false });
    }
    segments.push({ text: text.slice(index, index + query.length), matched: true });
    offset = index + query.length;
  }
  return segments.length > 0 ? segments : [{ text, matched: false }];
}

function summarizeBody(body: string, query: string): HighlightSegment[] {
  const maximumLength = 120;
  const matchIndex = query ? literalIndex(body, query) : -1;
  const start = matchIndex >= 0 ? Math.max(0, matchIndex - 40) : 0;
  const end = Math.min(
    body.length,
    Math.max(start + maximumLength, matchIndex >= 0 ? matchIndex + query.length : 0)
  );
  const prefix = start > 0 ? "…" : "";
  const suffix = end < body.length ? "…" : "";
  return [
    ...(prefix ? [{ text: prefix, matched: false }] : []),
    ...highlightText(body.slice(start, end), query),
    ...(suffix ? [{ text: suffix, matched: false }] : [])
  ];
}
