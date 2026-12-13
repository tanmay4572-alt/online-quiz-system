async function loadStats() {
  const { stats, recent } = await api("/api/admin/dashboard");
  const cards = [
    ["🎓", "Students", stats.students],
    ["📝", "Quizzes", stats.quizzes],
    ["❓", "Questions", stats.questions],
    ["🚀", "Attempts", stats.attempts],
    ["🏆", "Average score", `${Number(stats.average ?? 0)}%`],
  ];
  document.getElementById("stats").replaceChildren(...cards.map(([icon, label, value]) => {
    const card = document.createElement("li");
    card.append(make("span", icon), make("strong", value), make("small", label));
    return card;
  }));

  const rows = recent.map((r) => {
    const row = document.createElement("tr");
    const badge = make("span", r.result ?? "In progress");
    badge.className = "badge " + (r.result ?? "");
    const result = document.createElement("td");
    result.append(badge);
    row.append(make("td", r.name), make("td", r.title),
               make("td", r.percentage === null ? "-" : `${Number(r.percentage)}%`), result);
    return row;
  });
  if (!rows.length) {
    const empty = make("td", "No attempts yet");
    empty.colSpan = 4;
    const row = document.createElement("tr");
    row.append(empty);
    rows.push(row);
  }
  document.getElementById("recent").replaceChildren(...rows);
}

loadStats();
