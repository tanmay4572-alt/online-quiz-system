import os
import mysql.connector

def connect():
    return mysql.connector.connect(
        host="localhost",
        user=os.getenv("DB_USER", "quiz_user"),
        password=os.getenv("DB_PASSWORD", "quiz_pass"),
        database="quiz_db",
    )

def query(sql, params=()):
    """SELECT: returns a list of rows as dictionaries."""
    con = connect()
    try:
        cur = con.cursor(dictionary=True)
        cur.execute(sql, params)
        return cur.fetchall()
    finally:
        con.close()

def run(sql, params=()):
    """INSERT/UPDATE/DELETE: returns the new row id."""
    con = connect()
    try:
        cur = con.cursor()
        cur.execute(sql, params)
        con.commit()
        return cur.lastrowid
    finally:
        con.close()
