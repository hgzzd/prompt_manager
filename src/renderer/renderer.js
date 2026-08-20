const emptyState = document.querySelector(".empty-state");
const promptList = document.querySelector(".prompt-list");
const promptForm = document.querySelector(".prompt-form");
const errorMessage = document.querySelector(".error");
const addButton = document.querySelector("[data-action='add']");

function showPrompts(prompts) {
  promptList.replaceChildren();
  emptyState.hidden = prompts.length !== 0;
  addButton.hidden = prompts.length === 0;

  for (const prompt of prompts) {
    const article = document.createElement("article");
    article.className = "prompt-card";
    article.setAttribute("aria-label", prompt.title);

    const heading = document.createElement("h2");
    heading.textContent = prompt.title;
    const body = document.createElement("pre");
    body.textContent = prompt.body;

    article.append(heading, body);
    promptList.append(article);
  }
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

async function refreshPrompts() {
  const result = await window.promptManager.listPrompts();
  if (!result.ok) {
    showError(result.error);
    return;
  }
  showPrompts(result.prompts);
}

function showAddForm() {
  emptyState.hidden = true;
  addButton.hidden = true;
  promptForm.hidden = false;
  promptForm.elements.title.focus();
}

document.querySelector("[data-action='add-first']").addEventListener("click", showAddForm);
addButton.addEventListener("click", showAddForm);

promptForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  const result = await window.promptManager.createPrompt({
    title: promptForm.elements.title.value,
    body: promptForm.elements.body.value
  });

  if (!result.ok) {
    showError(result.error);
    return;
  }

  promptForm.reset();
  promptForm.hidden = true;
  await refreshPrompts();
});

void refreshPrompts();
