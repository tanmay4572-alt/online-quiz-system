const fields = ["name", "email", "mobile", "course", "password"];
let editing = null;
let students = [];

function startEdit(student) {
  editing = student ? student.id : null;
  for (const id of fields) $(id).value = student && id !== "password" ? student[id] || "" : "";
  $("form-title").textContent = student ? `Edit student ${student.id}` : "Add a student";
  $("password").placeholder = student ? "Leave blank to keep the old one" : "6 or more characters";
  $("password").required = !student; // blank keeps the old password when editing
  $("cancel").hidden = !student;
  if (student) $("form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function show() {
  const word = $("search").value.toLowerCase();
  const chosen = students.filter((s) => `${s.name} ${s.email} ${s.course ?? ""}`.toLowerCase().includes(word));
  fillTable("rows", chosen.map((s) => {
    const actions = make("div", "", "actions");
    actions.append(
      button("Edit", () => startEdit(s), "quiet small"),
      button(s.is_active ? "Deactivate" : "Activate", async () => {
        await api(`/api/admin/students/${s.id}/status`, { active: !s.is_active });
        load();
      }, "quiet small"),
      button("Delete", async () => {
        if (!(await ask("Delete student?", `${s.name}'s account and all their results will be removed. This cannot be undone.`))) return;
        await api(`/api/admin/students/${s.id}/delete`, {});
        startEdit(null);
        say("Student deleted.");
        load();
      }, "danger small"));
    return tableRow([String(s.id), s.name, s.email, s.mobile || "-", s.course || "-",
      make("span", s.is_active ? "Active" : "Inactive", `badge ${s.is_active ? "Pass" : "Fail"}`), actions]);
  }), "No students found.");
}

async function load() {
  students = await api("/api/admin/students");
  show();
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
$("search").oninput = show;
startEdit(null);
load();
