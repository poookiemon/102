(function(root){
 'use strict';
 const PREFIX='cvs102-topic-v1:';
 const lectureUnit=lesson=>Boolean(lesson?.imported &&
  ['Lecture / reading','Lecture notes','Lecture transcript'].includes(lesson.kind) &&
  !/^(?:Research paper|Methods paper|Seminar paper|Retracted paper)/i.test(lesson.title));
 function load(storage,scope,key,questions){
  let saved;
  try{saved=JSON.parse(storage.getItem(PREFIX+scope+':'+key));}catch{}
  const responses={};
  for(const q of questions){
   const answer=saved?.responses?.[q.id];
   if(Array.isArray(answer?.selected)&&answer.version===(q.wordingRevision?.version??null)){
    responses[q.id]=answer;
   }
  }
  return {read:saved?.read===true, current:saved?.current??null, responses, finishedAt:saved?.finishedAt??null,
   startedAt:saved?.startedAt??null, passComplete:saved?.passComplete===true};
 }
 function save(storage,scope,key,state){
  try{storage.setItem(PREFIX+scope+':'+key,JSON.stringify(state));}catch{}
 }
 function status(state,questions){
  const answered=questions.filter(q=>state.responses[q.id]?.submitted);
  const missed=answered.filter(q=>state.responses[q.id].result===false);
  const pendingReview=missed.filter(q=>!state.responses[q.id].reviewed);
  return {answered, missed, pendingReview,
   done:state.read&&(!questions.length||state.passComplete)&&answered.length===questions.length&&pendingReview.length===0};
 }
 const api={lectureUnit,load,save,status};
 if(typeof module!=='undefined')module.exports=api;
 else root.TopicStudy=api;
})(typeof window!=='undefined'?window:globalThis);
