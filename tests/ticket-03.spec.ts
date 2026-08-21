import { expect, test } from "./application-fixture";

test.describe.configure({ timeout: 30_000 });

test("内联创建单一分类和多个标签并跨重启保留关系", async ({
  launchApplication
}) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题", { exact: true }).fill("发布文章");
  await firstWindow.getByLabel("正文").fill("整理并发布文章");

  await firstWindow.getByLabel("新分类").fill("  工作  ");
  await firstWindow.getByRole("button", { name: "创建分类" }).click();
  await expect(firstWindow.getByRole("combobox", { name: "分类" })).toHaveValue(/.+/);

  await firstWindow.getByLabel("新标签").fill("AI");
  await firstWindow.getByRole("button", { name: "创建标签" }).click();
  await firstWindow.getByLabel("新标签").fill("写作");
  await firstWindow.getByRole("button", { name: "创建标签" }).click();
  await firstWindow.getByRole("checkbox", { name: "AI" }).check();
  await firstWindow.getByRole("checkbox", { name: "写作" }).check();
  await firstWindow.getByRole("button", { name: "保存" }).click();

  const firstCard = firstWindow.getByRole("article", { name: "发布文章" });
  await expect(firstCard.getByText("分类：工作")).toBeVisible();
  await expect(firstCard.getByText("标签：AI、写作")).toBeVisible();
  await firstRun.close();

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  const secondCard = secondWindow.getByRole("article", { name: "发布文章" });
  await expect(secondCard.getByText("分类：工作")).toBeVisible();
  await expect(secondCard.getByText("标签：AI、写作")).toBeVisible();
  await secondCard.click();
  await expect(secondWindow.getByRole("combobox", { name: "分类" })).toHaveValue(/.+/);
  await expect(secondWindow.getByRole("checkbox", { name: "AI" })).toBeChecked();
  await expect(secondWindow.getByRole("checkbox", { name: "写作" })).toBeChecked();
});

test("取消不保存关系更改且移除最后关系不会删除分类或标签", async ({
  launchApplication
}) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题", { exact: true }).fill("关系维护");
  await window.getByLabel("正文").fill("关系正文");
  await window.getByLabel("新分类").fill("工作");
  await window.getByRole("button", { name: "创建分类" }).click();
  await window.getByLabel("新标签").fill("AI");
  await window.getByRole("button", { name: "创建标签" }).click();
  await window.getByLabel("新标签").fill("写作");
  await window.getByRole("button", { name: "创建标签" }).click();
  await window.getByRole("button", { name: "保存" }).click();

  await window.getByRole("article", { name: "关系维护" }).click();
  await window.getByRole("combobox", { name: "分类" }).selectOption("");
  await window.getByRole("checkbox", { name: "AI" }).uncheck();
  await window.getByRole("button", { name: "取消" }).click();

  await window.getByRole("article", { name: "关系维护" }).click();
  await expect(window.getByRole("combobox", { name: "分类" })).toHaveValue(/.+/);
  await expect(window.getByRole("checkbox", { name: "AI" })).toBeChecked();

  await window.getByRole("combobox", { name: "分类" }).selectOption("");
  await window.getByRole("checkbox", { name: "AI" }).uncheck();
  await window.getByRole("button", { name: "保存" }).click();
  const card = window.getByRole("article", { name: "关系维护" });
  await expect(card.getByText(/分类：/)).toHaveCount(0);
  await expect(card.getByText("标签：写作")).toBeVisible();

  await card.click();
  await expect(window.getByRole("combobox", { name: "分类" }).getByRole("option", {
    name: "工作"
  })).toHaveCount(1);
  await expect(window.getByRole("checkbox", { name: "AI" })).not.toBeChecked();
});

test("分类和标签名称整理后分别按英文大小写不敏感唯一", async ({
  launchApplication
}) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题", { exact: true }).fill("同名规则");
  await window.getByLabel("正文").fill("验证组织名称");

  await window.getByLabel("新分类").fill(" \t ");
  await window.getByRole("button", { name: "创建分类" }).click();
  await expect(window.getByRole("alert")).toHaveText("分类名不能为空");
  await window.getByLabel("新分类").fill("  AI  ");
  await window.getByRole("button", { name: "创建分类" }).click();
  await window.getByLabel("新分类").fill("ai");
  await window.getByRole("button", { name: "创建分类" }).click();
  await expect(window.getByRole("alert")).toHaveText("分类已存在");

  await window.getByLabel("新标签").fill("  ai  ");
  await window.getByRole("button", { name: "创建标签" }).click();
  await window.getByLabel("新标签").fill("AI");
  await window.getByRole("button", { name: "创建标签" }).click();
  await expect(window.getByRole("alert")).toHaveText("标签已存在");
  await window.getByRole("button", { name: "保存" }).click();

  const card = window.getByRole("article", { name: "同名规则" });
  await expect(card.getByText("分类：AI")).toBeVisible();
  await expect(card.getByText("标签：ai")).toBeVisible();
});

test("重命名分类和标签会同步反映到所有既有关联", async ({
  launchApplication
}) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题", { exact: true }).fill("第一条");
  await firstWindow.getByLabel("正文").fill("第一条正文");
  await firstWindow.getByLabel("新分类").fill("工作");
  await firstWindow.getByRole("button", { name: "创建分类" }).click();
  await firstWindow.getByLabel("新标签").fill("待办");
  await firstWindow.getByRole("button", { name: "创建标签" }).click();
  await firstWindow.getByRole("button", { name: "保存" }).click();

  await firstWindow.getByRole("button", { name: "添加提示词", exact: true }).click();
  await firstWindow.getByLabel("标题", { exact: true }).fill("第二条");
  await firstWindow.getByLabel("正文").fill("第二条正文");
  await firstWindow.getByRole("combobox", { name: "分类" }).selectOption({ label: "工作" });
  await firstWindow.getByRole("checkbox", { name: "待办" }).check();
  await firstWindow.getByRole("button", { name: "保存" }).click();

  const category = firstWindow.getByRole("group", { name: "分类 工作" });
  await category.getByRole("textbox").fill("  项目  ");
  await category.getByRole("button", { name: "重命名" }).click();
  await expect(firstWindow.getByRole("group", { name: "分类 项目" })).toBeVisible();
  const tag = firstWindow.getByRole("group", { name: "标签 待办" });
  await tag.getByRole("textbox").fill("重要");
  await tag.getByRole("button", { name: "重命名" }).click();

  for (const title of ["第一条", "第二条"]) {
    const card = firstWindow.getByRole("article", { name: title });
    await expect(card.getByText("分类：项目")).toBeVisible();
    await expect(card.getByText("标签：重要")).toBeVisible();
  }
  await firstRun.close();

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  await expect(
    secondWindow.getByRole("article", { name: "第一条" }).getByText("分类：项目")
  ).toBeVisible();
  await expect(
    secondWindow.getByRole("article", { name: "第二条" }).getByText("标签：重要")
  ).toBeVisible();
});

test("删除分类或标签只移除对应关系而不删除提示词", async ({
  launchApplication
}) => {
  const firstRun = await launchApplication();
  const firstWindow = await firstRun.firstWindow();
  await firstWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await firstWindow.getByLabel("标题", { exact: true }).fill("保留提示词");
  await firstWindow.getByLabel("正文").fill("不能随组织信息删除");
  await firstWindow.getByLabel("新分类").fill("临时分类");
  await firstWindow.getByRole("button", { name: "创建分类" }).click();
  await firstWindow.getByLabel("新标签").fill("待删除标签");
  await firstWindow.getByRole("button", { name: "创建标签" }).click();
  await firstWindow.getByLabel("新标签").fill("保留标签");
  await firstWindow.getByRole("button", { name: "创建标签" }).click();
  await firstWindow.getByRole("button", { name: "保存" }).click();

  await firstWindow
    .getByRole("group", { name: "分类 临时分类" })
    .getByRole("button", { name: "删除" })
    .click();
  await firstWindow
    .getByRole("group", { name: "标签 待删除标签" })
    .getByRole("button", { name: "删除" })
    .click();

  const card = firstWindow.getByRole("article", { name: "保留提示词" });
  await expect(card).toBeVisible();
  await expect(card.getByText(/分类：/)).toHaveCount(0);
  await expect(card.getByText("标签：保留标签")).toBeVisible();
  await firstRun.close();

  const secondRun = await launchApplication();
  const secondWindow = await secondRun.firstWindow();
  const persistedCard = secondWindow.getByRole("article", { name: "保留提示词" });
  await expect(persistedCard).toBeVisible();
  await expect(persistedCard.getByText(/临时分类|待删除标签/)).toHaveCount(0);
  await expect(persistedCard.getByText("标签：保留标签")).toBeVisible();
});

test("重命名分类和标签时拒绝空名及集合内大小写冲突", async ({
  launchApplication
}) => {
  const application = await launchApplication();
  const window = await application.firstWindow();
  await window.getByRole("button", { name: "添加第一条提示词" }).click();
  await window.getByLabel("标题", { exact: true }).fill("第一组");
  await window.getByLabel("正文").fill("第一组正文");
  await window.getByLabel("新分类").fill("Alpha");
  await window.getByRole("button", { name: "创建分类" }).click();
  await window.getByLabel("新标签").fill("One");
  await window.getByRole("button", { name: "创建标签" }).click();
  await window.getByRole("button", { name: "保存" }).click();
  await window.getByRole("button", { name: "添加提示词", exact: true }).click();
  await window.getByLabel("标题", { exact: true }).fill("第二组");
  await window.getByLabel("正文").fill("第二组正文");
  await window.getByLabel("新分类").fill("Beta");
  await window.getByRole("button", { name: "创建分类" }).click();
  await window.getByLabel("新标签").fill("Two");
  await window.getByRole("button", { name: "创建标签" }).click();
  await window.getByRole("button", { name: "保存" }).click();

  const beta = window.getByRole("group", { name: "分类 Beta" });
  await beta.getByRole("textbox").fill(" \t ");
  await beta.getByRole("button", { name: "重命名" }).click();
  await expect(window.getByRole("alert")).toHaveText("分类名不能为空");
  await beta.getByRole("textbox").fill(" alpha ");
  await beta.getByRole("button", { name: "重命名" }).click();
  await expect(window.getByRole("alert")).toHaveText("分类已存在");

  const two = window.getByRole("group", { name: "标签 Two" });
  await two.getByRole("textbox").fill("ONE");
  await two.getByRole("button", { name: "重命名" }).click();
  await expect(window.getByRole("alert")).toHaveText("标签已存在");
  await expect(window.getByRole("group", { name: "分类 Beta" })).toBeVisible();
  await expect(window.getByRole("group", { name: "标签 Two" })).toBeVisible();
});

test("关系保存失败不会创建组织实体或改变原关系", async ({ launchApplication }) => {
  const seedRun = await launchApplication();
  const seedWindow = await seedRun.firstWindow();
  await seedWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await seedWindow.getByLabel("标题", { exact: true }).fill("原关系");
  await seedWindow.getByLabel("正文").fill("原正文");
  await seedWindow.getByLabel("新分类").fill("原分类");
  await seedWindow.getByRole("button", { name: "创建分类" }).click();
  await seedWindow.getByLabel("新标签").fill("原标签");
  await seedWindow.getByRole("button", { name: "创建标签" }).click();
  await seedWindow.getByRole("button", { name: "保存" }).click();
  await seedRun.close();

  const failingRun = await launchApplication({ PROMPT_MANAGER_TEST_FAIL_WRITES: "1" });
  const failingWindow = await failingRun.firstWindow();
  await failingWindow.getByRole("article", { name: "原关系" }).click();
  await failingWindow.getByLabel("新分类").fill("新分类");
  await failingWindow.getByRole("button", { name: "创建分类" }).click();
  await failingWindow.getByLabel("新标签").fill("新标签");
  await failingWindow.getByRole("button", { name: "创建标签" }).click();
  await failingWindow.getByRole("button", { name: "保存" }).click();
  await expect(failingWindow.getByRole("alert")).toHaveText("保存失败，请重试");
  await failingWindow.getByRole("button", { name: "取消" }).click();
  await failingRun.close();

  const verificationRun = await launchApplication();
  const verificationWindow = await verificationRun.firstWindow();
  const card = verificationWindow.getByRole("article", { name: "原关系" });
  await expect(card.getByText("分类：原分类")).toBeVisible();
  await expect(card.getByText("标签：原标签")).toBeVisible();
  await expect(
    verificationWindow.getByRole("group", { name: "分类 新分类" })
  ).toHaveCount(0);
  await expect(
    verificationWindow.getByRole("group", { name: "标签 新标签" })
  ).toHaveCount(0);
});

test("重命名和删除失败时保持组织实体与全部关系", async ({ launchApplication }) => {
  const seedRun = await launchApplication();
  const seedWindow = await seedRun.firstWindow();
  await seedWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await seedWindow.getByLabel("标题", { exact: true }).fill("原子维护");
  await seedWindow.getByLabel("正文").fill("原子正文");
  await seedWindow.getByLabel("新分类").fill("稳定分类");
  await seedWindow.getByRole("button", { name: "创建分类" }).click();
  await seedWindow.getByLabel("新标签").fill("稳定标签");
  await seedWindow.getByRole("button", { name: "创建标签" }).click();
  await seedWindow.getByRole("button", { name: "保存" }).click();
  await seedRun.close();

  const failingRun = await launchApplication({ PROMPT_MANAGER_TEST_FAIL_WRITES: "1" });
  const failingWindow = await failingRun.firstWindow();
  const category = failingWindow.getByRole("group", { name: "分类 稳定分类" });
  await category.getByRole("textbox").fill("失败改名");
  await category.getByRole("button", { name: "重命名" }).click();
  await expect(failingWindow.getByRole("alert")).toHaveText("重命名分类失败，请重试");
  await failingWindow
    .getByRole("group", { name: "标签 稳定标签" })
    .getByRole("button", { name: "删除" })
    .click();
  await expect(failingWindow.getByRole("alert")).toHaveText("删除标签失败，请重试");
  await failingRun.close();

  const verificationRun = await launchApplication();
  const verificationWindow = await verificationRun.firstWindow();
  const card = verificationWindow.getByRole("article", { name: "原子维护" });
  await expect(card.getByText("分类：稳定分类")).toBeVisible();
  await expect(card.getByText("标签：稳定标签")).toBeVisible();
});

test("重叠的分类和标签写入不会互相覆盖", async ({ launchApplication }) => {
  const seedRun = await launchApplication();
  const seedWindow = await seedRun.firstWindow();
  await seedWindow.getByRole("button", { name: "添加第一条提示词" }).click();
  await seedWindow.getByLabel("标题", { exact: true }).fill("并发维护");
  await seedWindow.getByLabel("正文").fill("并发正文");
  await seedWindow.getByLabel("新分类").fill("旧分类");
  await seedWindow.getByRole("button", { name: "创建分类" }).click();
  await seedWindow.getByLabel("新标签").fill("旧标签");
  await seedWindow.getByRole("button", { name: "创建标签" }).click();
  await seedWindow.getByRole("button", { name: "保存" }).click();
  await seedRun.close();

  const application = await launchApplication({
    PROMPT_MANAGER_TEST_WRITE_DELAY_MS: "1000"
  });
  const window = await application.firstWindow();
  const category = window.getByRole("group", { name: "分类 旧分类" });
  const tag = window.getByRole("group", { name: "标签 旧标签" });
  await category.getByRole("textbox").fill("新分类名");
  await tag.getByRole("textbox").fill("新标签名");
  await category.getByRole("button", { name: "重命名" }).click();
  await tag.getByRole("button", { name: "重命名" }).click();

  const card = window.getByRole("article", { name: "并发维护" });
  await expect(card.getByText("分类：新分类名")).toBeVisible();
  await expect(card.getByText("标签：新标签名")).toBeVisible();
  await application.close();

  const verificationRun = await launchApplication();
  const verificationWindow = await verificationRun.firstWindow();
  const persistedCard = verificationWindow.getByRole("article", { name: "并发维护" });
  await expect(persistedCard.getByText("分类：新分类名")).toBeVisible();
  await expect(persistedCard.getByText("标签：新标签名")).toBeVisible();
});
