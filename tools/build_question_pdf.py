"""Build the Unicode question PDF and page index used for browser-side subset exports.
Run with the bundled Python runtime (ReportLab + pypdf) and Node available on PATH.
"""
from pathlib import Path
import hashlib, html, json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak, Flowable, Image, KeepTogether
from reportlab.graphics.shapes import Drawing, Rect, Line, String, Group
from reportlab.graphics.svgpath import SvgPath
from reportlab.graphics import renderPDF
from pypdf import PdfReader
ROOT=Path(__file__).resolve().parents[1]
font_paths=[os.environ.get('CVS_PDF_FONT',''),'/Library/Fonts/Arial Unicode.ttf','/System/Library/Fonts/Supplemental/Arial Unicode.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']
font_path=next((p for p in font_paths if p and Path(p).exists()),None)
if not font_path:raise SystemExit('Set CVS_PDF_FONT to a Unicode TrueType font.')
pdfmetrics.registerFont(TTFont('Study',font_path))
FONT='Study'; BLUE=colors.HexColor('#1478ed'); INK=colors.HexColor('#182b49'); MUTED=colors.HexColor('#52647a')
W,H=A4; M=44; WIDTH=W-2*M
styles={
 'title':ParagraphStyle('title',fontName=FONT,fontSize=14,leading=19,textColor=INK,spaceAfter=13,keepWithNext=True),
 'body':ParagraphStyle('body',fontName=FONT,fontSize=10.5,leading=15,textColor=INK,spaceAfter=7),
 'option':ParagraphStyle('option',fontName=FONT,fontSize=10.5,leading=15,leftIndent=12,firstLineIndent=-12,spaceAfter=5),
 'label':ParagraphStyle('label',fontName=FONT,fontSize=10,leading=14,textColor=BLUE,spaceBefore=10,spaceAfter=5,keepWithNext=True),
 'meta':ParagraphStyle('meta',fontName=FONT,fontSize=8.5,leading=12,textColor=MUTED,spaceAfter=6),
 'review':ParagraphStyle('review',fontName=FONT,fontSize=9.5,leading=14,textColor=colors.HexColor('#825408'),backColor=colors.HexColor('#fff3d4'),borderPadding=8,spaceAfter=13),
 'node':ParagraphStyle('node',fontName=FONT,fontSize=10,leading=14,textColor=INK,alignment=1),
}
DISPLAY_GLYPHS=str.maketrans({
 'ᵃ':'a','ᵉ':'e','ᵍ':'g','ᵖ':'p','ᵗ':'t','ᵘ':'u','ᵛ':'v','ᵢ':'_i','ᵣ':'_r','ᵥ':'_v','ⁱ':'i','ₐ':'_a','꜀':'_c','✅':''
})
def para(text,style='body'):
 return Paragraph(html.escape(re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]',' ',str(text or '').translate(DISPLAY_GLYPHS))).replace('\n','<br/>'),styles[style])
class MarkQuestion(Flowable):
 def __init__(self,question):super().__init__();self.question=question
 def draw(self):self.canv._doc_question=self.question
class Diagram(Flowable):
 def __init__(self,labels):
  super().__init__();self.width=WIDTH;self.boxwidth=WIDTH-48;self.nodes=[para(t,'node')for t in labels]
  self.heights=[p.wrap(self.boxwidth-22,H)[1]+18 for p in self.nodes];self.height=sum(self.heights)+12*max(0,len(labels)-1)
 def draw(self):
  c=self.canv;y=self.height;x=24
  for i,(p,h)in enumerate(zip(self.nodes,self.heights)):
   y-=h;c.setFillColor(colors.HexColor('#eff6ff'));c.setStrokeColor(colors.HexColor('#bbd6fa'));c.roundRect(x,y,self.boxwidth,h,6,fill=1,stroke=1)
   p.drawOn(c,x+11,y+9)
   if i<len(self.nodes)-1:
    c.setStrokeColor(BLUE);cx=WIDTH/2;c.line(cx,y-2,cx,y-9);c.line(cx-3,y-6,cx,y-9);c.line(cx+3,y-6,cx,y-9);y-=12

def svg_drawing(path):
 root=ET.parse(path).getroot();_,_,width,height=map(float,root.attrib['viewBox'].split());d=Drawing(width,height)
 def visit(el,inherit=None):
  attrs={**(inherit or {}),**el.attrib};tag=el.tag.rsplit('}',1)[-1]
  if tag in ['defs','title','desc','marker']:return
  fill=attrs.get('fill','#182b49');fill=None if fill=='none'else colors.toColor(fill)
  stroke=attrs.get('stroke');stroke=None if not stroke or stroke=='none'else colors.toColor(stroke)
  kw={'fillColor':fill,'strokeColor':stroke,'strokeWidth':float(attrs.get('stroke-width',1))}
  if tag=='rect':
   x,y,w,h=[float(attrs.get(a,0))for a in ['x','y','width','height']];d.add(Rect(x,height-y-h,w,h,rx=float(attrs.get('rx',0)),**kw))
  elif tag=='path':
   p=SvgPath(attrs['d'],**kw);g=Group(p);g.transform=(1,0,0,-1,0,height);d.add(g)
  elif tag=='line':
   x1,y1,x2,y2=[float(attrs[a])for a in ['x1','y1','x2','y2']];d.add(Line(x1,height-y1,x2,height-y2,strokeColor=stroke or INK,strokeWidth=kw['strokeWidth']))
  elif tag=='text':
   text=''.join(el.itertext());d.add(String(float(attrs.get('x',0)),height-float(attrs.get('y',0)),text,fontName=FONT,fontSize=float(attrs.get('font-size',16)),fillColor=fill,textAnchor=attrs.get('text-anchor','start')))
  for child in el:visit(child,attrs)
 visit(root);scale=min(WIDTH/width,205/height);d.scale(scale,scale);d.width=width*scale;d.height=height*scale;return d

fields=['id','question','options','answer','answerText','explanation','issue','reviewRequired','source','page','sourceQuestion','image','answerOrigin','explanationOrigin','references','keyReview','wordingRevision','sourceQuestionText','sourceOptions','sourceAnswer','sourceAnswerText','provenance','notesRoute','noteSection','memoryTrick']
def signature(q):return hashlib.sha256(json.dumps([q.get(k)for k in fields],ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
questions=json.loads((ROOT/'data/questions.json').read_text())
diagrams=json.loads(subprocess.check_output(['node','-e',"process.stdout.write((global.window={},require('./data/course.js'),JSON.stringify(window.CVS_QUESTION_DIAGRAMS)))"],cwd=ROOT))
svg_ids={}
# Fail on font gaps instead of silently replacing medical symbols with boxes.
all_text=' '.join(json.dumps(q,ensure_ascii=False)for q in questions)+' '+json.dumps(diagrams,ensure_ascii=False)
missing=sorted({c for c in all_text.translate(DISPLAY_GLYPHS) if ord(c)>32 and ord(c)not in pdfmetrics.getFont(FONT).face.charToGlyph})
if missing:raise SystemExit('Unicode font missing: '+repr(missing))
class Document(BaseDocTemplate):
 def __init__(self,path):
  super().__init__(str(path),pagesize=A4,leftMargin=M,rightMargin=M,topMargin=44,bottomMargin=43,pageCompression=1,title='CVS 102 question bank',author='CVS 102 Study Studio')
  self.addPageTemplates(PageTemplate(id='question',frames=[Frame(M,43,WIDTH,H-87,id='body',leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0)]));self.ranges={}
 def afterPage(self):
  q=getattr(self.canv,'_doc_question',None)
  if q:
   self.ranges.setdefault(q['id'],[]).append(self.page-1)
   self.canv.setFont(FONT,8);self.canv.setFillColor(MUTED);self.canv.drawString(M,25,'CVS 102 · '+q['id']);self.canv.drawRightString(W-M,25,'Question bank · study export')
output=ROOT/'pdf/questions.pdf';story=[]
for i,q in enumerate(questions):
 if i:story.append(PageBreak())
 story.extend([MarkQuestion(q),para('CVS 102  /  '+q['topic'].replace('_',' ')+'  /  Bank entry '+str(i+1),'meta'),para(q['question'],'title')])
 generated=q.get('provenance')=='chatgpt'
 if generated:story.append(para('ChatGPT-made · supplementary lecture practice','meta'))
 if q.get('wordingRevision'):story.append(para('Rewritten study question · original source version retained below.','meta'))
 if q.get('quizEligible') and len(q.get('answer') or [])>1:story.append(para('Choose all correct answers.','meta'))
 if q.get('reviewRequired'):story.append(para('NEEDS REVIEW · UNGRADED. The source key is uncertain or disputed; a supplied answer below is not a verified correct answer.','review'))
 if q.get('image'):
  image=Image(str(ROOT/q['image']));image._restrictSize(WIDTH,170);story.extend([image,Spacer(1,9)])
 for j,option in enumerate(q.get('options',[])):story.append(para(chr(65+j)+'. '+option,'option'))
 answers=q.get('answer')or[]
 answer=q.get('answerText')or(' / '.join(chr(65+j)+' · '+q['options'][j]for j in answers)if answers else'No reliable answer supplied')
 story.extend([para('Source / study answer (unverified)'if q.get('reviewRequired')else'Answer','label'),para(answer),para('Explanation','label'),para(q.get('explanation')or'No explanation supplied.')])
 if q.get('issue'):story.append(para('Review note: '+q['issue'],'review'))
 rows=diagrams.get(q['id'],[])
 if rows:story.append(para('Study diagram','label'))
 if q.get('memoryTrick'):story.extend([para('Memory trick','label'),para(q['memoryTrick'])])
 if q.get('notesRoute'):
  url='https://poookiemon.github.io/102/#notes/'+q['notesRoute']
  story.append(Paragraph('<a href="'+html.escape(url,quote=True)+'" color="#1478ed">Notes · '+html.escape(q['noteSection'])+'</a>',styles['meta']))
 for row in rows:story.extend([Diagram(row),Spacer(1,10)])
 story.append(para(q['source']+' · '+('page '+str(q['page'])+' · 'if q['source'].endswith('.pdf')else'')+'Q'+str(q.get('sourceQuestion','')),'meta'))
 origin='Written from the lecture notes to fill a practice gap'if generated else'Rewritten question and study key; original version retained below'if q.get('wordingRevision')else'Answer pending review'if not q.get('answerOrigin')else'Answer added as study explanation'if q['answerOrigin']=='study-answer'else'Answer from companion solutions'if q['answerOrigin']=='companion-key'else'Reviewed study answer'
 story.append(para(origin+' · '+('Explanation from source'if q.get('explanationOrigin')=='source'else'Added study explanation'),'meta'))
 if q.get('sourceAnswerText'):story.append(para('Supplied key: '+q['sourceAnswerText'],'meta'))
 if q.get('alignmentReview'):story.append(para(' '.join(q['alignmentReview']['reasons']),'meta'))
 if q.get('keyReview'):
  k=q['keyReview'];story.append(para(('Original question reviewed with 'if q.get('wordingRevision')else'Reviewed with ')+k['sourceFile']+' · page '+str(k['page'])+' · Q'+str(k['pdfQuestion']),'meta'))
 if q.get('wordingRevision'):
  original=[para('Original source version — superseded, not used for scoring','label'),para(q['sourceQuestionText'],'meta')]
  for j,option in enumerate(q['sourceOptions']):original.append(para(chr(65+j)+'. '+option,'meta'))
  sourcekey=', '.join(chr(65+j)for j in(q.get('sourceAnswer')or[]))or q.get('sourceAnswerText')or'Not supplied'
  original.append(para('Original source key (may be flawed): '+sourcekey,'meta'))
  if q.get('keyReview'):original.append(para('Supplied study key for original question: '+q['keyReview']['providedAnswer'],'meta'))
  story.append(KeepTogether(original))
 for ref in q.get('references')or[]:story.append(para(ref,'meta'))
doc=Document(output);doc.build(story)
reader=PdfReader(output)
for q in questions:
 assert doc.ranges.get(q['id']),q['id']
 extracted=' '.join(reader.pages[p].extract_text()for p in doc.ranges[q['id']]);assert q['id']in extracted
index={'version':1,'pageCount':len(reader.pages),'questionCount':len(questions),'sourceDigest':hashlib.sha256((ROOT/'data/questions.json').read_bytes()).hexdigest(),'pdfDigest':hashlib.sha256(output.read_bytes()).hexdigest(),'diagramDigest':hashlib.sha256((ROOT/'study-diagrams.js').read_bytes()).hexdigest(),'assetDigests':{p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest()for p in sorted(set(q['image']for q in questions if q['image']))},'records':{q['id']:{'pages':doc.ranges[q['id']],'signature':signature(q)}for q in questions}}
(ROOT/'pdf/questions-index.json').write_text(json.dumps(index,ensure_ascii=False,separators=(',',':'))+'\n')
print('Built',len(questions),'questions on',len(reader.pages),'pages;',round(output.stat().st_size/1024/1024,2),'MiB; all ranges verified.')
