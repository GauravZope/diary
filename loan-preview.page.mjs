import { estimateLoan as estimate, firstDue, loanSnapshot } from './loan-math.mjs';
const snapshot=(loan,asOf=today())=>loanSnapshot(loan,asOf);
const money = new Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',maximumFractionDigits:0});
const dateFormat = new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric'});
function isoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function today() { return isoDate(new Date()); }
function parseDate(value) {
  const [y,m,d]=value.split('-').map(Number);
  return new Date(y,m-1,d);
}
let diary=null;
if(window.parent!==window)try {
  if(window.parent.location.origin===location.origin)diary=window.parent.financialDiary||null;
} catch(error) { if(error.name!=='SecurityError')throw error; }
const loans = diary ? diary.getRecords().loans : [
  {account:'LOAN-00001234',nickname:'Home loan',type:'Home loan',branch:'Central branch',start:'2022-01-05',sanctioned:2500000,disbursed:2500000,balance:1825000,emi:24000,rate:8.5,day:5,anchor:today(),events:[],archive:[],confirmed:[]},
  {account:'LOAN-00005678',nickname:'Car loan',type:'Car loan',branch:'City branch',start:'2024-06-10',sanctioned:600000,disbursed:600000,balance:325000,emi:12500,rate:9,day:10,anchor:today(),events:[],archive:[],confirmed:[]}
];
if(!Array.isArray(loans))throw new Error('The saved loan records are invalid.');
let visible = false, mode = 'once', editingIndex = null, savingLoans = false;
if(diary){
  document.getElementById('outstanding-scope').textContent='Across your saved loans';
  document.querySelector('main > .notice').textContent='Experimental test diary. Loans are encrypted and saved to Drive; use fictional data only. Past and future EMIs use simplified assumptions and may differ from your lender’s records.';
  document.querySelector('#loan-dialog .notice').textContent='Saved to your encrypted test diary. Rates and EMIs entered now apply to future estimates, not previously calculated history.';
  document.querySelector('#disbursement-dialog .notice').textContent='Saved to your encrypted test diary. Adds to principal using simplified monthly interest; lender-specific rules are not modelled.';
  document.querySelector('#loan-form button[type=submit]').textContent='Save loan';
  document.querySelector('#disbursement-form button[type=submit]').textContent='Save disbursement';
  document.querySelector('.foot').firstChild.textContent='Experimental test diary · Estimates are not financial advice. Monthly reducing-balance approach: ';
}
async function persist(next, form, errorElement) {
  if(!diary){loans.splice(0,loans.length,...next);return true;}
  savingLoans=true;if(form)form.inert=true;document.body.setAttribute('aria-busy','true');
  try { await diary.saveLoans(next); loans.splice(0,loans.length,...next); return true; }
  catch(error) { const message=error.message||'Loans could not be saved.'; if(errorElement)errorElement.textContent=message; else { $('toast').textContent=message; } return false; }
  finally { savingLoans=false;if(form)form.inert=false;document.body.removeAttribute('aria-busy'); }
}
['loan-dialog','disbursement-dialog'].forEach(id=>document.getElementById(id).addEventListener('cancel',event=>{if(savingLoans)event.preventDefault();}));
window.addEventListener('beforeunload',event=>{if(savingLoans){event.preventDefault();event.returnValue='';}});
const $ = id => document.getElementById(id);
let toastTimer;
document.querySelectorAll('#loan-form input:not([readonly]), #disbursement-form input, #surplus').forEach(input => {
  const wrapper=document.createElement('span');wrapper.className='copy-wrap';input.before(wrapper);wrapper.append(input);
  const copy=document.createElement('button');copy.type='button';copy.className='copy';copy.textContent='⧉';
  const label=document.querySelector(`label[for="${input.id}"]`)?.textContent || 'field';
  copy.setAttribute('aria-label',`Copy ${label}`);copy.title=`Copy ${label}`;
  copy.addEventListener('click',async()=>{
    let message;
    if(!input.value)message='Nothing to copy yet';
    else try {
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(input.value);message='Copied to clipboard';
    } catch {message='Could not copy. Check clipboard permissions.';}
    const toast=input.closest('#disbursement-dialog') ? $('disbursement-toast') : input.closest('dialog') ? $('form-toast') : $('toast');
    toast.textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.textContent='';},2500);
  });
  wrapper.append(copy);
});
function nextDate(loan) {
  const now = parseDate(today());
  const next = new Date(now.getFullYear(),now.getMonth(),loan.day);
  if (next < now) next.setMonth(next.getMonth()+1);
  const first=firstDue(loan);
  if(next < first)return first;
  return next;
}
function dueDate(loan, months) {
  const next = nextDate(loan);
  return new Date(next.getFullYear(),next.getMonth()+months-1,loan.day);
}
function duration(n) {
  if (n === 0) return 'Paid off';
  const years=Math.floor(n/12), months=n%12;
  return [years ? `${years} yr${years===1?'':'s'}` : '',months ? `${months} mo` : ''].filter(Boolean).join(' ');
}
function masked(value) { return visible ? money.format(value) : '₹ ••••••'; }
function currentLoan(loan) {
  const state=snapshot(loan);
  return state.error ? {...loan,error:state.error} : {...loan,balance:state.balance,disbursed:state.disbursed};
}
function projected(loan) {
  const result = estimate(loan);
  return result.error ? (result.error.includes('1,200') ? 'Beyond preview limit' : 'Not repayable') : duration(result.months);
}
function render() {
  const selected = $('scenario-loan').value || '0';
  const states=loans.map(currentLoan), hasError=states.some(l=>l.error), progressUnavailable=states.some(l=>l.balance>l.disbursed);
  const total = states.reduce((n,l)=>n+l.balance,0), totalEmi = loans.reduce((n,l)=>n+l.emi,0), disbursed = states.reduce((n,l)=>n+l.disbursed,0), paid = disbursed-total;
  $('total-outstanding').textContent=hasError ? 'Unavailable' : masked(total);
  $('total-emi').textContent=masked(totalEmi);
  $('loan-count').textContent=loans.length;
  $('paid-bar').style.width=visible && !hasError && !progressUnavailable && paid>=0 && disbursed>0 ? `${Math.min(100,paid/disbursed*100)}%` : '0';
  $('paid-label').textContent=hasError ? 'History unavailable' : visible ? (!progressUnavailable && paid>=0 ? `Principal paid · ${money.format(paid)}` : 'Progress unavailable') : 'Principal paid · hidden';
  $('total-label').textContent=hasError ? '' : visible ? `Disbursed · ${money.format(disbursed)}` : 'Disbursed · hidden';
  const rows=$('loan-rows'); rows.replaceChildren();
  states.forEach((loan,index)=>{
    const tr=document.createElement('tr');
    const account=document.createElement('td'), strong=document.createElement('strong'), small=document.createElement('small');
    strong.textContent=`•••• ${loan.account.slice(-4)}`;small.textContent=`${loan.nickname} · ${loan.type}`;account.append(strong,small);tr.append(account);
    [loan.error ? 'Unavailable' : masked(loan.balance),masked(loan.emi),`${loan.rate}%`,loan.error ? 'Unavailable' : projected(loan)].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);});
    const action=document.createElement('td'),button=document.createElement('button');button.className='link';button.type='button';button.textContent='Edit';button.setAttribute('aria-label',`Edit ${loan.nickname}`);button.addEventListener('click',()=>openForm(index));action.append(button);tr.append(action);rows.append(tr);
  });
  const select=$('scenario-loan');select.replaceChildren();
  loans.forEach((loan,index)=>{const option=document.createElement('option');option.value=index;option.textContent=`${loan.nickname} · •••• ${loan.account.slice(-4)}`;select.append(option);});
  select.value=Number(selected)<loans.length ? selected : '0';
  const empty=loans.length===0;
  $('add-disbursement').disabled=empty;$('scenario-loan').disabled=empty;$('surplus').disabled=empty;$('surplus-slider').disabled=empty;
  if(empty){
    const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=6;cell.textContent='No loans yet. Choose “Add loan” to record one.';row.append(cell);rows.append(row);
    $('impact-error').hidden=false;$('impact-values').hidden=true;$('impact-error').textContent='Add a loan to explore prepayment.';
    $('history-list').textContent='No loans recorded.';
    return;
  }
  renderScenario();
  renderHistory();
}
function renderScenario() {
  if(!loans.length)return;
  const loan=currentLoan(loans[Number($('scenario-loan').value)]);
  const value=Number($('surplus').value);
  $('surplus-slider').max=Math.max(1,Math.ceil(loan.balance));
  const invalid = $('surplus').value.trim()==='' || !Number.isFinite(value) || value<0;
  $('surplus-slider').value=invalid ? 0 : Math.min(value,loan.balance);
  const base=estimate(loan), result=invalid ? {error:'Enter an amount of zero or more.'} : estimate(loan,mode==='once'?value:0,mode==='monthly'?value:0);
  const error=loan.error || (base.error ? `Current loan: ${base.error}` : result.error);
  $('impact-error').hidden=!error;$('impact-values').hidden=Boolean(error);$('impact-error').textContent=error || '';
  if(error)return;
  $('closing').textContent=result.months===0 ? 'Paid off now' : dateFormat.format(dueDate(loan,result.months));
  $('saved-time').textContent=`${Math.max(0,base.months-result.months)} months earlier`;
  $('interest-saved').textContent=masked(Math.max(0,base.interest-result.interest));
}
function renderHistory() {
  if(!loans.length)return;
  const loan=loans[Number($('scenario-loan').value)], state=snapshot(loan), container=$('history-list');
  container.replaceChildren();
  if(state.error) { container.textContent=state.error; return; }
  const records=state.history.slice(-8).reverse();
  if(!records.length) {
    const empty=document.createElement('p');empty.className='small-note';empty.textContent='No recorded events since this loan’s preview snapshot.';container.append(empty);return;
  }
  records.forEach(record=>{
    const row=document.createElement('div');row.className='history-row';
    const icon=document.createElement('div');icon.className='history-icon';icon.textContent=record.kind==='emi'?'✓':'↗';
    const content=document.createElement('div'), title=document.createElement('strong'), detail=document.createElement('small');
    title.textContent=record.kind==='emi'?'EMI':'Additional disbursement';
    detail.textContent=`${dateFormat.format(parseDate(record.date))} · ${masked(record.amount)}${record.kind==='emi' ? record.confirmed?' · confirmed by user':' · assumed paid' : ''}`;
    content.append(title,detail);row.append(icon,content);
    if(record.kind==='emi' && !record.confirmed) {
      const confirm=document.createElement('button');confirm.type='button';confirm.className='link';confirm.textContent='Confirm';
      confirm.setAttribute('aria-label',`Confirm EMI for ${dateFormat.format(parseDate(record.date))}`);
      confirm.addEventListener('click',async()=>{
        if(savingLoans)return;
        const next=structuredClone(loans), index=Number($('scenario-loan').value), target=next[index];
        const archived=target.archive.find(item=>item.kind==='emi' && item.date===record.date);
        if(archived) archived.confirmed=true;
        else if(!target.confirmed.includes(record.date))target.confirmed.push(record.date);
        confirm.disabled=true;
        if(await persist(next,null,null))renderHistory();else confirm.disabled=false;
      });
      row.append(confirm);
    }
    container.append(row);
  });
}
$('privacy').addEventListener('click',()=>{visible=!visible;$('privacy').setAttribute('aria-pressed',String(visible));$('privacy').textContent=visible?'◉  Hide amounts':'◉  Show amounts';render();});
$('scenario-loan').addEventListener('change',()=>{$('surplus').value=0;renderScenario();renderHistory();});
$('surplus').addEventListener('input',renderScenario);
$('surplus-slider').addEventListener('input',()=>{$('surplus').value=$('surplus-slider').value;renderScenario();});
['once','monthly'].forEach(type=>$(`mode-${type}`).addEventListener('click',()=>{mode=type;$('mode-once').setAttribute('aria-pressed',String(mode==='once'));$('mode-monthly').setAttribute('aria-pressed',String(mode==='monthly'));$('surplus').value=0;renderScenario();}));
function formLoan() {return {account:$('account').value.trim(),nickname:$('nickname').value.trim(),type:$('type').value,branch:$('branch').value.trim(),start:$('start').value,sanctioned:Number($('sanctioned').value),disbursed:Number($('disbursed').value),balance:Number($('balance').value),emi:Number($('emi').value),rate:Number($('rate').value),day:Number($('day').value)};}
function updateFormProjection() {
  const past=editingIndex===null && $('start').value && $('start').value<today();
  $('past-paid-field').hidden=!past;
  $('past-paid').required=Boolean(past);
  const fromHistory=Boolean(past && $('past-paid').value==='yes');
  $('balance').readOnly=fromHistory;
  const balanceCopy=$('balance').closest('.copy-wrap')?.querySelector('.copy');
  if(balanceCopy)balanceCopy.hidden=fromHistory;
  $('balance-help').textContent=fromHistory ? 'Estimated from the disbursed amount, using the current rate and EMI for all previous payments.' : 'Enter a starting snapshot; edits do not change past history.';
  if(fromHistory) {
    const startLoan=formLoan();
    if(startLoan.start && $('disbursed').value && $('emi').value && $('rate').value && $('day').value && startLoan.disbursed>0 && startLoan.emi>0 && startLoan.rate>=0 && startLoan.rate<=100 && Number.isInteger(startLoan.day) && startLoan.day>=1 && startLoan.day<=27) {
      const history=snapshot({...startLoan,balance:startLoan.disbursed,anchor:startLoan.start,events:[],archive:[],confirmed:[],confirmedBefore:today()});
      $('balance').value=history.error ? '' : history.balance.toFixed(2);
    } else $('balance').value='';
  }
  const loan=formLoan();
  if (!loan.start || !$('balance').value || !$('emi').value || !$('rate').value || !$('day').value || loan.balance<0 || loan.emi<=0 || loan.rate<0 || loan.rate>100 || !Number.isInteger(loan.day) || loan.day<1 || loan.day>27) { $('tenure').value='';$('end').value='';$('projection-warning').textContent='';return; }
  const result=estimate(loan);
  $('tenure').value=result.error ? 'Projection unavailable' : duration(result.months);
  $('end').value=result.error ? '—' : result.months===0 ? 'Paid off' : dateFormat.format(dueDate(loan,result.months));
  $('projection-warning').textContent=result.error ? `${result.error} You can still keep these preview values.` : '';
}
function openForm(index) {
  editingIndex=index;$('loan-form').reset();$('form-error').textContent='';
  $('form-title').textContent=index===null?'Add loan':'Edit loan';
  $('start').max=today();$('start').readOnly=index!==null;
  if(index!==null) Object.entries(currentLoan(loans[index])).forEach(([key,value])=>{if($(key))$(key).value=value;});
  updateFormProjection();$('loan-dialog').showModal();
}
$('add-loan').addEventListener('click',()=>openForm(null));
$('close-dialog').addEventListener('click',()=>$('loan-dialog').close());
$('cancel').addEventListener('click',()=>$('loan-dialog').close());
$('loan-form').addEventListener('input',updateFormProjection);
$('loan-form').addEventListener('submit',async event=>{
  event.preventDefault();if(savingLoans)return;const loan=formLoan();
  if (!loan.account || !loan.nickname) {$('form-error').textContent='Enter an account number and nickname.';return;}
  if (loan.start>today()) {$('form-error').textContent='The preview supports loans starting today or earlier.';return;}
  if(editingIndex===null && loan.start<today() && !$('past-paid').value) {$('form-error').textContent='Please indicate whether previous EMIs were paid.';return;}
  let next;
  if(editingIndex===null) {
    const fromHistory=loan.start<today() && $('past-paid').value==='yes';
    const newLoan={...loan,anchor:fromHistory?loan.start:today(),balance:fromHistory?loan.disbursed:loan.balance,events:[],archive:[],confirmed:[],confirmedBefore:fromHistory?today():null};
    const history=snapshot(newLoan);
    if(history.error){$('form-error').textContent=history.error;return;}
    next=[...structuredClone(loans),newLoan];
  } else {
    const state=snapshot(loans[editingIndex]);
    if(state.error){$('form-error').textContent=state.error;return;}
    next=structuredClone(loans);
    next[editingIndex]={...loan,anchor:today(),events:[],archive:state.history,confirmed:[],confirmedBefore:null};
  }
  if(!(await persist(next,$('loan-form'),$('form-error'))))return;
  $('loan-dialog').close();render();
});
$('add-disbursement').addEventListener('click',()=>{
  if(!loans.length)return;
  const loan=loans[Number($('scenario-loan').value)];
  $('disbursement-form').reset();$('disbursement-error').textContent='';
  $('disbursement-date').min=loan.anchor;$('disbursement-date').max=today();$('disbursement-date').value=today();
  $('disbursement-dialog').showModal();
});
$('close-disbursement').addEventListener('click',()=>$('disbursement-dialog').close());
$('cancel-disbursement').addEventListener('click',()=>$('disbursement-dialog').close());
$('disbursement-form').addEventListener('submit',async event=>{
  event.preventDefault();if(savingLoans)return;
  const loan=loans[Number($('scenario-loan').value)], date=$('disbursement-date').value, amount=Number($('disbursement-amount').value);
  if(date<loan.anchor || date>today() || !Number.isFinite(amount) || amount<=0) {
    $('disbursement-error').textContent='Enter a positive amount and a date from the current snapshot through today.';return;
  }
  const next=structuredClone(loans);next[Number($('scenario-loan').value)].events.push({date,amount});
  if(!(await persist(next,$('disbursement-form'),$('disbursement-error'))))return;
  $('disbursement-dialog').close();render();
});
let displayedDay=today();
function refreshDate() {
  if(today()!==displayedDay) {displayedDay=today();render();}
}
setInterval(refreshDate,60000);
document.addEventListener('visibilitychange',refreshDate);
render();

