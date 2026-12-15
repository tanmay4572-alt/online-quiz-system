const attempt = new URLSearchParams(location.search).get("attempt");
const box = $("questions");
const LETTERS = ["A", "B", "C", "D"];
let questions = [];
let answers = {};
let marked = new Set();
let current = 0;
let timer;
let sending = false;
let saveWait;
let saving = Promise.resolve();

// "Marked for review" is only a reminder, so it stays in this browser
const markKey = `marked-${attempt}`;
function keepMarks() {
  try { localStorage.setItem(markKey, JSON.stringify([...marked])); } catch { /* private window */ }
}

function show(i) {
  current = Math.max(0, Math.min(i, questions.length - 1));
  [...box.children].forEach((q, n) => (q.hidden = n !== current));
  refresh();
}

function refresh() {
  const done = questions.filter((q) => answers[q.id]).length;
  [...$("palette").children].forEach((b, n) => {
    const id = questions[n].id;
    b.className = marked.has(id) ? "marked" : answers[id] ? "done" : "";
    if (n === current) b.classList.add("here");
    b.setAttribute("aria-label", `Question ${n + 1}${answers[id] ? ", answered" : ""}${marked.has(id) ? ", marked for review" : ""}`);
  });
  $("count").textContent = `${done} of ${questions.length} answered`;
  $("progress").style.width = `${questions.length ? (done * 100) / questions.length : 0}%`;
  $("prev").disabled = current === 0;
  $("next").disabled = current === questions.length - 1;
  $("mark").textContent = marked.has(questions[current]?.id) ? "Unmark" : "Mark for review";
}

// Autosave: answers reach the server soon after each choice, so a refresh loses nothing
function save() {
  clearTimeout(saveWait);
  $("saved").textContent = "Saving...";
  saveWait = setTimeout(() => {
    saving = saving.then(async () => {
      try {
        const response = await fetch(`/api/attempts/${attempt}/answers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers }),
        });
        if (!response.ok) throw new Error();
        $("saved").textContent = "All answers saved";
      } catch {
        $("saved").textContent = "Not saved yet. Check your connection.";
        if (!sending) saveWait = setTimeout(save, 5000);
      }
    });
  }, 400);
}

function choose(letter) {
  const q = questions[current];
  if (!q || sending) return;
  answers[q.id] = letter;
  box.children[current].querySelector(`input[value="${letter}"]`).checked = true;
  refresh();
  save();
}

async function submit() {
  if (sending) return;
  sending = true;
  clearTimeout(saveWait);
  $("submit").disabled = true;
  try {
    await api(`/api/attempts/${attempt}/submit`, { answers });
  } catch {
    sending = false; // let the student try again
    $("submit").disabled = false;
    return;
  }
  clearInterval(timer);
  try { localStorage.removeItem(markKey); } catch { /* private window */ }
  location.href = `result.html?attempt=${attempt}`;
}

async function confirmSubmit() {
  const left = questions.filter((q) => !answers[q.id]).length;
  const note = [left ? `${left} question(s) are not answered.` : "You answered every question.",
                marked.size ? `${marked.size} marked for review.` : ""].join(" ");
  if (await ask("Submit your quiz?", `${note} You cannot change answers afterwards.`, "Submit quiz", "")) submit();
}

function questionBlock(q, n) {
  const block = document.createElement("fieldset");
  block.append(make("legend", `Question ${n + 1} of ${questions.length}, ${q.marks} mark(s)`),
               make("p", q.question, "question-text"));
  for (const letter of LETTERS) {
    const label = make("label", "", "option");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "q" + q.id;
    radio.value = letter;
    radio.checked = answers[q.id] === letter;
    radio.onchange = () => choose(letter);
    label.append(radio, make("span", letter, "bubble"), make("span", q["option_" + letter.toLowerCase()]));
    block.append(label);
  }
  return block;
}

async function load() {
  const data = await api(`/api/attempts/${attempt}`);
  if (data.finished) {
    location.href = `result.html?attempt=${attempt}`;
    return;
  }
  $("title").textContent = data.title;
  questions = data.questions;
  answers = data.answers;
  try { marked = new Set(JSON.parse(localStorage.getItem(markKey)) || []); } catch { marked = new Set(); }
  box.replaceChildren(...questions.map(questionBlock));
  $("palette").replaceChildren(...questions.map((q, n) => button(String(n + 1), () => show(n))));
  show(0);

  const end = Date.now() + data.seconds * 1000;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    $("timer").textContent = formatTime(left);
    $("timer").classList.toggle("low", left <= 60);
    if (left === 0) submit();
  };
  timer = setInterval(tick, 1000);
  tick();
}

$("prev").onclick = () => show(current - 1);
$("next").onclick = () => show(current + 1);
$("submit").onclick = confirmSubmit;
$("mark").onclick = () => {
  const id = questions[current].id;
  marked.has(id) ? marked.delete(id) : marked.add(id);
  keepMarks();
  refresh();
};
$("clear").onclick = () => {
  const q = questions[current];
  delete answers[q.id];
  for (const radio of box.children[current].querySelectorAll("input")) radio.checked = false;
  refresh();
  save();
};
addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
  const letter = event.key.toUpperCase();
  if (LETTERS.includes(letter)) choose(letter);
  // Arrow keys already move between options when an option has the focus
  else if (event.target.type !== "radio" && event.key === "ArrowRight") show(current + 1);
  else if (event.target.type !== "radio" && event.key === "ArrowLeft") show(current - 1);
});
load();
