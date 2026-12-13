from datetime import datetime, timedelta
from werkzeug.security import generate_password_hash
from db import run

run("INSERT INTO admins (username, password_hash) VALUES (%s,%s)",
    ("admin", generate_password_hash("admin123")))
run("INSERT INTO students (name,email,password_hash) VALUES (%s,%s,%s)",
    ("Demo Student", "student@example.com", generate_password_hash("student123")))
sid = run("INSERT INTO subjects (name) VALUES (%s)", ("Python",))
quiz = run("""INSERT INTO quizzes (title,subject_id,total_questions,duration_minutes,
              start_date,end_date,passing_percentage) VALUES (%s,%s,%s,%s,%s,%s,%s)""",
           ("Python Basics", sid, 2, 5, datetime.now(), datetime.now() + timedelta(days=60), 40))
for text, opts, ans in [
    ("Which keyword defines a function?", ("func", "def", "fun", "define"), "B"),
    ("What is the type of 3.5?", ("float", "int", "str", "bool"), "A"),
]:
    qid = run("""INSERT INTO questions (subject_id,question,option_a,option_b,option_c,option_d,
                 correct_option,marks,difficulty) VALUES (%s,%s,%s,%s,%s,%s,%s,1,'Easy')""",
              (sid, text, *opts, ans))
    run("INSERT INTO quiz_questions VALUES (%s,%s,1)", (quiz, qid))
print("Sample data added")
