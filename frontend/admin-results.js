let results = [];

function show() {
  const word = $("search").value.toLowerCase();
  const rows = results
    .filter((r) => !$("student").value || r.email === $("student").value)
    .filter((r) => !$("quiz").value || r.title === $("quiz").value)
    .filter((r) => `${r.name} ${r.email} ${r.title} ${r.subject}`.toLowerCase().includes(word))
    .map((r) => {
      const done = r.status !== "in_progress";
      const who = make("div", "");
      who.append(make("strong", r.name), make("small", r.email));
      const remove = button("Delete", async () => {
        if (!(await ask("Delete result?", `${r.name}'s record for "${r.title}" will be removed. This cannot be undone.`))) return;
        await api(`/api/admin/results/${r.id}/delete`, {});
        say("Result deleted.");
        load();
      }, "danger small");
      return tableRow([who, r.title, r.subject,
        done ? `${r.obtained_marks} / ${r.total_marks}` : "-",
        done ? `${Number(r.percentage)}%` : "-",
        badge(r.result), r.taken, remove]);
    });
  fillTable("results", rows, "No attempts found.");
}

async function load() {
  results = await api("/api/admin/results");
  const choices = (key) => [...new Set(results.map((r) => r[key]))].map((v) => ({ id: v, name: v }));
  const [s, q] = [$("student").value, $("quiz").value];
  fillSelect($("student"), choices("email"), (o) => o.name, "All students");
  fillSelect($("quiz"), choices("title"), (o) => o.name, "All quizzes");
  $("student").value = results.some((r) => r.email === s) ? s : "";
  $("quiz").value = results.some((r) => r.title === q) ? q : "";
  show();
}
$("search").oninput = $("student").onchange = $("quiz").onchange = show;
load();
