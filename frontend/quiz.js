const attempt = new URLSearchParams(location.search).get("attempt");
const box = document.getElementById("questions");
const answers = {};
let current = 0;
let timer;
let sending = false;

function show(i) {
  current = Math.max(0, Math.min(i, box.children.length - 1));
  [...box.children].forEach((q, n) => (q.hidden = n !== current));
}

async function submit() {
  if (sending) return;
  sending = true;
  clearInterval(timer);
  await api(`/api/attempts/${attempt}/submit`, { answers });
  location.href = `result.html?attempt=${attempt}`;
}

async function load() {
  const data = await api(`/api/attempts/${attempt}`);
  if (data.finished) {
    location.href = `result.html?attempt=${attempt}`;
    return;
  }
  document.getElementById("title").textContent = data.title;
  data.questions.forEach((q, n) => {
    const block = document.createElement("fieldset");
    block.append(make("legend", `Question ${n + 1} of ${data.questions.length}`), make("p", q.question));
    for (const letter of ["A", "B", "C", "D"]) {
      const label = make("label", " " + q["option_" + letter.toLowerCase()]);
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "q" + q.id;
      radio.onchange = () => (answers[q.id] = letter);
      label.prepend(radio);
      block.append(label);
    }
    box.append(block);
  });
  show(0);

  const end = Date.now() + data.seconds * 1000;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    document.getElementById("timer").textContent =
      Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    if (left === 0) submit();
  };
  timer = setInterval(tick, 1000);
  tick();
}

document.getElementById("prev").onclick = () => show(current - 1);
document.getElementById("next").onclick = () => show(current + 1);
document.getElementById("submit").onclick = submit;
load();
