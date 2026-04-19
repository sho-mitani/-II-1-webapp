const STORAGE_KEY = "ii1-steel-keyword-trainer-v1";
const TARGET_MIN = 30;
const TARGET_MAX = 50;

const state = loadState();
const items = window.STUDY_ITEMS ?? [];
const byId = new Map(items.map((item) => [item.id, item]));

let activeView = "select";
let sessionDeck = [];
let sessionIndex = 0;
let answerOpen = false;

const els = {
  heroStats: document.getElementById("hero-stats"),
  selectionSummary: document.getElementById("selection-summary"),
  questionList: document.getElementById("question-list"),
  reviewList: document.getElementById("review-list"),
  searchInput: document.getElementById("search-input"),
  selectedOnlyToggle: document.getElementById("selected-only-toggle"),
  selectRecommended: document.getElementById("select-recommended"),
  clearSelection: document.getElementById("clear-selection"),
  deckScope: document.getElementById("deck-scope"),
  deckOrder: document.getElementById("deck-order"),
  reshuffle: document.getElementById("reshuffle"),
  sessionMeta: document.getElementById("session-meta"),
  cardNo: document.getElementById("card-no"),
  cardStatus: document.getElementById("card-status"),
  cardQuestion: document.getElementById("card-question"),
  answerBlock: document.getElementById("answer-block"),
  cardKeywords: document.getElementById("card-keywords"),
  revealAnswer: document.getElementById("reveal-answer"),
  markGood: document.getElementById("mark-good"),
  markAgain: document.getElementById("mark-again"),
  nextCard: document.getElementById("next-card"),
};

setupTabs();
setupActions();
renderAll();
resetDeck();
registerServiceWorker();

function loadState() {
  const fallback = {
    selectedIds: [],
    progress: {},
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getProgress(id) {
  if (!state.progress[id]) {
    state.progress[id] = { good: 0, again: 0, last: null };
  }
  return state.progress[id];
}

function isSelected(id) {
  return state.selectedIds.includes(id);
}

function toggleSelected(id, checked) {
  if (checked && !isSelected(id)) {
    state.selectedIds.push(id);
  }
  if (!checked) {
    state.selectedIds = state.selectedIds.filter((value) => value !== id);
  }
  saveState();
  renderAll();
  resetDeck();
}

function setupTabs() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      activeView = button.dataset.view;
      document.querySelectorAll(".tab").forEach((tab) => {
        tab.classList.toggle("is-active", tab === button);
      });
      document.querySelectorAll(".view").forEach((panel) => {
        panel.classList.toggle("is-active", panel.id === `view-${activeView}`);
      });
    });
  });
}

function setupActions() {
  els.searchInput.addEventListener("input", renderSelectionList);
  els.selectedOnlyToggle.addEventListener("change", renderSelectionList);

  els.selectRecommended.addEventListener("click", () => {
    const ranked = [...items].sort((a, b) => scoreItem(b.id) - scoreItem(a.id));
    state.selectedIds = ranked.slice(0, 40).map((item) => item.id);
    saveState();
    renderAll();
    resetDeck();
  });

  els.clearSelection.addEventListener("click", () => {
    state.selectedIds = [];
    saveState();
    renderAll();
    resetDeck();
  });

  els.deckScope.addEventListener("change", resetDeck);
  els.deckOrder.addEventListener("change", resetDeck);
  els.reshuffle.addEventListener("click", resetDeck);

  els.revealAnswer.addEventListener("click", () => {
    answerOpen = true;
    renderCurrentCard();
  });

  els.markGood.addEventListener("click", () => {
    markCurrent("good");
  });

  els.markAgain.addEventListener("click", () => {
    markCurrent("again");
  });

  els.nextCard.addEventListener("click", () => {
    sessionIndex += 1;
    if (sessionIndex >= sessionDeck.length) {
      resetDeck();
      return;
    }
    answerOpen = false;
    renderCurrentCard();
  });
}

function renderAll() {
  renderHeroStats();
  renderSelectionSummary();
  renderSelectionList();
  renderReviewList();
}

function renderHeroStats() {
  const selectedCount = state.selectedIds.length;
  const reviewCount = items.filter((item) => getProgress(item.id).last === "again").length;
  const solvedCount = items.filter((item) => getProgress(item.id).good > 0).length;

  els.heroStats.innerHTML = "";
  [
    `${selectedCount}問選定済み`,
    `${reviewCount}問が復習待ち`,
    `${solvedCount}問で正答経験あり`,
  ].forEach((label) => {
    const chip = document.createElement("span");
    chip.className = "stat-chip";
    chip.textContent = label;
    els.heroStats.appendChild(chip);
  });
}

function renderSelectionSummary() {
  const count = state.selectedIds.length;
  const inRange = count >= TARGET_MIN && count <= TARGET_MAX;
  const diff = count < TARGET_MIN ? `${TARGET_MIN - count}問足りません` : count > TARGET_MAX ? `${count - TARGET_MAX}問多めです` : "目安範囲です";
  els.selectionSummary.innerHTML = "";

  const summary = [
    `${count} / 100 問を選定`,
    inRange ? "30〜50問の目安に収まっています" : diff,
  ];

  summary.forEach((text) => {
    const chip = document.createElement("span");
    chip.className = "stat-chip";
    chip.textContent = text;
    els.selectionSummary.appendChild(chip);
  });
}

function renderSelectionList() {
  const query = els.searchInput.value.trim();
  const selectedOnly = els.selectedOnlyToggle.checked;

  const filtered = items.filter((item) => {
    if (selectedOnly && !isSelected(item.id)) {
      return false;
    }
    if (!query) {
      return true;
    }
    const haystack = `${item.id} ${item.question} ${item.keywords.join(" ")}`;
    return haystack.includes(query);
  });

  els.questionList.innerHTML = "";

  filtered.forEach((item) => {
    const progress = getProgress(item.id);
    const row = document.createElement("article");
    row.className = "question-item";
    row.innerHTML = `
      <div class="question-row">
        <input type="checkbox" ${isSelected(item.id) ? "checked" : ""} aria-label="No.${item.id} を選定" />
        <div class="question-main">
          <div class="question-meta">
            <span class="pill">No.${item.id}</span>
            ${renderProgressPill(progress)}
            <span class="pill">キーワード ${item.keywords.length}個</span>
          </div>
          <div class="question-text">${escapeHtml(item.question)}</div>
        </div>
      </div>
    `;
    row.querySelector("input").addEventListener("change", (event) => {
      toggleSelected(item.id, event.target.checked);
    });
    els.questionList.appendChild(row);
  });
}

function renderReviewList() {
  const reviewItems = items.filter((item) => getProgress(item.id).last === "again");
  els.reviewList.innerHTML = "";

  if (!reviewItems.length) {
    els.reviewList.innerHTML = '<article class="review-item">まだ復習待ちはありません。訓練で「あやしい」にした問題がここに溜まります。</article>';
    return;
  }

  reviewItems.forEach((item) => {
    const progress = getProgress(item.id);
    const article = document.createElement("article");
    article.className = "review-item";
    article.innerHTML = `
      <div class="review-meta">
        <span class="pill">No.${item.id}</span>
        ${renderProgressPill(progress)}
      </div>
      <div class="review-text">${escapeHtml(item.question)}</div>
    `;
    els.reviewList.appendChild(article);
  });
}

function renderProgressPill(progress) {
  if (progress.last === "good") {
    return `<span class="pill good">思い出せた ${progress.good}回</span>`;
  }
  if (progress.last === "again") {
    return `<span class="pill again">復習待ち ${progress.again}回</span>`;
  }
  return `<span class="pill">未判定</span>`;
}

function resetDeck() {
  sessionDeck = buildDeck();
  sessionIndex = 0;
  answerOpen = false;
  renderSessionMeta();
  renderCurrentCard();
}

function buildDeck() {
  const scope = els.deckScope.value;
  const order = els.deckOrder.value;

  let deck;
  if (scope === "review") {
    deck = items.filter((item) => getProgress(item.id).last === "again");
    if (!deck.length) {
      deck = getSelectedOrAll();
    }
  } else if (scope === "all") {
    deck = [...items];
  } else {
    deck = getSelectedOrAll();
  }

  if (order === "sequential") {
    deck.sort((a, b) => a.id - b.id);
  } else if (order === "weak") {
    deck.sort((a, b) => weaknessScore(b.id) - weaknessScore(a.id));
  } else {
    shuffle(deck);
  }

  return deck;
}

function getSelectedOrAll() {
  const selected = items.filter((item) => isSelected(item.id));
  return selected.length ? selected : [...items];
}

function weaknessScore(id) {
  const progress = getProgress(id);
  return progress.again * 3 - progress.good + (progress.last === "again" ? 2 : 0);
}

function scoreItem(id) {
  const progress = getProgress(id);
  return progress.good - progress.again;
}

function renderSessionMeta() {
  els.sessionMeta.innerHTML = "";
  const deckLabel = sessionDeck.length ? `${sessionDeck.length}問を出題` : "出題対象がありません";
  const sourceLabel = state.selectedIds.length ? `選定済み ${state.selectedIds.length}問` : "未選定なら全100問から出題";

  [deckLabel, sourceLabel].forEach((text) => {
    const chip = document.createElement("span");
    chip.className = "stat-chip";
    chip.textContent = text;
    els.sessionMeta.appendChild(chip);
  });
}

function renderCurrentCard() {
  const item = sessionDeck[sessionIndex];
  if (!item) {
    els.cardNo.textContent = "No. --";
    els.cardStatus.textContent = "出題なし";
    els.cardQuestion.textContent = "選定済みテーマがない場合でも「全100問」で回せます。";
    els.answerBlock.hidden = true;
    els.revealAnswer.disabled = true;
    els.markGood.disabled = true;
    els.markAgain.disabled = true;
    return;
  }

  const progress = getProgress(item.id);
  els.cardNo.textContent = `No.${item.id} (${sessionIndex + 1} / ${sessionDeck.length})`;
  els.cardStatus.textContent = progress.last === "again" ? "復習優先" : progress.last === "good" ? "一度できた" : "初回";
  els.cardQuestion.textContent = item.question;
  els.revealAnswer.disabled = false;
  els.markGood.disabled = !answerOpen;
  els.markAgain.disabled = !answerOpen;

  if (!answerOpen) {
    els.answerBlock.hidden = true;
    els.cardKeywords.innerHTML = "";
    return;
  }

  els.answerBlock.hidden = false;
  els.cardKeywords.innerHTML = "";
  item.keywords.forEach((keyword) => {
    const li = document.createElement("li");
    li.textContent = keyword;
    els.cardKeywords.appendChild(li);
  });
}

function markCurrent(result) {
  const item = sessionDeck[sessionIndex];
  if (!item) {
    return;
  }

  const progress = getProgress(item.id);
  progress.last = result;
  progress[result] += 1;
  saveState();
  renderAll();
  sessionIndex += 1;
  if (sessionIndex >= sessionDeck.length) {
    resetDeck();
    return;
  }
  answerOpen = false;
  renderSessionMeta();
  renderCurrentCard();
}

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}
