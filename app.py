import json
import os
import re
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

import database as db

load_dotenv()

app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY", "notegenius-dev-secret-key")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

# Initialize SQLite database on startup
db.init_db()


def is_api_configured():
    return bool(GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here")


def call_gemini(prompt):
    """Calls Google Gemini API securely from the backend."""
    from google import genai

    client = genai.Client(api_key=GEMINI_API_KEY)
    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
    )
    if not response or not getattr(response, "text", None):
        raise ValueError("Gemini returned an empty response. Please try again.")
    return response.text.strip()


def extract_json_array(raw_text):
    """Extracts a JSON array safely from Gemini output even if wrapped in markdown fences."""
    cleaned = re.sub(r"```(?:json)?", "", raw_text).strip().rstrip("`").strip()
    start = cleaned.find("[")
    end = cleaned.rfind("]")
    if start != -1 and end != -1:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def demo_notes(subject, topic, level, length):
    return f"""# {topic} ({subject})
*Level: {level} | Length: {length} | Mode: Demo Mode*

## 1. Introduction
**{topic}** is a foundational concept in **{subject}**. Understanding it helps students build a strong base for exams, lab work, and real-world problem solving.

## 2. Key Definitions
- **{topic}**: The core framework, theory, or mechanism studied under {subject}.
- **Primary Principle**: The underlying rule that governs how {topic} behaves under standard conditions.

## 3. Important Concepts
### Core Mechanism
1. Identify the inputs or initial state.
2. Apply the main rule or transformation associated with **{topic}**.
3. Evaluate the resulting output or behavior.

### Quick Comparison Table
| Aspect | Basic View | Exam-Ready Detail |
| :--- | :--- | :--- |
| **Purpose** | Core idea of {topic} | Connects theory to practical questions |
| **Key Factor** | Primary variable | Controls efficiency, stability, or output |
| **Application** | Textbook example | Real-world {subject} systems |

## 4. Example
Consider a standard problem in **{subject}** involving **{topic}**. By breaking the problem into smaller steps and applying the key definition above, you can quickly reach the verified solution.

## 5. Important Exam Points
- Always state the exact definition first.
- Draw a labeled diagram or comparison table whenever possible.
- Practice 2–3 numerical or conceptual variations of **{topic}**.

## 6. Conclusion
Mastering **{topic}** is essential for scoring well in **{subject}**. Revise the key definitions and table above before your exam.

> **Demo Mode Notice:** Add your `GEMINI_API_KEY` inside the `.env` file to generate live, custom AI notes with Google Gemini.
"""


def demo_simplify(concept):
    return f"""## {concept} — Explained Simply

### 1. The One-Line Idea
Think of **{concept}** like organizing a messy desk so you can find anything in two seconds instead of two minutes.

### 2. Real-Life Example
Imagine a busy library. If all books were thrown into one pile, finding a single textbook would be exhausting. When you apply the idea behind **{concept}**, everything is neatly labeled, grouped, and easy to use.

### 3. Step-by-Step Breakdown
1. **Start with the problem:** Why do we need {concept}? Because doing things the unstructured way causes confusion or errors.
2. **Apply the rule:** Break the system into clean, manageable parts.
3. **See the result:** Everything becomes faster, clearer, and easier to maintain.

### 4. Key Takeaway for Beginners
Don't memorize the heavy textbook definition first—remember the library example, then connect the technical words to it!

> **Demo Mode Notice:** Add your `GEMINI_API_KEY` inside `.env` to get tailored live Gemini explanations.
"""


def demo_summarize(text):
    words = text.split()
    preview = " ".join(words[:35]) + ("..." if len(words) > 35 else "")
    return f"""## Short Summary
{preview}

## Important Points
- Identifies the core idea presented in the submitted passage.
- Highlights the main cause-and-effect relationships for quick reading.
- Filters out repetitive phrasing so you can revise faster.

## Key Definitions
- **Main Subject:** The central theme discussed in your pasted text.
- **Core Takeaway:** The single most testable fact from the passage.

## Exam-Oriented Revision Notes
- Read the first and last sentences of each paragraph to confirm the main argument.
- Convert the key points above into 2–3 bullet lines in your exam answer.

> **Demo Mode Notice:** Add your `GEMINI_API_KEY` inside `.env` for live AI summarization.
"""


def demo_quiz(topic, count):
    base = [
        {
            "question": f"What is the primary purpose of studying {topic}?",
            "options": [
                "To memorize unrelated definitions",
                "To understand core principles and solve structured problems",
                "To avoid using diagrams or examples",
                "To replace all practical work",
            ],
            "correct_index": 1,
            "explanation": f"Studying {topic} focuses on understanding its core principles so you can apply them effectively in exams and real-world scenarios.",
        },
        {
            "question": f"Which study strategy works best when revising {topic}?",
            "options": [
                "Reading once without taking notes",
                "Skipping definitions completely",
                "Combining key definitions, examples, and quick MCQs",
                "Studying only the title",
            ],
            "correct_index": 2,
            "explanation": "Active recall using definitions, examples, and practice MCQs improves long-term retention.",
        },
        {
            "question": f"In an exam answer about {topic}, what should you include first?",
            "options": [
                "A clear and concise definition",
                "An unrelated conclusion",
                "Only a raw list of numbers",
                "Nothing—just start with the example",
            ],
            "correct_index": 0,
            "explanation": "Examiners look for a crisp definition at the start to confirm conceptual clarity.",
        },
        {
            "question": f"What makes a comparison table useful in {topic} notes?",
            "options": [
                "It increases page length unnecessarily",
                "It hides important keywords",
                "It visually contrasts concepts for fast revision",
                "It replaces understanding",
            ],
            "correct_index": 2,
            "explanation": "Tables organize differences side-by-side, making them easy to scan before an exam.",
        },
        {
            "question": f"Why are real-world examples helpful for learning {topic}?",
            "options": [
                "They make theory harder to remember",
                "They connect abstract rules to familiar situations",
                "They remove the need for formulas",
                "They only apply to art subjects",
            ],
            "correct_index": 1,
            "explanation": "Examples anchor abstract academic concepts in everyday experiences.",
        },
    ]
    result = []
    for i in range(count):
        item = dict(base[i % len(base)])
        if i >= len(base):
            item["question"] = f"[Q{i+1}] {item['question']}"
        result.append(item)
    return result


def demo_flashcards(topic, count):
    cards = [
        {
            "front": f"What is {topic}?",
            "back": f"{topic} is a core academic concept that provides structured rules and methods for analyzing problems in its subject area.",
        },
        {
            "front": f"Why is {topic} important for exams?",
            "back": f"Questions on {topic} test both your conceptual definition and your ability to apply it to practical examples.",
        },
        {
            "front": f"What are the 3 best steps to revise {topic}?",
            "back": "1. Memorize the exact definition. 2. Understand one clear example. 3. Practice 5 quick questions.",
        },
        {
            "front": f"How do you structure a long answer on {topic}?",
            "back": "Introduction → Definition → Core Concepts/Table → Example → Important Points → Conclusion.",
        },
        {
            "front": f"What is the most common mistake students make in {topic}?",
            "back": "Skipping the underlying logic and trying to memorize answers without practicing examples.",
        },
    ]
    return [cards[i % len(cards)] for i in range(count)]


# -------------------------------------------------------------------
# Page Route
# -------------------------------------------------------------------
@app.route("/")
def index():
    return render_template("index.html")


# -------------------------------------------------------------------
# Status & Stats Routes
# -------------------------------------------------------------------
@app.route("/api/status", methods=["GET"])
def api_status():
    return jsonify(
        {
            "ai_configured": is_api_configured(),
            "model": GEMINI_MODEL if is_api_configured() else "Demo Mode",
        }
    )


@app.route("/api/stats", methods=["GET"])
def api_stats():
    try:
        return jsonify(db.get_stats())
    except Exception as e:
        return jsonify({"error": f"Failed to load dashboard stats: {str(e)}"}), 500


# -------------------------------------------------------------------
# AI Tool Routes
# -------------------------------------------------------------------
@app.route("/api/generate-notes", methods=["POST"])
def api_generate_notes():
    data = request.get_json(silent=True) or {}
    subject = data.get("subject", "").strip()
    topic = data.get("topic", "").strip()
    level = data.get("level", "Undergraduate").strip()
    length = data.get("length", "Detailed").strip()

    if not subject or not topic:
        return jsonify({"error": "Please enter both a subject and a topic."}), 400

    if not is_api_configured():
        return jsonify(
            {
                "content": demo_notes(subject, topic, level, length),
                "demo_mode": True,
                "message": "GEMINI_API_KEY not found. Showing clearly labelled Demo Mode notes.",
            }
        )

    prompt = f"""
You are NoteGenius AI, an expert college tutor.
Generate well-structured Markdown study notes for:
- Subject: {subject}
- Topic: {topic}
- Education Level: {level}
- Notes Length: {length}

You MUST include these sections using clean Markdown headings:
1. Introduction
2. Definitions
3. Important Concepts (with headings and subheadings)
4. Examples
5. A Markdown Table summarizing key comparisons, formulas, or properties wherever useful
6. Important Points (bulleted exam tips)
7. Conclusion
"""
    try:
        content = call_gemini(prompt)
        return jsonify({"content": content, "demo_mode": False})
    except Exception as e:
        return jsonify({"error": f"Gemini API error: {str(e)}"}), 502


@app.route("/api/simplify", methods=["POST"])
def api_simplify():
    data = request.get_json(silent=True) or {}
    concept = data.get("concept", "").strip()

    if not concept:
        return jsonify({"error": "Please enter a concept to simplify."}), 400

    if not is_api_configured():
        return jsonify(
            {
                "content": demo_simplify(concept),
                "demo_mode": True,
                "message": "GEMINI_API_KEY not found. Showing Demo Mode explanation.",
            }
        )

    prompt = f"""
You are a friendly college tutor. Explain the academic concept below in very simple, beginner-friendly English.
Concept: {concept}

Structure your Markdown response with:
1. The One-Line Idea
2. Simple English Explanation
3. Real-Life Example / Analogy
4. Step-by-Step Breakdown
5. Key Takeaway for Exams
"""
    try:
        content = call_gemini(prompt)
        return jsonify({"content": content, "demo_mode": False})
    except Exception as e:
        return jsonify({"error": f"Gemini API error: {str(e)}"}), 502


@app.route("/api/summarize", methods=["POST"])
def api_summarize():
    data = request.get_json(silent=True) or {}
    text = data.get("text", "").strip()

    if not text or len(text) < 20:
        return jsonify({"error": "Please paste at least a short paragraph (20+ characters) to summarize."}), 400

    if not is_api_configured():
        return jsonify(
            {
                "content": demo_summarize(text),
                "demo_mode": True,
                "message": "GEMINI_API_KEY not found. Showing Demo Mode summary.",
            }
        )

    prompt = f"""
Summarize the following academic text for a college student preparing for exams.
Use clean Markdown headings:
1. Short Summary
2. Important Points (bullet list)
3. Key Definitions
4. Exam-Oriented Revision Notes

Text to summarize:
\"\"\"{text}\"\"\"
"""
    try:
        content = call_gemini(prompt)
        return jsonify({"content": content, "demo_mode": False})
    except Exception as e:
        return jsonify({"error": f"Gemini API error: {str(e)}"}), 502


@app.route("/api/generate-quiz", methods=["POST"])
def api_generate_quiz():
    data = request.get_json(silent=True) or {}
    topic = data.get("topic", "").strip()
    try:
        count = int(data.get("count", 5))
        count = max(1, min(count, 15))
    except (ValueError, TypeError):
        count = 5

    if not topic:
        return jsonify({"error": "Please enter a topic for the quiz."}), 400

    if not is_api_configured():
        return jsonify(
            {
                "questions": demo_quiz(topic, count),
                "demo_mode": True,
                "message": "GEMINI_API_KEY not found. Showing Demo Mode quiz.",
            }
        )

    prompt = f"""
Generate exactly {count} multiple-choice questions on the topic: "{topic}".
Return ONLY a valid JSON array (no extra text, no markdown fences).
Each item in the JSON array MUST have these exact keys:
- "question": string
- "options": array of exactly 4 strings
- "correct_index": integer (0, 1, 2, or 3)
- "explanation": string
"""
    try:
        raw = call_gemini(prompt)
        questions = extract_json_array(raw)
        return jsonify({"questions": questions, "demo_mode": False})
    except Exception as e:
        return jsonify({"error": f"Failed to generate quiz from Gemini API: {str(e)}"}), 502


@app.route("/api/generate-flashcards", methods=["POST"])
def api_generate_flashcards():
    data = request.get_json(silent=True) or {}
    topic = data.get("topic", "").strip()
    try:
        count = int(data.get("count", 6))
        count = max(1, min(count, 20))
    except (ValueError, TypeError):
        count = 6

    if not topic:
        return jsonify({"error": "Please enter a topic for flashcards."}), 400

    if not is_api_configured():
        return jsonify(
            {
                "flashcards": demo_flashcards(topic, count),
                "demo_mode": True,
                "message": "GEMINI_API_KEY not found. Showing Demo Mode flashcards.",
            }
        )

    prompt = f"""
Generate exactly {count} concise study flashcards on the topic: "{topic}".
Return ONLY a valid JSON array (no extra text, no markdown fences).
Each item in the JSON array MUST have these exact keys:
- "front": string (question or term)
- "back": string (clear, concise answer or definition)
"""
    try:
        raw = call_gemini(prompt)
        flashcards = extract_json_array(raw)
        return jsonify({"flashcards": flashcards, "demo_mode": False})
    except Exception as e:
        return jsonify({"error": f"Failed to generate flashcards from Gemini API: {str(e)}"}), 502


# -------------------------------------------------------------------
# Notes CRUD Routes (SQLite)
# -------------------------------------------------------------------
@app.route("/api/notes", methods=["GET"])
def api_list_notes():
    search = request.args.get("search", "").strip()
    subject = request.args.get("subject", "").strip()
    try:
        notes = db.get_all_notes(search=search, subject=subject)
        return jsonify({"notes": notes})
    except Exception as e:
        return jsonify({"error": f"Failed to fetch notes: {str(e)}"}), 500


@app.route("/api/notes", methods=["POST"])
def api_create_note():
    data = request.get_json(silent=True) or {}
    title = data.get("title", "").strip()
    subject = data.get("subject", "").strip()
    topic = data.get("topic", "").strip() or title
    content = data.get("content", "").strip()
    education_level = data.get("education_level", "Undergraduate").strip()
    source_tool = data.get("source_tool", "AI Notes Generator").strip()

    if not title or not subject or not content:
        return jsonify({"error": "Title, subject, and content are required to save a note."}), 400

    try:
        note = db.create_note(title, subject, topic, content, education_level, source_tool)
        return jsonify({"note": note, "message": "Note saved successfully!"}), 201
    except Exception as e:
        return jsonify({"error": f"Failed to save note: {str(e)}"}), 500


@app.route("/api/notes/<int:note_id>", methods=["PUT"])
def api_update_note(note_id):
    data = request.get_json(silent=True) or {}
    title = data.get("title", "").strip()
    subject = data.get("subject", "").strip()
    topic = data.get("topic", "").strip() or title
    content = data.get("content", "").strip()

    if not title or not subject or not content:
        return jsonify({"error": "Title, subject, and content cannot be empty."}), 400

    try:
        updated = db.update_note(note_id, title, subject, topic, content)
        if not updated:
            return jsonify({"error": "Note not found."}), 404
        return jsonify({"note": updated, "message": "Note updated successfully!"})
    except Exception as e:
        return jsonify({"error": f"Failed to update note: {str(e)}"}), 500


@app.route("/api/notes/<int:note_id>", methods=["DELETE"])
def api_delete_note(note_id):
    try:
        deleted = db.delete_note(note_id)
        if not deleted:
            return jsonify({"error": "Note not found."}), 404
        return jsonify({"message": "Note deleted successfully!"})
    except Exception as e:
        return jsonify({"error": f"Failed to delete note: {str(e)}"}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)