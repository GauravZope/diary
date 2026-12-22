export function isoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function parseDate(value) {
  const [y,m,d]=value.split('-').map(Number);
  return new Date(y,m-1,d);
}
export function firstDue(loan) {
  const start=parseDate(loan.start);
  return new Date(start.getFullYear(),start.getMonth()+1,loan.day);
}
export function loanSnapshot(loan, asOf) {
  let balance=loan.balance, disbursed=loan.disbursed, due=firstDue(loan), eventIndex=0;
  const events=[...(loan.events || [])].sort((a,b)=>a.date.localeCompare(b.date));
  const history=[...(loan.archive || [])];
  let count=0;
  while(isoDate(due)<loan.anchor) {
    due=new Date(due.getFullYear(),due.getMonth()+1,loan.day);
    if(++count>1200)return {error:'History exceeds the 1,200-month preview limit.'};
  }
  while(isoDate(due)<asOf) {
    const dueISO=isoDate(due);
    while(eventIndex<events.length && events[eventIndex].date<=dueISO) {
      const event=events[eventIndex++];
      balance+=event.amount;disbursed+=event.amount;history.push({kind:'disbursement',...event});
    }
    if(balance>0.0001) {
      const charge=balance*loan.rate/1200;
      const payment=Math.min(loan.emi,balance+charge);
      balance=Math.max(0,balance+charge-payment);
      history.push({kind:'emi',date:dueISO,amount:payment,confirmed:(loan.confirmedBefore && dueISO<loan.confirmedBefore) || (loan.confirmed || []).includes(dueISO)});
    }
    due=new Date(due.getFullYear(),due.getMonth()+1,loan.day);
    if(++count>1200)return {error:'History exceeds the 1,200-month preview limit.'};
  }
  while(eventIndex<events.length && events[eventIndex].date<=asOf) {
    const event=events[eventIndex++];
    balance+=event.amount;disbursed+=event.amount;history.push({kind:'disbursement',...event});
  }
  return {balance,disbursed,history};
}
export function estimateLoan(loan, lump = 0, extra = 0) {
  let principal = loan.balance-lump, interest = 0, months = 0;
  if (principal < -0.0001) return {error:'Extra payment cannot exceed the outstanding principal.'};
  if (principal <= 0.0001) return {months:0, interest:0};
  const monthlyRate = loan.rate / 1200, payment = loan.emi + extra;
  if (payment <= principal * monthlyRate) return {error:'Payment must be greater than monthly interest to reduce the balance.'};
  while (principal > 0.0001 && months < 1200) {
    const charge = principal*monthlyRate;
    interest += charge;
    principal = Math.max(0,principal+charge-payment);
    months++;
  }
  if (principal > 0.0001) return {error:'Estimated tenure exceeds the preview limit of 1,200 months.'};
  return {months,interest};
}

export function loanTotalsPaise(loan, asOf) {
  const state=loanSnapshot(loan, asOf);
  if(state.error || !Number.isFinite(state.balance) || state.balance<0) return {outstandingPaise:null,monthlyEmiPaise:null};
  const outstandingPaise=Math.round(state.balance*100);
  return {outstandingPaise,monthlyEmiPaise:outstandingPaise===0?0:Math.round(loan.emi*100)};
}
