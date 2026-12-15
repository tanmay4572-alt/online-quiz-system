async function load(quizId) {
  const data = await api(`/api/leaderboard${quizId ? `?quiz_id=${quizId}` : ""}`);
  fillSelect($("quiz"), data.quizzes, (q) => q.title);
  if (data.quiz_id) $("quiz").value = data.quiz_id;
  fillTable("rows", data.rows.map((r) => {
    const row = tableRow([String(r.rank), r.me ? `${r.name} (you)` : r.name,
      `${r.percentage}%`, r.seconds === null ? "-" : formatTime(r.seconds)]);
    if (r.me) row.className = "me";
    return row;
  }), "Finish a quiz to see its leaderboard.");
}
$("quiz").onchange = () => load($("quiz").value);
load();
