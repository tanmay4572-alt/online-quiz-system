# Online Quiz Management System

A web application where admins create quizzes and students take them against a timer.
Marks, percentage and Pass/Fail are calculated automatically.

## Features

**Student**
- Create an account and log in
- Choose a subject and take a timed quiz
- Answers save automatically, so a refresh or lost connection does not wipe them
- Question palette, mark for review, and keyboard shortcuts
- Answer review, personal statistics and a leaderboard
- Edit own details and change password

**Admin**
- Create an admin account (needs the admin special password)
- Add, edit, activate, deactivate and delete students
- Add, edit and delete subjects
- Question bank with add, edit, delete and filters
- Select bank questions for a quiz and set marks
- Create quizzes and add or remove questions
- See and delete student submissions
- Delete admin accounts
- Dashboard with charts: activity, pass and fail, subject averages, hardest questions
- Edit and delete quizzes, download results as CSV
- Import questions from the Open Trivia Database (needs internet)
- Separate login screens for admin and student

**Every screen** works on phones, tablets and computers, has light and dark modes, and marks required fields with `*`.

## Tools used

- Frontend: HTML, CSS, JavaScript
- Backend: Python, Flask
- Database: MySQL

## Folders

| Folder or file | Contains |
|---|---|
| `frontend/` | Web pages, styles and scripts |
| `backend/` | Flask API and database files |
| `API.md` | Addresses the frontend uses to talk to the backend |

## How to run

You need Python 3 and MySQL Server (running).

```
python -m pip install -r backend/requirements.txt
python backend/setup_db.py
python backend/app.py
```

`setup_db.py` is needed the first time, and once more if you are updating from the earlier version (it adds one table and keeps your data). It asks for your MySQL root password.
Then open http://127.0.0.1:5000 (student login). Admin login is at http://127.0.0.1:5000/admin-login.html

### Demo logins (for local testing only)

| Role | Login | Password |
|---|---|---|
| Admin | admin | admin123 |
| Student | student@example.com | student123 |

The admin special password is set by `ADMIN_CODE` in `backend/app.py`.

## Outside service

Question import uses [Open Trivia Database](https://opentdb.com), which is free, needs no key and is licensed CC BY-SA 4.0. Credit it if you publish imported questions. It accepts one request every 5 seconds.

## Debug mode

Debug mode is now off unless you set `FLASK_DEBUG=1`.

## Security

- Passwords are stored as hashes
- Correct answers are not sent to the browser during a quiz
- The server checks the time limit. After it, only answers saved in time are counted
- Correct answers show in the review only after the quiz's end date
- An attempt can be submitted only once

This is a student project for local use. Change the default passwords before any wider use.

## Team

- Frontend: (name)
- Backend: (name)
