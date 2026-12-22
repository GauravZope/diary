(() => {
  const aside=document.querySelector('.shell > aside[aria-label="Planned navigation"]');
  if(!aside)return;
  const entries=[
    ['retirement-preview.html','Retirement','◷'],
    ['inflation-preview.html','Inflation','↗'],
    ['fd-preview.html','FD calculator','◷'],
    ['nps-preview.html','NPS calculator','◷'],
    ['ppf-preview.html','PPF calculator','◷'],
    ['sip-preview.html','SIP calculator','◷'],
    ['epf-preview.html','EPF calculator','◷']
  ];
  const style=document.createElement('style');
  style.textContent='.plan-preview-link{text-decoration:none}.desktop-nav-section>summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;background:#e8f0e9;border-radius:8px;color:#526c60;padding:9px 10px;margin-left:0;margin-right:0}.desktop-nav-section>summary::-webkit-details-marker{display:none}.desktop-nav-section>summary:after{content:"▸";font-size:19px;line-height:1}.desktop-nav-section[open]>summary:after{content:"▾"}.plan-preview-menu{display:none}.account-menu{position:relative}.account-menu>summary{cursor:pointer;list-style:none;border:0}.account-menu>summary::-webkit-details-marker{display:none}.account-card{position:absolute;right:0;top:44px;z-index:30;width:240px;padding:16px;background:white;border:1px solid #e1ebe4;border-radius:12px;box-shadow:0 8px 28px #0002;color:#385247;font-size:12px;overflow-wrap:anywhere}.account-card strong,.account-card span{display:block}.account-card span{color:#71877a;margin-top:3px}.account-card p{font-size:11px;font-weight:400;line-height:1.5}.account-card button,.account-card a{display:inline-block;border:0;background:#e8f2e9;border-radius:7px;color:#176b56;padding:8px 11px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.account-card button:disabled{opacity:.5;cursor:not-allowed}.nav-storage-note{font-size:10px;color:#936146;line-height:1.4}@media(max-width:720px){.shell>aside{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:8px}.desktop-nav-section,.mobile-dashboard{display:none!important}.plan-preview-menu{display:block;position:relative;color:#176b56}.plan-preview-menu summary{cursor:pointer;font-size:12px;font-weight:700;white-space:nowrap}.plan-preview-menu nav{position:absolute;right:0;top:26px;z-index:20;min-width:190px;background:white;border:1px solid #e6eeea;border-radius:10px;padding:8px;box-shadow:0 6px 20px #0002}.plan-preview-menu nav details>summary{padding:8px;color:#526c60;background:#e8f0e9;border-radius:7px;list-style:none;display:flex;justify-content:space-between}.plan-preview-menu nav details>summary::-webkit-details-marker{display:none}.plan-preview-menu nav details>summary:after{content:"▸";font-size:19px;line-height:1}.plan-preview-menu nav details[open]>summary:after{content:"▾"}.plan-preview-menu nav a,.plan-preview-menu nav span{display:block;padding:8px 8px 8px 20px;color:#176b56;text-decoration:none;font-size:12px}.plan-preview-menu nav span{color:#81928a}}';
  document.head.append(style);
  style.sheet.insertRule('.account-card [hidden]{display:none!important}',style.sheet.cssRules.length);
  style.sheet.insertRule('@media(max-width:720px){.desktop-storage-note{display:none}}',style.sheet.cssRules.length);
  const heading=[...aside.querySelectorAll('.nav-label')].find(label=>['PLAN AHEAD','CALCULATORS'].includes(label.textContent.trim()));
  if(heading)heading.textContent='CALCULATORS';
  const crumb=document.querySelector('.crumb');
  if(crumb)for(const node of crumb.childNodes)if(node.nodeType===Node.TEXT_NODE)node.textContent=node.textContent.replace('Plan ahead','Calculators');
  const sideNote=aside.querySelector('.side-note');
  for(const [href,label,icon] of entries){
    const existing=[...aside.querySelectorAll('.nav-item')].find(item=>item.textContent.trim().endsWith(label));
    if(existing){
      if(existing.tagName==='DIV'&&!existing.classList.contains('active')){
        const link=document.createElement('a');link.href=href;link.className=existing.className+' plan-preview-link';link.innerHTML=existing.innerHTML;existing.replaceWith(link);
      }
    }else{
      const link=document.createElement('a');link.href=href;link.className='nav-item plan-preview-link';
      const symbol=document.createElement('span');symbol.className='nav-icon';symbol.textContent=icon;
      link.append(symbol,document.createTextNode(label));aside.insertBefore(link,sideNote);
    }
  }
  const investment=[...aside.querySelectorAll('.nav-item')].find(item=>item.textContent.trim().endsWith('Investments'));
  if(investment&&investment.tagName==='DIV'&&!investment.classList.contains('active')){
    const link=document.createElement('a');link.href='investment-preview.html';link.className=investment.className+' plan-preview-link';link.innerHTML=investment.innerHTML;investment.replaceWith(link);
  }
  const spaceHeading=[...aside.querySelectorAll('.nav-label')].find(label=>label.textContent.trim()==='YOUR SPACE');
  function makeSection(label,nextHeading,open){
    if(!label)return null;
    const section=document.createElement('details');section.className='desktop-nav-section';section.open=open;
    const summary=document.createElement('summary');summary.className=label.className;summary.style.cssText=label.style.cssText;summary.textContent=label.textContent;
    label.replaceWith(section);section.append(summary);
    while(section.nextElementSibling && section.nextElementSibling!==nextHeading && section.nextElementSibling!==sideNote)section.append(section.nextElementSibling);
    return section;
  }
  const spaceSection=makeSection(spaceHeading,heading,true);
  const calculatorSection=makeSection(heading,sideNote,false);
  const menu=document.createElement('details');menu.className='plan-preview-menu';
  const summary=document.createElement('summary');summary.textContent='Menu';menu.append(summary);
  const nav=document.createElement('nav');nav.setAttribute('aria-label','Navigation');
  const space=document.createElement('details');space.open=true;
  const spaceSummary=document.createElement('summary');spaceSummary.textContent='Your Space';space.append(spaceSummary);
  const spacePages=[['dashboard-preview.html','Dashboard'],['personal-details-preview.html','Personal details'],['investment-preview.html','Investments'],['expense-preview.html','Expenses'],['loan-preview.html','Loans']];
  if(spaceSection)for(const item of spaceSection.querySelectorAll('.nav-item')){
    const match=spacePages.find(([,label])=>item.textContent.trim().endsWith(label));
    if(match&&item.tagName==='DIV'&&!item.classList.contains('active')){
      const link=document.createElement('a');link.href=match[0];link.className=item.className+' plan-preview-link';link.innerHTML=item.innerHTML;item.replaceWith(link);
    }
  }
  if(spaceSection)for(const item of spaceSection.querySelectorAll('.nav-item')){
    const match=spacePages.find(([,label])=>item.textContent.trim().endsWith(label));
    const link=document.createElement(match?'a':'span');link.textContent=match?match[1]:item.textContent.trim().replace(/^\S+\s*/, '');
    if(match)link.href=match[0];if(item.getAttribute('aria-current'))link.setAttribute('aria-current','page');space.append(link);
  }
  nav.append(space);
  const calculators=document.createElement('details');
  const calcSummary=document.createElement('summary');calcSummary.textContent='Calculators';calculators.append(calcSummary);
  for(const [href,label] of entries){const link=document.createElement('a');link.href=href;link.textContent=label;calculators.append(link);}
  nav.append(calculators);
  menu.append(nav);aside.querySelector('.brand').after(menu);

  function connectSections(key,desktop,mobile,defaultOpen){
    if(!desktop)return;
    let open=defaultOpen,storageAvailable=true;
    try { const saved=sessionStorage.getItem(key);if(saved!==null)open=saved==='open'; }
    catch { storageAvailable=false; }
    desktop.open=mobile.open=open;
    for(const section of [desktop,mobile])section.addEventListener('toggle',()=>{
      const state=section.open;
      if(desktop.open!==state)desktop.open=state;
      if(mobile.open!==state)mobile.open=state;
      if(storageAvailable)try { sessionStorage.setItem(key,state?'open':'closed'); }
      catch { storageAvailable=false;showStorageWarning(); }
    });
    if(!storageAvailable)showStorageWarning();
  }
  function showStorageWarning(){
    if(aside.querySelector('.nav-storage-note'))return;
    const note=document.createElement('p');note.className='nav-storage-note';note.textContent='Navigation state cannot be kept between pages: session storage is unavailable.';nav.append(note);
    const desktopNote=note.cloneNode(true);desktopNote.classList.add('desktop-storage-note');aside.append(desktopNote);
  }
  connectSections('financial-diary-nav-space',spaceSection,space,true);
  connectSections('financial-diary-nav-calculators',calculatorSection,calculators,false);

  const avatar=document.querySelector('.topbar .avatar');
  if(!avatar)return;
  const account=document.createElement('details');account.className='account-menu';
  const accountButton=document.createElement('summary');accountButton.className='avatar';accountButton.setAttribute('aria-label','Open account menu');accountButton.textContent='?';
  const card=document.createElement('div');card.className='account-card';
  const name=document.createElement('strong');name.textContent='Checking account…';
  const email=document.createElement('span');
  const status=document.createElement('p');status.setAttribute('role','status');
  const signIn=document.createElement('a');signIn.href='login-preview.html';signIn.textContent='Go to sign in';signIn.hidden=true;
  const signOut=document.createElement('button');signOut.type='button';signOut.textContent='Log out';signOut.hidden=true;
  const security=document.createElement('a');security.href='security-preview.html';security.textContent='Security & encryption';security.style.margin='8px 0 0';security.style.display='block';security.hidden=true;
  if(location.pathname.endsWith('/security-preview.html'))security.setAttribute('aria-current','page');
  card.append(name,email,status,signIn,signOut,security);account.append(accountButton,card);
  const profile=avatar.closest('.profile');if(profile)profile.replaceWith(account);else avatar.replaceWith(account);
  document.addEventListener('click',event=>{if(!account.contains(event.target))account.open=false;});
  account.addEventListener('keydown',event=>{if(event.key==='Escape'){account.open=false;accountButton.focus();}});
  async function setupAccount(){
    try {
      const {auth,sdk}=await previewSession.getAuthSession();
      sdk.onAuthStateChanged(auth,user=>{
        accountButton.textContent=user?(user.displayName||user.email||'?').trim().charAt(0).toLocaleUpperCase():'?';
        name.textContent=user?(user.displayName||'Google account'):'Not signed in';
        email.textContent=user?(user.email||'Email unavailable'):'';
        status.textContent=user?'Google sign-in preview. Financial records are not synced.':'Sign in to see your Google account.';
        signIn.hidden=Boolean(user);signOut.hidden=!user;security.hidden=!user;
      },error=>{name.textContent='Account unavailable';status.textContent=`Unable to check sign-in (${error.code||'unknown error'}).`;security.hidden=true;signOut.hidden=true;});
      signOut.addEventListener('click',async()=>{
        signOut.disabled=true;
        try {
          await sdk.signOut(auth);
          try { previewSession.writeDob(''); }
          catch { status.textContent='Signed out, but could not clear the tab’s date of birth. Clear browser storage manually.'; }
        } catch(error) { status.textContent=`Sign-out failed (${error.code||'unknown error'}).`; }
        finally { signOut.disabled=false; }
      });
    } catch(error) {
      name.textContent='Account unavailable';status.textContent=error.message||'Could not initialise Google sign-in.';signIn.hidden=false;
    }
  }
  let diary=null;
  if(window.parent!==window)try {
    if(window.parent.location.origin===location.origin)diary=window.parent.financialDiary || null;
  } catch(error) { if(error.name!=='SecurityError')throw error; }
  if(diary){
    const user=diary.getUser();
    accountButton.textContent=(user.name||user.email||'?').trim().charAt(0).toLocaleUpperCase();
    name.textContent=user.name||'Google account';
    email.textContent=user.email||'Email unavailable';
    status.textContent='Experimental test diary. Use fictional information only.';
    signOut.hidden=false;
    signOut.addEventListener('click',()=>{
      try { diary.signOut(); }
      catch(error) { status.textContent=error.message||'Could not sign out.'; }
    });
  }
  else if(window.previewSession)setupAccount();
  else {
    const script=document.createElement('script');script.src='preview-session.js';
    script.onload=setupAccount;
    script.onerror=()=>{name.textContent='Account unavailable';status.textContent='Could not load the account preview.';};
    document.head.append(script);
  }
})();
