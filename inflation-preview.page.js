const $=id=>document.getElementById(id);
const formatter=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
let visible=false, toastTimer;
function calculate(expense,rate,years){return expense*Math.pow(1+rate/100,years);}
function update(){
  const inputs=['expense','rate','years'], invalid=inputs.find(id=>$(id).value.trim()==='' || !$(id).validity.valid || !Number.isFinite(Number($(id).value)));
  const yearInput=$('years');
  const validYears=yearInput.value.trim()!=='' && yearInput.validity.valid && Number.isFinite(Number(yearInput.value));
  const years=validYears?Number(yearInput.value):null;
  const futureYear=validYears?new Date().getFullYear()+years:null;
  $('period-label').textContent=validYears?`${years} ${years===1?'year':'years'} (${futureYear})`:'Enter a valid whole number of years.';
  $('future-year').textContent=futureYear ?? '—';
  $('error').hidden=!invalid;
  $('error').textContent=invalid ? 'Enter valid values within the displayed ranges.' : '';
  if(invalid){$('future-value').textContent='—';$('current-value').textContent='—';$('additional-value').textContent='—';$('comparison').hidden=true;return;}
  const expense=Number($('expense').value), rate=Number($('rate').value), future=calculate(expense,rate,years), extra=future-expense;
  if(!Number.isFinite(future) || !Number.isSafeInteger(Math.round(future))) {
    $('error').hidden=false;$('error').textContent='The estimated amount is too large for this preview to calculate reliably.';
    $('future-value').textContent='—';$('current-value').textContent='—';$('additional-value').textContent='—';$('comparison').hidden=true;return;
  }
  $('future-value').textContent=visible?formatter.format(future):'₹ ••••••';
  $('current-value').textContent=visible?formatter.format(expense):'₹ ••••••';
  $('additional-value').textContent=visible?formatter.format(extra):'₹ ••••••';
  $('comparison').hidden=!visible;
  if(visible){$('bar-current').textContent=formatter.format(expense);$('bar-future').textContent=formatter.format(future);$('current-bar').style.width=future>0?`${expense/future*100}%`:'0%';$('future-bar').style.width=future>0?'100%':'0%';}
}
['expense','rate','years'].forEach(id=>{
  $(id).addEventListener('input',()=>{if($(id).validity.valid && $(id).value!=='')$(`${id}-slider`).value=$(id).value;update();});
  $(`${id}-slider`).addEventListener('input',()=>{$(id).value=$(`${id}-slider`).value;update();});
});
$('privacy').addEventListener('click',()=>{
  visible=!visible;$('privacy').setAttribute('aria-pressed',String(visible));$('privacy').textContent=visible?'◉  Hide amounts':'◉  Show amounts';
  $('expense-field').hidden=!visible;$('expense-controls').hidden=!visible;$('expense-hidden').hidden=visible;update();
});
document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{
  const input=$(button.dataset.copy);
  let message;
  if(!input.value)message='Nothing to copy yet';
  else try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(input.value);message='Copied to clipboard';}
  catch{message='Could not copy. Check clipboard permissions.';}
  $('toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').textContent='';},2500);
}));
update();

