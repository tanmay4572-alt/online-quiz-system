async function load() {
  const me = await api("/api/me");
  if (me.role !== "student") return;
  $("details").hidden = false;
  for (const id of ["name", "email", "mobile", "course"]) $(id).value = me[id] || "";
}

$("profile").onsubmit = async (event) => {
  event.preventDefault();
  await api("/api/profile", { name: $("name").value, mobile: $("mobile").value, course: $("course").value });
  say("Details saved.");
};

$("password-form").onsubmit = async (event) => {
  event.preventDefault();
  await api("/api/password", { current: $("current").value, new: $("new").value });
  event.target.reset();
  say("Password changed.");
};
load();
