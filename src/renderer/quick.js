const searchInput = document.querySelector(".search-input");
const searchScopes = document.querySelector(".search-scopes");
const promptList = document.querySelector(".prompt-list");
const noSearchResults = document.querySelector(".no-search-results");
const errorMessage = document.querySelector(".error");
let searchRevision = 0;
let results = [];
let selectedIndex = 0;
let retrieving = false;
let resultsAreCurrent = false;

function selectedSearchScope() {
  return searchScopes.querySelector("input[name='searchScope']:checked").value;
}

function appendHighlightedText(container, segments) {
  for (const segment of segments) {
    const node = segment.matched
      ? document.createElement("mark")
      : document.createTextNode(segment.text);
    if (segment.matched) node.textContent = segment.text;
    container.append(node);
  }
}

function renderResults(nextResults, nextSelectedIndex = 0) {
  results = nextResults;
  selectedIndex =
    results.length > 0 ? Math.min(nextSelectedIndex, results.length - 1) : 0;
  promptList.replaceChildren();
  noSearchResults.hidden = results.length !== 0 || searchInput.value.trim().length === 0;
  results.forEach((result, index) => {
    const article = document.createElement("article");
    article.className = "prompt-card";
    article.setAttribute("aria-label", result.prompt.title);
    article.setAttribute("aria-selected", String(index === selectedIndex));
    article.addEventListener("click", () => {
      selectedIndex = index;
      void retrieveSelected();
    });
    const title = document.createElement("h2");
    appendHighlightedText(title, result.title);
    const body = document.createElement("pre");
    appendHighlightedText(body, result.bodySummary);
    article.append(title, body);
    if (result.category) {
      const category = document.createElement("p");
      category.append("分类：");
      appendHighlightedText(category, result.category.text);
      article.append(category);
    }
    if (result.tags.length > 0) {
      const tags = document.createElement("p");
      tags.append("标签：");
      result.tags.forEach((tag, index) => {
        if (index > 0) tags.append("、");
        appendHighlightedText(tags, tag.text);
      });
      article.append(tags);
    }
    promptList.append(article);
  });
}

function moveSelection(offset) {
  if (results.length === 0) return;
  selectedIndex = Math.max(0, Math.min(results.length - 1, selectedIndex + offset));
  renderResults(results, selectedIndex);
}

async function retrieveSelected() {
  const selected = results[selectedIndex];
  if (!selected || retrieving || !resultsAreCurrent) return;
  retrieving = true;
  errorMessage.hidden = true;
  const result = await window.quickPromptManager.retrievePrompt(selected.prompt.id);
  retrieving = false;
  if (!result.ok) {
    errorMessage.textContent = result.error;
    errorMessage.hidden = false;
  }
}

async function runSearch() {
  const revision = ++searchRevision;
  resultsAreCurrent = false;
  promptList.setAttribute("aria-busy", "true");
  const result = await window.quickPromptManager.searchLibrary(
    searchInput.value,
    selectedSearchScope()
  );
  if (revision !== searchRevision) return;
  promptList.setAttribute("aria-busy", "false");
  if (!result.ok) {
    errorMessage.textContent = result.error;
    errorMessage.hidden = false;
    return;
  }
  errorMessage.hidden = true;
  renderResults(result.results);
  resultsAreCurrent = true;
}

searchInput.addEventListener("input", () => void runSearch());
searchScopes.addEventListener("change", () => void runSearch());
document.querySelector("[data-action='open-management']").addEventListener("click", () => {
  void window.quickPromptManager.openManagementWindow();
});
searchInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    moveSelection(event.key === "ArrowDown" ? 1 : -1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    void retrieveSelected();
  } else if (event.key === "Escape") {
    event.preventDefault();
    void window.quickPromptManager.hideQuickWindow();
  }
});
window.quickPromptManager.onShown(() => searchInput.focus());
window.quickPromptManager.onResetQuery(() => {
  searchInput.value = "";
  selectedIndex = 0;
  retrieving = false;
  errorMessage.hidden = true;
  void runSearch();
});
searchInput.focus();
void runSearch();
