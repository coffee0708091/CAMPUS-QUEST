import{Award,BookOpen,BriefcaseBusiness,Crown,FileCheck2,Gamepad2,LockKeyhole,Share2,Sparkles,Star,Users}from'lucide-react';
import{useMemo,useState}from'react';
import{useApp}from'../contexts/AppContext';
import type{ActivityCategory}from'../types';
import'../styles/achievement-rank.css';
type Filter='all'|ActivityCategory|'balance';
const K={title:'\uB098\uC758 \uC5C5\uC801',desc:'\uB098\uC758 \uB300\uD559\uC0DD\uD65C\uC774 \uD55C \uB208\uC5D0 \uBCF4\uC774\uB294 \uBC30\uC9C0\uB85C \uC313\uC5EC\uAC00\uC694.',next:'\uB2E4\uC74C \uC5C5\uADF8\uB808\uC774\uB4DC\uAE4C\uC9C0',collection:'\uC5C5\uC801 \uBC30\uC9C0 \uCEE8\uB809\uC158',earned:'\uD68D\uB4DD',locked:'\uC7A0\uAE40'};
const filterList:Array<{label:string,value:Filter}>=[['ALL','all'],['STUDY','study'],['PLAY','play'],['CREW','community'],['PROJECT','project'],['CAREER','career'],['BALANCE','balance']].map(([label,value])=>({label,value:value as Filter}));
const gradeNames=['BRONZE','SILVER','GOLD','PLATINUM','DIAMOND']as const;
const gradeSteps=[1,2,3,5,8];
const gradeIndex=(value:number)=>{let result=-1;gradeSteps.forEach((step,index)=>{if(value>=step)result=index});return result};
export function AchievementsPage(){
 const{state,setCurrentPage}=useApp(),[filter,setFilter]=useState<Filter>('all'),cards=state.experiences,total=cards.reduce((n,x)=>n+x.points,0);
 const count=(c:ActivityCategory)=>cards.filter(x=>x.category===c).length,evidence=cards.filter(x=>x.evidenceName).length,pub=cards.filter(x=>x.visibility==='public').length;
 const badges=useMemo(()=>[
  {id:'first',title:'FIRST RECORD',desc:'\uCCAB \uACBD\uD5D8\uC744 \uC544\uCE74\uC774\uBE0C\uC5D0 \uB0A8\uACBC\uC5B4\uC694.',category:'balance' as Filter,now:Math.min(cards.length,1),goal:1,Icon:Star},
  {id:'study',title:'STUDY MASTER',desc:'\uBC30\uC6C0\uC758 \uACFC\uC815\uC744 \uAFB8\uC900\uD788 \uAE30\uB85D\uD588\uC5B4\uC694.',category:'study' as Filter,now:count('study'),goal:3,Icon:BookOpen},
  {id:'play',title:'PLAY EXPLORER',desc:'\uC0C8\uB85C\uC6B4 \uC77C\uC0C1\uACFC \uACBD\uD5D8\uC744 \uBC1C\uACAC\uD588\uC5B4\uC694.',category:'play' as Filter,now:count('play'),goal:3,Icon:Gamepad2},
  {id:'crew',title:'CREW CONNECTOR',desc:'\uC0AC\uB78C\uB4E4\uACFC \uD568\uAED8 \uC131\uC7A5\uD588\uC5B4\uC694.',category:'community' as Filter,now:count('community'),goal:2,Icon:Users},
  {id:'project',title:'PROJECT MAKER',desc:'\uC544\uC774\uB514\uC5B4\uB97C \uC2E4\uC81C \uACB0\uACFC\uBB3C\uB85C \uB9CC\uB4E4\uC5C8\uC5B4\uC694.',category:'project' as Filter,now:count('project'),goal:2,Icon:Sparkles},
  {id:'career',title:'CAREER FINDER',desc:'\uB098\uB9CC\uC758 \uCEE4\uB9AC\uC5B4 \uBC29\uD5A5\uC744 \uD0D0\uC0C9\uD588\uC5B4\uC694.',category:'career' as Filter,now:count('career'),goal:2,Icon:BriefcaseBusiness},
  {id:'proof',title:'EVIDENCE KEEPER',desc:'\uC0AC\uC9C4\uACFC \uD30C\uC77C\uB85C \uACBD\uD5D8\uC744 \uC99D\uBA85\uD588\uC5B4\uC694.',category:'balance' as Filter,now:evidence,goal:5,Icon:FileCheck2},
  {id:'share',title:'OPEN SHARER',desc:'\uB2E4\uB978 \uC0AC\uB78C\uC5D0\uAC8C \uACBD\uD5D8\uC744 \uACF5\uC720\uD588\uC5B4\uC694.',category:'balance' as Filter,now:pub,goal:8,Icon:Share2},
  {id:'balance',title:'BALANCE ARCHITECT',desc:'STUDY\uC640 PLAY\uC758 \uADE0\uD615\uC744 \uB9CC\uB4E4\uC5C8\uC5B4\uC694.',category:'balance' as Filter,now:Math.min(count('study'),3)+Math.min(count('play'),3),goal:6,Icon:Crown},
  {id:'points',title:'POINT COLLECTOR',desc:'\uAE30\uB85D\uC73C\uB85C 300P\uB97C \uBAA8\uC558\uC5B4\uC694.',category:'balance' as Filter,now:total,goal:300,Icon:Award}
 ],[cards,evidence,pub,total]);
 const units=(b:(typeof badges)[number])=>b.id==='points'?Math.floor(b.now/50):b.now;
 const ranked=badges.map(b=>({...b,grade:gradeIndex(units(b))})).sort((a,b)=>b.grade-a.grade||units(b)-units(a));
 const representative=ranked.find(b=>b.grade>=0)??ranked[0],repGrade=representative.grade>=0?gradeNames[representative.grade]:'LOCKED';
 const repArchive=cards.find(x=>representative.category==='balance'||x.category===representative.category)??cards[0];
 const isMaxGrade=representative.grade===gradeNames.length-1,nextStep=isMaxGrade?units(representative):gradeSteps[Math.max(0,representative.grade+1)],repUnits=units(representative);
 const shown=ranked.filter(x=>filter==='all'||x.category===filter),earned=ranked.filter(x=>x.grade>=0).length;
 return <main className='achievement-reference'><nav className='achievement-rank-tabs'><button className='is-active'>{K.title}</button><button onClick={()=>setCurrentPage('ranking')}>RANKING</button></nav>
  <header className='achievement-head'><div><h1>{K.title} <Award size={24}/></h1><p>{K.desc}</p></div><div className='achievement-search'>ARCHIVE LINKED · {cards.length} RECORDS</div></header>
  <div className='achievement-filters'>{filterList.map(x=><button key={x.value}className={filter===x.value?'is-active':''}onClick={()=>setFilter(x.value)}>{x.label}</button>)}</div>
  <section className='achievement-summary'><div className={`achievement-gold achievement-gold--${repGrade.toLowerCase()}`}><span>REPRESENTATIVE · {repGrade}</span><div className='achievement-medal'><i/><img src='/images/archive-achievement-medal.png'alt='representative archive'/><Crown size={24}/></div><div><strong>{representative.title}</strong><small>{repArchive?.title??'ARCHIVE EXPERIENCE'}</small></div></div><div className='achievement-next'><span>{isMaxGrade?'MAXIMUM TIER':K.next}</span><strong>{repGrade}</strong><div><i style={{width:`${isMaxGrade?100:Math.min(100,repUnits/nextStep*100)}%`}}/></div><small>{isMaxGrade?'DIAMOND COMPLETED':`${repUnits} / ${nextStep}`} · {total} EXPERIENCE POINT</small></div></section>
  <section className='achievement-badge-section'><header><h2>{K.collection}</h2><span>{earned} EARNED · {shown.length} BADGES</span></header><div className='achievement-badge-scroll'>{shown.map(b=>{const unlocked=b.grade>=0,grade=unlocked?gradeNames[b.grade]:'LOCKED',next=gradeSteps[Math.min(b.grade+1,gradeSteps.length-1)];return <article key={b.id}className={`achievement-badge achievement-badge--${b.category} achievement-badge--grade-${grade.toLowerCase()} ${unlocked?'is-earned':'is-locked'}`}><div className='achievement-badge-icon'>{unlocked?<b.Icon size={27}/>:<LockKeyhole size={23}/>}</div><div><small>{grade}</small><h3>{b.title}</h3><p>{b.desc}</p><span>{units(b)} / {next}</span></div></article>})}</div></section>
 </main>
}
