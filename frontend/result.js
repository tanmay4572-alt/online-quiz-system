const attempt = new URLSearchParams(location.search).get("attempt");

async function load() {
  const r = await api(`/api/attempts/${attempt}/result`);
  document.getElementById("title").textContent = `${r.title}: ${r.result}`;
  document.getElementById("marks").textContent =
    `Marks: ${r.obtained_marks} / ${r.total_marks} (${r.percentage}%)`;
  if (r.status === "expired") {
    document.getElementById("message").textContent = "Time ran out, so answers were not counted.";
  }
}
load();
