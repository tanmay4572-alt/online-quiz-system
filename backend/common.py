"""Small helpers shared by app.py, features.py and trivia.py."""
import json
from datetime import datetime, timedelta
from functools import wraps

from flask import abort, jsonify, request, session

from db import connect, query, run

GRACE = timedelta(seconds=15)  # allowance for network delay
LETTERS = ("A", "B", "C", "D")


def error(message, code=400):
    return jsonify(error=message), code


def text(data, key):
    return str(data.get(key) or "").strip()


def body():
    """The JSON object sent by the browser."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400)
    return data


def login_required(*roles):
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            role = session.get("role")
            table = "admins" if role == "admin" else "students"
            # A deleted or deactivated account is logged out at once
            active = "" if role == "admin" else " AND is_active"
            if role not in roles or not query(
                    f"SELECT id FROM {table} WHERE id=%s{active}", (session.get("user_id"),)):
                return jsonify(error="Please log in"), 401
            return view(*args, **kwargs)
        return wrapper
    return decorator


def run_all(statements, value):
    """Runs several deletes together: either all succeed or none."""
    con = connect()
    try:
        cur = con.cursor()
        for sql in statements:
            cur.execute(sql, (value,))
        con.commit()
    finally:
        con.close()


def being_attempted(quiz_id):
    return query("""SELECT a.id FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id
        WHERE a.quiz_id=%s AND a.status='in_progress'
        AND a.started_at > NOW() - INTERVAL q.duration_minutes MINUTE""", (quiz_id,))


def read_question(data):
    """Returns (fields, None) if the question is valid, else (None, message)."""
    question = text(data, "question")
    options = [text(data, "option_" + x) for x in "abcd"]
    correct, difficulty = data.get("correct_option"), data.get("difficulty")
    try:
        marks = int(data.get("marks"))
    except (TypeError, ValueError):
        marks = 0
    if not question or not all(options) or any(len(o) > 255 for o in options):
        return None, "Enter the question and all four options"
    if correct not in LETTERS or difficulty not in ("Easy", "Medium", "Hard") or marks < 1:
        return None, "Check the correct answer, marks and difficulty"
    return (question, options, correct, marks, difficulty), None


# ---------- Attempts ----------
def get_attempt(attempt_id):
    """The logged-in student's own attempt, or 404."""
    rows = query("""SELECT a.*, q.title, q.duration_minutes, q.passing_percentage, q.end_date
                    FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id
                    WHERE a.id=%s AND a.student_id=%s""", (attempt_id, session["user_id"]))
    if not rows:
        abort(404)
    return rows[0]


def deadline(a):
    return a["started_at"] + timedelta(minutes=a["duration_minutes"])


def is_late(a):
    return datetime.now() > deadline(a) + GRACE


def clean_answers(answers):
    """Keeps only {"question id": "A".."D"} pairs."""
    if not isinstance(answers, dict):
        return {}
    return {str(k): v for k, v in answers.items() if str(k).isdigit() and v in LETTERS}


def saved_answers(attempt_id):
    rows = query("SELECT answers FROM attempt_drafts WHERE attempt_id=%s", (attempt_id,))
    return clean_answers(json.loads(rows[0]["answers"])) if rows else {}


def finalize(a, answers):
    """Marks an attempt. After the deadline only the answers saved in time are counted."""
    late = is_late(a)
    if late:
        answers = saved_answers(a["id"])
    answers = clean_answers(answers)
    con = connect()
    try:
        cur = con.cursor(dictionary=True)
        # Only the first submission can change the status
        cur.execute("""UPDATE quiz_attempts SET status=%s, submitted_at=%s
                       WHERE id=%s AND status='in_progress'""",
                    ("expired" if late else "submitted",
                     deadline(a) if late else datetime.now(), a["id"]))
        if cur.rowcount == 1:
            cur.execute("""SELECT q.id, q.correct_option, qq.marks FROM quiz_questions qq
                           JOIN questions q ON q.id=qq.question_id WHERE qq.quiz_id=%s""", (a["quiz_id"],))
            total = obtained = 0
            for q in cur.fetchall():
                chosen = answers.get(str(q["id"]))
                correct = chosen == q["correct_option"]
                marks = q["marks"] if correct else 0
                total += q["marks"]
                obtained += marks
                cur.execute("INSERT INTO student_answers VALUES (%s,%s,%s,%s,%s)",
                            (a["id"], q["id"], chosen, correct, marks))
            percentage = round(obtained * 100 / total, 2) if total else 0
            result_text = "Pass" if percentage >= a["passing_percentage"] else "Fail"
            cur.execute("""UPDATE quiz_attempts SET total_marks=%s, obtained_marks=%s,
                           percentage=%s, result=%s WHERE id=%s""",
                        (total, obtained, percentage, result_text, a["id"]))
        con.commit()
    finally:
        con.close()
