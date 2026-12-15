const quizFields = ["title", "subject_id", "duration_minutes", "passing_percentage",
                    "start_date", "end_date", "description"];
const questionFields = ["question", "option_a", "option_b", "option_c", "option_d",
                        "correct_option", "marks", "difficulty"];
const values = (ids) => Object.fromEntries(ids.map((id) => [id, $(id).value]));
let quizzes = [];
let editing = null;

const selected = () => quizzes.find((q) => String(q.id) === $("quiz").value);

// Default dates: now until 30 days from now, in local time
function resetQuizForm() {
  editing = null;
  $("quiz-form").reset();
  const local = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  $("start_date").value = local(new Date());
  $("end_date").value = local(new Date(Date.now() + 30 * 86400000));
  $("subject_id").disabled = false;
  $("cancel").hidden = true;
  $("form-title").textContent = "Create a quiz";
  $("save-quiz").textContent = "Create quiz";
}

async function startEdit(quiz) {
  const data = await api(`/api/admin/quizzes/${quiz.id}`);
  editing = quiz.id;
  for (const id of quizFields) $(id).value = data[id];
  $("subject_id").disabled = true;
  $("cancel").hidden = false;
  $("form-title").textContent = `Edit ${quiz.title}`;
  $("save-quiz").textContent = "Save changes";
  $("quiz-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function quizRow(q) {
  const actions = make("div", "", "actions");
  actions.append(
    button("Questions", () => {
      $("quiz").value = q.id;
      loadQuestions();
      $("manage").scrollIntoView({ behavior: "smooth" });
    }, "small"),
    button("Edit", () => startEdit(q), "quiet small"),
    button(q.is_active ? "Hide" : "Show", async () => {
      await api(`/api/admin/quizzes/${q.id}/status`, { active: !q.is_active });
      loadQuizzes($("quiz").value);
    }, "quiet small"),
    button("Delete", async () => {
      if (!(await ask(`Delete ${q.title}?`, "Student results for this quiz will also be deleted. Questions stay in the bank."))) return;
      await api(`/api/admin/quizzes/${q.id}/delete`, {});
      resetQuizForm();
      say("Quiz deleted.");
      loadQuizzes();
    }, "danger small"));
  return tableRow([q.title, q.subject, String(q.total_questions), String(q.duration_minutes), q.closes,
    make("span", q.is_active ? "Visible" : "Hidden", `badge ${q.is_active ? "Pass" : ""}`), actions]);
}

async function loadQuestions() {
  const quiz = selected();
  $("manage").hidden = !quiz;
  if (!quiz) return;
  const [list, bank] = await Promise.all([api(`/api/admin/quizzes/${quiz.id}/questions`),
                                          api(`/api/admin/quizzes/${quiz.id}/available`)]);
  $("questions").replaceChildren(...(list.length ? list.map((q) => {
    const item = make("li", "");
    const answer = q["option_" + q.correct_option.toLowerCase()];
    item.append(make("strong", q.question),
      make("small", `Answer: ${q.correct_option}. ${answer}. ${q.marks} mark(s), ${q.difficulty}.`),
      button("Remove", async () => {
        await api(`/api/admin/quizzes/${quiz.id}/questions/${q.id}/remove`, {});
        loadQuizzes(quiz.id);
      }, "quiet small"));
    return item;
  }) : [make("li", "No questions yet. Students cannot see this quiz until you add one.", "empty")]));

  $("add-selected").hidden = !bank.length;
  fillTable("available", bank.map((q) => {
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.value = q.id;
    tick.setAttribute("aria-label", `Add: ${q.question}`);
    const marks = document.createElement("input");
    marks.type = "number";
    marks.min = 1;
    marks.value = q.marks;
    marks.className = "marks";
    marks.setAttribute("aria-label", "Marks");
    return tableRow([tick, q.question, q.difficulty, marks]);
  }), "No other questions for this subject in the bank.");
}

$("add-selected").onclick = async () => {
  const quiz = selected();
  const items = [...$("available").rows]
    .filter((row) => row.querySelector('input[type="checkbox"]')?.checked)
    .map((row) => ({ id: row.querySelector('input[type="checkbox"]').value,
                     marks: row.querySelector(".marks").value }));
  await api(`/api/admin/quizzes/${quiz.id}/select`, { items });
  await loadQuizzes(quiz.id);
  say("Questions added.");
};

async function loadQuizzes(keep) {
  quizzes = await api("/api/admin/quizzes");
  fillTable("quizzes", quizzes.map(quizRow), "Create your first quiz above.");
  fillSelect($("quiz"), quizzes, (q) => `${q.title} (${q.subject})`);
  if (keep && quizzes.some((q) => String(q.id) === String(keep))) $("quiz").value = keep;
  await loadQuestions();
}

$("quiz-form").onsubmit = async (event) => {
  event.preventDefault();
  const wasEditing = editing;
  const data = await api(editing ? `/api/admin/quizzes/${editing}` : "/api/admin/quizzes", values(quizFields));
  resetQuizForm();
  await loadQuizzes(data.id);
  say(wasEditing ? "Quiz saved." : "Quiz created. Now add its questions below.");
};

$("question-form").onsubmit = async (event) => {
  event.preventDefault();
  const quiz = selected();
  await api(`/api/admin/quizzes/${quiz.id}/questions`, values(questionFields));
  event.target.reset();
  await loadQuizzes(quiz.id);
  say("Question added.");
};

$("cancel").onclick = resetQuizForm;
$("quiz").onchange = loadQuestions;

async function load() {
  const subjects = await api("/api/admin/subjects");
  fillSelect($("subject_id"), subjects, (s) => s.name);
  if ($("subject_id").options.length) $("subject_id").options[0].defaultSelected = true;
  resetQuizForm();
  await loadQuizzes();
}
load();
