// Every call to the backend goes through this one function
async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  const response = await fetch(path, options);
  const data = await response.json();
  if (response.status === 401 && path !== "/api/login") location.href = loginPage();
  if (!response.ok) {
    document.getElementById("message").className = "";
    document.getElementById("message").textContent = data.error || "Something went wrong";
    throw new Error(data.error);
  }
  return data;
}

function loginPage() {
  return document.body.classList.contains("admin") ? "admin-login.html" : "index.html";
}

// Creates an element with text (safe: text is never treated as HTML)
function make(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

const logoutButton = document.getElementById("logout");
if (logoutButton) {
  logoutButton.onclick = async () => {
    await api("/api/logout", {});
    location.href = loginPage();
  };
}

// A table row; each cell is text or a ready element
function tableRow(cells) {
  const row = document.createElement("tr");
  for (const cell of cells) {
    const td = document.createElement("td");
    td.append(cell);
    row.append(td);
  }
  return row;
}

function badge(result) {
  const span = make("span", result ?? "In progress");
  span.className = "badge " + (result ?? "");
  return span;
}

function button(label, onclick, className = "") {
  const element = make("button", label);
  element.type = "button";
  element.className = className;
  element.onclick = onclick;
  return element;
}

function say(text) {
  const note = document.getElementById("message");
  note.textContent = text;
  note.className = "success";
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
