$("login").onsubmit = async (event) => {
  event.preventDefault();
  const data = await api("/api/login", {
    role: event.target.dataset.role,
    user: $("user").value,
    password: $("password").value,
  });
  location.href = data.role === "admin" ? "admin.html" : "student.html";
};

if (location.search.includes("registered")) say("Account created. Please log in.");
