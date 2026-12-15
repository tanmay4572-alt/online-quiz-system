"""Imports questions from the free Open Trivia Database (https://opentdb.com, CC BY-SA 4.0).

The browser never calls the outside service: this server does, checks the data and saves it.
No API key is needed. The service allows one request every 5 seconds.
"""
import json
import random
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen

from flask import Blueprint, jsonify

from common import LETTERS, body, error, login_required, read_question
from db import query, run

bp = Blueprint("trivia", __name__)
BASE = "https://opentdb.com/"


class TriviaError(Exception):
    pass


def fetch(path, params=None):
    url = BASE + path + ("?" + urlencode(params) if params else "")
    try:
        with urlopen(Request(url, headers={"User-Agent": "quiz-project"}), timeout=10) as reply:
            return json.load(reply)
    except (OSError, ValueError) as problem:
        if getattr(problem, "code", None) == 429:
            raise TriviaError("Please wait 5 seconds and try again") from problem
        raise TriviaError("Could not reach the trivia service. Check the internet connection") from problem


@bp.errorhandler(TriviaError)
def trivia_failed(problem):
    return error(str(problem), 502)


@bp.get("/api/admin/trivia/categories")
@login_required("admin")
def categories():
    return jsonify([{"id": c["id"], "name": c["name"]}
                    for c in fetch("api_category.php")["trivia_categories"]])


@bp.post("/api/admin/trivia/preview")
@login_required("admin")
def preview():
    data = body()
    try:
        amount = int(data.get("amount", 10))
        category = int(data.get("category") or 0)
    except (TypeError, ValueError):
        return error("Choose how many questions to fetch")
    if not 1 <= amount <= 50:
        return error("Fetch between 1 and 50 questions")
    params = {"amount": amount, "type": "multiple", "encode": "url3986"}
    if category:
        params["category"] = category
    if data.get("difficulty") in ("Easy", "Medium", "Hard"):
        params["difficulty"] = data["difficulty"].lower()
    reply = fetch("api.php", params)
    code = reply.get("response_code")
    if code == 1:
        return error("Not enough questions for that choice. Try fewer, or another level")
    if code == 5:
        return error("Please wait 5 seconds and try again", 429)
    if code != 0:
        return error("The trivia service refused the request", 502)

    questions = []
    for item in reply["results"]:
        right = unquote(item["correct_answer"])
        options = [right] + [unquote(x) for x in item["incorrect_answers"]]
        random.shuffle(options)
        questions.append({
            "question": unquote(item["question"]),
            **{"option_" + letter.lower(): option for letter, option in zip(LETTERS, options)},
            "correct_option": LETTERS[options.index(right)],
            "difficulty": unquote(item["difficulty"]).capitalize(),
            "marks": 1,
        })
    return jsonify(questions)


@bp.post("/api/admin/trivia/import")
@login_required("admin")
def save_imported():
    data = body()
    subject = query("SELECT id FROM subjects WHERE id=%s", (data.get("subject_id"),))
    if not subject:
        return error("Choose a subject")
    items = data.get("questions")
    if not isinstance(items, list) or not 1 <= len(items) <= 50:
        return error("Tick at least one question")
    checked = []
    for item in items:
        fields, problem = read_question(item if isinstance(item, dict) else {})
        if problem:
            return error(problem)
        checked.append(fields)
    subject_id = subject[0]["id"]
    added = 0
    for question, options, correct, marks, difficulty in checked:
        if query("SELECT id FROM questions WHERE subject_id=%s AND question=%s", (subject_id, question)):
            continue  # already in the bank
        run("""INSERT INTO questions (subject_id,question,option_a,option_b,option_c,option_d,
            correct_option,marks,difficulty) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (subject_id, question, *options, correct, marks, difficulty))
        added += 1
    return jsonify(added=added, skipped=len(checked) - added)
