"""Synchronize browser and SQLite mirrors after an intentional bank edit."""
from pathlib import Path
import json
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
bank = json.loads((ROOT / 'data/questions.json').read_text())
sources = json.loads((ROOT / 'data/sources.json').read_text())
assert len({q['id'] for q in bank}) == len(bank)
(ROOT / 'data/questions.js').write_text(
    'window.QUESTION_BANK = ' + json.dumps(bank, ensure_ascii=False, separators=(',', ':')) +
    ';\nwindow.SOURCE_MANIFEST = ' + json.dumps(sources, ensure_ascii=False, separators=(',', ':')) + ';\n'
)
with sqlite3.connect(ROOT / 'data/questions.sqlite') as con:
    con.executemany('''
        INSERT INTO questions (id, topic, question, options, answer, answer_text, explanation,
            source, source_question, page, image, review_required, quiz_eligible, issue, record_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET topic=excluded.topic, question=excluded.question,
            options=excluded.options, answer=excluded.answer, answer_text=excluded.answer_text,
            explanation=excluded.explanation, source=excluded.source, source_question=excluded.source_question,
            page=excluded.page, image=excluded.image, review_required=excluded.review_required,
            quiz_eligible=excluded.quiz_eligible, issue=excluded.issue, record_json=excluded.record_json
    ''', ((q['id'], q['topic'], q['question'], json.dumps(q['options'], ensure_ascii=False),
           json.dumps(q['answer']), q.get('answerText', ''), q['explanation'], q['source'],
           q['sourceQuestion'], q['page'], q['image'], q['reviewRequired'], q['quizEligible'],
           q['issue'], json.dumps(q, ensure_ascii=False)) for q in bank))
    assert con.execute('SELECT COUNT(*) FROM questions').fetchone()[0] == len(bank)
print('Synchronized', len(bank), 'records.')
