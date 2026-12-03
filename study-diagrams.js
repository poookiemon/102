(function(root){
 const diagrams=new Map(Object.entries(root.CVS_QUESTION_DIAGRAMS||{}));
 if(typeof module!=='undefined')module.exports=diagrams;
 else root.STUDY_DIAGRAMS=diagrams;
})(typeof window==='undefined'?globalThis:window);
