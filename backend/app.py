"""Backend: a JSON API. The screens are in ../frontend."""
import hmac
import os
import random
from datetime import datetime, timedelta
from functools import wraps
from pathlib import Path

from flask import Flask, abort, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from db import connect, query, run

FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
app = Flask(__name__, static_folder=str(FRONTEND), static_url_path="")
app.secret_key = os.getenv("SECRET_KEY", "change-this-before-the-demo")
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
# Special password needed to create an ADMIN account. Change it before your demo.
ADMIN_CODE = os.getenv("ADMIN_CODE", "QuizAdmin@2026")

@app.before_request
def only_json_posts():
    # Other websites cannot send JSON here with a plain form (CSRF protection)
    if request.method == "POST" and not request.is_json:
        abort(415)

def login_required(role):
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            table = "admins" if role == "admin" else "students"
            # A deleted or deactivated account is logged out at once
            active = "" if role == "admin" else " AND is_active"
            if session.get("role") != role or not query(
                    f"SELECT id FROM {table} WHERE id=%s{active}", (session.get("user_id"),)):
                return jsonify(error="Please log in"), 401
            return view(*args, **kwargs)
        return wrapper
    return decorator

@app.get("/")
def home():
    return app.send_static_file("index.html")

@app.post("/api/login")
def login():
    data = request.get_json()
    role = data.get("role")
    if role == "admin":
        rows = query("SELECT * FROM admins WHERE username=%s", (data.get("user"),))
    else:
        role = "student"
        rows = query("SELECT * FROM students WHERE email=%s AND is_active", (data.get("user"),))
    if not rows or not check_password_hash(rows[0]["password_hash"], data.get("password", "")):
        return jsonify(error="Wrong login details"), 401
    session.clear()
    session["user_id"], session["role"] = rows[0]["id"], role
    return jsonify(role=role)

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.get("/api/admin/dashboard")
@login_required("admin")
def dashboard():
    stats = query("""SELECT
        (SELECT COUNT(*) FROM students) AS students,
        (SELECT COUNT(*) FROM quizzes) AS quizzes,
        (SELECT COUNT(*) FROM questions) AS questions,
        (SELECT COUNT(*) FROM quiz_attempts) AS attempts,
        (SELECT ROUND(AVG(percentage),2) FROM quiz_attempts) AS average""")[0]
    recent = query("""SELECT s.name, q.title, a.percentage, a.result FROM quiz_attempts a
        JOIN students s ON s.id=a.student_id JOIN quizzes q ON q.id=a.quiz_id
        ORDER BY a.started_at DESC LIMIT 5""")
    return jsonify(stats=stats, recent=recent)

@app.get("/api/admin/subjects")
@login_required("admin")
def list_subjects():
    return jsonify(query("SELECT id, name, description FROM subjects ORDER BY name"))

def save_subject(subject_id=None):
    data = request.get_json()
    name, description = text(data, "name"), text(data, "description")
    if not name or len(name) > 80 or len(description) > 255:
        return error("Enter a subject name (up to 80 characters)")
    if query("SELECT id FROM subjects WHERE name=%s AND id<>%s", (name, subject_id or 0)):
        return error("This subject already exists")
    if subject_id:
        run("UPDATE subjects SET name=%s, description=%s WHERE id=%s", (name, description, subject_id))
    else:
        subject_id = run("INSERT INTO subjects (name, description) VALUES (%s,%s)", (name, description))
    return jsonify(id=subject_id)

@app.post("/api/admin/subjects")
@login_required("admin")
def add_subject():
    return save_subject()

@app.post("/api/admin/subjects/<int:subject_id>")
@login_required("admin")
def edit_subject(subject_id):
    return save_subject(subject_id)

# Only active quizzes, inside their dates, that have at least one question
AVAILABLE = """q.is_active AND NOW() BETWEEN q.start_date AND q.end_date
               AND EXISTS (SELECT 1 FROM quiz_questions x WHERE x.quiz_id=q.id)"""

@app.get("/api/quizzes")
@login_required("student")
def quizzes():
    return jsonify(query(f"""SELECT q.id, q.title, q.duration_minutes, q.total_questions, s.name AS subject
        FROM quizzes q JOIN subjects s ON s.id=q.subject_id
        WHERE {AVAILABLE} ORDER BY s.name, q.title"""))

@app.post("/api/quizzes/<int:quiz_id>/start")
@login_required("student")
def start(quiz_id):
    if not query(f"SELECT q.id FROM quizzes q WHERE q.id=%s AND {AVAILABLE}", (quiz_id,)):
        abort(404)
    # Resume an unfinished attempt, so the timer cannot be reset
    old = query("""SELECT id FROM quiz_attempts WHERE student_id=%s AND quiz_id=%s
                   AND status='in_progress'""", (session["user_id"], quiz_id))
    attempt_id = old[0]["id"] if old else run(
        "INSERT INTO quiz_attempts (student_id,quiz_id,started_at) VALUES (%s,%s,%s)",
        (session["user_id"], quiz_id, datetime.now()))
    return jsonify(attempt_id=attempt_id)

def get_attempt(attempt_id):
    rows = query("""SELECT a.*, q.title, q.duration_minutes, q.passing_percentage
                    FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id
                    WHERE a.id=%s AND a.student_id=%s""", (attempt_id, session["user_id"]))
    if not rows:
        abort(404)
    return rows[0]

def deadline(a):
    return a["started_at"] + timedelta(minutes=a["duration_minutes"])

@app.get("/api/attempts/<int:attempt_id>")
@login_required("student")
def attempt(attempt_id):
    a = get_attempt(attempt_id)
    if a["status"] != "in_progress":
        return jsonify(finished=True)
    # correct_option is deliberately NOT selected
    questions = query("""SELECT q.id, q.question, q.option_a, q.option_b, q.option_c, q.option_d
        FROM quiz_questions qq JOIN questions q ON q.id=qq.question_id
        WHERE qq.quiz_id=%s ORDER BY q.id""", (a["quiz_id"],))
    random.Random(attempt_id).shuffle(questions)  # same order after a refresh
    seconds = max(0, int((deadline(a) - datetime.now()).total_seconds()))
    return jsonify(title=a["title"], seconds=seconds, questions=questions)

@app.post("/api/attempts/<int:attempt_id>/submit")
@login_required("student")
def submit(attempt_id):
    a = get_attempt(attempt_id)
    now = datetime.now()
    late = now > deadline(a) + timedelta(seconds=15)  # 15 s allowance for network delay
    answers = request.get_json().get("answers", {})
    con = connect()
    try:
        cur = con.cursor(dictionary=True)
        # Only the first submission can change the status
        cur.execute("""UPDATE quiz_attempts SET status=%s, submitted_at=%s
                       WHERE id=%s AND status='in_progress'""",
                    ("expired" if late else "submitted", now, attempt_id))
        if cur.rowcount == 1:
            cur.execute("""SELECT q.id, q.correct_option, qq.marks FROM quiz_questions qq
                           JOIN questions q ON q.id=qq.question_id WHERE qq.quiz_id=%s""", (a["quiz_id"],))
            total = obtained = 0
            for q in cur.fetchall():
                chosen = None if late else answers.get(str(q["id"]))
                if chosen not in ("A", "B", "C", "D"):
                    chosen = None
                correct = chosen == q["correct_option"]
                marks = q["marks"] if correct else 0
                total += q["marks"]
                obtained += marks
                cur.execute("INSERT INTO student_answers VALUES (%s,%s,%s,%s,%s)",
                            (attempt_id, q["id"], chosen, correct, marks))
            percentage = round(obtained * 100 / total, 2) if total else 0
            result_text = "Pass" if percentage >= a["passing_percentage"] else "Fail"
            cur.execute("""UPDATE quiz_attempts SET total_marks=%s, obtained_marks=%s,
                           percentage=%s, result=%s WHERE id=%s""",
                        (total, obtained, percentage, result_text, attempt_id))
        con.commit()
    finally:
        con.close()
    return jsonify(ok=True)

@app.get("/api/attempts/<int:attempt_id>/result")
@login_required("student")
def result(attempt_id):
    a = get_attempt(attempt_id)
    if a["status"] == "in_progress":
        return jsonify(error="Not submitted yet"), 409
    return jsonify({k: a[k] for k in ("title", "result", "status", "obtained_marks",
                                     "total_marks", "percentage")})

def error(message, code=400):
    return jsonify(error=message), code

def text(data, key):
    return str(data.get(key) or "").strip()

# ---------- Student account and history ----------
@app.post("/api/register")
def register():
    data = request.get_json()
    if data.get("role") == "admin":
        return register_admin(data)
    name, email = text(data, "name"), text(data, "email").lower()
    mobile, course = text(data, "mobile"), text(data, "course")
    password = str(data.get("password") or "")
    if not name or "@" not in email:
        return error("Enter your name and a valid email")
    if len(password) < 6:
        return error("Password needs at least 6 characters")
    if len(name) > 100 or len(email) > 120 or len(mobile) > 15 or len(course) > 80:
        return error("One of the entries is too long")
    if query("SELECT id FROM students WHERE email=%s", (email,)):
        return error("This email already has an account")
    run("INSERT INTO students (name,email,mobile,course,password_hash) VALUES (%s,%s,%s,%s,%s)",
        (name, email, mobile, course, generate_password_hash(password)))
    return jsonify(ok=True), 201

def register_admin(data):
    username, password = text(data, "username"), str(data.get("password") or "")
    code = str(data.get("admin_code") or "")
    if not hmac.compare_digest(code.encode(), ADMIN_CODE.encode()):
        return error("Wrong admin special password", 403)
    if not username or len(username) > 50 or len(password) < 6:
        return error("Enter a username and a password of 6 or more characters")
    if query("SELECT id FROM admins WHERE username=%s", (username,)):
        return error("This username is already taken")
    run("INSERT INTO admins (username, password_hash) VALUES (%s,%s)",
        (username, generate_password_hash(password)))
    return jsonify(ok=True), 201

@app.get("/api/history")
@login_required("student")
def history():
    return jsonify(query("""SELECT a.id, q.title, s.name AS subject, a.percentage, a.result,
        DATE_FORMAT(a.submitted_at, '%d %b %Y, %H:%i') AS taken
        FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id JOIN subjects s ON s.id=q.subject_id
        WHERE a.student_id=%s AND a.status<>'in_progress' ORDER BY a.submitted_at DESC""",
        (session["user_id"],)))

# ---------- Admin: quizzes and questions ----------
@app.get("/api/admin/quizzes")
@login_required("admin")
def admin_quizzes():
    return jsonify(query("""SELECT q.id, q.title, q.is_active, q.total_questions, s.name AS subject
        FROM quizzes q JOIN subjects s ON s.id=q.subject_id ORDER BY q.id DESC"""))

@app.post("/api/admin/quizzes")
@login_required("admin")
def create_quiz():
    data = request.get_json()
    title = text(data, "title")
    try:
        subject_id = int(data["subject_id"])
        minutes = int(data["duration_minutes"])
        passing = float(data["passing_percentage"])
        begins = datetime.fromisoformat(data["start_date"])
        ends = datetime.fromisoformat(data["end_date"])
    except (KeyError, TypeError, ValueError):
        return error("Fill in every quiz field")
    if not title or len(title) > 150 or minutes < 1 or not 0 <= passing <= 100 or ends <= begins:
        return error("Check the title, duration, pass percentage and dates")
    if not query("SELECT id FROM subjects WHERE id=%s", (subject_id,)):
        return error("Choose a subject")
    quiz_id = run("""INSERT INTO quizzes (title,subject_id,description,total_questions,duration_minutes,
        start_date,end_date,passing_percentage) VALUES (%s,%s,%s,0,%s,%s,%s,%s)""",
        (title, subject_id, text(data, "description"), minutes, begins, ends, passing))
    return jsonify(id=quiz_id), 201

@app.post("/api/admin/quizzes/<int:quiz_id>/status")
@login_required("admin")
def quiz_status(quiz_id):
    run("UPDATE quizzes SET is_active=%s WHERE id=%s", (bool(request.get_json().get("active")), quiz_id))
    return jsonify(ok=True)

def being_attempted(quiz_id):
    return query("""SELECT a.id FROM quiz_attempts a JOIN quizzes q ON q.id=a.quiz_id
        WHERE a.quiz_id=%s AND a.status='in_progress'
        AND a.started_at > NOW() - INTERVAL q.duration_minutes MINUTE""", (quiz_id,))

def update_count(quiz_id):
    run("""UPDATE quizzes SET total_questions=
        (SELECT COUNT(*) FROM quiz_questions WHERE quiz_id=%s) WHERE id=%s""", (quiz_id, quiz_id))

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
    if correct not in ("A", "B", "C", "D") or difficulty not in ("Easy", "Medium", "Hard") or marks < 1:
        return None, "Check the correct answer, marks and difficulty"
    return (question, options, correct, marks, difficulty), None

@app.get("/api/admin/quizzes/<int:quiz_id>/questions")
@login_required("admin")
def quiz_question_list(quiz_id):
    return jsonify(query("""SELECT q.id, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
        q.correct_option, qq.marks, q.difficulty FROM quiz_questions qq
        JOIN questions q ON q.id=qq.question_id WHERE qq.quiz_id=%s ORDER BY q.id""", (quiz_id,)))

@app.post("/api/admin/quizzes/<int:quiz_id>/questions")
@login_required("admin")
def add_question(quiz_id):
    data = request.get_json()
    quiz = query("SELECT subject_id FROM quizzes WHERE id=%s", (quiz_id,))
    if not quiz:
        return error("Quiz not found", 404)
    if being_attempted(quiz_id):
        return error("A student is taking this quiz. Try again later")
    fields, problem = read_question(data)
    if problem:
        return error(problem)
    question, options, correct, marks, difficulty = fields
    question_id = run("""INSERT INTO questions (subject_id,question,option_a,option_b,option_c,option_d,
        correct_option,marks,difficulty) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (quiz[0]["subject_id"], question, *options, correct, marks, difficulty))
    run("INSERT INTO quiz_questions VALUES (%s,%s,%s)", (quiz_id, question_id, marks))
    update_count(quiz_id)
    return jsonify(id=question_id), 201

@app.post("/api/admin/quizzes/<int:quiz_id>/questions/<int:question_id>/remove")
@login_required("admin")
def remove_question(quiz_id, question_id):
    if being_attempted(quiz_id):
        return error("A student is taking this quiz. Try again later")
    run("DELETE FROM quiz_questions WHERE quiz_id=%s AND question_id=%s", (quiz_id, question_id))
    update_count(quiz_id)
    return jsonify(ok=True)

@app.get("/api/admin/results")
@login_required("admin")
def admin_results():
    return jsonify(query("""SELECT a.id, st.name, st.email, q.title, s.name AS subject, a.status,
        a.obtained_marks, a.total_marks, a.percentage, a.result,
        DATE_FORMAT(a.started_at, '%d %b %Y, %H:%i') AS taken
        FROM quiz_attempts a JOIN students st ON st.id=a.student_id
        JOIN quizzes q ON q.id=a.quiz_id JOIN subjects s ON s.id=q.subject_id
        ORDER BY a.started_at DESC"""))

# ---------- Admin: delete ----------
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

@app.post("/api/admin/results/<int:attempt_id>/delete")
@login_required("admin")
def delete_result(attempt_id):
    run_all(["DELETE FROM student_answers WHERE attempt_id=%s",
             "DELETE FROM quiz_attempts WHERE id=%s"], attempt_id)
    return jsonify(ok=True)

@app.post("/api/admin/subjects/<int:subject_id>/delete")
@login_required("admin")
def delete_subject(subject_id):
    for quiz in query("SELECT id FROM quizzes WHERE subject_id=%s", (subject_id,)):
        if being_attempted(quiz["id"]):
            return error("A student is taking a quiz in this subject. Try again later")
    quizzes = "(SELECT id FROM quizzes WHERE subject_id=%s)"
    attempts = f"(SELECT id FROM quiz_attempts WHERE quiz_id IN {quizzes})"
    run_all([f"DELETE FROM student_answers WHERE attempt_id IN {attempts}",
             f"DELETE FROM quiz_attempts WHERE quiz_id IN {quizzes}",
             f"DELETE FROM quiz_questions WHERE quiz_id IN {quizzes}",
             "DELETE FROM questions WHERE subject_id=%s",
             "DELETE FROM quizzes WHERE subject_id=%s",
             "DELETE FROM subjects WHERE id=%s"], subject_id)
    return jsonify(ok=True)

# ---------- Admin: accounts ----------
@app.get("/api/admin/accounts")
@login_required("admin")
def accounts():
    return jsonify(admins=query("SELECT id, username FROM admins ORDER BY username"),
                   me=session["user_id"])

@app.post("/api/admin/students/<int:student_id>/delete")
@login_required("admin")
def delete_student(student_id):
    run_all(["""DELETE FROM student_answers WHERE attempt_id IN
                (SELECT id FROM quiz_attempts WHERE student_id=%s)""",
             "DELETE FROM quiz_attempts WHERE student_id=%s",
             "DELETE FROM students WHERE id=%s"], student_id)
    return jsonify(ok=True)

@app.post("/api/admin/admins/<int:admin_id>/delete")
@login_required("admin")
def delete_admin(admin_id):
    code = str(request.get_json().get("admin_code") or "")
    if not hmac.compare_digest(code.encode(), ADMIN_CODE.encode()):
        return error("Wrong admin special password", 403)
    # Because you cannot delete yourself, at least one admin always remains
    if admin_id == session["user_id"]:
        return error("You cannot delete the account you are logged in with")
    run("DELETE FROM admins WHERE id=%s", (admin_id,))
    return jsonify(ok=True)

# ---------- Admin: students ----------
@app.get("/api/admin/students")
@login_required("admin")
def list_students():
    return jsonify(query("SELECT id, name, email, mobile, course, is_active FROM students ORDER BY name"))

def save_student(student_id=None):
    data = request.get_json()
    name, email = text(data, "name"), text(data, "email").lower()
    mobile, course = text(data, "mobile"), text(data, "course")
    password = str(data.get("password") or "")
    if not name or "@" not in email:
        return error("Enter a name and a valid email")
    if len(name) > 100 or len(email) > 120 or len(mobile) > 15 or len(course) > 80:
        return error("One of the entries is too long")
    # A new student needs a password. When editing, blank means "keep the old one"
    if (password or not student_id) and len(password) < 6:
        return error("Password needs at least 6 characters")
    if query("SELECT id FROM students WHERE email=%s AND id<>%s", (email, student_id or 0)):
        return error("This email already has an account")
    if student_id:
        run("UPDATE students SET name=%s, email=%s, mobile=%s, course=%s WHERE id=%s",
            (name, email, mobile, course, student_id))
        if password:
            run("UPDATE students SET password_hash=%s WHERE id=%s",
                (generate_password_hash(password), student_id))
    else:
        student_id = run("INSERT INTO students (name,email,mobile,course,password_hash) VALUES (%s,%s,%s,%s,%s)",
                         (name, email, mobile, course, generate_password_hash(password)))
    return jsonify(id=student_id)

@app.post("/api/admin/students")
@login_required("admin")
def add_student():
    return save_student()

@app.post("/api/admin/students/<int:student_id>")
@login_required("admin")
def edit_student(student_id):
    return save_student(student_id)

@app.post("/api/admin/students/<int:student_id>/status")
@login_required("admin")
def student_status(student_id):
    run("UPDATE students SET is_active=%s WHERE id=%s",
        (bool(request.get_json().get("active")), student_id))
    return jsonify(ok=True)

# ---------- Admin: question bank ----------
@app.get("/api/admin/questions")
@login_required("admin")
def question_bank():
    sql = """SELECT q.*, s.name AS subject FROM questions q
             JOIN subjects s ON s.id=q.subject_id WHERE 1=1"""
    values = []
    if request.args.get("subject_id"):
        sql += " AND q.subject_id=%s"
        values.append(request.args["subject_id"])
    if request.args.get("difficulty"):
        sql += " AND q.difficulty=%s"
        values.append(request.args["difficulty"])
    return jsonify(query(sql + " ORDER BY q.id", tuple(values)))

def save_question(question_id=None):
    data = request.get_json()
    fields, problem = read_question(data)
    if problem:
        return error(problem)
    question, options, correct, marks, difficulty = fields
    subject = query("SELECT id FROM subjects WHERE id=%s", (data.get("subject_id"),))
    if not subject:
        return error("Choose a subject")
    subject_id = subject[0]["id"]
    values = (subject_id, question, *options, correct, marks, difficulty)
    if not question_id:
        question_id = run("""INSERT INTO questions (subject_id,question,option_a,option_b,option_c,option_d,
            correct_option,marks,difficulty) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""", values)
        return jsonify(id=question_id)
    used = query("SELECT quiz_id FROM quiz_questions WHERE question_id=%s", (question_id,))
    if any(being_attempted(row["quiz_id"]) for row in used):
        return error("A student is taking a quiz with this question. Try again later")
    old = query("SELECT subject_id FROM questions WHERE id=%s", (question_id,))
    if not old:
        return error("Question not found", 404)
    if old[0]["subject_id"] != subject_id and used:
        return error("Remove this question from its quizzes before changing its subject")
    run("""UPDATE questions SET subject_id=%s, question=%s, option_a=%s, option_b=%s, option_c=%s,
        option_d=%s, correct_option=%s, marks=%s, difficulty=%s WHERE id=%s""", (*values, question_id))
    return jsonify(id=question_id)

@app.post("/api/admin/questions")
@login_required("admin")
def add_bank_question():
    return save_question()

@app.post("/api/admin/questions/<int:question_id>")
@login_required("admin")
def edit_question(question_id):
    return save_question(question_id)

@app.post("/api/admin/questions/<int:question_id>/delete")
@login_required("admin")
def delete_question(question_id):
    if query("SELECT quiz_id FROM quiz_questions WHERE question_id=%s", (question_id,)):
        return error("This question is in a quiz. Remove it from the quiz first")
    if query("SELECT attempt_id FROM student_answers WHERE question_id=%s LIMIT 1", (question_id,)):
        return error("Students have answered this question, so it is kept for their results")
    run("DELETE FROM questions WHERE id=%s", (question_id,))
    return jsonify(ok=True)

# ---------- Admin: pick bank questions for a quiz ----------
@app.get("/api/admin/quizzes/<int:quiz_id>/available")
@login_required("admin")
def available_questions(quiz_id):
    return jsonify(query("""SELECT q.id, q.question, q.marks, q.difficulty FROM questions q
        JOIN quizzes z ON z.subject_id=q.subject_id WHERE z.id=%s AND q.id NOT IN
        (SELECT question_id FROM quiz_questions WHERE quiz_id=%s) ORDER BY q.id""", (quiz_id, quiz_id)))

@app.post("/api/admin/quizzes/<int:quiz_id>/select")
@login_required("admin")
def select_questions(quiz_id):
    if being_attempted(quiz_id):
        return error("A student is taking this quiz. Try again later")
    allowed = {row["id"] for row in available_questions(quiz_id).get_json()}
    try:
        chosen = {int(i["id"]): int(i["marks"]) for i in request.get_json()["items"]}
    except (KeyError, TypeError, ValueError):
        return error("Choose questions and enter marks")
    if not chosen or not set(chosen) <= allowed or min(chosen.values()) < 1:
        return error("Tick at least one question and give it 1 or more marks")
    for question_id, marks in chosen.items():
        run("INSERT INTO quiz_questions VALUES (%s,%s,%s)", (quiz_id, question_id, marks))
    update_count(quiz_id)
    return jsonify(ok=True)

if __name__ == "__main__":
    app.run(debug=True)
