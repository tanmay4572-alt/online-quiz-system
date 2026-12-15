function showDaily(daily, today) {
  // The last 14 days ending on the server's date, including days with no attempts
  const end = new Date(today + "T00:00:00Z");
  const days = [...Array(14)].map((_, i) => new Date(end - (13 - i) * 86400000).toISOString().slice(0, 10));
  const most = Math.max(1, ...days.map((d) => daily[d] || 0));
  $("daily").replaceChildren(...days.map((day) => {
    const count = daily[day] || 0;
    const column = make("div", "");
    column.title = `${day}: ${count} attempt(s)`;
    const bar = make("i", "");
    bar.style.height = `${(count / most) * 100}px`;
    column.append(make("b", count || ""), bar, make("small", String(Number(day.slice(8)))));
    return column;
  }));
}

async function load() {
  const [{ stats, recent }, data] = await Promise.all([api("/api/admin/dashboard"), api("/api/admin/analytics")]);
  showStats("stats", [["Students", stats.students], ["Quizzes", stats.quizzes], ["Questions", stats.questions],
    ["Attempts", stats.attempts], ["Average score", stats.average === null ? "-" : `${Number(stats.average)}%`]]);
  showDaily(data.daily, data.today);
  const { passed, failed, running } = data.outcome;
  const finished = passed + failed;
  showBars("outcome", finished ? [
    { label: "Passed", value: (passed * 100) / finished, note: `${passed} attempt(s)` },
    { label: "Failed", value: (failed * 100) / finished,
      note: `${failed} attempt(s)${running ? `, ${running} not finished` : ""}` }] : [], "No finished attempts yet.");
  showBars("subjects", data.subjects.map((s) => ({ label: s.name, value: s.average, note: `${s.taken} attempt(s)` })),
    "No finished attempts yet.");
  showBars("hardest", data.hardest.map((h) => ({ label: h.question, value: h.correct,
    note: `answered correctly, out of ${h.answered} attempt(s)` })), "No answers yet.");
  fillTable("recent", recent.map((r) => tableRow([r.name, r.title,
    r.percentage === null ? "-" : `${Number(r.percentage)}%`, badge(r.result)])), "No attempts yet.");
}
load();
