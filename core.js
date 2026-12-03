(function (root) {
  'use strict';
  const topics = ['Cell_Biology','Biophysics','Biochemistry','Epigenetics','Signal_Transduction','Seminar'];
  const label = t => t.replaceAll('_',' ');
  const shuffle = (items, random = Math.random) => { const a = [...items]; for (let i=a.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
  function pool(bank, includeReview=false, unique=true) { const seen=new Set();return bank.filter(q=> {if (!includeReview&&!q.quizEligible)return false;if(unique&&seen.has(q.duplicateGroup))return false;seen.add(q.duplicateGroup);return true;}); }
  function validate(total,counts,bank) {
    const errors=[];if(!Number.isInteger(total)||total<1) errors.push('Choose a whole number of at least 1 question.');
    for(const t of topics){const n=counts[t];const max=bank.filter(q=>q.topic===t).length;if(!Number.isInteger(n)||n<0||n>max)errors.push(`${label(t)} must be between 0 and ${max}.`);}
    const sum=topics.reduce((s,t)=>s+counts[t],0);if(sum!==total)errors.push(`Allocate exactly ${total} questions. You have allocated ${sum}.`);
    return errors;
  }
  function distribute(total,bank) {
    const result=Object.fromEntries(topics.map(t=>[t,0]));let remaining=total;
    while(remaining>0){let allocated=false;for(const t of topics){if(remaining&&result[t]<bank.filter(q=>q.topic===t).length){result[t]++;remaining--;allocated=true;}}if(!allocated)break;}
    return result;
  }
  function build(total,counts,bank,random=Math.random) {
    const errors=validate(total,counts,bank);if(errors.length)throw Error(errors.join(' '));
    return shuffle(topics.flatMap(t=>shuffle(bank.filter(q=>q.topic===t),random).slice(0,counts[t])),random);
  }
  function grade(q,selected) {if(!q.quizEligible||!Array.isArray(q.answer))return null;return [...selected].sort().join(',')===[...q.answer].sort().join(',');}
  const api={topics,label,shuffle,pool,validate,distribute,build,grade};if(typeof module!=='undefined')module.exports=api;else root.QuizCore=api;
})(typeof window!=='undefined'?window:globalThis);
