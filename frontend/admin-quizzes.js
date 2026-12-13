const $ = (id) => document.getElementById(id);
const values = (ids) => Object.fromEntries(ids.map((id) => [id, $(id).value]));
let quizzes = [];

const selected = () => quizzes.find((q) => String(q.id) === $("quiz").value);
function say(text) {
  $("message").textContent = text;
  $("message").className = "success";
}

async function loadQuestions() {
  const quiz = selected();
  $("question-form").hidden = $("toggle").hidden = !quiz;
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
