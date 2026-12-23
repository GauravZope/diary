const $=id=>document.getElementById(id);
const formatter=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
const fields=['current-age','retirement-age','life-age','expense','savings','inflation','pre-return','post-return'];
const moneyInputs=['expense','savings'];
const moneyResults=['corpus','sip','future-expense','future-savings'];
let visible=false, toastTimer;
function moneyValue(id){return Number($(id).value.replace(/,/g,''));}
function validMoney(id){
  const value=$(id).value;
  if(value==='')return id==='savings';
  return /^[\d,]+$/.test(value) && /\d/.test(value) && moneyValue(id)<=1000000000;
}
function formatMoney(input){
  if(!/^[\d,]*$/.test(input.value))return;
  const caret=input.selectionStart, digitsBefore=input.value.slice(0,caret).replace(/,/g,'').length;
  const digits=input.value.replace(/,/g,''), head=digits.slice(0,-3), tail=digits.slice(-3);
  input.value=head?`${head.replace(/\B(?=(\d{2})+(?!\d))/g,',')},${tail}`:tail;
  let position=0, seen=0;
  while(position<input.value.length && seen<digitsBefore){if(input.value[position]!==',')seen++;position++;}
  input.setSelectionRange(position,position);
}
function update(){
  moneyInputs.forEach(id=>$(id).setAttribute('aria-invalid',String(!validMoney(id))));
  const invalid=fields.find(id=>moneyInputs.includes(id)?!validMoney(id):$(id).value.trim()==='' || !$(id).validity.valid || !Number.isFinite(Number($(id).value)));
  const current=Number($('current-age').value), retirement=Number($('retirement-age').value), life=Number($('life-age').value);
  let error=invalid?(moneyInputs.includes(invalid)?'Enter whole rupee amounts from ₹0 to ₹1,00,00,00,000.':'Enter valid values within the displayed ranges.'):current>=retirement?'Retirement age must be greater than current age.':retirement>=life?'Life expectancy must be greater than retirement age.':'';
  window.retirementPlan=null;
  if(error){$('error').hidden=false;$('error').textContent=error;moneyResults.forEach(id=>$(id).textContent='—');['years-pre','years-post','timeline-current','timeline-retirement','timeline-life'].forEach(id=>$(id).textContent='—');return;}
  const pre=retirement-current, post=life-retirement, monthsPre=pre*12, monthsPost=post*12;
  const inflation=Number($('inflation').value)/100, preRate=Number($('pre-return').value)/1200, postReturn=Number($('post-return').value)/100;
  const realMonthly=((1+postReturn)/(1+inflation)-1)/12;
  const futureExpense=moneyValue('expense')*Math.pow(1+inflation,pre);
  const annuity=realMonthly===0?monthsPost:-Math.expm1(-monthsPost*Math.log1p(realMonthly))/realMonthly*(1+realMonthly);
  const corpus=futureExpense*annuity;
  const savingsGrowth=Math.exp(monthsPre*Math.log1p(preRate));
  const futureSavings=moneyValue('savings')*savingsGrowth;
  const sipFactor=preRate===0?monthsPre:Math.expm1(monthsPre*Math.log1p(preRate))/preRate*(1+preRate);
  const sip=Math.max(0,corpus-futureSavings)/sipFactor;
  const values={corpus,sip,'future-expense':futureExpense,'future-savings':futureSavings};
  if(Object.values(values).some(value=>!Number.isFinite(value)||!Number.isSafeInteger(Math.round(value)))){
    $('error').hidden=false;$('error').textContent='The estimated amount is too large for this preview to calculate reliably.';moneyResults.forEach(id=>$(id).textContent='—');['years-pre','years-post','timeline-current','timeline-retirement','timeline-life'].forEach(id=>$(id).textContent='—');return;
  }
  $('error').hidden=true;$('error').textContent='';
  window.retirementPlan={inputs:Object.fromEntries(fields.map(id=>[id,moneyInputs.includes(id)?String(moneyValue(id)):$(id).value])),currentAge:current,retirementAge:retirement,corpusPaise:Math.round(corpus)*100,sipPaise:Math.round(sip)*100};
  Object.entries(values).forEach(([id,value])=>$(id).textContent=visible?formatter.format(value):'₹ ••••••');
  $('years-pre').textContent=`${pre} ${pre===1?'year':'years'}`;$('years-post').textContent=`${post} ${post===1?'year':'years'}`;
  $('timeline-current').textContent=`Age ${current}`;$('timeline-retirement').textContent=`Age ${retirement}`;$('timeline-life').textContent=`Age ${life}`;
}
fields.forEach(id=>{
  $(id).addEventListener('input',()=>{if(moneyInputs.includes(id))formatMoney($(id));const slider=$(`${id}-slider`);if(slider&&$(id).validity.valid&&$(id).value!=='')slider.value=$(id).value;update();});
  const slider=$(`${id}-slider`);if(slider)slider.addEventListener('input',()=>{$(id).value=slider.value;update();});
});
moneyInputs.forEach(id=>$(id).addEventListener('beforeinput',event=>{
  const input=event.currentTarget, start=input.selectionStart, end=input.selectionEnd;
  if(start!==end)return;
  if(event.inputType==='deleteContentBackward' && start>1 && input.value[start-1]===','){
    event.preventDefault();input.setRangeText('',start-2,start,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
  }else if(event.inputType==='deleteContentForward' && input.value[start]===',' && start+1<input.value.length){
    event.preventDefault();input.setRangeText('',start,start+2,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
  }
}));
$('privacy').addEventListener('click',()=>{
  visible=!visible;$('privacy').setAttribute('aria-pressed',String(visible));$('privacy').textContent=visible?'◉  Hide amounts':'◉  Show amounts';
  ['expense','savings'].forEach(id=>{$(`${id}-field`).hidden=!visible;$(`${id}-hidden`).hidden=visible;});update();
});
document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{
  const input=$(button.dataset.copy);let message;
  if(!input.value)message='Nothing to copy yet';
  else try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(input.value);message='Copied to clipboard';}
  catch{message='Could not copy. Check clipboard permissions.';}
  $('toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').textContent='';},2500);
}));
update();

