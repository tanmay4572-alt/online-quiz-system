let found = [];

const ticks = () => [...$("preview").querySelectorAll("input")];

function show() {
  $("found").hidden = !found.length;
  $("found-count").textContent = `${found.length} question(s) fetched`;
  $("preview").replaceChildren(...found.map((q) => {
    const item = make("li", "");
    const label = make("label", "");
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.checked = true;
    label.append(tick, ` ${q.question}`);
    const answer = q["option_" + q.correct_option.toLowerCase()];
    item.append(label, make("small", ["a", "b", "c", "d"].map((x) => q["option_" + x]).join(" / ")),
                make("small", `Answer: ${answer}. ${q.difficulty}.`));
    return item;
  }));
  $("toggle-all").textContent = "Untick all";
}

$("form").onsubmit = async (event) => {
  event.preventDefault();
  $("fetch").disabled = true;
  $("fetch").textContent = "Fetching...";
  try {
    found = await api("/api/admin/trivia/preview",
      { category: $("category").value, difficulty: $("difficulty").value, amount: $("amount").value });
    show();
  } finally {
    $("fetch").disabled = false;
    $("fetch").textContent = "Fetch questions";
  }
};

$("toggle-all").onclick = () => {
  const on = !ticks().every((t) => t.checked);
  for (const t of ticks()) t.checked = on;
  $("toggle-all").textContent = on ? "Untick all" : "Tick all";
};

$("save").onclick = async () => {
  const chosen = ticks();
  const questions = found.filter((_, i) => chosen[i].checked);
  const result = await api("/api/admin/trivia/import", { subject_id: $("subject_id").value, questions });
  say(`Saved ${result.added} question(s).${result.skipped ? ` ${result.skipped} were already in the bank.` : ""}`);
  found = [];
  show();
};

async function load() {
  const subjects = await api("/api/admin/subjects");
  fillSelect($("subject_id"), subjects, (s) => s.name);
  if (!subjects.length) notify("Add a subject before importing questions.", true);
  const categories = await api("/api/admin/trivia/categories");
  fillSelect($("category"), categories, (c) => c.name, "Any category");
}
load();
