"""Compile source-backed lesson and question indexes for CVS102."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
from pathlib import Path
from textwrap import wrap
from xml.sax.saxutils import escape
import csv
import hashlib
import json
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / 'content'
DATA = ROOT / 'data'
FIGURES = ROOT / 'assets' / 'notes'
FIGURES.mkdir(parents=True, exist_ok=True)
parser = ArgumentParser()
parser.add_argument('course_folder', type=Path)
parser.add_argument('extracted_folder', type=Path)
args = parser.parse_args()
COURSE = args.course_folder
MCQ_SOURCE = '102 - MCQ Revision.pdf'
ANSWER_SOURCE = 'M.CVS.102 — Answer Key-2.pdf'
EXPLANATION_SOURCE = 'MCQ Solving and Explanation Request.pdf'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def rows(path):
    with path.open(encoding='utf-8') as file:
        return list(csv.DictReader(file, delimiter='|'))


def keyed(path):
    result = {}
    for row in rows(path):
        for number in row['ids'].split(','):
            assert int(number) not in result, number
            result[int(number)] = row
    return result


def normalized(text):
    return ' '.join(re.findall(r'\w+', unicodedata.normalize('NFKC', text).casefold()))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def draw_flow(path, heading, labels):
    # Three columns per row suit short mechanism diagrams on mobile and desktop.
    lines = [wrap(label, width=23) for label in labels]
    columns = min(3, len(lines))
    levels = (len(lines) + columns - 1) // columns
    width, height = 750, 35 + levels * 108
    objects = ['<defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#4678a3"/></marker></defs>',
               f'<rect width="{width}" height="{height}" rx="15" fill="#f3f8ff"/>']
    for i, words in enumerate(lines):
        x, y = 18 + (i % columns) * 247, 14 + (i // columns) * 108
        objects.append(f'<rect x="{x}" y="{y}" width="211" height="82" rx="11" fill="#e2effd" stroke="#88a8c4"/>')
        for j, line in enumerate(words):
            objects.append(f'<text x="{x + 105.5}" y="{y + 46 + (j-(len(words)-1)/2)*17}" text-anchor="middle" fill="#172f47" font-size="16" font-family="system-ui, sans-serif">{escape(line)}</text>')
        if i + 1 == len(lines):
            continue
        if (i + 1) % columns:
            objects.append(f'<path d="M{x+212} {y+41}H{x+240}" fill="none" stroke="#4678a3" stroke-width="2.4" marker-end="url(#arrow)"/>')
        else:
            objects.append(f'<path d="M{x+105} {y+82}V{y+97}H123V{y+105}" fill="none" stroke="#4678a3" stroke-width="2" marker-end="url(#arrow)"/>')
    path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img"><title>{escape(heading)}</title>{"".join(objects)}</svg>\n', encoding='utf-8')
    return width, height


units, subject_data, step_data, revision, sections = defaultdict(list), {}, {}, {}, {}
sources_to_units = defaultdict(set)
figures = {}
timeline = []

for file in ['biochemistry.json', 'cell.json', 'signalling.json', 'biophys-addendum.json']:
    for lesson in read(CONTENT / file):
        topic = lesson['topic']
        number = len(units[topic]) + 1
        unit = f'{topic}/{number}'
        subject_data[topic] = {'label': topic.replace('_', ' ')}
        primary = lesson['source']
        assert (COURSE / primary).exists(), primary
        for source in [primary, *lesson.get('additionalSources', [])]:
            assert (COURSE / source).exists(), source
            sources_to_units[source].add('#notes/' + unit)
        blocks = []
        for i, section in enumerate(lesson['sections'], 1):
            route = f'{unit}/{i}'
            heading = section['heading']
            diagram = section.get('diagram', [])
            section_blocks = [['text', section['intro']], *[['text', item] for item in section['steps']]]
            if section.get('pages'):
                section_blocks.append(['reference', f'{Path(primary).name} · {section["pages"]}'])
            if len(diagram) > 1:
                name = f'{topic.lower()}-{number}-{i}.svg'
                width, height = draw_flow(FIGURES / name, heading, diagram)
                figure = dict(file=f'assets/notes/{name}', title=heading, width=width, height=height,
                              look='Follow ' + ' → '.join(diagram) + '.', why=section['intro'])
                figures[route] = figure
            sections[route] = dict(section, unitTitle=lesson['title'], source=primary)
            step_data[route] = dict(intro=section['intro'], steps=section['steps'], cue=section['cue'])
            revision[route] = dict(points=section['points'])
            blocks.append([heading, section_blocks])
        references = lesson.get('references', lesson.get('links', []))
        units[topic].append(dict(title=lesson['title'], imported=True, supplement=lesson.get('supplement', False),
                                 kind='Supplement' if lesson.get('supplement') else ('Seminar' if topic=='Seminar' else 'Lecture notes'),
                                 source=Path(primary).name, sourcePath=primary, links=references,
                                 dates=lesson.get('dates',''), sections=[], reference={'sections': blocks}))
        timeline.append(unit)

for route, figure in read(CONTENT/'figure-overrides.json').items():
    assert route in sections and (ROOT/figure['file']).exists(), route
    figures[route] = figure

guides = keyed(CONTENT / 'question-guides.psv')
routes = keyed(CONTENT / 'question-routes.psv')
review = read(CONTENT / 'key-review.json')
bank, links, question_diagrams = [], {}, {}
raw = read(args.extracted_folder / 'cvs102-raw-questions.json')
assert len(raw) == len(guides) == len(routes) == 283


def record(*, id_, topic, stem, options, grade, explanation, memory, source, source_number,
           page=None, route=None, supplied_key=None, issue='', supplied_explanation='', generated=False):
    section = sections.get(route)
    assert not route or section is not None, (id_, route)
    if route:
        links[id_] = route
    if section and len(section.get('diagram', [])) > 1:
        question_diagrams[id_] = [section['diagram']]
    fingerprint = normalized(stem) + '//' + '//'.join(normalized(o) for o in options)
    return dict(id=id_, topic=topic, question=stem, options=options, answer=grade,
                answerText='', explanation=explanation, memoryTrick=memory, source=source,
                sourceQuestion=str(source_number), page=page, sourceUrl=None,
                sourceExplanation=supplied_explanation, sourceAnswerText=supplied_key or '',
                sourceAnswer=None, image=None, reviewRequired=not grade, quizEligible=bool(grade),
                issue=issue, answerOrigin='chatgpt-lecture-practice' if generated else ('companion-key' if grade else ''),
                explanationOrigin='study-explanation', kind='multiple-choice' if len(options)>=2 else 'source-recollection',
                sourceQuestionText='' if generated else stem, sourceOptions=[] if generated else options,
                duplicateGroup=digest(fingerprint.encode())[:14],
                provenance='chatgpt' if generated else 'supplied', notesRoute=route,
                noteSource=Path(section['source']).name if section else None,
                noteSection=section['heading'] if section else None, references=[])

for q in raw:
    n = q['n']
    guide, placement = guides[n], routes[n]
    route = '/'.join(placement[k] for k in ('topic','unit','section')) if int(placement['unit']) else None
    choices = q['options']
    grade = []
    review_item = review.get(str(n))
    if not review_item:
        if len(choices) < 2:
            issue = 'The supplied source is missing the complete answer choices.'
        elif not q['key']:
            issue = 'The supplied answer key has no verified answer for this item.'
        elif not set(q['key']) <= choices.keys():
            issue = 'The supplied answer key refers to missing options.'
        elif any(re.search(r'not specified|something related|other combinations|random factors', v, re.I) for v in choices.values()):
            issue = 'At least one supplied option is a placeholder or incomplete recollection.'
        else:
            issue = ''
            grade = [list(choices).index(letter) for letter in q['key']]
    else:
        issue = review_item['reason']
        if review_item.get('key'):
            grade = [list(choices).index(letter) for letter in review_item['key']]
    assert len(grade)==len(set(grade)), n
    evidence = q.get('match')
    original = evidence['explanation'] if evidence and q['score']>=0.95 and len(evidence['explanation'])<1500 else ''
    result = record(id_=f'supplied-{n:03}', topic=placement['topic'],
        stem=q['question'] if n!=203 else 'Missing question stem in the supplied revision PDF',
        options=list(choices.values()), grade=grade, explanation=guide['why'], memory=guide['cue'],
        source=MCQ_SOURCE, source_number=n, page=q['page'], route=route,
        supplied_key=', '.join(q['key']) or '?', issue=issue if not grade else '', supplied_explanation=original)
    if review_item and grade:
        result['alignmentReview'] = {'reasons':['Supplied key changed. '+review_item['reason']]}
        result['answerOrigin'] = 'reviewed-study-answer'
    bank.append(result)

companion = read(args.extracted_folder/'cvs102-solution-records.json')
for index, supplement in read(CONTENT/'companion-questions.json').items():
    original = companion[int(index)-1]
    choices = original['options']
    key = re.match(r'^([A-Ha-h])[.)]', original['raw'])
    issue = supplement.get('issue','')
    route = supplement['route']
    grade = [list(choices).index(key[1].upper())] if key and key[1].upper() in choices and len(choices)>=2 and not issue else []
    assert grade or issue, index
    bank.append(record(id_='companion-'+index, topic=route.split('/')[0], stem=original['stem'],
        options=list(choices.values()), grade=grade, explanation=supplement['why'], memory=supplement['cue'],
        source=EXPLANATION_SOURCE, source_number=index, page=original['page'], route=route,
        supplied_key=key[1].upper() if key else '?', issue=issue, supplied_explanation=original['explanation']))

for i, row in enumerate(rows(CONTENT / 'extra-questions.psv'), 1):
    bank.append(record(id_='chatgpt-'+row['id'], topic=row['route'].split('/')[0], stem=row['stem'],
        options=[row[c] for c in 'ABCD'], grade=['ABCD'.index(row['key'])],
        explanation=row['why'], memory=row['cue'], source='ChatGPT-made · supplementary lecture practice',
        source_number=i, route=row['route'], generated=True))

source_manifest = []
for title, filename, page_count in [
    (MCQ_SOURCE, 'Retake mats/102 - MCQ Revision.pdf', 41),
    (ANSWER_SOURCE, 'Retake mats/M.CVS.102 — Answer Key-2.pdf', 2),
    (EXPLANATION_SOURCE, 'Exam Prep/MCQ Solving and Explanation Request.pdf', 25),
]:
    p = COURSE / filename
    matches = [q for q in bank if q['source']==title]
    source_manifest.append(dict(file=title,pages=page_count,importedQuestions=len(matches),
                                sha256=digest(p.read_bytes()),reviewRequired=sum(q['reviewRequired'] for q in matches)))
    sources_to_units.setdefault(filename,set())
source_manifest.append(dict(file='ChatGPT-made · supplementary lecture practice',pages=None,importedQuestions=0,
                            generatedQuestions=sum(q['provenance']=='chatgpt' for q in bank),
                            provenance='chatgpt',sha256=digest((CONTENT/'extra-questions.psv').read_bytes())))

files = [p for p in sorted(COURSE.rglob('*')) if p.is_file() and not p.name.startswith('.')]
sources_by_hash = defaultdict(list)
for path in files:
    if path.suffix.lower() in {'.pdf','.pptx','.docx'}:
        sources_by_hash[digest(path.read_bytes())].append(path.relative_to(COURSE).as_posix())
duplicates = {k:v for h,names in sources_by_hash.items() if len(names)>1 for k in names for v in names if k!=v and v in sources_to_units}
file_rows = []
for path in files:
    local = path.relative_to(COURSE).as_posix()
    matched = sources_to_units.get(local, sources_to_units.get(duplicates.get(local),set()))
    status = ('linked' if matched else 'question source or key' if local in sources_to_units else
              'timetable or administration' if path.suffix.lower()=='.xlsx' or re.search('laufzettel|routing_slip',path.name,re.I) else
              'in source inventory')
    file_rows.append(dict(path=local, status=status, destinations=sorted(matched), duplicateOf=duplicates.get(local)))
manifest = dict(lectureUnits=len(timeline), sections=len(sections), files=len(files), fileSummary=file_rows,
    linkedSources=sum(bool(item['destinations']) for item in file_rows),
    supplementUnits=sum(l['supplement'] for lessons in units.values() for l in lessons),
    questionCount=len(bank))
terms = {}
for path in CONTENT.glob('*-terms.json'):
    for row in read(path):
        term = row[1].casefold()
        terms.setdefault(term,row)
abbr = dict(AP='action potential', SR='sarcoplasmic reticulum', ECM='extracellular matrix',
            NCX='sodium–calcium exchanger', PTM='post-translational modification',
            OXPHOS='oxidative phosphorylation', GPCR='G protein-coupled receptor',
            ROS='reactive oxygen species', RTK='receptor tyrosine kinase', FRET='Förster resonance energy transfer')
course_data = {
    'CVS_LECTURES': units, 'CVS_IMPORTED_SUBJECTS': subject_data,
    'CVS_NOTES': {t:dict(scope='',reading='',links=[]) for t in units},
    'CVS_NOTES_STEP_BY_STEP': step_data, 'CVS_EXAM_REVISION': dict(sections=revision,concepts={}),
    'CVS_NOTE_FIGURES': {t:[[] for l in lessons] for t,lessons in units.items()},
    'CVS_NOTE_SECTION_FIGURES': {}, 'CVS_NOTE_GLOSSARY': {},
    'CVS_COURSE_ABBREVIATIONS': abbr, 'CVS_TOPIC_LINKS': links, 'CVS_NOTES_QUESTION_MAP': {},
    'CVS_BANK_CONCEPT_NOTES': {}, 'CVS_TOPIC_FIGURES': figures, 'CVS_QUESTION_DIAGRAMS': question_diagrams,
    'CVS_STUDY_TERMS': sorted(terms.values(),key=lambda row:(row[0],row[1].casefold())),
    'CVS_COURSE_IMPORT': manifest,
}
(DATA/'course.js').write_text(''.join(f'window.{name} = '+json.dumps(value,ensure_ascii=False,separators=(',',':'))+';\n' for name,value in course_data.items()),encoding='utf-8')
write(DATA/'questions.json',bank)
write(DATA/'sources.json',source_manifest)
audit=ROOT/'audit'
audit.mkdir(exist_ok=True)
write(audit/'course-notes-coverage.json',manifest)
print(f'{len(timeline)} units · {len(sections)} sections · {len(figures)} inline diagrams · {len(bank)} questions · {sum(q["quizEligible"] for q in bank)} graded.')
for t,lessons in units.items():
    print(t,len(lessons),sum(q['quizEligible'] and q['topic']==t for q in bank))
