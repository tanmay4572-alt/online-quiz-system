async function load() {
  const [history, stats] = await Promise.all([api("/api/history"), api("/api/stats")]);
  showBars("subjects", stats.subjects.map((s) => ({ label: s.name, value: s.average, note: `${s.taken} attempt(s)` })),
    "Finish a quiz to see your averages.");
  fillTable("history", history.map((r) => {
    const view = make("a", "View", "button quiet small");
    view.href = `result.html?attempt=${r.id}`;
    return tableRow([r.title, r.subject, `${Number(r.percentage)}%`, badge(r.result), r.taken ?? "-", view]);
  }), "You have not finished a quiz yet.");
}
load();
