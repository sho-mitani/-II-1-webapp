const STORAGE_KEY = "ii1-multi-keyword-trainer-v2";
const TARGET_MIN = 30;
const TARGET_MAX = 50;

const subjects = window.STUDY_SUBJECTS ?? [];
const subjectMap = new Map(subjects.map((subject) => [subject.id, subject]));
const state = loadState();

let activeView = "select";
let sessionDeck = [];
let sessionIndex = 0;
let answerOpen = false;

const els = {
  subjectSwitcher: document.getElementById("subject-switcher"),
  subjectCopy: document.getElementById("subject-copy"),
  heroStats: document.getElementById("hero-stats"),
  selectionSummary: document.getElementById("selection-summary"),
  questionList: document.getElementById("question-list"),
  reviewList: document.getElementById("review-list"),
  searchInput: document.getElementById("search-input"),
  selectedOnlyToggle: document.getElementById("selected-only-toggle"),
  selectRecommended: document.getElementById("select-recommended"),
  clearSelection: document.getElementById("clear-selection"),
  resetLearning: document.getElementById("reset-learning"),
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
    activeSubjectId: subjects[0]?.id ?? null,
    subjectStates: {},
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const loaded = raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
    return normalizeState(loaded);
  } catch {
    return fallback;
  }
}

function normalizeState(loaded) {
  const normalized = {
    activeSubjectId: loaded.activeSubjectId ?? subjects[0]?.id ?? null,
    subjectStates: loaded.subjectStates ?? {},
  };

  if (!subjectMap.has(normalized.activeSubjectId)) {
    normalized.activeSubjectId = subjects[0]?.id ?? null;
  }

  subjects.forEach((subject) => {
    const subjectState = normalized.subjectStates[subject.id] ?? {};
    normalized.subjectStates[subject.id] = {
      selectedIds: Array.isArray(subjectState.selectedIds) ? subjectState.selectedIds : [],
      progress: subjectState.progress ?? {},
    };
  });

  return normalized;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getActiveSubject() {
  return subjectMap.get(state.activeSubjectId) ?? subjects[0] ?? null;
}

function getActiveItems() {
  return getActiveSubject()?.items ?? [];
}

function getSubjectState(subjectId = state.activeSubjectId) {
  if (!state.subjectStates[subjectId]) {
    state.subjectStates[subjectId] = { selectedIds: [], progress: {} };
  }
  return state.subjectStates[subjectId];
}

function getProgress(id, subjectId = state.activeSubjectId) {
  const subjectState = getSubjectState(subjectId);
  if (!subjectState.progress[id]) {
    subjectState.progress[id] = { good: 0, again: 0, last: null };
  }
  return subjectState.progress[id];
}

function isSelected(id) {
  return getSubjectState().selectedIds.includes(id);
}

function toggleSelected(id, checked) {
  const subjectState = getSubjectState();
  if (checked && !isSelected(id)) {
    subjectState.selectedIds.push(id);
  }
  if (!checked) {
    subjectState.selectedIds = subjectState.selectedIds.filter((value) => value !== id);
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
    const ranked = [...getActiveItems()].sort((a, b) => scoreItem(b.id) - scoreItem(a.id));
    getSubjectState().selectedIds = ranked.slice(0, 40).map((item) => item.id);
    saveState();
    renderAll();
    resetDeck();
  });

  els.clearSelection.addEventListener("click", () => {
    getSubjectState().selectedIds = [];
    saveState();
    renderAll();
    resetDeck();
  });

  els.resetLearning.addEventListener("click", () => {
    const subject = getActiveSubject();
    if (!subject) {
      return;
    }
    const ok = window.confirm(`「${subject.title}」の選定状況と学習履歴をリセットします。`);
    if (!ok) {
      return;
    }
    state.subjectStates[subject.id] = { selectedIds: [], progress: {} };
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
  renderSubjectSwitcher();
  renderSubjectCopy();
  renderHeroStats();
  renderSelectionSummary();
  renderSelectionList();
  renderReviewList();
}

function renderSubjectSwitcher() {
  els.subjectSwitcher.innerHTML = "";
  subjects.forEach((subject) => {
    const count = getSubjectState(subject.id).selectedIds.length;
    const button = document.createElement("button");
    button.className = `subject-button${subject.id === state.activeSubjectId ? " is-active" : ""}`;
    button.innerHTML = `
      <span>${escapeHtml(subject.title)}</span>
      <span class="subject-button-count">${count}問</span>
    `;
    button.addEventListener("click", () => {
      if (subject.id === state.activeSubjectId) {
        return;
      }
      state.activeSubjectId = subject.id;
      saveState();
      renderAll();
      resetDeck();
    });
    els.subjectSwitcher.appendChild(button);
  });
}

function renderSubjectCopy() {
  const subject = getActiveSubject();
  if (!subject) {
    els.subjectCopy.textContent = "";
    return;
  }
  document.title = `II-1 キーワード訓練 | ${subject.title}`;
  els.subjectCopy.textContent = `現在の科目: ${subject.title}。この科目ごとに選定状況と学習履歴を保存します。`;
}

function renderHeroStats() {
  const items = getActiveItems();
  const selectedCount = getSubjectState().selectedIds.length;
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
  const count = getSubjectState().selectedIds.length;
  const subject = getActiveSubject();
  const inRange = count >= TARGET_MIN && count <= TARGET_MAX;
  const diff = count < TARGET_MIN ? `${TARGET_MIN - count}問足りません` : count > TARGET_MAX ? `${count - TARGET_MAX}問多めです` : "目安範囲です";
  els.selectionSummary.innerHTML = "";

  const summary = [
    `${count} / ${subject?.items.length ?? 0} 問を選定`,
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
  const items = getActiveItems();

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
  const items = getActiveItems();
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
  const items = getActiveItems();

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
  const items = getActiveItems();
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
  const subject = getActiveSubject();
  els.sessionMeta.innerHTML = "";
  const deckLabel = sessionDeck.length ? `${sessionDeck.length}問を出題` : "出題対象がありません";
  const selectedCount = getSubjectState().selectedIds.length;
  const sourceLabel = selectedCount ? `${subject?.title ?? ""}の選定済み ${selectedCount}問` : `未選定なら${subject?.title ?? ""}の全問題から出題`;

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
    els.cardQuestion.textContent = "選定済みテーマがない場合でも「全問題」で回せます。";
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
