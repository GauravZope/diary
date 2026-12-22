const dayMs=86400000;
const ppfLimit=150000;
const iso=date=>date.toISOString().slice(0,10);
const parse=value=>new Date(`${value}T00:00:00Z`);

export function projectInvestment(item,today){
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

export function currentInvestmentPaise(item,today){
  const result=projectInvestment(item,today);
  if(result.error||result.current===null||!Number.isFinite(result.current)||result.current<0)return null;
  return Math.round(result.current*100);
}
