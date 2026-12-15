let editing = null;

function startEdit(subject) {
  editing = subject ? subject.id : null;
  $("name").value = subject ? subject.name : "";
  $("description").value = subject ? subject.description || "" : "";
  $("form-title").textContent = subject ? `Edit ${subject.name}` : "Add a subject";
  $("cancel").hidden = !subject;
  if (subject) $("form").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function load() {
  const subjects = await api("/api/admin/subjects");
  fillTable("rows", subjects.map((s) => {
    const actions = make("div", "", "actions");
    actions.append(button("Edit", () => startEdit(s), "quiet small"), button("Delete", async () => {
      if (!(await ask(`Delete ${s.name}?`, "Its quizzes, questions and student results will also be deleted. This cannot be undone."))) return;
      await api(`/api/admin/subjects/${s.id}/delete`, {});
      startEdit(null);
      say("Subject deleted.");
      load();
    }, "danger small"));
    return tableRow([String(s.id), s.name, s.description || "-", actions]);
  }), "Add your first subject above.");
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
