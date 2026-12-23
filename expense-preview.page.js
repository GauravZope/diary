const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2});
const dateFormat = new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'});
const monthFormat = new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric'});
const now = new Date();
const monthValue = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
const sampleDate = daysAgo => `${monthValue}-${String(Math.max(1,now.getDate()-daysAgo)).padStart(2,'0')}`;
let diary = null;
if(window.parent !== window)try {
  if(window.parent.location.origin === location.origin)diary=window.parent.financialDiary || null;
} catch(error) { if(error.name!=='SecurityError')throw error; }
const expenses = diary ? diary.getRecords().expenses : [
  {date:sampleDate(1),name:'Groceries',paise:245075},
  {date:sampleDate(3),name:'Electricity bill',paise:183000},
  {date:sampleDate(6),name:'Transport',paise:65000},
  {date:sampleDate(10),name:'Dining out',paise:120000}
];
if (!Array.isArray(expenses)) throw new Error('The saved expense records are invalid.');
if (diary) {
  document.querySelector('main > .notice').textContent='Expenses are encrypted and saved to your Drive.';
  document.querySelector('#expense-form > .notice').textContent='Changes are saved to your encrypted diary when you choose Save.';
  document.querySelector('#expense-form button[type=submit]').textContent='Save expense';
  document.querySelector('.foot').textContent='My Financial Diary · Saved entries are encrypted in your Drive.';
}
let visible=false, editingIndex=null, toastTimer, savingExpense=false;
window.addEventListener('beforeunload',event=>{if(savingExpense){event.preventDefault();event.returnValue='';}});
$('expense-dialog').addEventListener('cancel',event=>{if(savingExpense)event.preventDefault();});
$('month').value=monthValue;
function parseDate(value){const [year,month,day]=value.split('-').map(Number);return new Date(year,month-1,day);}
function announce(message, inDialog=false){const toast=$(inDialog?'form-toast':'toast');toast.textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.textContent='';},2500);}
async function copyValue(value,inDialog=false){
  if(!value){announce('Nothing to copy yet',inDialog);return;}
  try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(value);announce('Copied to clipboard',inDialog);}
  catch{announce('Could not copy. Check clipboard permissions.',inDialog);}
}
function copyButton(label,value,inDialog=false){const button=document.createElement('button');button.type='button';button.className='copy';button.textContent='⧉';button.title=`Copy ${label}`;button.setAttribute('aria-label',`Copy ${label}`);button.addEventListener('click',()=>copyValue(typeof value==='function'?value():value,inDialog));return button;}
document.querySelectorAll('#expense-form input').forEach(input=>{const wrapper=document.createElement('span');wrapper.className='copy-wrap';input.before(wrapper);wrapper.append(input,copyButton(document.querySelector(`label[for="${input.id}"]`).textContent,()=>input.type==='date'?window.dateField.toDmy(input.value):input.value,true));});
function render(){
  const month=$('month').value;
  const monthEntries=expenses.map((expense,index)=>({...expense,index})).filter(expense=>expense.date.startsWith(`${month}-`)).sort((a,b)=>b.date.localeCompare(a.date)||b.index-a.index);
  const query=$('expense-search').value.trim().toLocaleLowerCase();
  const entries=query ? monthEntries.filter(entry=>entry.name.toLocaleLowerCase().includes(query)) : monthEntries;
  const total=monthEntries.reduce((sum,entry)=>sum+entry.paise,0);
  const [year,number]=month.split('-').map(Number);
  const period=monthFormat.format(new Date(year,number-1,1));
  $('banner-label').textContent=month===monthValue?'Expenses this month':'Expenses for selected month';
  $('banner-period').textContent=diary?`${period} · saved entries`:`${period} · sample data`;
  $('total').textContent=visible?money.format(total/100):'₹ ••••••';
  $('entry-count').textContent=monthEntries.length;
  $('search-status').hidden=!query;
  $('search-status').textContent=query?`${entries.length} matching ${entries.length===1?'expense':'expenses'} in the selected month`:'';
  $('empty').hidden=entries.length!==0;
  $('empty-title').textContent=query?'No matching expenses':'Nothing here yet';
  $('empty-message').textContent=query?'Try a different search or choose another month.':'Add an expense or choose another month.';
  const rows=$('expense-rows');rows.replaceChildren();
  entries.forEach((entry,index)=>{
    const row=document.createElement('tr');
    const serial=document.createElement('td');serial.className='serial';serial.textContent=index+1;row.append(serial);
    const date=document.createElement('td');date.append(document.createTextNode(dateFormat.format(parseDate(entry.date))+' '),copyButton('expense date',dateFormat.format(parseDate(entry.date))));row.append(date);
    const name=document.createElement('td');name.className='expense-name';name.append(document.createTextNode(entry.name+' '),copyButton('expense name',entry.name));row.append(name);
    const amount=document.createElement('td');amount.textContent=visible?money.format(entry.paise/100):'₹ ••••••';if(visible)amount.append(' ',copyButton('expense amount',String(entry.paise/100)));row.append(amount);
    const action=document.createElement('td'), edit=document.createElement('button');edit.type='button';edit.className='link';edit.textContent='Edit';edit.setAttribute('aria-label',`Edit ${entry.name}`);edit.addEventListener('click',()=>openForm(entry.index));action.append(edit);row.append(action);rows.append(row);
  });
}
function openForm(index){
  editingIndex=index;$('expense-form').reset();$('form-error').textContent='';$('form-title').textContent=index===null?'New expense':'Edit expense';
  if(index===null){$('expense-date').value=$('month').value===monthValue?sampleDate(0):`${$('month').value}-01`;}
  else {const entry=expenses[index];$('expense-date').value=entry.date;$('expense-name').value=entry.name;$('expense-amount').value=(entry.paise/100).toFixed(2);}
  $('expense-dialog').showModal();
}
$('privacy').addEventListener('click',()=>{visible=!visible;$('privacy').setAttribute('aria-pressed',String(visible));$('privacy').textContent=visible?'◉  Hide amounts':'◉  Show amounts';render();});
$('month').addEventListener('change',()=>{if(!$('month').value)$('month').value=monthValue;render();});
$('expense-search').addEventListener('input',render);
$('add-expense').addEventListener('click',()=>openForm(null));
$('close-dialog').addEventListener('click',()=>$('expense-dialog').close());
$('cancel').addEventListener('click',()=>$('expense-dialog').close());
$('expense-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const name=$('expense-name').value.trim(), amount=Number($('expense-amount').value), paise=Math.round(amount*100);
  if(!name||!Number.isSafeInteger(paise)||paise<=0){$('form-error').textContent='Enter an expense name and a valid positive amount.';return;}
  const entry={date:$('expense-date').value,name,paise};
  const next=expenses.slice();
  if(editingIndex===null)next.push(entry);else next[editingIndex]=entry;
  if(diary){
    const form=$('expense-form'), close=$('close-dialog');savingExpense=true;form.inert=true;close.disabled=true;
    try { await diary.saveExpenses(next); }
    catch(error) { $('form-error').textContent=error.message||'Expense could not be saved.';return; }
    finally { savingExpense=false;form.inert=false;close.disabled=false; }
  }
  expenses.splice(0,expenses.length,...next);
  $('month').value=entry.date.slice(0,7);$('expense-search').value='';$('expense-dialog').close();render();
});
render();

