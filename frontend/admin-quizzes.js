const $ = (id) => document.getElementById(id);
const values = (ids) => Object.fromEntries(ids.map((id) => [id, $(id).value]));
let quizzes = [];

const selected = () => quizzes.find((q) => String(q.id) === $("quiz").value);

async function loadQuestions() {
  const quiz = selected();
  $("question-form").hidden = $("toggle").hidden = !quiz;
  await loadBank(quiz);
  if (!quiz) return $("questions").replaceChildren(make("li", "Create a quiz first"));
  $("toggle").textContent = quiz.is_active ? "Hide from students" : "Show to students";
  const list = await api(`/api/admin/quizzes/${quiz.id}/questions`);
  $("questions").replaceChildren(...list.map((q) => {
    const item = make("li", q.question);
    const answer = q["option_" + q.correct_option.toLowerCase()];
    const remove = make("button", "Remove");
    remove.onclick = async () => {
      await api(`/api/admin/quizzes/${quiz.id}/questions/${q.id}/remove`, {});
      loadQuizzes(quiz.id);
    };
    item.append(make("small", `Answer: ${q.correct_option}. ${answer} • ${q.marks} mark(s) • ${q.difficulty}`), remove);
    return item;
  }));
}

async function loadBank(quiz) {
  const list = quiz ? await api(`/api/admin/quizzes/${quiz.id}/available`) : [];
  $("bank").hidden = !quiz;
  $("add-selected").hidden = !list.length;
  const rows = list.map((q) => {
    const tick = document.createElement("input");
    tick.type = "checkbox";
    tick.value = q.id;
    const marks = document.createElement("input");
    marks.type = "number";
    marks.min = 1;
    marks.value = q.marks;
    marks.className = "marks";
    return tableRow([tick, q.question, q.difficulty, marks]);
  });
  $("available").replaceChildren(...(rows.length ? rows :
    [tableRow(["", "No other questions for this subject in the bank", "", ""])]));
}

$("add-selected").onclick = async () => {
  $("message").textContent = "";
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
  $("quiz").replaceChildren(...quizzes.map((q) => {
    const option = make("option", `${q.title} (${q.subject}, ${q.total_questions} questions${q.is_active ? "" : ", hidden"})`);
    option.value = q.id;
    return option;
  }));
  if (keep) $("quiz").value = keep;
  await loadQuestions();
}

$("quiz-form").onsubmit = async (event) => {
  event.preventDefault();
  $("message").textContent = "";
  const data = await api("/api/admin/quizzes", values(["title", "subject_id", "duration_minutes",
    "passing_percentage", "start_date", "end_date", "description"]));
  $("title").value = $("description").value = "";
  await loadQuizzes(data.id);
  say("Quiz created. Now add its questions below.");
};

$("question-form").onsubmit = async (event) => {
  event.preventDefault();
  $("message").textContent = "";
  const quiz = selected();
  await api(`/api/admin/quizzes/${quiz.id}/questions`, values(["question", "option_a", "option_b",
    "option_c", "option_d", "correct_option", "marks", "difficulty"]));
  event.target.reset();
  await loadQuizzes(quiz.id);
  say("Question added.");
};

$("quiz").onchange = loadQuestions;
$("toggle").onclick = async () => {
  const quiz = selected();
  await api(`/api/admin/quizzes/${quiz.id}/status`, { active: !quiz.is_active });
  loadQuizzes(quiz.id);
};

async function load() {
  const subjects = await api("/api/admin/subjects");
  $("subject_id").replaceChildren(...subjects.map((s) => {
    const option = make("option", s.name);
    option.value = s.id;
    return option;
  }));
  // Default dates: now until 30 days from now, in local time
  const local = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  $("start_date").value = local(new Date());
  $("end_date").value = local(new Date(Date.now() + 30 * 86400000));
  await loadQuizzes();
}
load();
