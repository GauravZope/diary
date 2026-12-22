(() => {
  const $=id=>document.getElementById(id);
  const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const decimal=new Intl.NumberFormat('en-IN',{maximumFractionDigits:0});
  const dayMs=86400000;
  function currentDay(){const now=new Date();return new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));}
  let today=currentDay();
  const iso=date=>date.toISOString().slice(0,10);
  const parse=value=>new Date(`${value}T00:00:00Z`);
  const dateLabel=value=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(parse(value));
  const escapeText=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const monetary=['balance','accrued','deposited','contribution'];
  const typeRates={Savings:4,FD:7,RD:7,PF:8.25,PPF:7.1,NPS:10,SIP:12};
  const ppfLimit=150000;
  let visible=false,editing=null,selected=0,toastTimer;
  function addYears(date,years){
    const target=new Date(Date.UTC(date.getUTCFullYear()+years,date.getUTCMonth(),1));
    target.setUTCDate(Math.min(date.getUTCDate(),new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate()));
    return target;
  }
  function ppfMaturity(start,extension){
    const date=parse(start),endYear=date.getUTCFullYear()+(date.getUTCMonth()>=3?1:0);
    return iso(new Date(Date.UTC(endYear+15+(extension?5:0),2,31)));
  }
  const snapshot=iso(today);
  const examples=[
    {type:'FD',nickname:'Future plans FD',start:iso(addYears(today,-2)),asof:snapshot,balance:300000,accrued:0,deposited:0,active:false,contribution:0,frequency:'monthly',stop:'',step:0,maturity:iso(addYears(today,3)),age:30,exitAge:60,rate:7,compounding:3,annuity:40,annuityRate:6,extension:false},
    {type:'SIP',nickname:'Long-term goals',start:iso(addYears(today,-3)),asof:snapshot,balance:250000,accrued:0,deposited:0,active:true,contribution:5000,frequency:'monthly',stop:'',step:5,maturity:iso(addYears(today,10)),age:30,exitAge:60,rate:10,compounding:3,annuity:40,annuityRate:6,extension:false}
  ].map(item=>({...item,updated:snapshot}));
  function formatInput(input){
    if(!/^[\d,]*$/.test(input.value))return;
    const before=input.value.slice(0,input.selectionStart).replace(/,/g,'').length,digits=input.value.replace(/,/g,''),head=digits.slice(0,-3);
    input.value=head?`${head.replace(/\B(?=(\d{2})+(?!\d))/g,',')},${digits.slice(-3)}`:digits;
    let position=0,count=0;while(position<input.value.length&&count<before){if(input.value[position]!==',')count++;position++;}
    input.setSelectionRange(position,position);
  }
  function amount(id){return Number($(id).value.replace(/,/g,''));}
  function validAmount(id){
    const value=$(id).value;
    return /^[\d,]+$/.test(value)&&/\d/.test(value)&&Number.isSafeInteger(amount(id))&&amount(id)<=1000000000;
  }
  function numberValid(id){
    const input=$(id),value=Number(input.value),minimum=Number(input.min),maximum=Number(input.max),step=Number(input.step);
    if(input.value.trim()===''||!Number.isFinite(value)||value<minimum||value>maximum)return false;
    const steps=(value-minimum)/step;
    return Math.abs(steps-Math.round(steps))<1e-7;
  }
  function readForm(){
    const type=$('type').value,asof=$('asof').value,start=$('start').value;
    if(!start||!asof)return {error:'Enter an investment start date and balance as-of date.'};
    if(start>asof||asof>iso(today))return {error:'The start date must be on or before the snapshot, and the snapshot cannot be in the future.'};
    if(!validAmount('balance'))return {error:'Enter an existing balance in whole rupees between ₹0 and ₹1,00,00,00,000.'};
    if(['PF','PPF'].includes(type)&&!validAmount('accrued'))return {error:'Enter valid uncredited interest in whole rupees.'};
    if(type==='PPF'&&!validAmount('deposited'))return {error:'Enter valid PPF deposits already made this financial year.'};
    const active=type!=='FD'&&$('continue').checked;
    if(type!=='FD'&&!validAmount('contribution'))return {error:'Enter a valid contribution in whole rupees; turn contributions on to edit it.'};
    if(type!=='FD'&&['SIP','NPS','PF','PPF'].includes(type)&&!numberValid('step'))return {error:'Enter a step-up from 0% to 100%; turn contributions on to edit it.'};
    if(!numberValid('rate'))return {error:'Enter a return from 0% to 30%.'};
    if(type==='NPS'&&(!numberValid('annuity')||!numberValid('annuity-rate')))return {error:'Enter a valid annuity allocation and assumed annuity rate.'};
    let dob;
    if(['PF','NPS'].includes(type)){
      try { dob=previewSession.parseDob(previewSession.readDob()); }
      catch { return {error:'Cannot read date of birth: browser session storage is unavailable.'}; }
      if(!dob)return {error:'Add a valid date of birth in Personal details and choose Done before projecting PF or NPS.'};
      if(!numberValid('age'))return {error:'PF and NPS projections support ages 18 to 100.'};
      if(!numberValid('exit-age')||Number($('exit-age').value)<=dob.age)return {error:'Exit age must be greater than current age.'};
    }
    const maturity=dob?iso(addYears(new Date(Date.UTC(dob.year,dob.month-1,dob.day)),Number($('exit-age').value))):$('maturity').value;
    if(!maturity||maturity<=asof)return {error:'The maturity / target date must be after the balance as-of date.'};
    if((parse(maturity)-parse(asof))/dayMs>366*60)return {error:'The preview supports projections of up to 60 years from the snapshot.'};
    const stop=type!=='FD'?$('stop').value:'';
    if(active&&stop&&stop<asof)return {error:'A stop date cannot be before the balance as-of date.'};
    return {type,nickname:$('nickname').value.trim(),start,asof,balance:amount('balance'),accrued:['PF','PPF'].includes(type)?amount('accrued'):0,deposited:type==='PPF'?amount('deposited'):0,active,contribution:type!=='FD'?amount('contribution'):0,frequency:['PF','RD'].includes(type)?'monthly':$('frequency').value,stop,step:type!=='FD'&&['SIP','NPS','PF','PPF'].includes(type)?Number($('step').value):0,maturity,age:Number($('age').value),exitAge:Number($('exit-age').value),rate:Number($('rate').value),compounding:Number($('compounding').value),annuity:Number($('annuity').value),annuityRate:Number($('annuity-rate').value),extension:$('extension').checked};
  }
  function project(item){
    const start=parse(item.asof),end=parse(item.maturity),rate=item.rate/100;
    let balance=item.balance,accrued=item.accrued,base=item.balance,baseAccrued=item.accrued;
    let contributions=0,payments=0,fyPaid=item.deposited,limitWarning=item.type==='PPF'&&fyPaid>ppfLimit;
    let ppfBase=base,ppfBalance=balance,yearInterest=0,yearContributions=0,yearOpening=balance+accrued;
    let current=item.asof>=iso(today)?balance+accrued:null;
    if(['PF','PPF'].includes(item.type)&&start.getUTCMonth()===2&&start.getUTCDate()===31){balance+=accrued;accrued=0;base+=baseAccrued;baseAccrued=0;}
    const schedule=[],snapshotMonth=`${item.asof.slice(0,7)}`;
    const effectiveDay=Math.pow(1+rate,1/365);
    for(let time=start.getTime()+dayMs;time<=end.getTime();time+=dayMs){
      const date=new Date(time),key=iso(date),year=date.getUTCFullYear(),month=date.getUTCMonth(),day=date.getUTCDate();
      const last=day===new Date(Date.UTC(year,month+1,0)).getUTCDate();
      const newMonth=day===1,afterSnapshotMonth=key.slice(0,7)!==snapshotMonth;
      if(newMonth&&month===3)fyPaid=0;
      const monthsSince=(year-start.getUTCFullYear())*12+month-start.getUTCMonth();
      const canPay=item.active&&(!item.stop||key<item.stop);
      const onSchedule=item.frequency==='monthly'||(monthsSince>0&&(monthsSince-1)%12===0);
      const payNow=canPay&&monthsSince>0&&onSchedule&&(item.type==='PF'?last:newMonth);
      const addPayment=()=>{
        const cycle=item.frequency==='monthly'?12:1;
        const payment=item.contribution*Math.pow(1+item.step/100,Math.floor(payments/cycle));
        balance+=payment;contributions+=payment;yearContributions+=payment;payments++;
        if(item.type==='PPF'){fyPaid+=payment;if(fyPaid>ppfLimit+0.001)limitWarning=true;}
      };
      if(payNow&&item.type!=='PF')addPayment();
      if(newMonth&&item.type==='PPF'){ppfBalance=balance;ppfBase=base;}
      if(['Savings','FD','RD'].includes(item.type)){
        const interest=balance*rate/365,baseInterest=base*rate/365;
        accrued+=interest;baseAccrued+=baseInterest;yearInterest+=interest;
        if(last&&(month+1)%item.compounding===0){balance+=accrued;accrued=0;base+=baseAccrued;baseAccrued=0;}
      }else if(['SIP','NPS'].includes(item.type)){
        const interest=balance*(effectiveDay-1);
        balance+=interest;base*=effectiveDay;yearInterest+=interest;
      }else if(last&&afterSnapshotMonth){
        const interest=(item.type==='PPF'?ppfBalance:balance)*rate/12;
        const baselineInterest=(item.type==='PPF'?ppfBase:base)*rate/12;
        accrued+=interest;baseAccrued+=baselineInterest;yearInterest+=interest;
      }
      if(payNow&&item.type==='PF')addPayment();
      if(last&&month===2&&['PPF','PF'].includes(item.type)){balance+=accrued;accrued=0;base+=baseAccrued;baseAccrued=0;}
      const value=balance+accrued;
      if(key===iso(today))current=value;
      if((month===11&&day===31)||time===end.getTime()){
        schedule.push({year,opening:yearOpening,contributions:yearContributions,interest:yearInterest,closing:value});
        yearOpening=value;yearContributions=0;yearInterest=0;
      }
      if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER)return {error:'The projection is too large for this preview to calculate reliably.'};
    }
    const total=balance+accrued,initial=item.balance+item.accrued;
    return {total,current,contributions,principal:initial+contributions,gain:total-initial-contributions,existingGrowth:base+baseAccrued-initial,schedule,limitWarning};
  }
  function status(item){
    if(item.maturity<=iso(today))return 'Target date reached';
    if(item.type==='FD')return 'Single deposit · compounding';
    return !item.active||(item.stop&&item.stop<=iso(today))?'Compounding only · stopped':'Active contributions';
  }
  function displayed(value){return value===null?'—':visible?money.format(value):'₹ ••••••';}
  function taxNote(type){
    if(['FD','RD','Savings'].includes(type))return 'Interest may be taxable; withholding and bank rules vary.';
    if(type==='NPS')return 'Exit and tax treatment depend on subscriber circumstances; verify current rules.';
    if(type==='SIP')return 'Tax and lock-in depend on the investment and holding period.';
    return 'Tax treatment, lock-in and eligibility depend on applicable rules.';
  }
  function breakdown(item,result,showSchedule){
    const stopped=status(item).includes('stopped'),width=result.total>0?[item.balance+item.accrued,result.contributions,Math.max(0,result.gain)].map(n=>Math.max(0,n)/result.total*100):[0,0,0];
    const nps=item.type==='NPS'?`<div class="result-row"><span>Illustrative annuity corpus</span><strong>${displayed(result.total*item.annuity/100)}</strong></div><div class="result-row"><span>Remaining non-annuity corpus</span><strong>${displayed(result.total*(1-item.annuity/100))}</strong></div><div class="result-row"><span>Illustrative monthly pension</span><strong>${displayed(result.total*item.annuity/100*item.annuityRate/1200)}</strong></div><p class="help">Allocation is user-chosen; withdrawal eligibility, tax-free amounts and applicable minimum annuity are not calculated.</p>`:'';
    let contributed=0;
    const trend=result.schedule.map(row=>{contributed+=row.contributions;return {contributed,gain:Math.max(0,row.closing-item.balance-item.accrued-contributed)};});
    const scale=Math.max(1,...trend.flatMap(point=>[point.contributed,point.gain]));
    const points=key=>trend.map((point,index)=>`${trend.length===1?150:10+index*280/(trend.length-1)},${95-point[key]/scale*85}`).join(' ');
    const chart=visible?`<div class="chart" role="img" aria-label="Estimated split of starting balance, new contributions and returns"><span class="existing" style="width:${width[0]}%"></span><span class="deposits" style="width:${width[1]}%"></span><span class="growth" style="width:${width[2]}%"></span></div><div class="legend"><span><i style="background:#246f55"></i>Existing corpus</span><span><i style="background:#85b97f"></i>Fresh deposits</span><span><i style="background:#d0e7a5"></i>Estimated returns</span></div><p class="help"><strong>Cumulative contributions and returns over time</strong></p><svg class="trend" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="Estimated cumulative contributions and returns by year"><path d="M10 95H290" stroke="#e6eeea"/><polyline points="${points('contributed')}" fill="none" stroke="#609868" stroke-width="2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/><polyline points="${points('gain')}" fill="none" stroke="#176b56" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="legend"><span><i style="background:#609868"></i>Contributions</span><span><i style="background:#176b56"></i>Returns</span></div>`:'<p class="help">Show amounts to reveal the projection charts.</p>';
    const warning=result.limitWarning?'<div class="warning">Assumed PPF deposits exceed ₹1,50,000 in a financial year. This projection does not cap or reject excess deposits; adjust the assumptions.</div>':'';
    const ageBased=['PF','NPS'].includes(item.type);
    const rows=result.schedule.map(row=>{const age=item.age+row.year-today.getUTCFullYear();const year=ageBased?`${row.year} / ${age>=0?`~${age}`:'—'}`:row.year;return `<tr><td>${year}</td><td>${displayed(row.opening)}</td><td>${displayed(row.contributions)}</td><td>${displayed(row.interest)}</td><td>${displayed(row.closing)}</td></tr>`;}).join('');
    const schedule=showSchedule?`<div class="schedule"><h3>Year-by-year estimate</h3><div class="table-wrap"><table><thead><tr><th>${ageBased?'Year / approx. age':'Year'}</th><th>Opening balance</th><th>New contributions</th><th>Interest / returns</th><th>Closing balance</th></tr></thead><tbody>${rows}</tbody></table></div><p class="schedule-note">Calendar-year rows; the first and last may be partial. Balances include estimated uncredited interest.${ageBased?' Age shown is approximate within each calendar year.':''}</p></div>`:'';
    const assumptions=`<details class="advanced sources"><summary>Calculation assumptions &amp; references</summary><p class="help">Assumes a constant entered rate, no withdrawals, fees or taxes, and scheduled contributions from the month after the snapshot. Older deposits are assumed, not verified. For Savings, FD and RD, this approximation accrues daily at annual rate / 365 and credits at the selected calendar frequency; actual bank terms may differ. SIP and NPS use an effective annual CAGR, applied daily. PPF estimates interest on the first-of-month balance through the 5th; PF uses monthly running balances and month-end contributions. Both credit interest in March. For PF / PPF, enter uncredited interest through the snapshot month; no additional interest is calculated for that month. Stop dates exclude contributions on or after the date. Annual step-ups are measured from the first assumed contribution.</p><p class="help"><a href="https://www.icicibank.com/personal-banking/deposits/fixed-deposit/fd-calculator">FD compounding reference</a> · <a href="https://www.indiapost.gov.in/documents/offerings/schemesandservices/posb/PublicProvidentFundScheme2019English.pdf">PPF scheme</a> · <a href="https://pmvbry.epfindia.gov.in/faq-epfo/">EPFO reference</a> · <a href="https://www.pfrda.org.in/en/pride-calculator">PFRDA reference</a></p></details>`;
    return `<p><span class="pill${stopped?' stopped':''}">${status(item)}</span></p><div class="stats"><div class="stat"><span>Target corpus</span><strong>${displayed(result.total)}</strong></div><div class="stat"><span>Wealth / interest gained</span><strong>${displayed(result.gain)}</strong></div><div class="stat"><span>Estimated value today</span><strong>${displayed(result.current)}</strong></div></div><div class="result-list"><div class="result-row"><span>Existing balance growth</span><strong>${displayed(result.existingGrowth)}</strong></div><div class="result-row"><span>Starting balance + assumed deposits</span><strong>${displayed(result.principal)}</strong></div><div class="result-row"><span>Assumed deposits since snapshot</span><strong>${displayed(result.contributions)}</strong></div>${nps}</div>${chart}${warning}<p><span class="pill tax">${taxNote(item.type)}</span></p><p class="help">Figures are estimates, not verified or guaranteed.</p>${schedule}${assumptions}`;
  }
  function render(){
    const results=examples.map(project),valid=results.every(r=>!r.error);
    $('investment-count').textContent=examples.length;
    $('total-current').textContent=valid&&results.every(r=>r.current!==null)?displayed(results.reduce((sum,r)=>sum+r.current,0)):'—';
    $('current-note').textContent=results.some(r=>r.current===null)?'Current total unavailable: a target date has passed.':'Across sample investments · not a verified balance';
    $('total-target').textContent=valid?displayed(results.reduce((sum,r)=>sum+r.total,0)):'—';
    $('empty').hidden=examples.length>0;
    const query=$('investment-search').value.trim().toLocaleLowerCase();
    const matches=examples.map((item,index)=>({item,index})).filter(({item})=>`${item.nickname} ${item.type}`.toLocaleLowerCase().includes(query));
    $('no-matches').hidden=examples.length===0||matches.length>0;
    $('search-status').textContent=query?`${matches.length} matching investment${matches.length===1?'':'s'}; totals include all investments.`:'';
    $('investment-rows').innerHTML=matches.map(({item,index})=>{
      const r=results[index],name=escapeText(item.nickname||`${item.type} investment`);
      return `<tr><td><strong>${name}</strong><small>${escapeText(item.type)} · ${status(item)}</small></td><td>${r.error?'—':displayed(r.current)}<small>${r.current===null?'Target passed; current balance unknown':`Snapshot: ${dateLabel(item.asof)}`}</small></td><td>${r.error?'—':displayed(r.total)}</td><td>${item.rate}% p.a.</td><td>${dateLabel(item.maturity)}</td><td><button class="link" type="button" data-view="${index}">View</button> <button class="link" type="button" data-edit="${index}">Edit</button></td></tr>`;
    }).join('');
    $('investment-rows').querySelectorAll('[data-edit]').forEach(button=>button.addEventListener('click',()=>openForm(Number(button.dataset.edit))));
    $('investment-rows').querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{selected=Number(button.dataset.view);render();$('details-section').scrollIntoView({behavior:'smooth',block:'start'});}));
    $('selected').innerHTML=examples.map((item,index)=>`<option value="${index}">${escapeText(item.nickname||`${item.type} investment`)} (${escapeText(item.type)})</option>`).join('');
    $('details-section').hidden=examples.length===0;
    if(examples.length){selected=Math.min(selected,examples.length-1);$('selected').value=String(selected);$('selected-detail').innerHTML=results[selected].error?`<p class="warning">${escapeText(results[selected].error)}</p>`:breakdown(examples[selected],results[selected],true);}
  }
  function formVisibility(){
    const type=$('type').value,recurring=type!=='FD',active=recurring&&$('continue').checked;
    const reached=active&&$('stop').value!==''&&$('stop').value<=iso(today);
    $('type-select-field').hidden=editing!==null;$('type-badge-field').hidden=editing===null;$('type-badge').textContent=type;
    $('contribution-block').hidden=!recurring;$('contribution-block').classList.toggle('dim',!active);
    $('stopped-note').hidden=active;$('scheduled-stopped-note').hidden=!reached;$('contribution-fields').hidden=!active;
    for(const id of ['contribution','contribution-slider','step'])$(id).disabled=reached;
    for(const id of ['contribution-amount-field','frequency-field','advanced'])$(id).classList.toggle('stopped-control',reached);
    $('advanced').hidden=!['SIP','NPS','PF','PPF'].includes(type);
    $('accrued-field').hidden=!['PF','PPF'].includes(type);$('deposited-field').hidden=type!=='PPF';
    $('age-field').hidden=!['PF','NPS'].includes(type);$('exit-field').hidden=!['PF','NPS'].includes(type);
    $('maturity-field').hidden=['PF','NPS'].includes(type);$('extension-field').hidden=type!=='PPF';
    $('maturity').readOnly=type==='PPF';$('maturity').parentElement.querySelector('.copy').hidden=type==='PPF';
    $('maturity-help').textContent=type==='PPF'?'Calculated from the end of the opening financial year; extensions are illustrative.':'Select the expected target or withdrawal date.';
    $('frequency').disabled=reached||['PF','RD'].includes(type);if(['PF','RD'].includes(type))$('frequency').value='monthly';
    $('frequency-help').textContent=['PF','RD'].includes(type)?'Monthly for this investment type.':'Payments start in the month after the snapshot.';
    $('contribution-help').textContent=type==='PF'?'Enter the combined amount credited to EPF, excluding EPS. First deposit is at the end of the month after the snapshot.':'First contribution is assumed on the first day of the month after the snapshot.';
    $('compounding-field').hidden=!['Savings','FD','RD'].includes(type);
    $('risk-field').hidden=!['NPS','SIP'].includes(type);$('annuity-field').hidden=type!=='NPS';$('annuity-rate-field').hidden=type!=='NPS';
    $('rate-help').textContent=type==='PF'?'8.25% is an editable illustration, not a verified current notification.':type==='PPF'?'7.1% is an editable illustration; verify the current India Post rate.':['NPS','SIP'].includes(type)?'Illustrative CAGR; returns are not guaranteed.':'Illustrative constant annual rate; confirm provider terms.';
    $('investment-dialog').classList.toggle('amounts-hidden',!visible);$('investment-dialog').classList.toggle('amounts-visible',visible);
    $('dialog-privacy').textContent=visible?'Hide amounts':'Show amounts';
  }
  function updateForm(){
    formVisibility();const item=readForm();
    const result=item.error?item:project(item);
    $('form-error').textContent=result.error||'';
    $('form-target').textContent=result.error?'—':displayed(result.total);
    $('form-date').textContent=result.error?'Enter valid assumptions to see an estimate.':`Target: ${dateLabel(item.maturity)}`;
    $('form-results').innerHTML=result.error?'<p class="help">Projection will appear when the inputs are valid.</p>':breakdown(item,result,true);
  }
  function writeMoney(id,value){$(id).value=decimal.format(value);}
  function updateAge(){
    try { const dob=previewSession.parseDob(previewSession.readDob());$('age').value=dob?dob.age:''; }
    catch { $('age').value=''; }
  }
  function openForm(index){
    editing=index;const item=index===null?{type:'Savings',nickname:'',start:iso(today),asof:iso(today),balance:0,accrued:0,deposited:0,active:true,contribution:5000,frequency:'monthly',stop:'',step:0,maturity:iso(addYears(today,5)),age:30,exitAge:60,rate:4,compounding:3,annuity:40,annuityRate:6,extension:false}:examples[index];
    $('dialog-title').textContent=index===null?'Add investment':'Edit investment';
    $('edit-pill').textContent=index===null?'':`Last updated: ${dateLabel(item.updated)} · Balance as of ${dateLabel(item.asof)}`;
    for(const id of ['type','nickname','start','asof','frequency','stop','maturity','rate','compounding','annuity'])$(id).value=item[id];
    updateAge();
    $('exit-age').value=item.exitAge;$('annuity-rate').value=item.annuityRate;$('step').value=item.step;$('continue').checked=item.active;$('extension').checked=item.extension;$('risk').value='custom';
    for(const id of monetary)writeMoney(id,item[id]);
    for(const [id,slider] of [['rate','rate-slider'],['exit-age','exit-age-slider'],['annuity','annuity-slider']])$(slider).value=$(id).value;
    $('contribution-slider').value=item.contribution;
    updateForm();$('investment-dialog').showModal();
  }
  function updatePrivacy(){
    $('privacy').setAttribute('aria-pressed',String(visible));$('privacy').textContent=visible?'◉  Hide amounts':'◉  Show amounts';
    render();if($('investment-dialog').open)updateForm();
  }
  $('privacy').addEventListener('click',()=>{visible=!visible;updatePrivacy();});
  $('dialog-privacy').addEventListener('click',()=>{visible=!visible;updatePrivacy();});
  $('add').addEventListener('click',()=>openForm(null));
  $('investment-search').addEventListener('input',render);
  $('selected').addEventListener('change',()=>{selected=Number($('selected').value);render();});
  $('close').addEventListener('click',()=>$('investment-dialog').close());
  $('cancel').addEventListener('click',()=>$('investment-dialog').close());
  $('investment-form').addEventListener('submit',event=>{
    event.preventDefault();const item=readForm();if(item.error){$('form-error').textContent=item.error;return;}
    const result=project(item);if(result.error){$('form-error').textContent=result.error;return;}
    item.updated=iso(today);
    if(editing===null){examples.push(item);selected=examples.length-1;}else{examples[editing]=item;selected=editing;}
    $('investment-dialog').close();render();
  });
  $('type').addEventListener('change',()=>{
    const type=$('type').value;$('rate').value=String(typeRates[type]);$('rate-slider').value=typeRates[type];$('risk').value='custom';$('step').value='0';$('frequency').value='monthly';$('compounding').value='3';$('extension').checked=false;
    $('maturity').value=type==='PPF'?($('start').value?ppfMaturity($('start').value,false):''):iso(addYears(today,type==='FD'||type==='RD'?5:10));updateForm();
  });
  $('start').addEventListener('input',()=>{if($('type').value==='PPF'&&$('start').value)$('maturity').value=ppfMaturity($('start').value,$('extension').checked);});
  $('extension').addEventListener('change',()=>{if($('start').value)$('maturity').value=ppfMaturity($('start').value,$('extension').checked);updateForm();});
  $('risk').addEventListener('change',()=>{if($('risk').value!=='custom'){$('rate').value=$('risk').value;$('rate-slider').value=$('rate').value;}updateForm();});
  for(const [id,slider] of [['rate','rate-slider'],['exit-age','exit-age-slider'],['annuity','annuity-slider']]){
    $(id).addEventListener('input',()=>{if($(id).value!==''&&$(id).validity.valid)$(slider).value=$(id).value;if(id==='rate')$('risk').value='custom';});
    $(slider).addEventListener('input',()=>{$(id).value=$(slider).value;if(id==='rate')$('risk').value='custom';updateForm();});
  }
  $('contribution-slider').addEventListener('input',()=>{writeMoney('contribution',Number($('contribution-slider').value));updateForm();});
  monetary.forEach(id=>{
    $(id).addEventListener('input',()=>{formatInput($(id));if(id==='contribution'&&validAmount(id))$('contribution-slider').value=amount(id);});
    $(id).addEventListener('beforeinput',event=>{
      const input=event.currentTarget,start=input.selectionStart,end=input.selectionEnd;if(start!==end)return;
      if(event.inputType==='deleteContentBackward'&&start>1&&input.value[start-1]===','){event.preventDefault();input.setRangeText('',start-2,start,'end');input.dispatchEvent(new Event('input',{bubbles:true}));}
      else if(event.inputType==='deleteContentForward'&&input.value[start]===','&&start+1<input.value.length){event.preventDefault();input.setRangeText('',start,start+2,'end');input.dispatchEvent(new Event('input',{bubbles:true}));}
    });
  });
  $('investment-form').addEventListener('input',updateForm);
  $('investment-form').addEventListener('change',updateForm);
  document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{
    const input=$(button.dataset.copy);let message;
    if(!input.value)message='Nothing to copy yet';
    else try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(input.value);message='Copied to clipboard';}
    catch{message='Could not copy. Check clipboard permissions.';}
    $('toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').textContent='';},2500);
  }));
  function refreshDate(){
    const now=currentDay();
    if(iso(now)!==iso(today)){
      today=now;
      let storageError=false;
      try {
        const dob=previewSession.parseDob(previewSession.readDob());
        if(dob)examples.filter(item=>['PF','NPS'].includes(item.type)).forEach(item=>{item.age=dob.age;});
      } catch { storageError=true; }
      render();if($('investment-dialog').open){updateAge();updateForm();}
      if(storageError)$('search-status').textContent='Cannot read date of birth: browser session storage is unavailable.';
    }
  }
  window.addEventListener('preview-dob-changed',()=>{if($('investment-dialog').open){updateAge();updateForm();}});
  setInterval(refreshDate,60000);
  document.addEventListener('visibilitychange',refreshDate);
  render();
})();
