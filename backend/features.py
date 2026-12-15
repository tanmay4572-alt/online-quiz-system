"""Extra APIs: profile, progress, leaderboard, autosave, review, analytics, export, quiz editing."""
import csv
import io
import json
from datetime import datetime

from flask import Blueprint, Response, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from common import (being_attempted, body, clean_answers, error, get_attempt, is_late,
                    login_required, run_all, text)
from db import query, run

bp = Blueprint("features", __name__)


def number(value):
    """MySQL returns averages as Decimal; the browser wants a plain number."""
    return None if value is None else round(float(value), 2)


# ---------- Account (students and admins) ----------
@bp.get("/api/me")
@login_required("student", "admin")
def me():
    if session["role"] == "admin":
        row = query("SELECT username AS name FROM admins WHERE id=%s", (session["user_id"],))[0]
    else:
        row = query("SELECT name, email, mobile, course FROM students WHERE id=%s", (session["user_id"],))[0]
    return jsonify(role=session["role"], **row)


@bp.post("/api/profile")
@login_required("student")
def update_profile():
    data = body()
    name, mobile, course = text(data, "name"), text(data, "mobile"), text(data, "course")
    if not name:
        return error("Enter your name")
    if len(name) > 100 or len(mobile) > 15 or len(course) > 80:
        return error("One of the entries is too long")
    run("UPDATE students SET name=%s, mobile=%s, course=%s WHERE id=%s",
        (name, mobile, course, session["user_id"]))
    return jsonify(ok=True)


@bp.post("/api/password")
@login_required("student", "admin")
def change_password():
    data = body()
    current, new = str(data.get("current") or ""), str(data.get("new") or "")
    table = "admins" if session["role"] == "admin" else "students"
    row = query(f"SELECT password_hash FROM {table} WHERE id=%s", (session["user_id"],))[0]
    if not check_password_hash(row["password_hash"], current):
        return error("Your current password is wrong", 403)
    if len(new) < 6:
        return error("The new password needs at least 6 characters")
    run(f"UPDATE {table} SET password_hash=%s WHERE id=%s",
        (generate_password_hash(new), session["user_id"]))
    return jsonify(ok=True)


# ---------- Student: progress and leaderboard ----------
@bp.get("/api/stats")
@login_required("student")
def my_stats():
    who = (session["user_id"],)
    totals = query("""SELECT COUNT(*) AS taken, AVG(percentage) AS average, MAX(percentage) AS best,
        SUM(result='Pass') AS passed FROM quiz_attempts
        WHERE student_id=%s AND status<>'in_progress'""", who)[0]
    subjects = query("""SELECT s.name, AVG(a.percentage) AS average, COUNT(*) AS taken
        FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id JOIN subjects s ON s.id=q.subject_id
        WHERE a.student_id=%s AND a.status<>'in_progress' GROUP BY s.id, s.name ORDER BY s.name""", who)
    return jsonify(
        taken=totals["taken"], passed=int(totals["passed"] or 0),
        average=number(totals["average"]), best=number(totals["best"]),
        subjects=[{**s, "average": number(s["average"])} for s in subjects])


@bp.get("/api/leaderboard")
@login_required("student")
def leaderboard():
    """Ranks each student's FIRST finished attempt, so retaking a quiz cannot raise the rank."""
    choices = query("""SELECT DISTINCT q.id, q.title FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id
        WHERE a.student_id=%s AND a.status<>'in_progress' ORDER BY q.title""", (session["user_id"],))
    quiz_id = request.args.get("quiz_id", type=int) or (choices[0]["id"] if choices else 0)
    if quiz_id not in {c["id"] for c in choices}:
        return jsonify(quizzes=choices, quiz_id=None, rows=[])
    rows = query("""SELECT st.id, st.name, a.percentage,
          TIMESTAMPDIFF(SECOND, a.started_at, a.submitted_at) AS seconds
        FROM quiz_attempts a JOIN students st ON st.id=a.student_id
        WHERE a.quiz_id=%s AND st.is_active AND a.id IN
          (SELECT MIN(id) FROM quiz_attempts WHERE quiz_id=%s AND status<>'in_progress' GROUP BY student_id)
        ORDER BY a.percentage DESC, seconds, a.id""", (quiz_id, quiz_id))

    def short(name):
        parts = name.split()
        return f"{parts[0]} {parts[-1][0]}." if len(parts) > 1 else name

    ranked = [{"rank": i, "name": short(r["name"]), "percentage": number(r["percentage"]),
               "seconds": r["seconds"], "me": r["id"] == session["user_id"]}
              for i, r in enumerate(rows, 1)]
    return jsonify(quizzes=choices, quiz_id=quiz_id,
                   rows=ranked[:10] + [r for r in ranked[10:] if r["me"]])


# ---------- Student: autosave and answer review ----------
@bp.post("/api/attempts/<int:attempt_id>/answers")
@login_required("student")
def save_answers(attempt_id):
    a = get_attempt(attempt_id)
    if a["status"] != "in_progress" or is_late(a):
        return error("This attempt is closed", 409)
    value = json.dumps(clean_answers(body().get("answers")))
    run("""INSERT INTO attempt_drafts (attempt_id, answers) VALUES (%s,%s)
           ON DUPLICATE KEY UPDATE answers=%s""", (attempt_id, value, value))
    return jsonify(ok=True)


@bp.get("/api/attempts/<int:attempt_id>/review")
@login_required("student")
def review(attempt_id):
    a = get_attempt(attempt_id)
    if a["status"] == "in_progress":
        return error("Not submitted yet", 409)
    # Correct answers stay hidden while others can still take the quiz
    reveal = datetime.now() > a["end_date"]
    rows = query("""SELECT q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option,
        sa.selected_option, sa.is_correct, sa.marks_awarded FROM student_answers sa
        JOIN questions q ON q.id=sa.question_id WHERE sa.attempt_id=%s ORDER BY q.id""", (attempt_id,))
    if not reveal:
        for row in rows:
            del row["correct_option"]
    return jsonify(reveal=reveal, closes=a["end_date"].strftime("%d %b %Y, %H:%M"), questions=rows)


# ---------- Admin: analytics and export ----------
@bp.get("/api/admin/analytics")
@login_required("admin")
def analytics():
    outcome = query("""SELECT SUM(result='Pass') AS passed, SUM(result='Fail') AS failed,
        SUM(status='in_progress') AS running FROM quiz_attempts""")[0]
    subjects = query("""SELECT s.name, AVG(a.percentage) AS average, COUNT(*) AS taken
        FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id JOIN subjects s ON s.id=q.subject_id
        WHERE a.status<>'in_progress' GROUP BY s.id, s.name ORDER BY average DESC""")
    daily = query("""SELECT DATE_FORMAT(started_at, '%Y-%m-%d') AS day, COUNT(*) AS taken
        FROM quiz_attempts WHERE started_at >= CURDATE() - INTERVAL 13 DAY GROUP BY day""")
    hardest = query("""SELECT q.question, COUNT(*) AS answered, AVG(sa.is_correct)*100 AS correct
        FROM student_answers sa JOIN questions q ON q.id=sa.question_id
        GROUP BY q.id, q.question ORDER BY correct, answered DESC LIMIT 5""")
    return jsonify(
        outcome={k: int(v or 0) for k, v in outcome.items()},
        subjects=[{**s, "average": number(s["average"])} for s in subjects],
        daily={d["day"]: d["taken"] for d in daily},
        today=datetime.now().strftime("%Y-%m-%d"),
        hardest=[{**h, "correct": number(h["correct"])} for h in hardest])


def safe_cell(value):
    """Stops a spreadsheet from running a typed name such as =1+1 as a formula."""
    value = "" if value is None else str(value)
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@bp.get("/api/admin/results.csv")
@login_required("admin")
def export_results():
    rows = query("""SELECT st.name, st.email, q.title, s.name AS subject, a.status,
        a.obtained_marks, a.total_marks, a.percentage, a.result,
        DATE_FORMAT(a.started_at, '%Y-%m-%d %H:%i') AS started
        FROM quiz_attempts a JOIN students st ON st.id=a.student_id
        JOIN quizzes q ON q.id=a.quiz_id JOIN subjects s ON s.id=q.subject_id
        ORDER BY a.started_at DESC""")
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Student", "Email", "Quiz", "Subject", "Status", "Marks", "Total",
                     "Percentage", "Result", "Started"])
    writer.writerows([safe_cell(v) for v in row.values()] for row in rows)
    return Response("﻿" + out.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=results.csv"})


# ---------- Admin: edit and delete quizzes ----------
@bp.get("/api/admin/quizzes/<int:quiz_id>")
@login_required("admin")
def get_quiz(quiz_id):
    rows = query("SELECT * FROM quizzes WHERE id=%s", (quiz_id,))
    if not rows:
        return error("Quiz not found", 404)
    q = rows[0]
    return jsonify(
        title=q["title"], subject_id=q["subject_id"], description=q["description"] or "",
        duration_minutes=q["duration_minutes"], passing_percentage=number(q["passing_percentage"]),
        start_date=q["start_date"].strftime("%Y-%m-%dT%H:%M"),
        end_date=q["end_date"].strftime("%Y-%m-%dT%H:%M"))


@bp.post("/api/admin/quizzes/<int:quiz_id>")
@login_required("admin")
def edit_quiz(quiz_id):
    data = body()
    title = text(data, "title")
    try:
        minutes = int(data["duration_minutes"])
        passing = float(data["passing_percentage"])
        begins = datetime.fromisoformat(data["start_date"])
        ends = datetime.fromisoformat(data["end_date"])
    except (KeyError, TypeError, ValueError):
        return error("Fill in every quiz field")
    if not title or len(title) > 150 or minutes < 1 or not 0 <= passing <= 100 or ends <= begins:
        return error("Check the title, duration, pass percentage and dates")
    if being_attempted(quiz_id):
        return error("A student is taking this quiz. Try again later")
    # The subject stays fixed because the quiz's questions belong to it
    run("""UPDATE quizzes SET title=%s, description=%s, duration_minutes=%s, passing_percentage=%s,
           start_date=%s, end_date=%s WHERE id=%s""",
        (title, text(data, "description"), minutes, passing, begins, ends, quiz_id))
    return jsonify(id=quiz_id)


@bp.post("/api/admin/quizzes/<int:quiz_id>/delete")
@login_required("admin")
def delete_quiz(quiz_id):
    if being_attempted(quiz_id):
        return error("A student is taking this quiz. Try again later")
    run_all(["""DELETE FROM student_answers WHERE attempt_id IN
                (SELECT id FROM quiz_attempts WHERE quiz_id=%s)""",
             "DELETE FROM quiz_attempts WHERE quiz_id=%s",
             "DELETE FROM quiz_questions WHERE quiz_id=%s",
             "DELETE FROM quizzes WHERE id=%s"], quiz_id)
    return jsonify(ok=True)
