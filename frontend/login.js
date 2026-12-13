document.getElementById("login").onsubmit = async (event) => {
  event.preventDefault();
  const data = await api("/api/login", {
    role: document.getElementById("role").value,
    user: document.getElementById("user").value,
    password: document.getElementById("password").value,
  });
  location.href = data.role === "admin" ? "admin.html" : "student.html";
};

if (location.search.includes("registered")) {
  const note = document.getElementById("message");
  note.textContent = "Account created. Please log in.";
  note.className = "success";
}
