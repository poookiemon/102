"""Build CVS102 native Anki decks, preserving source wording and selected media."""
from pathlib import Path
import json,html,zipfile,subprocess
import genanki
R=Path(__file__).resolve().parents[1];bank=json.loads((R/'data/questions.json').read_text());esc=lambda s:html.escape(str(s),quote=True)
diagrams=json.loads(subprocess.check_output(['node','-e',"process.stdout.write((global.window={},require('./data/course.js'),JSON.stringify(window.CVS_QUESTION_DIAGRAMS)))"],cwd=R))
topics=list(dict.fromkeys(q['topic']for q in bank));media={}
def img(path):
 name='cvs102-'+Path(path).name;media[name]=path;return '<img src="'+esc(name)+'">'
model=genanki.Model(1940102001,'CVS 102 · Question and explanation',fields=[{'name':n}for n in ['ID','Front','Back']],templates=[{'name':'Question','qfmt':'{{Front}}','afmt':'{{FrontSide}}<hr id="answer">{{Back}}'}],css='.card{font:19px/1.5 Arial,sans-serif;text-align:left;color:#182b49;background:#fff;padding:20px;max-width:850px;margin:auto}.topic{color:#1478ed}.question{font-size:24px;font-weight:bold}.answer{background:#edf9f1;padding:16px}.review{background:#fff3db;padding:14px}.source{font-size:14px;color:#52647a}.diagram{background:#edf4ff;padding:12px;border-radius:10px}img{max-width:100%;max-height:550px}.nightMode .card{background:#182b49;color:#fff}.nightMode .answer,.nightMode .diagram{background:#28455e}')
decks={t:genanki.Deck(1940102100+i,'CVS 102::'+t.replace('_',' '))for i,t in enumerate(topics)}
for q in bank:
 front='<div class="topic">'+esc(q['topic'].replace('_',' '))+'</div><p class="question">'+esc(q['question'])+'</p>'
 generated=q.get('provenance')=='chatgpt'
 if generated:front+='<p class="source">ChatGPT-made · supplementary lecture practice</p>'
 if q['reviewRequired']:front+='<p class="review">Ungraded source recollection; no verified answer key.</p>'
 if q['image']:front+=img(q['image'])
 front+='<ol type="A">'+''.join('<li>'+esc(o)+'</li>'for o in q['options'])+'</ol>'
 if len(q['answer'])>1:front+='<p>Choose all correct answers.</p>'
 answer=' / '.join(chr(65+i)+'. '+q['options'][i]for i in q['answer'])or'No verified answer supplied'
 back='<div class="answer"><b>Answer:</b> '+esc(answer)+'</div><p><b>Explanation:</b> '+esc(q['explanation'])+'</p>'
 if q.get('memoryTrick'):back+='<p><b>Memory trick:</b> '+esc(q['memoryTrick'])+'</p>'
 if q.get('notesRoute'):
  link='https://poookiemon.github.io/102/#notes/'+q['notesRoute']
  back+='<p class="source"><a href="'+esc(link)+'">Notes · '+esc(q['noteSection'])+'</a></p>'
 for row in diagrams.get(q['id'],[]):back+='<p class="diagram">'+' → '.join(esc(s)for s in row)+'</p>'
 if q['issue']:back+='<p class="review">'+esc(q['issue'])+'</p>'
 back+='<p class="source">'+esc(q['source'])+' · Q'+esc(q['sourceQuestion'])+'</p>'
 if not generated:back+='<details class="source"><summary>Original source wording and key — may differ from the reviewed study version</summary><p>'+esc(q['sourceQuestionText'])+'</p><ol type="A">'+''.join('<li>'+esc(o)+'</li>'for o in q['sourceOptions'])+'</ol><p>Original source key: '+esc(q['sourceAnswerText']or(', '.join(chr(65+i)for i in(q['sourceAnswer']or[])))or'Not supplied')+'</p>'
 if q.get('sourceImage'):back+=img(q['sourceImage'])
 if q.get('additionalSourceView'):back+=img(q['additionalSourceView']['image'])
 if not generated:back+='</details>'
 back+=''.join('<p class="source"><a href="'+esc(url)+'">Supporting reference</a></p>'for url in q['references'])
 decks[q['topic']].add_note(genanki.Note(model=model,fields=[q['id'],front,back],tags=['CVS102','CVS102::'+q['topic'],'needs_review'if q['reviewRequired']else'ready_for_practice']+(['chatgpt_made']if generated else []),guid=genanki.guid_for('CVS102',q['id'])))
for name,path in media.items():(R/'anki'/name).write_bytes((R/path).read_bytes())
package=genanki.Package(list(decks.values()));package.media_files=[str(R/'anki'/name)for name in media];package.write_to_file(str(R/'anki/CVS102-All.apkg'))
with zipfile.ZipFile(R/'anki/CVS102-All.apkg')as z:(R/'anki/collection.anki2').write_bytes(z.read('collection.anki2'))
(R/'anki/media-index.json').write_text(json.dumps({path:name for name,path in media.items()}))
print('Built',len(bank),'Anki cards and',len(media),'selected-source images.')

for name in media:(R/'anki'/name).unlink()
