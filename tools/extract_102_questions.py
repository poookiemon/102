from bisect import bisect_right
from difflib import SequenceMatcher
from pathlib import Path
import json,re,unicodedata

import argparse
import logging
import pypdf

parser=argparse.ArgumentParser(description='Extract the 102 revision bank and its supplied keys.')
parser.add_argument('source_folder',type=Path)
parser.add_argument('output_folder',type=Path)
args=parser.parse_args()
args.output_folder.mkdir(parents=True,exist_ok=True)
logging.getLogger('pypdf').setLevel(logging.ERROR)
FILES=['Retake mats/102 - MCQ Revision.pdf','Retake mats/M.CVS.102 — Answer Key-2.pdf','Exam Prep/MCQ Solving and Explanation Request.pdf']

def pages(i):
    reader=pypdf.PdfReader(args.source_folder / FILES[i])
    return [' '.join((page.extract_text() or '').split()) for page in reader.pages]

def page_map(ps):
    offsets=[0]
    for p in ps: offsets.append(offsets[-1]+len(p)+1)
    return ' '.join(ps),offsets
def normalize(s):
    s=unicodedata.normalize('NFKC', s).casefold()
    return ' '.join(re.findall(r'\w+',s))
def parse_options(s):
    options=re.split(r'(?:●|•|(?<!\S)[-–])\s*([A-Ha-h])[.)]\s*',s)
    return re.sub(r'^\s*[-–●•]\s*','',options[0]).strip(),{k.upper():v.strip() for k,v in zip(options[1::2],options[2::2])}

keytext=' '.join(pages(1))
key={int(m[1]):[v for v in m[2] if v.isalpha()] for m in re.finditer(r'\b(\d{1,3})\.\s+([A-H?, ]+?)(?=\s+\d{1,3}\.\s|$)',keytext)}
assert set(key)==set(range(1,284))
source,offsets=page_map(pages(0))
marker=r'\bQ\s*(\d{1,3})\s*\.'
positions=list(re.finditer(marker,source))
assert [int(m[1]) for m in positions]==list(range(1,284))
solution,sol_offsets=page_map(pages(2))
s_markers=list(re.finditer(r'(?<!\w)Question\s+(\d{1,3})(?:\s*[:.]\s*|\s+)',solution,re.I))
explanations=[]
for i,x in enumerate(s_markers):
    block=solution[x.end():s_markers[i+1].start() if i+1<len(s_markers) else len(solution)].strip()
    parts=re.split(r'\bAnswer\s*:',block,maxsplit=1,flags=re.I)
    if len(parts)<2:continue
    q,opts=parse_options(parts[0])
    reason=re.split(r'\bReason\s*:',parts[1],maxsplit=1,flags=re.I)
    if len(reason)<2:continue
    reason_text=re.sub(r'^[●•]\s*','',reason[1]).strip()
    explanations.append(dict(stem=q,options=opts,raw=reason[0].strip(),explanation=reason_text,page=bisect_right(sol_offsets,x.start())))

rows=[]
for i,m in enumerate(positions):
    qno=int(m[1])
    raw=source[m.end():positions[i+1].start() if i+1<len(positions) else len(source)].strip()
    q,opts=parse_options(raw)
    keyed=normalize(q)
    candidates=sorted(((SequenceMatcher(None,keyed,normalize(e['stem']),autojunk=False).ratio(),e) for e in explanations),key=lambda p:p[0],reverse=True)
    score,match=candidates[0]
    rows.append(dict(n=qno,question=q,options=opts,key=key[qno],page=bisect_right(offsets,m.start()),
        match=match if score>=.83 else None,score=round(score,3)))
(args.output_folder/'cvs102-raw-questions.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
(args.output_folder/'cvs102-solution-records.json').write_text(json.dumps(explanations,ensure_ascii=False,indent=2))
print('questions',len(rows),'lists',sum(len(q['options'])>=2 for q in rows),'supported key',sum(bool(len(q['options'])>=2 and q['key'] and set(q['key'])<=q['options'].keys()) for q in rows),'reason match',sum(q['match'] is not None for q in rows))
