const attempt = new URLSearchParams(location.search).get("attempt");

function ring(percentage, result) {
  const NS = "http://www.w3.org/2000/svg";
  const element = (tag, attributes) => {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  const svg = element("svg", { viewBox: "0 0 120 120", class: `ring ${result}`, role: "img",
                               "aria-label": `Score ${percentage} percent` });
  const length = 2 * Math.PI * 52;
  const text = element("text", { x: 60, y: 60 });
  text.textContent = `${Math.round(percentage)}%`;
  svg.append(element("circle", { cx: 60, cy: 60, r: 52 }), text);
  if (percentage > 0) {
    svg.append(element("circle", { cx: 60, cy: 60, r: 52, class: "value",
      "stroke-dasharray": `${(length * percentage) / 100} ${length}` }));
  }
  return svg;
}

function answerItem(q, n, reveal) {
  const item = make("li", "", q.is_correct ? "right" : "");
  item.append(make("strong", `${n + 1}. ${q.question}`));
  item.append(make("small", !q.selected_option ? "Not answered"
    : q.is_correct ? `Correct, ${q.marks_awarded} mark(s)` : "Wrong"));
  const options = make("ul", "");
  for (const letter of ["A", "B", "C", "D"]) {
    const option = make("li", `${letter}. ${q["option_" + letter.toLowerCase()]}`);
    if (q.selected_option === letter) {
      option.className = q.is_correct ? "correct" : "chosen";
      option.append(" (your answer)");
    }
    if (reveal && q.correct_option === letter && !q.is_correct) {
      option.className = "correct";
      option.append(" (correct answer)");
    }
    options.append(option);
  }
  item.append(options);
  return item;
}

async function load() {
  const r = await api(`/api/attempts/${attempt}/result`);
  document.querySelector(".page-head h1").textContent = r.title;
  document.querySelector(".page-head p").textContent =
    r.status === "expired" ? "Time ran out. Only answers saved in time were counted." : "Your quiz has been marked.";
  const words = make("div", "");
  words.append(badge(r.result), make("h2", r.result === "Pass" ? "You passed" : "Not passed this time"),
               make("p", `You scored ${r.obtained_marks} of ${r.total_marks} marks.`));
  $("score").replaceChildren(ring(Number(r.percentage), r.result), words);

  const review = await api(`/api/attempts/${attempt}/review`);
  $("review-section").hidden = !review.questions.length;
  $("review-note").textContent = review.reveal ? ""
    : `Correct answers appear here after the quiz closes on ${review.closes}.`;
  $("review").replaceChildren(...review.questions.map((q, n) => answerItem(q, n, review.reveal)));
}
$("print").onclick = () => print();
load();
