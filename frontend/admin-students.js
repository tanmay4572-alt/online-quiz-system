const $ = (id) => document.getElementById(id);
const fields = ["name", "email", "mobile", "course", "password"];
let editing = null;

function startEdit(student) {
  editing = student ? student.id : null;
  for (const id of fields) $(id).value = student && id !== "password" ? student[id] || "" : "";
  $("form-title").textContent = student ? `Edit student ${student.id}` : "Add a student";
  $("password").placeholder = student ? "Leave blank to keep the old one" : "6 or more characters";
  $("cancel").hidden = !student;
  if (student) window.scrollTo({ top: 0, behavior: "smooth" });
}

async function load() {
  const students = await api("/api/admin/students");
  $("rows").replaceChildren(...students.map((s) => {
    const actions = make("div", "");
    actions.className = "actions";
    actions.append(
      button("Edit", () => startEdit(s)),
      button(s.is_active ? "Deactivate" : "Activate", async () => {
        await api(`/api/admin/students/${s.id}/status`, { active: !s.is_active });
        load();
      }),
      button("Delete", async () => {
        if (!confirm(`Delete ${s.name}'s account and all their results? This cannot be undone.`)) return;
        await api(`/api/admin/students/${s.id}/delete`, {});
        startEdit(null);
        load();
      }, "danger"));
    return tableRow([String(s.id), s.name, s.email, s.mobile || "-", s.course || "-",
                     s.is_active ? "Active" : "Inactive", actions]);
  }));
}

$("form").onsubmit = async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(fields.map((id) => [id, $(id).value]));
  await api(editing ? `/api/admin/students/${editing}` : "/api/admin/students", body);
  say("Student saved.");
  startEdit(null);
  load();
};
$("cancel").onclick = () => startEdit(null);
startEdit(null);
load();
