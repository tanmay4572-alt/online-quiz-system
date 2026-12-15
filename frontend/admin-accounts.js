async function load() {
  const { admins, me } = await api("/api/admin/accounts");
  fillTable("admins", admins.map((a) => tableRow([a.username, a.id === me ? "You are logged in" :
    button("Delete", async () => {
      if (!(await ask("Delete admin?", `"${a.username}" will be removed. This cannot be undone.`))) return;
      await api(`/api/admin/admins/${a.id}/delete`, { admin_code: $("admin_code").value });
      say("Admin deleted.");
      load();
    }, "danger small")])), "No admins found.");
}
load();
