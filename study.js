(function(root){
 'use strict';
 const KEY='cvs102-study-v1';
 function load(storage){
  try{
   const data=JSON.parse(storage.getItem(KEY));
   const masteryEntries=Object.entries(data?.mastered??{}).filter(([,id])=>typeof id==='string');
   return {
    bookmarks:Array.isArray(data?.bookmarks)?data.bookmarks.filter(id=>typeof id==='string'):[],
    attempts:Array.isArray(data?.attempts)?data.attempts.filter(a=>a&&typeof a.id==='string'&&Number.isInteger(a.total)&&a.total>0&&Array.isArray(a.outcomes)&&a.outcomes.length===a.total&&a.outcomes.every(o=>o&&typeof o.id==='string'&&typeof o.topic==='string'&&[true,false,null].includes(o.result))):[],
    mastered:Object.fromEntries(masteryEntries),
   };
  }catch{return {bookmarks:[],attempts:[],mastered:{}};}
 }
 function save(storage,data){storage.setItem(KEY,JSON.stringify(data));}
 function isComplete(quiz){return !!(quiz&&quiz.ids.length>0&&quiz.ids.every(id=>quiz.responses[id]?.submitted));}
 function makeAttempt(quiz,bank){
  if(!quiz.completed||!isComplete(quiz))return null;
  const byId=new Map(bank.map(q=>[q.id,q]));if(quiz.ids.some(id=>!byId.has(id)))return null;
  const outcomes=quiz.ids.map(id=>{const q=byId.get(id),r=quiz.responses[id];return {id,group:q.duplicateGroup,topic:q.topic,result:q.reviewRequired?null:(typeof r.result==='boolean'?r.result:null),selfAssessed:!!r.selfAssessed};});
  const graded=outcomes.filter(o=>o.result!==null).length,correct=outcomes.filter(o=>o.result===true).length;
  return {id:quiz.attemptId||quiz.startedAt,startedAt:quiz.startedAt,finishedAt:quiz.legacyHistory?null:(quiz.finishedAt||new Date().toISOString()),mode:quiz.mode||'practice',total:quiz.ids.length,graded,correct,percent:graded?100*correct/graded:null,reason:quiz.finishReason||'submitted',outcomes};
 }
 function record(data,attempt){if(!attempt)return data;const next={...data,attempts:[...data.attempts]};const i=next.attempts.findIndex(a=>a.id===attempt.id);if(i<0)next.attempts.push(attempt);else next.attempts[i]=attempt;return next;}
 function notebook(data,bank){
  const questions=new Map(bank.map(question=>[question.id,question]));
  const attemptsById=new Map(data.attempts.map((attempt,index)=>[attempt.id,index]));
  const masteryByQuestion=new Map(Object.entries(data.mastered??{}));
  const rows=new Map();

  data.attempts.forEach((attempt,index)=>{
   for(const {id,result} of attempt.outcomes){
    const question=questions.get(id);
    if(!question||typeof result!=='boolean')continue;
    const masteryIndex=attemptsById.get(masteryByQuestion.get(id))??-1;
    let row=rows.get(id);
    if(!row){
     if(result)continue;
     row={question,wrongCount:0,streak:0,mastered:masteryIndex>=0};
     rows.set(id,row);
    }
    if(!result)row.wrongCount++;
    if(index<=masteryIndex)continue;
    row.streak=result?0:row.streak+1;
    if(!result)row.mastered=false;
   }
  });

  return [...rows.values()].map(row=>({...row,needsReview:!row.mastered&&row.streak>=3}));
 }
 function setMastered(data,questionId,mastered){
  const nextMastered={...data.mastered};
  if(mastered){
   const latestAttempt=data.attempts.at(-1);
   if(!latestAttempt||nextMastered[questionId]===latestAttempt.id)return data;
   return {...data,mastered:{...nextMastered,[questionId]:latestAttempt.id}};
  }
  if(!Object.hasOwn(nextMastered,questionId))return data;
  delete nextMastered[questionId];
  return {...data,mastered:nextMastered};
 }
 function metrics(attempts,topics){
  const recent=attempts.slice(-10),byTopic=Object.fromEntries(topics.map(t=>[t,{scored:0,correct:0,accuracy:null,weak:false}])),byQuestion={};
  for(const a of recent)for(const o of a.outcomes){if(typeof o.result!=='boolean'||!byTopic[o.topic])continue;const s=byTopic[o.topic];s.scored++;s.correct+=Number(o.result);const key=o.group||o.id;const q=byQuestion[key]||(byQuestion[key]={scored:0,wrong:0,lastWrong:false});q.scored++;q.wrong+=Number(!o.result);q.lastWrong=!o.result;}
  for(const t of topics){const s=byTopic[t];s.accuracy=s.scored?s.correct/s.scored:null;s.weak=s.scored>=5&&s.accuracy<.7;}
  return {byTopic,byQuestion,recentCount:recent.length};
 }
 function prioritize(items,stats,random=Math.random){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}const weight=q=>{const s=stats.byQuestion[q.duplicateGroup]||stats.byQuestion[q.id];return s?(s.wrong/s.scored)+(s.lastWrong?1:0):0;};return a.sort((a,b)=>weight(b)-weight(a));}
 function weakMix(total,bank,topics,stats){
  const result=Object.fromEntries(topics.map(t=>[t,0])),capacity=Object.fromEntries(topics.map(t=>[t,bank.filter(q=>q.topic===t).length]));
  const weak=topics.filter(t=>stats.byTopic[t]?.weak&&capacity[t]);if(!weak.length)return null;
  for(let n=0;n<total;n++){let candidates=weak.filter(t=>result[t]<capacity[t]);if(!candidates.length)candidates=topics.filter(t=>result[t]<capacity[t]);if(!candidates.length)break;const t=candidates.reduce((best,t)=>((1-(stats.byTopic[t].accuracy??.5))/(result[t]+1))>((1-(stats.byTopic[best].accuracy??.5))/(result[best]+1))?t:best);result[t]++;}
  return result;
 }
 const api={KEY,load,save,isComplete,makeAttempt,record,notebook,setMastered,metrics,prioritize,weakMix};if(typeof module!=='undefined')module.exports=api;else root.Study=api;
})(typeof window!=='undefined'?window:globalThis);
