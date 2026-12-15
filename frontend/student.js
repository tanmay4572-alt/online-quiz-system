let quizzes = [];

function card(quiz) {
  const item = make("li", "");
  const facts = make("div", "", "facts");
  for (const fact of [`${quiz.total_questions} questions`, `${quiz.duration_minutes} minutes`,
                      `Pass mark ${quiz.passing}%`, `Open until ${quiz.closes}`]) {
    facts.append(make("span", fact));
  }
  const title = make("div", "");
  title.append(make("span", quiz.subject, "badge"));
  item.append(title, make("h3", quiz.title));
  if (quiz.description) item.append(make("p", quiz.description, "muted"));
  const start = button(quiz.resume ? "Resume" : "Start", async () => {
    if (!quiz.resume && !(await ask(`Start ${quiz.title}?`,
        `You have ${quiz.duration_minutes} minutes. The timer keeps running if you close the page.`,
        "Start quiz", ""))) return;
    const data = await api(`/api/quizzes/${quiz.id}/start`, {});
    location.href = `quiz.html?attempt=${data.attempt_id}`;
  });
  item.append(facts, start);
  return item;
}

function show() {
  const word = $("search").value.toLowerCase();
  const chosen = quizzes.filter((q) => (!$("subject").value || q.subject === $("subject").value)
    && q.title.toLowerCase().includes(word));
  $("list").replaceChildren(...(chosen.length ? chosen.map(card) : [make("li",
    quizzes.length ? "No quiz matches your search." : "No quizzes are open right now. Check back later.", "empty")]));
}

async function load() {
  api("/api/stats").then((s) => showStats("stats", [
    ["Quizzes taken", s.taken], ["Passed", s.passed],
    ["Average score", s.average === null ? "-" : `${Math.round(s.average)}%`],
    ["Best score", s.best === null ? "-" : `${Math.round(s.best)}%`]]));
  quizzes = await api("/api/quizzes");
  const names = [...new Set(quizzes.map((q) => q.subject))];
  fillSelect($("subject"), names.map((n) => ({ id: n, name: n })), (s) => s.name, "All subjects");
  $("subject").onchange = $("search").oninput = show;
  show();
}
load();
