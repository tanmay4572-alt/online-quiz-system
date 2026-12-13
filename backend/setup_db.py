"""Creates the database, tables, app login and sample data. Run: python setup_db.py"""
import runpy
import sys
from getpass import getpass
from pathlib import Path

import mysql.connector

folder = Path(__file__).parent
password = getpass("Type your MySQL root password (it stays hidden), then press Enter: ")

try:
    con = mysql.connector.connect(host="localhost", user="root", password=password)
except mysql.connector.Error as e:
    sys.exit(f"Could not connect to MySQL: {e}")

cur = con.cursor()
schema = (folder / "schema.sql").read_text().replace("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ")
for statement in schema.split(";"):
    if statement.strip():
        cur.execute(statement)
cur.execute("CREATE USER IF NOT EXISTS 'quiz_user'@'localhost' IDENTIFIED BY 'quiz_pass'")
cur.execute("GRANT ALL ON quiz_db.* TO 'quiz_user'@'localhost'")
cur.execute("SELECT COUNT(*) FROM admins")
empty = cur.fetchone()[0] == 0
con.commit()
con.close()

if empty:
    sys.path.insert(0, str(folder))
    runpy.run_path(str(folder / "seed.py"))
print("DONE. Now run: python backend/app.py")
