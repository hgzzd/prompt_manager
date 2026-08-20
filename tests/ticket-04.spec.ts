import { expect, test } from "./application-fixture";

test.describe.configure({ timeout: 30_000 });

test("一个搜索框通过四个互斥范围实时执行字面搜索", async ({
  launchApplication,
  seedLibrary
}) => {
  await seedLibrary({
    categories: [{ id: "category-work", name: "Alpha 分类" }],
    tags: [{ id: "tag-focus", name: "Alpha 标签" }],
    prompts: [
      prompt("title", "Alpha 标题", "普通正文"),
      prompt("body", "正文命中", "这里包含 aLpHa 字面文本"),
      prompt("category", "分类命中", "普通正文", "category-work"),
      prompt("tag", "标签命中", "普通正文", null, ["tag-focus"]),
      prompt("excluded", "近似但不连续", "Al-pha 不应命中"),
      prompt("literal", "模板 [x]", "特殊字符按字面搜索"),
      prompt("chinese", "中文多行", "第一行\n这里有中文针\n第三行")
    ]
  });

  const application = await launchApplication();
  const window = await application.firstWindow();
  const search = window.getByRole("searchbox", { name: "搜索提示词" });
  const scope = window.getByRole("radiogroup", { name: "搜索范围" });

  await expect(scope.getByRole("radio", { name: "全部" })).toBeChecked();
  await expect(scope.getByRole("radio")).toHaveCount(4);
  await search.fill("  ALPHA  ");
  await expect(visibleTitles(window)).toHaveText([
    "标签命中",
    "分类命中",
    "Alpha 标题",
    "正文命中"
  ]);

  await scope.getByRole("radio", { name: "仅标签" }).check();
  await expect(visibleTitles(window)).toHaveText(["标签命中"]);
  await scope.getByRole("radio", { name: "仅分类" }).check();
  await expect(visibleTitles(window)).toHaveText(["分类命中"]);
  await scope.getByRole("radio", { name: "仅提示词内容" }).check();
  await expect(visibleTitles(window)).toHaveText(["Alpha 标题", "正文命中"]);

  await search.fill("不存在");
  await expect(window.getByText("没有匹配的提示词", { exact: true })).toBeVisible();
  await expect(visibleTitles(window)).toHaveCount(0);

  await search.fill("[x]");
  await expect(visibleTitles(window)).toHaveText(["模板 [x]"]);

  await search.fill("中文针");
  const chineseResult = window.getByRole("article", { name: "中文多行" });
  await expect(chineseResult.locator("pre")).toContainText("这里有中文针");
  await expect(chineseResult.locator("pre mark")).toHaveText("中文针");
});

test("非空查询先按最高命中字段再按取用和创建时间排序", async ({
  launchApplication,
  seedLibrary
}) => {
  await seedLibrary({
    categories: [{ id: "category-alpha", name: "Alpha 分类" }],
    tags: [{ id: "tag-alpha", name: "Alpha 标签" }],
    prompts: [
      prompt("body-used", "正文最近取用", "alpha", null, [], {
        lastUsedAt: "2026-08-20T12:00:00.000Z"
      }),
      prompt("title-used", "Alpha 标题命中", "普通正文", null, [], {
        lastUsedAt: "2026-08-20T11:00:00.000Z"
      }),
      prompt("category-newest", "分类命中", "普通正文", "category-alpha", [], {
        lastUsedAt: "2026-08-20T13:00:00.000Z"
      }),
      prompt("tag-used-old", "标签已取用较早", "普通正文", null, ["tag-alpha"], {
        lastUsedAt: "2026-08-20T08:00:00.000Z"
      }),
      prompt("tag-used-new", "标签已取用最近", "普通正文", null, ["tag-alpha"], {
        lastUsedAt: "2026-08-20T09:00:00.000Z"
      }),
      prompt("tag-unused-old", "标签未取用较早", "普通正文", null, ["tag-alpha"], {
        createdAt: "2026-08-18T00:00:00.000Z"
      }),
      prompt("tag-unused-new", "标签未取用最近", "普通正文", null, ["tag-alpha"], {
        createdAt: "2026-08-19T00:00:00.000Z"
      }),
      prompt("multi", "Alpha 多字段", "普通正文", null, ["tag-alpha"], {
        lastUsedAt: "2026-08-20T10:00:00.000Z"
      })
    ]
  });

  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("searchbox", { name: "搜索提示词" }).fill("alpha");
  await expect(visibleTitles(window)).toHaveText([
    "Alpha 多字段",
    "标签已取用最近",
    "标签已取用较早",
    "标签未取用最近",
    "标签未取用较早",
    "分类命中",
    "Alpha 标题命中",
    "正文最近取用"
  ]);

  await window.getByRole("radio", { name: "仅提示词内容" }).check();
  await expect(visibleTitles(window)).toHaveText([
    "Alpha 标题命中",
    "Alpha 多字段",
    "正文最近取用"
  ]);
});

test("空查询忽略当前范围并按取用和创建时间展示全库", async ({
  launchApplication,
  seedLibrary
}) => {
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [
      prompt("unused-old", "未取用较早", "正文", null, [], {
        createdAt: "2026-08-17T00:00:00.000Z"
      }),
      prompt("used-old", "已取用较早", "正文", null, [], {
        lastUsedAt: "2026-08-19T00:00:00.000Z"
      }),
      prompt("unused-new", "未取用最近", "正文", null, [], {
        createdAt: "2026-08-18T00:00:00.000Z"
      }),
      prompt("used-new", "已取用最近", "正文", null, [], {
        lastUsedAt: "2026-08-20T00:00:00.000Z"
      })
    ]
  });

  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("radio", { name: "仅标签" }).check();
  await expect(visibleTitles(window)).toHaveText([
    "已取用最近",
    "已取用较早",
    "未取用最近",
    "未取用较早"
  ]);
});

test("结果投影高亮所有可见字面命中并让摘要围绕正文首次命中", async ({
  launchApplication,
  seedLibrary
}) => {
  const body = `${"开头".repeat(45)}Needle-FIRST-${"中段".repeat(45)}needle-SECOND`;
  await seedLibrary({
    categories: [{ id: "category", name: "Needle 分类" }],
    tags: [
      { id: "tag-one", name: "Needle 标签" },
      { id: "tag-two", name: "第二 needle" }
    ],
    prompts: [
      prompt(
        "projection",
        "Needle 标题 needle",
        body,
        "category",
        ["tag-one", "tag-two"],
        { lastUsedAt: "2026-08-20T10:00:00.000Z" }
      )
    ]
  });

  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("radio", { name: "仅标签" }).check();
  await window.getByRole("searchbox", { name: "搜索提示词" }).fill("needle");

  const card = window.getByRole("article", { name: "Needle 标题 needle" });
  await expect(card.locator("h2 mark")).toHaveText(["Needle", "needle"]);
  await expect(card.locator("p").filter({ hasText: "分类：" }).locator("mark")).toHaveText("Needle");
  await expect(card.locator("p").filter({ hasText: "标签：" }).locator("mark")).toHaveText([
    "Needle",
    "needle"
  ]);
  await expect(card.locator("pre mark")).toHaveText("Needle");
  await expect(card.locator("pre")).toContainText("Needle-FIRST");
  await expect(card.locator("pre")).not.toContainText("needle-SECOND");
  await expect(card).not.toContainText("2026-08-20");
  await expect(card).not.toContainText("字符");

  await window.getByRole("searchbox", { name: "搜索提示词" }).fill("   ");
  await expect(card.locator("pre")).toHaveText(new RegExp(`^${"开头".repeat(8)}`));
  await expect(card.locator("mark")).toHaveCount(0);
});

test("选择管理结果只打开编辑区域且不取用提示词", async ({
  launchApplication,
  readPersistedPrompts,
  seedLibrary
}) => {
  const originalLastUsedAt = "2026-08-18T09:30:00.000Z";
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [
      prompt("edit", "打开编辑", "  完整正文\n保持原样  ", null, [], {
        lastUsedAt: originalLastUsedAt
      })
    ]
  });

  const application = await launchApplication();
  const window = await application.firstWindow();
  await application.evaluate(({ clipboard }) => clipboard.writeText("剪贴板哨兵"));
  await window.getByRole("searchbox", { name: "搜索提示词" }).fill("编辑");
  await window.getByRole("article", { name: "打开编辑" }).click();

  await expect(window.getByRole("heading", { name: "编辑提示词" })).toBeVisible();
  await expect(window.getByLabel("标题", { exact: true })).toHaveValue("打开编辑");
  await expect(window.getByLabel("正文")).toHaveValue("  完整正文\n保持原样  ");
  expect(await application.evaluate(({ clipboard }) => clipboard.readText())).toBe("剪贴板哨兵");
  expect(await readPersistedPrompts()).toEqual([
    expect.objectContaining({ title: "打开编辑", lastUsedAt: originalLastUsedAt })
  ]);
});

test("超长正文查询仍在摘要中完整展示并高亮首次命中", async ({
  launchApplication,
  seedLibrary
}) => {
  const query = "a".repeat(100);
  await seedLibrary({
    categories: [],
    tags: [],
    prompts: [prompt("long-query", "超长查询", `${"前".repeat(50)}${query}结尾`)]
  });

  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("searchbox", { name: "搜索提示词" }).fill(query);
  const summary = window.getByRole("article", { name: "超长查询" }).locator("pre");
  await expect(summary.locator("mark")).toHaveText(query);
  await expect(summary).toContainText(query);
});

function visibleTitles(window: import("@playwright/test").Page) {
  return window.locator(".prompt-card h2");
}

function prompt(
  id: string,
  title: string,
  body: string,
  categoryId: string | null = null,
  tagIds: string[] = [],
  times: { createdAt?: string; lastUsedAt?: string } = {}
) {
  return {
    id,
    title,
    body,
    categoryId,
    tagIds,
    createdAt: times.createdAt ?? `2026-08-20T00:00:0${id.length}.000Z`,
    lastUsedAt: times.lastUsedAt ?? null
  };
}
