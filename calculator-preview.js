(() => {
  const kind=document.body.dataset.calculator;
  const names={fd:'Fixed deposit',nps:'NPS',ppf:'PPF',sip:'SIP & lump sum',epf:'EPF'};
  if(!Object.hasOwn(names,kind))throw new Error('Unknown calculator');
  const pages=[['dashboard-preview.html','Dashboard'],['retirement-preview.html','Retirement'],['inflation-preview.html','Inflation'],['fd-preview.html','FD calculator'],['nps-preview.html','NPS calculator'],['ppf-preview.html','PPF calculator'],['sip-preview.html','SIP calculator'],['epf-preview.html','EPF calculator']];
  const nav=pages.slice(1).map(([href,label])=>`<a class="nav-item${href===`${kind}-preview.html`?' active':''}" ${href===`${kind}-preview.html`?'aria-current="page"':''} href="${href}"><span class="nav-icon">◷</span>${label}</a>`).join('');
  const description={
    fd:'Explore a reinvested fixed deposit with quarterly compounding.',
    nps:'Explore a possible retirement corpus and illustrative annuity income.',
    ppf:'Explore future contributions and financial-year interest on your PPF balance.',
    sip:'Compare monthly investing, a lump sum or a yearly step-up.',
    epf:'Explore your EPF balance using the amount actually credited each month.'
  };
  const definitions={
    balance:{label:'Current balance (₹)',value:'50000',money:true,help:'Use your balance as of today; this preview does not reconstruct past transactions.'},
    months:{label:'Projection period (months)',value:'120',min:1,max:600,step:1,help:'Projections begin next month and finish at the end of the selected future month.'},
    fdMonths:{label:'Period to maturity (months)',value:'60',min:3,max:600,step:3,help:'Whole quarters only; maturity is measured from today.'},
    rate:{label:'Assumed annual return (%)',value:'8',min:0,max:15,step:0.1,help:'A constant assumption for this illustration, not a forecast.'},
    fdRate:{label:'Annual FD interest rate (%)',value:'7',min:0,max:15,step:0.1,help:'Constant rate with interest reinvested and compounded quarterly.'},
    ppfRate:{label:'Assumed annual PPF rate (%)',value:'7.1',min:0,max:15,step:0.1,help:'Rates can change; verify the applicable rate with your provider.'},
    epfRate:{label:'Assumed annual EPF rate (%)',value:'8.25',min:0,max:15,step:0.01,help:'An illustration, not a claim about the current declared rate.'},
    inflation:{label:'Assumed annual inflation (%)',value:'6',min:0,max:15,step:0.1,help:'Used to express the future estimate in today’s purchasing power.'},
    contribution:{label:'Monthly contribution (₹)',value:'5000',money:true,help:'Future contributions start next month.'},
    epfContribution:{label:'Monthly amount credited to EPF (₹)',value:'5000',money:true,help:'Enter actual combined EPF credit, excluding any amount directed to EPS.'},
    lump:{label:'Additional lump sum today (₹)',value:'100000',money:true,help:'Added to the current balance today.'},
    stepup:{label:'Annual contribution step-up (%)',value:'10',min:0,max:100,step:0.1,help:'The monthly contribution increases after every 12 contributions.'},
    annuity:{label:'Annuity allocation (%)',value:'40',min:0,max:100,step:0.1,help:'An illustrative choice; eligibility and permitted allocations are not checked.'},
    annuityRate:{label:'Assumed annuity rate (% p.a.)',value:'6',min:0,max:15,step:0.1,help:'Used for a simple level pension estimate; provider terms may differ.'},
    accrued:{label:'Uncredited interest (₹)',value:'0',money:true,help:'Enter estimated interest through the end of this month if not already in the balance. Used at the next March credit.'},
    ppfContribution:{label:'Planned deposit (₹)',value:'5000',money:true,help:'Deposits start next month. Future deposits must stay within the annual ₹1,50,000 limit.'},
    ppfFrequency:{label:'Deposit frequency',value:'monthly',options:[['monthly','Monthly'],['annual','Every April']]},
    ppfDay:{label:'Deposit day',value:'1',options:[['1','1st'],['5','5th'],['15','15th'],['28','28th']],help:'Deposits on or before the 5th earn interest for that month.'},
    ppfDeposited:{label:'Deposited this financial year (₹)',value:'0',money:true,help:'Include all deposits already made this financial year, including this month.'}
  };
  const planFields={
    fd:['balance','fdMonths','fdRate','inflation'],
    nps:['balance','contribution','months','rate','inflation','annuity','annuityRate'],
    ppf:['balance','accrued','ppfDeposited','ppfContribution','ppfFrequency','ppfDay','months','ppfRate','inflation'],
    sip:['balance','contribution','lump','stepup','months','rate','inflation'],
    epf:['balance','accrued','epfContribution','months','epfRate','inflation']
  };
  function field(id){
    const f=definitions[id], help=f.help?`<p class="helper" id="${id}-help">${f.help}</p>`:'';
    const desc=f.help?` aria-describedby="${id}-help"`:'';
    const control=f.options
      ? `<select id="${id}"${desc}>${f.options.map(([value,label])=>`<option value="${value}"${f.value===value?' selected':''}>${label}</option>`).join('')}</select>`
      : `<input id="${id}" type="${f.money?'text':'number'}" ${f.money?'inputmode="numeric"':`min="${f.min}" max="${f.max}" step="${f.step}" inputmode="decimal"`} value="${f.value}"${desc}><button type="button" class="copy" data-copy="${id}" aria-label="Copy ${f.label}" title="Copy ${f.label}">⧉</button>`;
    return `<div class="control" id="${id}-control"><div class="control-head"><label for="${id}">${f.label}</label><div class="field" ${f.money?'data-sensitive-field hidden':''}>${control}</div></div>${f.money?'<div class="masked" data-sensitive-placeholder>₹ •••••• &nbsp; · &nbsp; Show amounts to adjust.</div>':''}${help}</div>`;
  }
  const assumptions={
    fd:'The entire balance is treated as principal valued today. Interest is reinvested quarterly at a fixed annual rate; early withdrawal, taxation and fees are excluded. Your bank may use different maturity rules.',
    nps:'Monthly contributions are made at the beginning of each future month. Returns are assumed constant, compounded monthly at the annual rate divided by 12. The illustrative level pension is the annuity allocation multiplied by the assumed annual annuity rate and divided by 12. No NPS exit eligibility, allocation limits, taxation, fees, annuity terms or guarantees are modelled. <a href="https://www.pfrda.org.in/en/pride-calculator">PFRDA reference</a>.',
    ppf:'Future contributions start next month. Interest is calculated on the monthly balance eligible through the 5th, accumulated and credited at the end of March. Enter interest accrued through this month but not yet credited. Deposits are capped at ₹1,50,000 per financial year, including deposits entered for this year. Rate changes, withdrawals, account opening/maturity rules, extensions and annual minimum deposits are not checked. This is not a passbook balance. <a href="https://www.indiapost.gov.in/documents/offerings/schemesandservices/posb/PublicProvidentFundScheme2019English.pdf">PPF scheme reference</a>.',
    sip:'Monthly contributions are made at the beginning of each future month; lump sums are invested today. Returns are assumed constant, compounded monthly at the annual rate divided by 12. A step-up changes the contribution after every 12 payments. Market returns are not guaranteed; taxes and fees are excluded.',
    epf:'Enter the actual EPF credit, excluding EPS. Future monthly credits are assumed at month-end and earn interest from the following month. Interest is accumulated on monthly running balances and added at the end of March. Enter uncredited interest through this month separately. Withdrawals, salary changes, pension eligibility, tax, contributions in the current month and rate changes are not modelled. <a href="https://pmvbry.epfindia.gov.in/faq-epfo/">EPFO reference</a>.'
  };
  const tabs=kind==='sip'?'<div class="tabs" aria-label="Investment type"><button class="tab" type="button" data-mode="monthly" aria-pressed="true">Monthly SIP</button><button class="tab" type="button" data-mode="lump" aria-pressed="false">Lump sum</button><button class="tab" type="button" data-mode="stepup" aria-pressed="false">Step-up SIP</button></div>':'';
  document.getElementById('app').innerHTML=`
    <div class="shell"><aside aria-label="Planned navigation"><div class="brand"><div class="brand-icon">✳</div><div><strong>MY FINANCIAL</strong><small>DIARY</small></div></div><div class="nav-label">YOUR SPACE</div><a class="nav-item" href="dashboard-preview.html"><span class="nav-icon">▦</span>Dashboard</a><a class="nav-item" href="personal-details-preview.html"><span class="nav-icon">◉</span>Personal details</a><a class="nav-item" href="investment-preview.html"><span class="nav-icon">◈</span>Investments</a><a class="nav-item" href="expense-preview.html"><span class="nav-icon">▤</span>Expenses</a><a class="nav-item" href="loan-preview.html"><span class="nav-icon">▱</span>Loans</a><div class="nav-label" style="margin-top:27px">CALCULATORS</div>${nav}<div class="side-note"><strong>Plan with perspective</strong><br>Explore what different assumptions could mean for your future.</div></aside>
    <main><header class="topbar"><div class="crumb">Calculators &nbsp;/&nbsp; <b>${names[kind]}</b></div><div class="avatar" aria-label="Your profile">Y</div></header>
    <div class="intro"><div><div class="eyebrow">PLAN FOR TOMORROW</div><h1>${names[kind]} calculator</h1><p class="sub">${description[kind]}</p></div><button class="btn" type="button" id="privacy" aria-pressed="false">◉ &nbsp; Show amounts</button></div>
    <div class="notice"><strong>Interactive design preview.</strong> Illustrative inputs are not saved or connected to your accounts. Estimates are not guarantees or financial advice.</div>
    <div class="layout"><section class="card"><h2>Your assumptions</h2><p class="subtitle">Enter an existing balance or zero for a new investment.</p>${tabs}<div id="fields">${planFields[kind].map(field).join('')}</div></section>
    <div class="results"><p class="error" id="error" role="alert" hidden></p><section class="card hero"><div class="eyebrow">YOUR ESTIMATED FUTURE</div><h2>Estimated value on <span id="end-date">—</span></h2><div class="value" id="future-value">₹ ••••••</div><p>Future rupees before tax and fees${kind==='ppf'||kind==='epf'?'; includes accrued, uncredited interest':''}</p></section>
    <section class="card"><h2>Value in today’s money</h2><p class="subtitle">The future estimate adjusted for assumed inflation.</p><div class="metric"><span>Equivalent purchasing power today</span><strong id="present-value">₹ ••••••</strong></div><div class="metric"><span>Future contributions / new investment</span><strong id="future-contributions">₹ ••••••</strong></div><div class="metric" id="pension-metric" ${kind==='nps'?'':'hidden'}><span>Illustrative monthly annuity pension at retirement</span><strong id="pension">₹ ••••••</strong></div></section>
    <section class="card"><h2>How this estimate works</h2><p class="explain">${assumptions[kind]} The today’s-money figure discounts the future value using the entered constant annual inflation rate.</p></section></div></div><p class="foot">Design concept · Values are examples, not financial advice.</p></main></div><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  const $=id=>document.getElementById(id);
  const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const number=new Intl.NumberFormat('en-IN',{maximumFractionDigits:0});
  const outputIds=['future-value','present-value','future-contributions',...(kind==='nps'?['pension']:[])];
  let visible=false,mode='monthly',toastTimer;
  function formatInput(input){
    if(!/^[\d,]*$/.test(input.value))return;
    const before=input.value.slice(0,input.selectionStart).replace(/,/g,'').length,digits=input.value.replace(/,/g,''),head=digits.slice(0,-3);
    input.value=head?`${head.replace(/\B(?=(\d{2})+(?!\d))/g,',')},${digits.slice(-3)}`:digits;
    let position=0,count=0;while(position<input.value.length&&count<before){if(input.value[position]!==',')count++;position++;}
    input.setSelectionRange(position,position);
  }
  function activeFields(){return planFields[kind].filter(id=>kind!=='sip'||!((id==='lump'&&mode!=='lump')||(id==='contribution'&&mode==='lump')||(id==='stepup'&&mode!=='stepup')));}
  function value(id){const f=definitions[id],raw=$(id).value;return f.money?Number(raw.replace(/,/g,'')):f.options?raw:Number(raw);}
  function valid(id){
    const f=definitions[id],input=$(id),raw=input.value;
    if(f.options)return f.options.some(([option])=>option===raw);
    if(f.money)return /^[\d,]+$/.test(raw)&&/\d/.test(raw)&&Number.isSafeInteger(value(id))&&value(id)<=1000000000;
    return raw!==''&&input.validity.valid&&Number.isFinite(Number(raw));
  }
  function addMonthsClamped(date,months){
    const target=new Date(date.getFullYear(),date.getMonth()+months,1);
    target.setDate(Math.min(date.getDate(),new Date(target.getFullYear(),target.getMonth()+1,0).getDate()));
    return target;
  }
  function update(){
    const active=activeFields();
    for(const id of planFields[kind])$(id+'-control').hidden=!active.includes(id);
    for(const id of active)$(id).setAttribute('aria-invalid',String(!valid(id)));
    const invalid=active.find(id=>!valid(id));
    const invalidField=definitions[invalid];
    let error=invalid
      ? invalidField.money
        ? `Enter ${invalidField.label.toLowerCase()} as whole rupees between ₹0 and ₹1,00,00,00,000.`
        : invalidField.options
          ? `Choose a valid ${invalidField.label.toLowerCase()}.`
          : `Enter ${invalidField.label.toLowerCase()} from ${invalidField.min} to ${invalidField.max} in steps of ${invalidField.step}.`
      : '';
    let result=null;
    const today=new Date(), now=new Date(today.getFullYear(),today.getMonth(),today.getDate());
    if(!error){
      const months=value(kind==='fd'?'fdMonths':'months'),inflation=value('inflation')/100;
      const end=kind==='fd'?addMonthsClamped(now,months):new Date(now.getFullYear(),now.getMonth()+months+1,0);
      let total=value('balance'),contributions=0,pension=0;
      if(kind==='fd')total*=Math.pow(1+value('fdRate')/400,months/3);
      if(kind==='sip'&&mode==='lump'){contributions=value('lump');total+=contributions;}
      if(kind==='nps'||kind==='sip'){
        const monthlyRate=value('rate')/1200;
        for(let i=0;i<months;i++){
          const payment=kind==='nps'||mode!=='lump'?value('contribution')*Math.pow(1+(kind==='sip'&&mode==='stepup'?value('stepup')/100:0),Math.floor(i/12)):0;
          contributions+=payment;total=(total+payment)*(1+monthlyRate);
        }
        if(kind==='nps')pension=total*value('annuity')/100*value('annuityRate')/1200;
      }
      if(kind==='ppf'||kind==='epf'){
        let accrued=value('accrued'),deposited=kind==='ppf'?value('ppfDeposited'):0;
        if(kind==='ppf'&&deposited>150000)error='Deposits already made this financial year cannot exceed ₹1,50,000.';
        if(now.getMonth()===2){total+=accrued;accrued=0;}
        for(let i=1;i<=months&&!error;i++){
          const month=new Date(now.getFullYear(),now.getMonth()+i,1).getMonth();
          if(month===3)deposited=0;
          if(kind==='ppf'){
            const payment=value('ppfFrequency')==='monthly'||month===3?value('ppfContribution'):0;
            if(deposited+payment>150000){error='Planned PPF deposits would exceed ₹1,50,000 in a financial year. Adjust the deposit or amount already deposited.';break;}
            deposited+=payment;contributions+=payment;
            accrued+=(total+(Number(value('ppfDay'))<=5?payment:0))*value('ppfRate')/1200;
            total+=payment;
          }else{
            accrued+=total*value('epfRate')/1200;
            const payment=value('epfContribution');total+=payment;contributions+=payment;
          }
          if(month===2){total+=accrued;accrued=0;}
        }
        total+=accrued;
      }
      const years=kind==='fd'?months/12:(end-now)/(365.2425*24*60*60*1000);
      const present=total/Math.pow(1+inflation,years);
      result={end,total,present,contributions,pension};
      if([total,present,contributions,pension].some(n=>!Number.isFinite(n)||!Number.isSafeInteger(Math.round(n))))error='The estimate is too large for this preview to calculate reliably.';
    }
    $('error').hidden=!error;$('error').textContent=error;
    if(error){$('end-date').textContent='—';outputIds.forEach(id=>$(id).textContent='—');return;}
    $('end-date').textContent=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'}).format(result.end);
    const outputs={'future-value':result.total,'present-value':result.present,'future-contributions':result.contributions,pension:result.pension};
    outputIds.forEach(id=>$(id).textContent=visible?money.format(outputs[id]):'₹ ••••••');
  }
  planFields[kind].forEach(id=>{
    const input=$(id),f=definitions[id];
    if(f.money)input.value=number.format(Number(input.value));
    input.addEventListener('input',()=>{if(f.money)formatInput(input);update();});
    if(f.money)input.addEventListener('beforeinput',event=>{
      const start=input.selectionStart,end=input.selectionEnd;
      if(start!==end)return;
      if(event.inputType==='deleteContentBackward'&&start>1&&input.value[start-1]===','){
        event.preventDefault();input.setRangeText('',start-2,start,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
      }else if(event.inputType==='deleteContentForward'&&input.value[start]===','&&start+1<input.value.length){
        event.preventDefault();input.setRangeText('',start,start+2,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
      }
    });
  });
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{
    mode=button.dataset.mode;document.querySelectorAll('[data-mode]').forEach(tab=>tab.setAttribute('aria-pressed',String(tab===button)));update();
  }));
  $('privacy').addEventListener('click',()=>{
    visible=!visible;$('privacy').setAttribute('aria-pressed',String(visible));$('privacy').textContent=visible?'◉  Hide amounts':'◉  Show amounts';
    document.querySelectorAll('[data-sensitive-field]').forEach(el=>el.hidden=!visible);
    document.querySelectorAll('[data-sensitive-placeholder]').forEach(el=>el.hidden=visible);update();
  });
  document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{
    const input=$(button.dataset.copy);let message;
    if(!input.value)message='Nothing to copy yet';
    else try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');await navigator.clipboard.writeText(input.value);message='Copied to clipboard';}
    catch{message='Could not copy. Check clipboard permissions.';}
    $('toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').textContent='';},2500);
  }));
  update();
})();
