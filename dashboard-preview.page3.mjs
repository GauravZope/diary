import { summarizeDashboard } from './dashboard-summary.mjs';
import { currentInvestmentPaise } from './investment-math.mjs';
import { isoDate, loanTotalsPaise } from './loan-math.mjs';
import { netWorthPoint, upsertHistory } from './networth-history.mjs';
let diary=null;
if(window.parent!==window)try {
  if(window.parent.location.origin===location.origin)diary=window.parent.financialDiary || null;
} catch(error) { if(error.name!=='SecurityError')throw error; }
if(diary){
  const notice=document.querySelector('.demo'),cards=[...document.querySelectorAll('.overview > .card')];
  const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const shown=()=>document.getElementById('toggle').getAttribute('aria-pressed')==='true';
  const setAmount=(element,paise)=>{
    element.dataset.value=paise===null?'—':money.format(paise/100);
    element.dataset.hidden=paise===null?'—':'₹ ••••••';
    element.textContent=shown()?element.dataset.value:element.dataset.hidden;
  };
  const colours=['#26765c','#9cca84','#dbecb0','#5d9c7c','#c6deb0','#edf3ea'];
  const drawDonut=(card,parts,emptyText)=>{
    const total=parts.reduce((sum,part)=>sum+part.paise,0);
    const body=card.querySelector('.chart-body');
    if(!total){body.replaceChildren(Object.assign(document.createElement('p'),{className:'chart-sub',textContent:emptyText}));return;}
    let at=0;
    const stops=parts.map((part,index)=>{const from=at;at+=part.paise/total*100;return `${colours[index%colours.length]} ${from}% ${index===parts.length-1?100:at}%`;});
    card.querySelector('.donut').style.background=`conic-gradient(${stops.join(',')})`;
    card.querySelector('.donut').setAttribute('role','img');
    card.querySelector('.donut').setAttribute('aria-label',parts.map(part=>`${part.label} ${Math.round(part.paise/total*100)}%`).join(', '));
    card.querySelector('.legend').replaceChildren(...parts.map((part,index)=>{
      const item=document.createElement('span'),dot=document.createElement('i');
      dot.className='dot';dot.style.background=colours[index%colours.length];
      item.append(dot,`${part.label} · ${Math.round(part.paise/total*100)}%`);
      return item;
    }));
  };
  const topParts=(map,limit)=>{
    const sorted=[...map].map(([label,paise])=>({label,paise})).filter(part=>part.paise>0).sort((a,b)=>b.paise-a.paise);
    if(sorted.length<=limit)return sorted;
    return [...sorted.slice(0,limit-1),{label:'Other',paise:sorted.slice(limit-1).reduce((sum,part)=>sum+part.paise,0)}];
  };
  notice.textContent='Experimental test diary · Totals are estimates calculated from your saved entries. Use fictional data only.';
  document.querySelector('.foot').textContent='Experimental test diary · Estimates only, not financial advice.';
  document.querySelectorAll('.section-heading span')[0].textContent='From your saved entries';
  try {
    const records=diary.getRecords(),now=new Date();
    const month=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    const today=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())),asOf=isoDate(now);
    const investments=records.investments.map(item=>{let currentPaise=null;try{currentPaise=currentInvestmentPaise(item,today);}catch{}return {item,currentPaise};});
    const loans=records.loans.map(loan=>{try{return loanTotalsPaise(loan,asOf);}catch{return {outstandingPaise:null,monthlyEmiPaise:null};}});
    const known=list=>list.filter(entry=>entry.outstandingPaise!==null);
    const knownInvestments=investments.filter(entry=>entry.currentPaise!==null);
    const summary=summarizeDashboard({investments:knownInvestments,loans:known(loans),expenses:records.expenses},month);
    const skippedInvestments=investments.length-knownInvestments.length,skippedLoans=loans.length-known(loans).length;
    cards[0].querySelector('.card-top span').textContent='Partial net worth';
    const net=summary.partialNetWorth;
    const netAmount=cards[0].querySelector('.amount');
    netAmount.dataset.value=(net<0?'−':'')+money.format(Math.abs(net)/100);netAmount.dataset.hidden='₹ ••••••';netAmount.textContent=shown()?netAmount.dataset.value:netAmount.dataset.hidden;
    cards[0].querySelector('.hint').textContent=skippedInvestments||skippedLoans?'Excludes entries that could not be calculated, property and other assets':'Saved investments minus loans; excludes property and other assets';
    setAmount(cards[1].querySelector('.amount'),summary.investmentValue);
    cards[1].querySelector('.hint').textContent=skippedInvestments?`${knownInvestments.length} estimated · ${skippedInvestments} not calculable`:`${investments.length} investment${investments.length===1?'':'s'} · estimated today`;
    setAmount(cards[2].querySelector('.amount'),summary.monthlyExpenses);
    cards[2].querySelector('.hint').textContent='Saved expenses this month';
    setAmount(cards[3].querySelector('.amount'),summary.loanValue);
    cards[3].querySelector('.hint').textContent=skippedLoans?`${skippedLoans} loan${skippedLoans===1?'':'s'} could not be calculated`:`${loans.length} loan${loans.length===1?'':'s'} · estimated today`;
    setAmount(cards[4].querySelector('.amount'),summary.monthlyEmi);
    cards[4].querySelector('.hint').textContent='Loans with an outstanding balance';
    const plan=records.retirement;
    const retirement=cards[5].querySelector('.amount'),bottom=[...document.querySelectorAll('.bottom > .card')];
    const goalText=bottom[0].querySelector('.progress-meta strong'),goalBar=bottom[0].querySelector('.progress span');
    const setText=(element,text)=>{element.dataset.value=text;element.dataset.hidden='•••';element.textContent=shown()?text:'•••';};
    if(plan&&Number.isSafeInteger(plan.corpusPaise)&&plan.corpusPaise>0){
      const share=Math.max(0,summary.investmentValue)/plan.corpusPaise,percent=`${Math.min(999,Math.round(share*100))}%`;
      setText(retirement,percent);setText(goalText,percent);
      goalBar.style.width=`${Math.min(100,share*100)}%`;
      cards[5].querySelector('.hint').textContent=`Investments today vs. target by age ${plan.retirementAge}`;
      bottom[0].querySelector('.chart-sub').textContent=`Target ${money.format(plan.corpusPaise/100)} · saved ${plan.savedOn}. Compares today’s investments with the corpus needed at retirement.`;
      bottom[0].querySelector('.chart-sub').classList.add('sensitive');
      bottom[0].querySelector('.chart-sub').dataset.value=bottom[0].querySelector('.chart-sub').textContent;
      bottom[0].querySelector('.chart-sub').dataset.hidden='Saved retirement target · show amounts to see it';
      if(!shown())bottom[0].querySelector('.chart-sub').textContent=bottom[0].querySelector('.chart-sub').dataset.hidden;
    } else {
      retirement.dataset.value='—';retirement.dataset.hidden='—';retirement.textContent='—';
      retirement.classList.remove('sensitive');
      cards[5].querySelector('.hint').innerHTML='Save a plan in the <b>Retirement corpus</b> planner';
      goalText.dataset.value='—';goalText.dataset.hidden='—';goalText.textContent='—';goalBar.style.width='0';
      bottom[0].querySelector('.chart-sub').textContent='No saved plan yet. Open Retirement corpus and choose “Save plan to diary”.';
    }
    const allocation=new Map();
    knownInvestments.forEach(entry=>allocation.set(entry.item.type,(allocation.get(entry.item.type)||0)+entry.currentPaise));
    const charts=[...document.querySelectorAll('.charts > .card')];
    charts[0].querySelector('.chart-sub').textContent='Estimated current value by type';
    drawDonut(charts[0],topParts(allocation,6),'Add investments to see your allocation.');
    const spending=new Map();
    records.expenses.filter(entry=>entry.date.startsWith(`${month}-`)).forEach(entry=>{const key=entry.name.trim().slice(0,24)||'Unnamed';spending.set(key,(spending.get(key)||0)+entry.paise);});
    charts[1].querySelector('.chart-sub').textContent='This month, by expense name';
    drawDonut(charts[1],topParts(spending,4),'No expenses saved for this month.');
    const history=upsertHistory(records.history,netWorthPoint(records,now)).slice(-12);
    const trend=charts[2],svg=trend.querySelector('svg'),months=trend.querySelector('.months');
    trend.querySelector('.chart-sub').textContent='Partial net worth, one point per month you save';
    if(history.length<2){
      svg.hidden=true;
      months.replaceChildren(Object.assign(document.createElement('span'),{textContent:'History builds as you save entries in different months.'}));
    } else {
      const values=history.map(point=>point.netWorthPaise),low=Math.min(0,...values),high=Math.max(...values),span=high-low||1;
      const xy=history.map((point,index)=>[index/(history.length-1)*300,15+(1-(point.netWorthPaise-low)/span)*115]);
      const line=xy.map(([x,y],index)=>`${index?'L':'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
      const paths=svg.querySelectorAll('path');
      paths[1].setAttribute('d',`${line} L300 145 L0 145Z`);paths[2].setAttribute('d',line);
      const label=history.map(point=>`${point.month} ${(point.netWorthPaise<0?'−':'')+money.format(Math.abs(point.netWorthPaise)/100)}`).join(', ');
      svg.setAttribute('aria-label',shown()?`Partial net worth: ${label}`:'Partial net worth trend; show amounts for values');
      svg.dataset.label=label;
      document.getElementById('toggle').addEventListener('click',()=>svg.setAttribute('aria-label',shown()?`Partial net worth: ${label}`:'Partial net worth trend; show amounts for values'));
      const names=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
      const picks=history.length<=6?history:[0,1,2,3,4,5].map(i=>history[Math.round(i*(history.length-1)/5)]);
      months.replaceChildren(...picks.map(point=>Object.assign(document.createElement('span'),{textContent:names[Number(point.month.slice(5))-1]+(point.month.slice(5)==='01'?` ${point.month.slice(2,4)}`:'')})));
    }
    const rows=bottom[1].querySelectorAll('.row strong');
    setAmount(rows[0],summary.monthlyEmi);setAmount(rows[1],summary.monthlyExpenses);
  } catch(error) {
    document.querySelectorAll('.sensitive').forEach(element=>{element.dataset.value='—';element.dataset.hidden='—';element.textContent='—';});
    document.querySelectorAll('.section-heading,.charts,.bottom').forEach(element=>element.hidden=true);
    notice.textContent=`Could not calculate the dashboard: ${error.message}`;
  }
  document.documentElement.classList.remove('diary-pending');
}

