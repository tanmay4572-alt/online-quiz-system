function deleteButton(question, path, body) {
  const button = make("button", "Delete");
  button.className = "danger";
  button.onclick = async () => {
    if (!confirm(question)) return;
    document.getElementById("message").textContent = "";
    await api(path, body());
    load();
  };
  return button;
}

async function load() {
  const { admins, me } = await api("/api/admin/accounts");
  document.getElementById("admins").replaceChildren(...admins.map((a) =>
    tableRow([a.username, a.id === me ? "You are logged in" : deleteButton(
      `Delete admin "${a.username}"? This cannot be undone.`,
      `/api/admin/admins/${a.id}/delete`,
      () => ({ admin_code: document.getElementById("admin_code").value }))])));
}
load();
