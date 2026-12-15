const fields = ["subject_id", "question", "option_a", "option_b", "option_c", "option_d",
                "correct_option", "marks", "difficulty"];
let editing = null;
let list = [];

function startEdit(q) {
  editing = q ? q.id : null;
  if (q) for (const id of fields) $(id).value = q[id];
  else $("form").reset();
  $("form-title").textContent = q ? `Edit question ${q.id}` : "Add a question";
  $("cancel").hidden = !q;
  if (q) $("form").scrollIntoView({ behavior: "smooth" });
}

function show() {
  const word = $("search").value.toLowerCase();
  fillTable("rows", list.filter((q) => q.question.toLowerCase().includes(word)).map((q) => {
    const actions = make("div", "", "actions");
    actions.append(button("Edit", () => startEdit(q), "quiet small"), button("Delete", async () => {
      if (!(await ask("Delete question?", "This cannot be undone."))) return;
      await api(`/api/admin/questions/${q.id}/delete`, {});
      startEdit(null);
      say("Question deleted.");
      load();
    }, "danger small"));
    return tableRow([String(q.id), q.question, q.subject,
      `${q.correct_option}. ${q["option_" + q.correct_option.toLowerCase()]}`,
      String(q.marks), q.difficulty, actions]);
  }), "No questions found.");
}

async function load() {
  const filter = new URLSearchParams({
    subject_id: $("filter_subject").value,
    difficulty: $("filter_difficulty").value,
  });
  list = await api(`/api/admin/questions?${filter}`);
  show();
}

$("form").onsubmit = async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(fields.map((id) => [id, $(id).value]));
  await api(editing ? `/api/admin/questions/${editing}` : "/api/admin/questions", body);
  say("Question saved.");
  startEdit(null);
  load();
};
$("cancel").onclick = () => startEdit(null);
$("search").oninput = show;
$("filter_subject").onchange = $("filter_difficulty").onchange = load;

async function start() {
  const subjects = await api("/api/admin/subjects");
  fillSelect($("subject_id"), subjects, (s) => s.name);
  // Make the first subject the form's default, so reset() keeps it selected
  if ($("subject_id").options.length) $("subject_id").options[0].defaultSelected = true;
  fillSelect($("filter_subject"), subjects, (s) => s.name, "All subjects");
  load();
}
start();
