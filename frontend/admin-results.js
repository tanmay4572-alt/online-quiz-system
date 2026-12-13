const search = document.getElementById("search");
let results = [];

function show() {
  const word = search.value.toLowerCase();
  const rows = results
    .filter((r) => `${r.name} ${r.email} ${r.title} ${r.subject}`.toLowerCase().includes(word))
    .map((r) => {
      const done = r.status !== "in_progress";
      const student = make("div", "");
      student.append(make("strong", r.name), make("small", r.email));
      const remove = make("button", "Delete");
      remove.className = "danger";
      remove.onclick = async () => {
        if (!confirm(`Delete ${r.name}'s record for "${r.title}"? This cannot be undone.`)) return;
        await api(`/api/admin/results/${r.id}/delete`, {});
        load();
      };
      return tableRow([student, r.title, r.subject,
        done ? `${r.obtained_marks} / ${r.total_marks}` : "-",
        done ? `${Number(r.percentage)}%` : "-",
        badge(r.result), r.taken, remove]);
    });
  document.getElementById("results").replaceChildren(...(rows.length ? rows : [tableRow(["No attempts found", "", "", "", "", "", "", ""])]));
}

async function load() {
  results = await api("/api/admin/results");
  show();
}
search.oninput = show;
load();
