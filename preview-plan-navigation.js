document.addEventListener('click',event=>{
  const link=event.target instanceof Element&&event.target.closest('a[href]');
  if(link&&new URL(link.href,location.href).origin!==location.origin){link.target='_blank';link.rel='noopener noreferrer';}
},true);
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
  style.textContent='.plan-preview-link{text-decoration:none}.desktop-nav-section>summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;background:#e8f0e9;border-radius:8px;color:#526c60;padding:9px 10px;margin-left:0;margin-right:0}.desktop-nav-section>summary::-webkit-details-marker{display:none}.desktop-nav-section>summary:after{content:"▸";font-size:19px;line-height:1}.desktop-nav-section[open]>summary:after{content:"▾"}.plan-preview-menu{display:none}.account-menu{position:relative}.account-menu>summary{cursor:pointer;list-style:none;border:0}.account-menu>summary::-webkit-details-marker{display:none}.account-card{position:absolute;right:0;top:44px;z-index:30;width:240px;padding:16px;background:white;border:1px solid #e1ebe4;border-radius:12px;box-shadow:0 8px 28px #0002;color:#385247;font-size:12px;overflow-wrap:anywhere}.account-card strong,.account-card span{display:block}.account-card span{color:#71877a;margin-top:3px}.account-card p{font-size:11px;font-weight:400;line-height:1.5}.account-card button,.account-card a{display:inline-block;border:0;background:#e8f2e9;border-radius:7px;color:#176b56;padding:8px 11px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.account-card button:disabled{opacity:.5;cursor:not-allowed}.nav-storage-note{font-size:10px;color:#936146;line-height:1.4}@media(max-width:720px){.shell>aside{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:8px}.desktop-nav-section,.mobile-dashboard{display:none!important}.shell>aside{justify-content:flex-start}.shell>aside>.brand{margin-right:auto}.plan-preview-menu{display:block;color:#176b56;order:-1}.plan-preview-menu>summary{cursor:pointer;list-style:none;display:flex;flex-direction:column;justify-content:center;gap:4px;width:40px;height:40px;padding:0 10px;box-sizing:border-box;border-radius:10px;background:#e8f2e9}.plan-preview-menu>summary::-webkit-details-marker{display:none}.plan-preview-menu>summary span{display:block;height:2px;border-radius:2px;background:#176b56}.plan-preview-menu[open]>summary:before{content:"";position:fixed;inset:0;z-index:40;background:#0d2a2066;cursor:default}.plan-preview-menu nav{position:fixed;left:0;top:0;bottom:0;z-index:41;width:min(290px,84vw);overflow-y:auto;background:white;padding:12px 12px 24px;box-sizing:border-box;box-shadow:6px 0 28px #0003;animation:plan-drawer-in .18s ease-out}@keyframes plan-drawer-in{from{transform:translateX(-100%)}to{transform:none}}.plan-drawer-head{display:flex;align-items:center;justify-content:space-between;padding:4px 4px 12px;margin-bottom:8px;border-bottom:1px solid #e6eeea;font-weight:700;color:#173d31}.plan-drawer-head button{border:0;background:#e8f2e9;color:#176b56;border-radius:8px;width:36px;height:36px;font-size:20px;line-height:1;cursor:pointer}.plan-preview-menu nav details{margin-bottom:8px}.plan-preview-menu nav a[aria-current]{font-weight:700;background:#eef6f0;border-radius:7px}@media(prefers-reduced-motion:reduce){.plan-preview-menu nav{animation:none}}.plan-preview-menu nav details>summary{padding:8px;color:#526c60;background:#e8f0e9;border-radius:7px;list-style:none;display:flex;justify-content:space-between}.plan-preview-menu nav details>summary::-webkit-details-marker{display:none}.plan-preview-menu nav details>summary:after{content:"▸";font-size:19px;line-height:1}.plan-preview-menu nav details[open]>summary:after{content:"▾"}.plan-preview-menu nav a,.plan-preview-menu nav span{display:block;padding:11px 8px 11px 20px;color:#176b56;text-decoration:none;font-size:14px}.plan-preview-menu nav span{color:#81928a}.plan-preview-menu nav .plan-drawer-head span{padding:0;color:#173d31;font-size:15px}}';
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
  const personalItem=[...aside.querySelectorAll('.nav-item')].find(item=>item.textContent.trim().endsWith('Personal details'));
  let after=personalItem;
  for(const [href,label,icon] of [['education-career-preview.html','Education & career','✎'],['bank-cards-preview.html','Bank & cards','▭']]){
    let item=[...aside.querySelectorAll('.nav-item')].find(node=>node.textContent.trim().endsWith(label));
    if(!item&&after){
      item=document.createElement('a');item.href=href;item.className='nav-item plan-preview-link';
      const symbol=document.createElement('span');symbol.className='nav-icon';symbol.textContent=icon;
      item.append(symbol,document.createTextNode(' '+label));after.after(item);
    }
    if(item)after=item;
  }
  let recipeGroupHeading=[...aside.querySelectorAll('.nav-label')].find(label=>label.textContent.trim()==='RECIPES');
  if(!recipeGroupHeading){
    recipeGroupHeading=document.createElement('div');recipeGroupHeading.className='nav-label';recipeGroupHeading.style.marginTop='27px';recipeGroupHeading.textContent='RECIPES';
  }
  const calculatorItems=[...aside.querySelectorAll('.nav-item')].filter(item=>entries.some(([,label])=>item.textContent.trim().endsWith(label)));
  if(calculatorItems.length)calculatorItems.at(-1).after(recipeGroupHeading);else aside.insertBefore(recipeGroupHeading,sideNote);
  let recipesItem=[...aside.querySelectorAll('.nav-item')].find(item=>/recipes$/i.test(item.textContent.trim()));
  if(!recipesItem){
    recipesItem=document.createElement('a');recipesItem.href='recipes-preview.html';recipesItem.className='nav-item plan-preview-link';
    const symbol=document.createElement('span');symbol.className='nav-icon';symbol.textContent='◔';
    recipesItem.append(symbol,document.createTextNode(' All recipes'));
  }
  if(recipesItem.lastChild.nodeType===Node.TEXT_NODE)recipesItem.lastChild.textContent=' All recipes';
  recipeGroupHeading.after(recipesItem);
  function makeSection(label,nextHeading,open){
    if(!label)return null;
    const section=document.createElement('details');section.className='desktop-nav-section';section.open=open;
    const summary=document.createElement('summary');summary.className=label.className;summary.style.cssText=label.style.cssText;summary.textContent=label.textContent;
    label.replaceWith(section);section.append(summary);
    while(section.nextElementSibling && section.nextElementSibling!==nextHeading && section.nextElementSibling!==sideNote)section.append(section.nextElementSibling);
    return section;
  }
  const spaceSection=makeSection(spaceHeading,heading,true);
  const calculatorSection=makeSection(heading,recipeGroupHeading,false);
  const recipeGroupSection=makeSection(recipeGroupHeading,sideNote,true);
  const menu=document.createElement('details');menu.className='plan-preview-menu';
  const summary=document.createElement('summary');summary.setAttribute('aria-label','Open navigation menu');
  for(let i=0;i<3;i++)summary.append(document.createElement('span'));menu.append(summary);
  const nav=document.createElement('nav');nav.setAttribute('aria-label','Navigation');
  const drawerHead=document.createElement('div');drawerHead.className='plan-drawer-head';
  const drawerTitle=document.createElement('span');drawerTitle.textContent='My Financial Diary';
  const drawerClose=document.createElement('button');drawerClose.type='button';drawerClose.setAttribute('aria-label','Close navigation menu');drawerClose.textContent='×';
  drawerHead.append(drawerTitle,drawerClose);nav.append(drawerHead);
  const space=document.createElement('details');space.open=true;
  const spaceSummary=document.createElement('summary');spaceSummary.textContent='Your Space';space.append(spaceSummary);
  const spacePages=[['dashboard-preview.html','Dashboard'],['personal-details-preview.html','Personal details'],['education-career-preview.html','Education & career'],['bank-cards-preview.html','Bank & cards'],['investment-preview.html','Investments'],['expense-preview.html','Expenses'],['loan-preview.html','Loans']];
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
  const recipeGroup=document.createElement('details');
  const recipeGroupSummary=document.createElement('summary');recipeGroupSummary.textContent='Recipes';recipeGroup.append(recipeGroupSummary);
  const recipesMenuLink=document.createElement('a');recipesMenuLink.href='recipes-preview.html';recipesMenuLink.textContent='All recipes';
  if(recipesItem.getAttribute('aria-current'))recipesMenuLink.setAttribute('aria-current','page');
  recipeGroup.append(recipesMenuLink);nav.append(recipeGroup);
  menu.append(nav);aside.querySelector('.brand').before(menu);
  const closeDrawer=()=>{if(menu.open){menu.open=false;summary.focus();}};
  drawerClose.addEventListener('click',closeDrawer);
  nav.addEventListener('click',event=>{if(event.target.closest('a'))menu.open=false;});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.open){event.preventDefault();closeDrawer();}});
  menu.addEventListener('toggle',()=>{
    summary.setAttribute('aria-label',menu.open?'Close navigation menu':'Open navigation menu');
    document.documentElement.style.overflow=menu.open?'hidden':'';
    if(menu.open)drawerClose.focus();
  });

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
  connectSections('financial-diary-nav-recipes',recipeGroupSection,recipeGroup,true);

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
  let shell=null;
  if(window.parent!==window)try {
    if(window.parent.location.origin===location.origin)shell=window.parent.diaryShell || null;
  } catch(error) { if(error.name!=='SecurityError')throw error; }
  if(shell){
    style.sheet.insertRule('.account-card{width:270px;max-height:calc(100vh - 80px);overflow:auto}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-state{margin:10px 0 0;padding:8px 10px;border-radius:8px;background:#f4f8f5;font-size:11px;line-height:1.7;color:#4d6a5d}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-message{margin:8px 0 0;padding:8px 10px;border-radius:8px;background:#eef5e5;color:#536d4c}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-message.error{background:#fff4ef;color:#874d36}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-actions{display:grid;gap:6px;margin-top:12px}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-card .account-actions button{display:block;width:100%;text-align:left}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch{display:inline-flex;align-items:center;gap:7px;margin-right:10px;border:0;background:none;padding:4px;color:#385247;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch .track{position:relative;width:34px;height:20px;border-radius:10px;background:#c9d6cf;transition:background .15s}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch .track:after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:white;box-shadow:0 1px 3px #0003;transition:transform .15s}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch[aria-checked="true"] .track{background:#176b56}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch[aria-checked="true"] .track:after{transform:translateX(14px)}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch:disabled{opacity:.5;cursor:not-allowed}',style.sheet.cssRules.length);
    style.sheet.insertRule('.amounts-switch:focus-visible{outline:2px solid #176b56;outline-offset:2px;border-radius:6px}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-wrap{display:flex;align-items:center}',style.sheet.cssRules.length);
    style.sheet.insertRule('@media(max-width:720px){.amounts-switch .label{display:none}}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-card .account-actions .menu-danger{background:#fff4ef;color:#9b3b22}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-actions hr{width:100%;border:0;border-top:1px solid #e6eeea;margin:4px 0}',style.sheet.cssRules.length);
    style.sheet.insertRule('.account-note{margin:10px 0 0;font-size:10px!important;color:#936146}',style.sheet.cssRules.length);
    style.sheet.insertRule('.shell-lock-note{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:0 0 16px;padding:10px 14px;border:1px solid #f1d8cc;border-radius:10px;background:#fff4ef;color:#874d36;font-size:12px}',style.sheet.cssRules.length);
    style.sheet.insertRule('.shell-lock-note button{border:0;border-radius:7px;background:#874d36;color:white;padding:7px 11px;font:inherit;font-weight:700;cursor:pointer}',style.sheet.cssRules.length);
    style.sheet.insertRule('.shell-lock-note[hidden]{display:none}',style.sheet.cssRules.length);
    status.className='account-message';
    const state=document.createElement('p');state.className='account-state';
    const actions=document.createElement('div');actions.className='account-actions';
    const item=(label,run,className,keepOpen)=>{
      const button=document.createElement('button');button.type='button';button.textContent=label;if(className)button.className=className;
      button.addEventListener('click',()=>{
        if(!keepOpen)account.open=false;
        try { run(); }
        catch(error) { account.open=true;status.textContent=error.message||'That action is unavailable right now.';status.classList.add('error');status.hidden=false; }
      });
      return button;
    };
    const rule=()=>document.createElement('hr');
    const amounts=document.createElement('button');amounts.type='button';amounts.className='amounts-switch';amounts.setAttribute('role','switch');amounts.setAttribute('aria-label','Show amounts');amounts.title='Show or hide amounts';
    const amountsLabel=document.createElement('span');amountsLabel.className='label';amountsLabel.textContent='Amounts';amountsLabel.setAttribute('aria-hidden','true');
    const track=document.createElement('span');track.className='track';track.setAttribute('aria-hidden','true');
    const eye=document.createElement('span');eye.textContent='👁';eye.setAttribute('aria-hidden','true');
    amounts.append(eye,amountsLabel,track);
    amounts.addEventListener('click',()=>{try { shell.toggleAmounts(); } catch(error) { account.open=true;status.textContent=error.message||'That action is unavailable right now.';status.classList.add('error');status.hidden=false; }});
    const wrap=document.createElement('div');wrap.className='account-wrap';account.replaceWith(wrap);wrap.append(amounts,account);
    let driveExpired=false;
    const grant=item('Grant Google Drive access',()=>driveExpired?shell.reconnectDrive():shell.connectDrive(),'',true);
    const unlock=item('Unlock diary…',()=>shell.openAccess());
    const securityItem=item('Security & passkeys…',()=>shell.openSecurity());
    const exportItem=item('Export encrypted backup…',()=>shell.openExport());
    const lock=item('Lock diary',()=>shell.lock());
    const remove=item('Delete my diary…',()=>shell.openDelete(),'menu-danger');
    const logout=item('Sign out',()=>shell.signOut());
    const firstRule=rule(),lastRule=rule();
    actions.append(grant,unlock,securityItem,exportItem,lock,firstRule,remove,lastRule,logout);
    const note=document.createElement('p');note.className='account-note';note.textContent='Your entries are encrypted before they reach Google Drive.';
    card.replaceChildren(name,email,state,status,actions,note);
    const banner=document.createElement('div');banner.className='shell-lock-note';banner.setAttribute('role','status');
    const bannerText=document.createElement('span');
    const bannerButton=document.createElement('button');bannerButton.type='button';bannerButton.textContent='Open account menu';
    bannerButton.addEventListener('click',event=>{event.stopPropagation();account.open=true;accountButton.focus();});
    banner.append(bannerText,bannerButton);
    const topbar=document.querySelector('.topbar');if(topbar)topbar.after(banner);
    const pageToggle=()=>document.getElementById('privacy')||document.getElementById('toggle');
    function syncPage(visible){
      const toggle=pageToggle(),dialogToggle=document.getElementById('dialog-privacy');
      if(dialogToggle)dialogToggle.hidden=true;
      if(!toggle)return;
      toggle.hidden=true;
      if((toggle.getAttribute('aria-pressed')==='true')!==visible)toggle.click();
    }
    function render(current){
      const user=current.user||{};
      accountButton.textContent=(user.name||user.email||'?').trim().charAt(0).toLocaleUpperCase();
      name.textContent=user.name||'Google account';
      email.textContent=user.email||'Email unavailable';
      state.replaceChildren(
        `Google Drive: ${current.driveExpired?'session expired':current.drive?'access granted':'not granted'}`,document.createElement('br'),
        `Diary: ${current.unlocked?'unlocked':!current.drive?'locked':current.vaultExists===false?'not created yet':'locked'}`);
      status.textContent=current.message;status.classList.toggle('error',current.error);status.hidden=!current.message;
      amounts.setAttribute('aria-checked',String(current.amountsVisible));
      amounts.disabled=current.busy;
      driveExpired=current.driveExpired;
      grant.hidden=current.drive&&!current.driveExpired;
      grant.textContent=current.driveExpired?'Reconnect Google Drive (session expired)':'Grant Google Drive access';
      unlock.hidden=!current.drive||current.unlocked;
      unlock.textContent=current.vaultExists===false?'Create or restore diary…':'Unlock diary…';
      securityItem.hidden=exportItem.hidden=lock.hidden=!current.unlocked;
      remove.hidden=firstRule.hidden=!current.drive||current.vaultExists===false;
      for(const button of actions.querySelectorAll('button'))button.disabled=current.busy;
      bannerText.textContent=!current.drive
        ?'Your diary is locked and amounts are hidden. Grant Google Drive access and unlock it from the account menu.'
        :'Your diary is locked and amounts are hidden. Unlock it from the account menu to see your entries.';
      banner.hidden=current.unlocked;
      syncPage(current.amountsVisible);
    }
    shell.subscribe(window,render);
    render(shell.getState());
    window.addEventListener('load',()=>render(shell.getState()));
  }
  else if(window.previewSession)setupAccount();
  else {
    const script=document.createElement('script');script.src='preview-session.js';
    script.onload=setupAccount;
    script.onerror=()=>{name.textContent='Account unavailable';status.textContent='Could not load the account preview.';};
    document.head.append(script);
  }
})();
