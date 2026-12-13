# API list (agree on this before changing anything)

| Method | Address | Send | Get back |
|---|---|---|---|
| POST | /api/login | role, user, password | role |
| POST | /api/logout | {} | ok |
| GET | /api/admin/dashboard | | stats, recent |
| GET | /api/admin/subjects | | list of id, name |
| POST | /api/admin/subjects | name | id |
| GET | /api/quizzes | | list of id, title, duration_minutes |
| POST | /api/quizzes/<id>/start | {} | attempt_id |
| GET | /api/attempts/<id> | | title, seconds, questions (or finished) |
| POST | /api/attempts/<id>/submit | answers: {question_id: "A"} | ok |
| GET | /api/attempts/<id>/result | | title, result, status, marks, percentage |

Errors come back as {"error": "message"}.
| POST | /api/register | name, email, mobile, course, password | ok |
| GET | /api/history | | student's finished attempts |
| GET, POST | /api/admin/quizzes | title, subject_id, duration_minutes, passing_percentage, start_date, end_date | list, or id |
| POST | /api/admin/quizzes/<id>/status | active | ok |
| GET, POST | /api/admin/quizzes/<id>/questions | question, option_a-d, correct_option, marks, difficulty | list, or id |
| POST | /api/admin/quizzes/<id>/questions/<qid>/remove | {} | ok |
| GET | /api/admin/results | | all attempts with student details |
| POST | /api/register (admin) | role=admin, username, password, admin_code | ok |
| POST | /api/admin/results/<id>/delete | {} | ok |
| POST | /api/admin/subjects/<id>/delete | {} | ok |
| GET | /api/admin/accounts | | students, admins, me |
| POST | /api/admin/students/<id>/delete | {} | ok |
| POST | /api/admin/admins/<id>/delete | admin_code | ok |
