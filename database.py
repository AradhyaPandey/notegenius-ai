import sqlite3
from datetime import datetime

DB_NAME = "notegenius.db"


def get_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            subject TEXT NOT NULL,
            topic TEXT NOT NULL,
            education_level TEXT DEFAULT 'Undergraduate',
            content TEXT NOT NULL,
            source_tool TEXT DEFAULT 'AI Notes Generator',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


def get_all_notes(search="", subject=""):
    conn = get_connection()
    cursor = conn.cursor()

    query = "SELECT * FROM notes WHERE 1=1"
    params = []

    if search:
        query += " AND (title LIKE ? OR topic LIKE ? OR subject LIKE ? OR content LIKE ?)"
        like_term = f"%{search}%"
        params.extend([like_term, like_term, like_term, like_term])

    if subject and subject.lower() != "all":
        query += " AND LOWER(subject) = LOWER(?)"
        params.append(subject)

    query += " ORDER BY updated_at DESC"
    cursor.execute(query, params)
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]


def get_note_by_id(note_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM notes WHERE id = ?", (note_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def create_note(title, subject, topic, content, education_level="Undergraduate", source_tool="AI Notes Generator"):
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO notes (title, subject, topic, education_level, content, source_tool, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (title.strip(), subject.strip(), topic.strip(), education_level.strip(), content, source_tool, now, now),
    )
    note_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return get_note_by_id(note_id)


def update_note(note_id, title, subject, topic, content):
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        UPDATE notes
        SET title = ?, subject = ?, topic = ?, content = ?, updated_at = ?
        WHERE id = ?
        """,
        (title.strip(), subject.strip(), topic.strip(), content, now, note_id),
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()
    return get_note_by_id(note_id) if updated else None


def delete_note(note_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM notes WHERE id = ?", (note_id,))
    conn.commit()
    deleted = cursor.rowcount > 0
    conn.close()
    return deleted


def get_stats():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) as total FROM notes")
    total_notes = cursor.fetchone()["total"]

    cursor.execute(
        "SELECT subject, COUNT(*) as count FROM notes GROUP BY subject ORDER BY count DESC"
    )
    subjects = [dict(row) for row in cursor.fetchall()]

    cursor.execute("SELECT * FROM notes ORDER BY updated_at DESC LIMIT 5")
    recent_notes = [dict(row) for row in cursor.fetchall()]

    conn.close()
    return {
        "total_notes": total_notes,
        "total_subjects": len(subjects),
        "subjects": subjects,
        "recent_notes": recent_notes,
    }