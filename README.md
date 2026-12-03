# CVS 102 Study Studio

A GitHub Pages study companion for M.CVS.102 Cardiovascular Basics II, WiSe 2025/26.

- Study by topic follows the university handbook. Each unit offers Step by step and Ultra short notes, a saved reading position, and linked practice.
- Build a quiz starts with 52 questions. Practice, Exam, and Flashcards share the saved option to include or exclude ChatGPT-made questions.
- The database keeps incomplete or disputed supplied questions with their original answer choices and key. These items stay ungraded. Anki and PDF downloads use the selected filters.
- Saved mixes, reading, bookmarks, mistakes, and completed attempts live in the current browser.

The source inventory in `audit/course-notes-coverage.json` distinguishes linked material from companion files. Biophysics resources without a supplied teaching deck are labelled supplements. Source files are referenced by title and page where available.

## Build and verify

To regenerate the data, run these from the repository root with the original 102 folder available. Python requires pypdf, ReportLab, and genanki. Node is used for the tests and export builders.

```sh
python3 tools/extract_102_questions.py "/path/to/102 course folder" /tmp/cvs102-extracted
python3 tools/build_102_data.py "/path/to/102 course folder" /tmp/cvs102-extracted
python3 tools/refresh_bank.py
python3 tools/build_question_pdf.py
python3 tools/build_anki.py
python3 tools/update_offline_cache.py
node --test tests/*.test.cjs
```

Serve the directory over HTTP to preview it. With Playwright and Chromium available, run `CVS102_PREVIEW=http://127.0.0.1:8414/ node tests/browser-check.cjs` against the local server.
