// Shared by every page: talking to the backend, the menu, pop-ups and small helpers.
const $ = (id) => document.getElementById(id);

async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  let response, data;
  try {
    response = await fetch(path, options);
    data = await response.json();
  } catch (problem) {
    notify("Cannot reach the server. Check your connection and try again.", true);
    throw problem;
  }
  if (response.status === 401 && path !== "/api/login") location.href = loginPage();
  if (!response.ok) {
    notify(data.error || "Something went wrong", true);
    const error = new Error(data.error);
    error.status = response.status;
    throw error;
  }
  return data;
}

function loginPage() {
  return document.body.dataset.role === "admin" ? "admin-login.html" : "index.html";
}

// Sign-in pages show messages under the form; other pages show a short pop-up
function notify(text, bad = false) {
  const inline = $("message");
  if (inline) {
    inline.textContent = text;
    inline.className = bad ? "" : "success";
    return;
  }
  let stack = document.querySelector(".toasts");
  if (!stack) {
    stack = make("div", "");
    stack.className = "toasts";
    stack.setAttribute("role", "status");
    document.body.append(stack);
  }
  const note = make("p", text);
  note.className = bad ? "bad" : "";
  stack.append(note);
  setTimeout(() => note.remove(), 4500);
}
const say = (text) => notify(text);

// Creates an element with text (safe: text is never treated as HTML)
function make(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(label, onclick, className = "") {
  const element = make("button", label, className);
  element.type = "button";
  element.onclick = onclick;
  return element;
}

// A yes/no box that matches the site. Resolves to true or false.
function ask(title, text, yes = "Delete", kind = "danger") {
  return new Promise((resolve) => {
    const box = document.createElement("dialog");
    const actions = make("div", "", "actions");
    actions.append(button("Cancel", () => box.close("no"), "quiet"),
                   button(yes, () => box.close("yes"), kind));
    box.append(make("h2", title), make("p", text), actions);
    box.onclose = () => { resolve(box.returnValue === "yes"); box.remove(); };
    document.body.append(box);
    box.showModal();
  });
}

// A table row; each cell is text or a ready element. Column names are copied for the phone layout.
function tableRow(cells) {
  const row = document.createElement("tr");
  for (const cell of cells) {
    const td = document.createElement("td");
    td.append(cell);
    row.append(td);
  }
  return row;
}

function fillTable(bodyId, rows, emptyText) {
  const body = $(bodyId);
  const table = body.closest("table");
  const names = [...table.tHead.rows[0].cells].map((th) => th.textContent);
  table.classList.add("stack");
  for (const row of rows) [...row.cells].forEach((td, i) => (td.dataset.label = names[i]));
  if (!rows.length) {
    const row = tableRow([emptyText]);
    row.cells[0].colSpan = names.length;
    rows = [row];
  }
  body.replaceChildren(...rows);
}

function badge(result) {
  return make("span", result ?? "In progress", "badge " + (result ?? ""));
}

// Summary figures: [["Label", value], ...]
function showStats(id, pairs) {
  $(id).replaceChildren(...pairs.map(([label, value]) => {
    const item = make("li", "");
    item.append(make("small", label), make("strong", value));
    return item;
  }));
}

// Horizontal bars for percentages
function showBars(id, rows, emptyText) {
  $(id).replaceChildren(...rows.map(({ label, value, note }) => {
    const item = make("li", "");
    const head = make("div", "");
    head.append(make("span", label), make("b", `${Math.round(value)}%`));
    const track = make("div", "", "bar");
    const fill = make("i", "");
    fill.style.width = `${value}%`;
    track.append(fill);
    item.append(head, track);
    if (note) item.append(make("small", note));
    return item;
  }));
  if (!rows.length) $(id).replaceChildren(make("li", emptyText, "empty"));
}

function fillSelect(select, rows, label, first) {
  const options = rows.map((row) => {
    const option = make("option", label(row));
    option.value = row.id;
    return option;
  });
  if (first) {
    const option = make("option", first);
    option.value = "";
    options.unshift(option);
  }
  select.replaceChildren(...options);
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// ---------- Menu, built once here so every page stays short ----------
const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  history: "M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6L3 9M3 4v5h5",
  trophy: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a4 4 0 0 0 4 5M16 6h4a4 4 0 0 1-4 5M12 13v4M8 20h8M10 17h4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M19 15a7 7 0 0 1 3 6",
  book: "M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 1h14v-3",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  download: "M12 3v12M7 10l5 5 5-5M4 21h16",
  shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z",
  menu: "M4 7h16M4 12h16M4 17h16",
  theme: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z",
  logout: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
};

function icon(name) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

const MENUS = {
  student: [["student.html", "Quizzes", "home"], ["history.html", "My results", "history"],
            ["leaderboard.html", "Leaderboard", "trophy"], ["profile.html", "My account", "user"]],
  admin: [["admin.html", "Dashboard", "chart"], ["admin-students.html", "Students", "users"],
          ["admin-subjects.html", "Subjects", "book"], ["admin-questions.html", "Question bank", "help"],
          ["admin-import.html", "Import questions", "download"], ["admin-quizzes.html", "Quizzes", "list"],
          ["admin-results.html", "Results", "trophy"], ["admin-accounts.html", "Admins", "shield"]],
};

function brand(href) {
  const link = make("a", "", "brand");
  link.href = href;
  const logo = make("span", "", "marks-logo");
  logo.append(make("i", ""), make("i", ""), make("i", ""));
  link.append(logo, "QuizDesk");
  return link;
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch { /* private window */ }
}

function buildMenu() {
  const admin = document.body.dataset.role === "admin";
  const items = MENUS[admin ? "admin" : "student"];
  const home = items[0][0];
  const here = location.pathname.split("/").pop();

  const side = make("aside", "", "side");
  const nav = make("nav", "");
  nav.setAttribute("aria-label", "Main");
  for (const [href, label, name] of items) {
    const link = make("a", "");
    link.href = href;
    link.append(icon(name), label);
    if (href === here) link.setAttribute("aria-current", "page");
    nav.append(link);
  }
  const foot = make("div", "", "foot");
  const who = make("div", "", "who");
  const theme = button("", toggleTheme);
  theme.append(icon("theme"), "Light / dark");
  const logout = button("", async () => {
    await api("/api/logout", {});
    location.href = loginPage();
  });
  logout.append(icon("logout"), "Log out");
  foot.append(who, theme, logout);
  if (admin) {
    const account = make("a", "");
    account.href = "profile.html?admin=1";
    account.append(icon("user"), "My account");
    if (here === "profile.html") account.setAttribute("aria-current", "page");
    nav.append(account);
  }
  side.append(brand(home), nav, foot);

  const top = make("header", "", "topbar");
  const open = button("", () => setMenu(true), "icon-only");
  open.setAttribute("aria-label", "Open menu");
  open.setAttribute("aria-expanded", "false");
  open.append(icon("menu"));
  top.append(open, brand(home));

  const setMenu = (isOpen) => {
    document.body.classList.toggle("menu-open", isOpen);
    open.setAttribute("aria-expanded", isOpen);
  };
  const scrim = make("div", "", "scrim");
  scrim.onclick = () => setMenu(false);
  addEventListener("keydown", (event) => event.key === "Escape" && setMenu(false));
  document.body.prepend(side, scrim, top);

  api("/api/me").then((me) => {
    who.append(make("strong", me.name), make("small", me.role === "admin" ? "Administrator" : "Student"));
  });
}

// An admin opening the shared account page gets the admin menu
if (new URLSearchParams(location.search).has("admin")) document.body.dataset.role = "admin";
if (document.body.hasAttribute("data-menu")) buildMenu();

// "Show" button on password boxes
for (const input of document.querySelectorAll(".password input")) {
  const toggle = button("Show", () => {
    input.type = input.type === "password" ? "text" : "password";
    toggle.textContent = input.type === "password" ? "Show" : "Hide";
  }, "quiet");
  input.closest(".password").append(toggle);
}

// A red * beside every box that must be filled. CSS shows it only while the box is required.
for (const label of document.querySelectorAll("label")) {
  const box = label.querySelector("input, select, textarea");
  if (!box || box.type === "checkbox" || box.type === "radio" || box.type === "search") continue;
  const star = make("span", " *", "req");
  star.setAttribute("aria-hidden", "true"); // screen readers already announce "required"
  box.before(star);
}
for (const form of document.querySelectorAll("form")) {
  if (form.querySelector("[required]")) form.prepend(make("p", "Fields marked * are required.", "req-note"));
}
