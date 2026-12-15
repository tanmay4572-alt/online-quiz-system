let type = "student";

// Show only the boxes that belong to the chosen type of account
function choose(next) {
  type = next;
  const admin = type === "admin";
  for (const b of document.querySelectorAll("[data-type]")) b.setAttribute("aria-pressed", b.dataset.type === type);
  $("student-fields").hidden = admin;
  $("admin-fields").hidden = !admin;
  for (const id of ["name", "email"]) $(id).required = !admin;
  for (const id of ["username", "admin_code"]) $(id).required = admin;
  $("back").href = admin ? "admin-login.html" : "index.html";
  $("message").textContent = "";
}
for (const b of document.querySelectorAll("[data-type]")) b.onclick = () => choose(b.dataset.type);

$("register").onsubmit = async (event) => {
  event.preventDefault();
  const fields = type === "admin" ? ["username", "admin_code", "password"]
                                  : ["name", "email", "mobile", "course", "password"];
  const body = Object.fromEntries(fields.map((id) => [id, $(id).value]));
  await api("/api/register", { role: type, ...body });
  location.href = (type === "admin" ? "admin-login.html" : "index.html") + "?registered=1";
};

if (new URLSearchParams(location.search).get("type") === "admin") choose("admin");
