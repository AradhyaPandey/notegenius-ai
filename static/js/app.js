let currentQuiz = [];
let currentFlashcards = [];
let currentCardIndex = 0;

// -------------------------------------------------------------------
// Toast & Helpers
// -------------------------------------------------------------------
function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.className = `toast ${type}`;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add("hidden"), 3500);
}

function setLoading(btn, isLoading, defaultHtml) {
  btn.disabled = isLoading;
  btn.innerHTML = isLoading
    ? `<i class="fa-solid fa-spinner fa-spin"></i> Working...`
    : defaultHtml;
}

function clearForm(formId, outputCardId) {
  document.getElementById(formId).reset();
  if (outputCardId) document.getElementById(outputCardId).classList.add("hidden");
}

function copyText(textareaId) {
  const text = document.getElementById(textareaId).value;
  if (!text) return showToast("Nothing to copy yet.", "error");
  navigator.clipboard.writeText(text).then(() => showToast("Copied to clipboard!"));
}

function downloadPdf(elementId, filename) {
  const element = document.getElementById(elementId);
  if (!element || !element.innerHTML.trim()) {
    return showToast("Generate or open a note first.", "error");
  }
  const safeName = (filename || "notegenius-notes").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  html2pdf()
    .set({
      margin: 12,
      filename: `${safeName}.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    })
    .from(element)
    .save()
    .then(() => showToast("PDF downloaded!"));
}

function renderDemoBanner(elId, data) {
  const banner = document.getElementById(elId);
  if (data.demo_mode) {
    banner.textContent = `Demo Mode: ${data.message}`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

// -------------------------------------------------------------------
// Navigation & Theme
// -------------------------------------------------------------------
function switchSection(sectionName) {
  document.querySelectorAll(".page-section").forEach((s) => s.classList.remove("active"));
  document.getElementById(`section-${sectionName}`).classList.add("active");

  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.section === sectionName);
  });

  document.getElementById("sidebar").classList.remove("open");

  if (sectionName === "dashboard") loadDashboard();
  if (sectionName === "my-notes") loadNotes();
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchSection(btn.dataset.section));
});

document.querySelectorAll("[data-jump]").forEach((btn) => {
  btn.addEventListener("click", () => switchSection(btn.dataset.jump));
});

document.getElementById("menuToggle").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

function toggleTheme() {
  const html = document.documentElement;
  const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", next);
  localStorage.setItem("ng_theme", next);
  const label = next === "dark" ? "Light Mode" : "Dark Mode";
  const icon = next === "dark" ? "fa-sun" : "fa-moon";
  document.getElementById("themeToggle").innerHTML = `<i class="fa-solid ${icon}"></i> <span>${label}</span>`;
  document.getElementById("themeToggleMobile").innerHTML = `<i class="fa-solid ${icon}"></i>`;
}

document.getElementById("themeToggle").addEventListener("click", toggleTheme);
document.getElementById("themeToggleMobile").addEventListener("click", toggleTheme);

// Restore saved theme
if (localStorage.getItem("ng_theme") === "dark") {
  toggleTheme();
}

// -------------------------------------------------------------------
// Status & Dashboard
// -------------------------------------------------------------------
async function checkStatus() {
  try {
    const res = await fetch("/api/status");
    const data = await res.json();
    const badge = document.getElementById("aiStatusBadge");
    if (data.ai_configured) {
      badge.className = "status-badge live";
      badge.innerHTML = `<i class="fa-solid fa-circle"></i> Live AI: ${data.model}`;
    } else {
      badge.className = "status-badge demo";
      badge.innerHTML = `<i class="fa-solid fa-circle"></i> Demo Mode (No API Key)`;
    }
  } catch {
    showToast("Could not connect to backend server.", "error");
  }
}

async function loadDashboard() {
  try {
    const res = await fetch("/api/stats");
    const data = await res.json();
    document.getElementById("statTotalNotes").textContent = data.total_notes;
    document.getElementById("statTotalSubjects").textContent = data.total_subjects;

    const chips = document.getElementById("subjectChips");
    if (data.subjects.length) {
      chips.innerHTML = data.subjects
        .map(
          (s) =>
            `<span class="chip" onclick="filterBySubjectFromHome('${s.subject.replace(/'/g, "\\'")}')">${s.subject} (${s.count})</span>`
        )
        .join("");
    } else {
      chips.innerHTML = `<p class="muted">No subjects yet. Save your first note to organize by subject.</p>`;
    }

    const recent = document.getElementById("recentNotesList");
    if (data.recent_notes.length) {
      recent.innerHTML = data.recent_notes
        .map(
          (n) => `
          <div class="recent-item" onclick="switchSection('my-notes')">
            <div>
              <strong>${n.title}</strong>
              <div class="muted">${n.subject} · ${n.updated_at}</div>
            </div>
            <i class="fa-solid fa-chevron-right muted"></i>
          </div>`
        )
        .join("");
    } else {
      recent.innerHTML = `<p class="muted">No saved notes yet. Generate a note to see it here!</p>`;
    }
  } catch {
    showToast("Failed to load dashboard stats.", "error");
  }
}

function filterBySubjectFromHome(subject) {
  switchSection("my-notes");
  setTimeout(() => {
    document.getElementById("notesSubjectFilter").value = subject;
    loadNotes();
  }, 150);
}

// -------------------------------------------------------------------
// Save Note Helper
// -------------------------------------------------------------------
async function saveNoteToDb(payload) {
  try {
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not save note.");
    showToast("Note saved to My Notes!");
    loadDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// -------------------------------------------------------------------
// 1. AI Notes Generator
// -------------------------------------------------------------------
document.getElementById("notesForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("genSubmitBtn");
  const defaultHtml = btn.innerHTML;
  const payload = {
    subject: document.getElementById("genSubject").value.trim(),
    topic: document.getElementById("genTopic").value.trim(),
    level: document.getElementById("genLevel").value,
    length: document.getElementById("genLength").value,
  };

  setLoading(btn, true, defaultHtml);
  try {
    const res = await fetch("/api/generate-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to generate notes.");

    document.getElementById("genOutputTitle").textContent = `${payload.topic} (${payload.subject})`;
    document.getElementById("genOutputRaw").value = data.content;
    document.getElementById("genOutputRendered").innerHTML = marked.parse(data.content);
    renderDemoBanner("genDemoBanner", data);
    document.getElementById("genOutputCard").classList.remove("hidden");
    showToast("Notes generated successfully!");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setLoading(btn, false, defaultHtml);
  }
});

document.getElementById("genSaveBtn").addEventListener("click", () => {
  const subject = document.getElementById("genSubject").value.trim() || "General";
  const topic = document.getElementById("genTopic").value.trim() || "Untitled Note";
  const content = document.getElementById("genOutputRaw").value;
  if (!content) return showToast("Generate notes first.", "error");
  saveNoteToDb({
    title: topic,
    subject,
    topic,
    education_level: document.getElementById("genLevel").value,
    source_tool: "AI Notes Generator",
    content,
  });
});

// -------------------------------------------------------------------
// 2. Simplify Concepts
// -------------------------------------------------------------------
document.getElementById("simplifyForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("simplifySubmitBtn");
  const defaultHtml = btn.innerHTML;
  const concept = document.getElementById("simplifyInput").value.trim();

  setLoading(btn, true, defaultHtml);
  try {
    const res = await fetch("/api/simplify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ concept }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to simplify concept.");

    document.getElementById("simplifyOutputRaw").value = data.content;
    document.getElementById("simplifyOutputRendered").innerHTML = marked.parse(data.content);
    renderDemoBanner("simplifyDemoBanner", data);
    document.getElementById("simplifyOutputCard").classList.remove("hidden");
    showToast("Concept simplified!");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setLoading(btn, false, defaultHtml);
  }
});

document.getElementById("simplifySaveBtn").addEventListener("click", () => {
  const topic = document.getElementById("simplifyInput").value.trim() || "Simplified Concept";
  const content = document.getElementById("simplifyOutputRaw").value;
  if (!content) return showToast("Simplify a concept first.", "error");
  saveNoteToDb({
    title: `Simplified: ${topic.slice(0, 40)}`,
    subject: "Simplified Concepts",
    topic,
    source_tool: "Simplify Concepts",
    content,
  });
});

// -------------------------------------------------------------------
// 3. Smart Summarizer
// -------------------------------------------------------------------
document.getElementById("summarizeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("summarizeSubmitBtn");
  const defaultHtml = btn.innerHTML;
  const text = document.getElementById("summarizeInput").value.trim();

  setLoading(btn, true, defaultHtml);
  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to summarize text.");

    document.getElementById("summarizeOutputRaw").value = data.content;
    document.getElementById("summarizeOutputRendered").innerHTML = marked.parse(data.content);
    renderDemoBanner("summarizeDemoBanner", data);
    document.getElementById("summarizeOutputCard").classList.remove("hidden");
    showToast("Summary ready!");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setLoading(btn, false, defaultHtml);
  }
});

document.getElementById("summarizeSaveBtn").addEventListener("click", () => {
  const rawInput = document.getElementById("summarizeInput").value.trim();
  const content = document.getElementById("summarizeOutputRaw").value;
  if (!content) return showToast("Summarize text first.", "error");
  saveNoteToDb({
    title: `Summary: ${rawInput.slice(0, 35)}...`,
    subject: "Summaries",
    topic: "Smart Summary",
    source_tool: "Smart Summarizer",
    content,
  });
});

// -------------------------------------------------------------------
// 4. Quiz Generator
// -------------------------------------------------------------------
document.getElementById("quizForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("quizSubmitBtn");
  const defaultHtml = btn.innerHTML;
  const topic = document.getElementById("quizTopic").value.trim();
  const count = Number(document.getElementById("quizCount").value);

  setLoading(btn, true, defaultHtml);
  try {
    const res = await fetch("/api/generate-quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, count }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to generate quiz.");

    currentQuiz = data.questions || [];
    renderDemoBanner("quizDemoBanner", data);
    renderQuiz();
    document.getElementById("quizOutputCard").classList.remove("hidden");
    showToast("Quiz generated!");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setLoading(btn, false, defaultHtml);
  }
});

function renderQuiz() {
  const container = document.getElementById("quizContainer");
  const scoreBadge = document.getElementById("quizScoreBadge");
  scoreBadge.classList.add("hidden");

  container.innerHTML = currentQuiz
    .map(
      (q, i) => `
      <div class="quiz-item" data-index="${i}">
        <strong>Q${i + 1}. ${q.question}</strong>
        <div class="quiz-options">
          ${q.options
            .map(
              (opt, idx) => `
              <label class="quiz-option">
                <input type="radio" name="q_${i}" value="${idx}" />
                <span>${opt}</span>
              </label>`
            )
            .join("")}
        </div>
        <div class="quiz-explanation hidden" id="exp_${i}"></div>
      </div>`
    )
    .join("");

  document.getElementById("submitQuizBtn").classList.remove("hidden");
}

document.getElementById("submitQuizBtn").addEventListener("click", () => {
  let score = 0;
  currentQuiz.forEach((q, i) => {
    const selected = document.querySelector(`input[name="q_${i}"]:checked`);
    const item = document.querySelector(`.quiz-item[data-index="${i}"]`);
    const labels = item.querySelectorAll(".quiz-option");
    labels.forEach((lbl, idx) => {
      lbl.classList.remove("correct", "wrong");
      if (idx === q.correct_index) lbl.classList.add("correct");
    });

    if (selected) {
      const val = Number(selected.value);
      if (val === q.correct_index) score++;
      else labels[val].classList.add("wrong");
    }

    const exp = document.getElementById(`exp_${i}`);
    exp.textContent = `Explanation: ${q.explanation}`;
    exp.classList.remove("hidden");
  });

  const badge = document.getElementById("quizScoreBadge");
  badge.textContent = `Score: ${score} / ${currentQuiz.length}`;
  badge.style.background = "var(--lavender)";
  badge.style.color = "var(--primary)";
  badge.classList.remove("hidden");
  showToast(`You scored ${score} out of ${currentQuiz.length}!`);
});

// -------------------------------------------------------------------
// 5. AI Flashcards
// -------------------------------------------------------------------
document.getElementById("flashcardForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("flashSubmitBtn");
  const defaultHtml = btn.innerHTML;
  const topic = document.getElementById("flashTopic").value.trim();
  const count = Number(document.getElementById("flashCount").value);

  setLoading(btn, true, defaultHtml);
  try {
    const res = await fetch("/api/generate-flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, count }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to generate flashcards.");

    currentFlashcards = data.flashcards || [];
    currentCardIndex = 0;
    renderDemoBanner("flashDemoBanner", data);
    showFlashcard();
    document.getElementById("flashOutputCard").classList.remove("hidden");
    showToast("Flashcards ready! Click a card to flip.");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    setLoading(btn, false, defaultHtml);
  }
});

function showFlashcard() {
  if (!currentFlashcards.length) return;
  const card = document.getElementById("flashcardEl");
  card.classList.remove("flipped");
  document.getElementById("flashFrontText").textContent = currentFlashcards[currentCardIndex].front;
  document.getElementById("flashBackText").textContent = currentFlashcards[currentCardIndex].back;
  document.getElementById("cardCounter").textContent = `${currentCardIndex + 1} / ${currentFlashcards.length}`;
}

document.getElementById("prevCardBtn").addEventListener("click", () => {
  if (!currentFlashcards.length) return;
  currentCardIndex = (currentCardIndex - 1 + currentFlashcards.length) % currentFlashcards.length;
  showFlashcard();
});

document.getElementById("nextCardBtn").addEventListener("click", () => {
  if (!currentFlashcards.length) return;
  currentCardIndex = (currentCardIndex + 1) % currentFlashcards.length;
  showFlashcard();
});

// -------------------------------------------------------------------
// 6. My Notes (CRUD + Search + Filter)
// -------------------------------------------------------------------
async function loadNotes() {
  const search = document.getElementById("notesSearch").value.trim();
  const subject = document.getElementById("notesSubjectFilter").value;

  try {
    const res = await fetch(
      `/api/notes?search=${encodeURIComponent(search)}&subject=${encodeURIComponent(subject)}`
    );
    const data = await res.json();
    const notes = data.notes || [];

    // Populate subject filter dropdown
    const statsRes = await fetch("/api/stats");
    const stats = await statsRes.json();
    const filterSelect = document.getElementById("notesSubjectFilter");
    const currentVal = filterSelect.value;
    filterSelect.innerHTML =
      `<option value="all">All Subjects</option>` +
      stats.subjects.map((s) => `<option value="${s.subject}">${s.subject}</option>`).join("");
    filterSelect.value = currentVal || "all";

    const grid = document.getElementById("notesGrid");
    if (!notes.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-folder-open"></i>
          <p>No notes found. Generate a new note or clear your search filter.</p>
        </div>`;
      return;
    }

    grid.innerHTML = notes
      .map(
        (n) => `
        <div class="note-card">
          <div>
            <div class="note-card-meta">
              <span class="chip">${n.subject}</span>
              <span class="muted">${n.updated_at.slice(0, 10)}</span>
            </div>
            <h3 style="margin: 10px 0 6px;">${n.title}</h3>
            <p class="note-snippet">${n.content.replace(/[#*`>]/g, "")}</p>
          </div>
          <div class="note-card-actions">
            <button class="btn btn-secondary btn-sm" onclick="openEditModal(${n.id})">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            <button class="btn btn-secondary btn-sm" onclick="downloadSavedNotePdf(${n.id})">
              <i class="fa-solid fa-file-pdf"></i> PDF
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteSavedNote(${n.id})">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </div>
        </div>`
      )
      .join("");
    window._cachedNotes = notes;
  } catch {
    showToast("Failed to load notes.", "error");
  }
}

document.getElementById("notesSearch").addEventListener("input", loadNotes);
document.getElementById("notesSubjectFilter").addEventListener("change", loadNotes);

document.getElementById("newNoteBtn").addEventListener("click", () => {
  document.getElementById("modalTitle").textContent = "Create New Note";
  document.getElementById("modalNoteId").value = "";
  document.getElementById("modalNoteForm").reset();
  document.getElementById("noteModal").classList.remove("hidden");
});

function openEditModal(id) {
  const note = (window._cachedNotes || []).find((n) => n.id === id);
  if (!note) return;
  document.getElementById("modalTitle").textContent = "Edit Note";
  document.getElementById("modalNoteId").value = note.id;
  document.getElementById("modalNoteTitle").value = note.title;
  document.getElementById("modalNoteSubject").value = note.subject;
  document.getElementById("modalNoteTopic").value = note.topic;
  document.getElementById("modalNoteContent").value = note.content;
  document.getElementById("noteModal").classList.remove("hidden");
}

function closeNoteModal() {
  document.getElementById("noteModal").classList.add("hidden");
}

document.getElementById("modalNoteForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("modalNoteId").value;
  const payload = {
    title: document.getElementById("modalNoteTitle").value.trim(),
    subject: document.getElementById("modalNoteSubject").value.trim(),
    topic: document.getElementById("modalNoteTopic").value.trim(),
    content: document.getElementById("modalNoteContent").value.trim(),
  };

  try {
    const res = await fetch(id ? `/api/notes/${id}` : "/api/notes", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to save note.");
    closeNoteModal();
    showToast(id ? "Note updated!" : "Note created!");
    loadNotes();
    loadDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
});

async function deleteSavedNote(id) {
  if (!confirm("Are you sure you want to delete this note?")) return;
  try {
    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Delete failed.");
    showToast("Note deleted.");
    loadNotes();
    loadDashboard();
  } catch (err) {
    showToast(err.message, "error");
  }
}

function downloadSavedNotePdf(id) {
  const note = (window._cachedNotes || []).find((n) => n.id === id);
  if (!note) return;
  const temp = document.createElement("div");
  temp.style.padding = "20px";
  temp.innerHTML = marked.parse(`# ${note.title}\n*Subject: ${note.subject}*\n\n${note.content}`);
  html2pdf()
    .set({
      margin: 12,
      filename: `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
      html2canvas: { scale: 2 },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    })
    .from(temp)
    .save()
    .then(() => showToast("PDF downloaded!"));
}

// Initial boot
checkStatus();
loadDashboard();