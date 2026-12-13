// Every call to the backend goes through this one function
async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  const response = await fetch(path, options);
  const data = await response.json();
  if (response.status === 401 && path !== "/api/login") location.href = "index.html";
  if (!response.ok) {
    document.getElementById("message").className = "";
    document.getElementById("message").textContent = data.error || "Something went wrong";
    throw new Error(data.error);
  }
  return data;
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
    location.href = "index.html";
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
