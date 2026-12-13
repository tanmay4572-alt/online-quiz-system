const picker = document.getElementById("subject");
let quizzes = [];

function showQuizzes() {
  const chosen = quizzes.filter((q) => !picker.value || q.subject === picker.value);
  const items = chosen.map((quiz) => {
    const item = make("li", "");
    const info = make("div", "");
    info.append(make("strong", quiz.title),
                make("small", `${quiz.subject} • ${quiz.total_questions} questions • ${quiz.duration_minutes} min`));
    const button = make("button", "Start");
    button.onclick = async () => {
      const data = await api(`/api/quizzes/${quiz.id}/start`, {});
      location.href = `quiz.html?attempt=${data.attempt_id}`;
    };
    item.append(info, button);
    return item;
  });
  document.getElementById("list").replaceChildren(...(items.length ? items : [make("li", "No quizzes yet")]));
}

async function load() {
  quizzes = await api("/api/quizzes");
  const all = make("option", "All subjects");
  all.value = "";
  const subjects = [...new Set(quizzes.map((q) => q.subject))];
  picker.replaceChildren(all, ...subjects.map((name) => make("option", name)));
  picker.onchange = showQuizzes;
  showQuizzes();

  const history = await api("/api/history");
  document.getElementById("history").replaceChildren(...history.map((r) =>
    tableRow([r.title, r.subject, `${Number(r.percentage)}%`, badge(r.result), r.taken])));
}
load();
