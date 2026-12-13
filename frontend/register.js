const role = document.getElementById("role");

// Show only the boxes that belong to the chosen type of account
role.onchange = () => {
  const admin = role.value === "admin";
  document.getElementById("student-fields").hidden = admin;
  document.getElementById("admin-fields").hidden = !admin;
  for (const id of ["name", "email"]) document.getElementById(id).required = !admin;
  for (const id of ["username", "admin_code"]) document.getElementById(id).required = admin;
  document.getElementById("message").textContent = "";
};

document.getElementById("register").onsubmit = async (event) => {
  event.preventDefault();
  const fields = role.value === "admin"
    ? ["role", "username", "admin_code", "password"]
    : ["role", "name", "email", "mobile", "course", "password"];
  const body = Object.fromEntries(fields.map((id) => [id, document.getElementById(id).value]));
  await api("/api/register", body);
  location.href = (role.value === "admin" ? "admin-login.html" : "index.html") + "?registered=1";
};

if (new URLSearchParams(location.search).get("type") === "admin") {
  role.value = "admin";
  role.onchange();
}
