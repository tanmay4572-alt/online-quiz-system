const $ = (id) => document.getElementById(id);
let editing = null;

function startEdit(subject) {
  editing = subject ? subject.id : null;
  $("name").value = subject ? subject.name : "";
  $("description").value = subject ? subject.description || "" : "";
  $("form-title").textContent = subject ? `Edit ${subject.name}` : "Add a subject";
  $("cancel").hidden = !subject;
}

async function load() {
  const subjects = await api("/api/admin/subjects");
  $("rows").replaceChildren(...subjects.map((s) => {
    const actions = make("div", "");
    actions.className = "actions";
    actions.append(button("Edit", () => startEdit(s)), button("Delete", async () => {
      if (!confirm(`Delete "${s.name}"? Its quizzes, questions and student results will also be deleted. This cannot be undone.`)) return;
      await api(`/api/admin/subjects/${s.id}/delete`, {});
      startEdit(null);
      load();
    }, "danger"));
    return tableRow([String(s.id), s.name, s.description || "-", actions]);
  }));
}

$("form").onsubmit = async (event) => {
  event.preventDefault();
  await api(editing ? `/api/admin/subjects/${editing}` : "/api/admin/subjects",
            { name: $("name").value, description: $("description").value });
  say("Subject saved.");
  startEdit(null);
  load();
};
$("cancel").onclick = () => startEdit(null);
load();
