import{ArrowRight,BookOpen,BriefcaseBusiness,Code2,Gamepad2,Home,Settings,Target,Users}from'lucide-react';
import{useMemo,useState}from'react';
import{useApp}from'../contexts/AppContext';
import type{ActivityCategory,ExperienceCard}from'../types';
import'../styles/pathway-past-reference.css';
const icons={study:BookOpen,play:Gamepad2,community:Users,project:Code2,career:BriefcaseBusiness};
const skills:Record<ActivityCategory,Array<[string,number]>>={
 study:[['\uC804\uACF5 \uC9C0\uC2DD',10],['\uBD84\uC11D\uB825',8],['\uC790\uAE30\uC8FC\uB3C4',6]],play:[['\uCC3D\uC758\uC131',10],['\uD589\uB3D9\uB825',8],['\uAD00\uCC30\uB825',7]],community:[['\uD611\uC5C5',10],['\uCEE4\uBBA4\uB2C8\uCF00\uC774\uC158',9],['\uB9AC\uB354\uC2ED',6]],project:[['\uBB38\uC81C \uD574\uACB0',10],['\uD504\uB85C\uC81D\uD2B8 \uC218\uD589',9],['\uD611\uC5C5',7]],career:[['\uC9C1\uBB34 \uC774\uD574',10],['\uC9C4\uB85C \uC124\uACC4',9],['\uCEE4\uBBA4\uB2C8\uCF00\uC774\uC158',7]]
};
const K={past:'PAST',title:'\uB098\uC758 \uB300\uD559\uC0DD\uD65C \uD0C0\uC784\uB77C\uC778',desc:'\uC9C0\uAE08\uAE4C\uC9C0\uC758 \uACBD\uD5D8\uC774 \uB098\uC758 \uAFC8\uACFC \uC5B4\uB5BB\uAC8C \uC5F0\uACB0\uB418\uB294\uC9C0 \uD655\uC778\uD574\uBCF4\uC138\uC694.',career:'\uB098\uC758 \uC9C4\uB85C',careerDesc:'\uC124\uC815\uD55C \uC9C4\uB85C\uB97C \uAE30\uC900\uC73C\uB85C \uACBD\uD5D8\uACFC \uC5ED\uB7C9\uC744 \uC5F0\uACB0\uD569\uB2C8\uB2E4.',needed:'\uD544\uC694\uD55C \uD575\uC2EC \uC5ED\uB7C9',change:'\uC9C4\uB85C \uBCC0\uACBD',experience:'\uC120\uD0DD\uD55C \uACBD\uD5D8',growth:'\uC131\uC7A5\uD55C \uC5ED\uB7C9',insight:'\uC9C4\uB85C \uC5F0\uACB0 \uC124\uBA85',empty:'\uD0C0\uC784\uB77C\uC778\uC5D0\uC11C \uD65C\uB3D9\uC744 \uC120\uD0DD\uD574\uC8FC\uC138\uC694.',venn:'\uACBD\uD5D8 · \uC5ED\uB7C9 · \uC9C4\uB85C \uBD84\uC11D',later:'\uCD94\uD6C4 \uBD84\uC11D \uB370\uC774\uD130\uAC00 \uC5F0\uACB0\uB420 \uC601\uC5ED\uC785\uB2C8\uB2E4.'};
const careerKeywords=['\uC9C1\uBB34 \uC804\uBB38\uC131','\uBB38\uC81C \uD574\uACB0','\uCEE4\uBBA4\uB2C8\uCF00\uC774\uC158','\uD611\uC5C5','\uD504\uB85C\uC81D\uD2B8 \uC2E4\uD589','\uD3EC\uD2B8\uD3F4\uB9AC\uC624'];
const radarSkills=[
 {label:'\uC9C1\uBB34 \uC804\uBB38\uC131',target:85,weights:{study:.8,play:.1,community:.2,project:.5,career:.7}},
 {label:'\uBB38\uC81C \uD574\uACB0',target:82,weights:{study:.6,play:.2,community:.3,project:.9,career:.4}},
 {label:'\uCEE4\uBBA4\uB2C8\uCF00\uC774\uC158',target:76,weights:{study:.1,play:.4,community:.9,project:.4,career:.6}},
 {label:'\uD611\uC5C5',target:78,weights:{study:.2,play:.4,community:1,project:.7,career:.3}},
 {label:'\uD504\uB85C\uC81D\uD2B8 \uC2E4\uD589',target:88,weights:{study:.3,play:.2,community:.4,project:1,career:.4}},
 {label:'\uD3EC\uD2B8\uD3F4\uB9AC\uC624',target:80,weights:{study:.3,play:.2,community:.2,project:.8,career:.7}}
];
const radarPoint=(value:number,index:number,radius=102)=>{const angle=-Math.PI/2+index*Math.PI/3,r=radius*value/100;return`${180+Math.cos(angle)*r},${142+Math.sin(angle)*r}`};
function scoreSkills(cards:ExperienceCard[]){return radarSkills.map(skill=>Math.min(100,Math.round(cards.reduce((sum,card)=>sum+card.points*skill.weights[card.category]*(card.evidenceName?1.12:1),0)*.42)))}
const careerSignals=['기획','운영','협업','팀','리더','발표','프로젝트','제작','연구','공모전','대회','축제','봉사','멘토','인턴','직무'];
function isCareerRelevant(card:ExperienceCard){
 if(card.category!=='play')return true;
 const text=`${card.title} ${card.summary} ${card.detail}`;
 return careerSignals.some(signal=>text.includes(signal));
}
const actionMap=[
 '\uC804\uACF5 \uC2EC\uD654 \uC2A4\uD130\uB514\uB97C \uC9C4\uD589\uD558\uACE0 \uD559\uC2B5 \uACB0\uACFC\uB97C \uC815\uB9AC\uD558\uAE30',
 '\uC2E4\uC81C \uBD88\uD3B8\uC744 \uD574\uACB0\uD558\uB294 \uC18C\uADDC\uBAA8 \uD504\uB85C\uC81D\uD2B8 \uC9C4\uD589\uD558\uAE30',
 '\uBC1C\uD45C\uB098 \uD604\uC9C1\uC790 \uC778\uD130\uBDF0\uB97C \uC544\uCE74\uC774\uBE0C \uACBD\uD5D8\uC73C\uB85C \uB0A8\uAE30\uAE30',
 '\uB2E4\uC591\uD55C \uC5ED\uD560\uC744 \uB098\uB204\uB294 CREW \uD504\uB85C\uC81D\uD2B8\uC5D0 \uCC38\uC5EC\uD558\uAE30',
 '\uBC29\uD559 \uC911 \uACB0\uACFC\uBB3C\uC774 \uB0A8\uB294 \uAC1C\uC778 \uD504\uB85C\uC81D\uD2B8 \uC644\uC131\uD558\uAE30',
 '\uAE30\uC874 \uACBD\uD5D8 \uCE74\uB4DC\uC758 \uC99D\uBE59\uACFC \uACB0\uACFC\uBB3C\uC744 \uD3EC\uD2B8\uD3F4\uB9AC\uC624\uB85C \uC7AC\uAD6C\uC131\uD558\uAE30'
];
function FuturePathway({onPast}:{onPast:()=>void}){
 const{state,setCurrentPage,setExperienceModalOpen}=useApp(),career=state.profile.careerInterest||'\uBAA9\uD45C \uC9C4\uB85C \uBBF8\uC124\uC815',scores=scoreSkills(state.experiences);
 const gaps=radarSkills.map((skill,index)=>({...skill,current:scores[index],gap:Math.max(0,skill.target-scores[index]),action:actionMap[index]})).sort((a,b)=>b.gap-a.gap),fit=Math.round(scores.reduce((sum,value,index)=>sum+Math.min(value,radarSkills[index].target)/radarSkills[index].target,0)/radarSkills.length*100);
 return <main className='pathways-future-page'><nav className='pathways-mode-tabs'><button onClick={onPast}>PAST</button><button className='is-active'>FUTURE</button></nav>
  <header className='pathways-future-head'><h1>{'\uBBF8\uB798\uC5D0 \uC900\uBE44\uD574\uC57C \uD560 \uC5ED\uB7C9'}</h1><p>{'\uC544\uCE74\uC774\uBE0C \uACBD\uD5D8\uACFC \uD604\uC7AC \uC5ED\uB7C9\uC744 \uBD84\uC11D\uD574 \uB2E4\uC74C \uD65C\uB3D9\uC744 \uC81C\uC548\uD569\uB2C8\uB2E4.'}</p></header>
  <section className='pathways-future-summary'><div><span>{'\uD604\uC7AC \uBAA9\uD45C'}</span><strong>{career}</strong><button onClick={()=>setCurrentPage('settings')}>{'\uBAA9\uD45C \uBCC0\uACBD'}</button></div><div><span>{'\uD604\uC7AC \uB2EC\uC131\uB3C4'}</span><strong>{fit}%</strong><div><i style={{width:`${fit}%`}}/></div><small>{fit} / 100</small></div><div><span>{'\uB2E4\uC74C \uACC4\uD68D\uAE4C\uC9C0'}</span><strong>{gaps.filter(x=>x.gap>0).slice(0,4).length}{'\uAC1C \uC5ED\uB7C9 \uBCF4\uC644 \uD544\uC694'}</strong><button>{'\uB85C\uB4DC\uB9F5 \uBCF4\uAE30'}</button></div></section>
  <section className='pathways-future-grid'><article className='pathways-gap-panel'><header><h2>{'\uBCF4\uC644\uC774 \uD544\uC694\uD55C \uC5ED\uB7C9'}</h2><span>ARCHIVE BASED</span></header><div>{gaps.slice(0,5).map((item,index)=><section key={item.label}><b>{index+1}</b><div><strong>{item.label}</strong><span>{'\uD604\uC7AC'} {item.current} · {'\uBAA9\uD45C'} {item.target}</span><div><i style={{width:`${item.current}%`}}/></div></div><em>-{item.gap}</em></section>)}</div></article>
   <article className='pathways-action-panel'><header><h2>{'\uBD80\uC871\uD55C \uC5ED\uB7C9\uC744 \uCC44\uC6B0\uB294 \uD65C\uB3D9'}</h2><span>AI SUGGESTION</span></header><div>{gaps.slice(0,4).map((item,index)=><section key={item.label}><span>{String(index+1).padStart(2,'0')}</span><div><small>{item.label} +10</small><strong>{item.action}</strong><p>{'\uC644\uB8CC \uD6C4 \uACBD\uD5D8 \uCE74\uB4DC\uB85C \uAE30\uB85D\uD558\uBA74 \uC5ED\uB7C9 \uC810\uC218\uC5D0 \uBC18\uC601\uB429\uB2C8\uB2E4.'}</p></div></section>)}</div><button onClick={()=>setExperienceModalOpen(true)}>{'\uC0C8 \uACBD\uD5D8 \uAE30\uB85D\uD558\uAE30'}</button></article>
  </section>
  <section className='pathways-roadmap'><h2>{'\uB2E4\uC74C \uD559\uAE30 \uB85C\uB4DC\uB9F5'}</h2><div>{gaps.slice(0,4).map((item,index)=><article key={item.label}><span>{index+1}</span><small>{index<2?'\uC774\uBC88 \uB2EC':index===2?'\uBC29\uD559':'\uB2E4\uC74C \uD559\uAE30'}</small><strong>{item.label}</strong><p>{item.action}</p></article>)}</div></section>
 </main>
}
export function GuidePage(){
 const{state,setCurrentPage}=useApp(),[selected,setSelected]=useState(0),[mode,setMode]=useState<'past'|'future'>('past');
 const milestones=useMemo(()=>state.experiences.filter(isCareerRelevant).sort((a,b)=>a.date.localeCompare(b.date)).slice(-8),[state.experiences]),active=milestones[selected]??milestones[0];
 const career=state.profile.careerInterest||'\uC544\uC9C1 \uC9C4\uB85C\uB97C \uC124\uC815\uD558\uC9C0 \uC54A\uC558\uC5B4\uC694';
 const radarScores=scoreSkills(state.experiences),currentPoints=radarScores.map((value,index)=>radarPoint(value,index)).join(' '),targetPoints=radarSkills.map((skill,index)=>radarPoint(skill.target,index)).join(' '),fit=Math.round(radarScores.reduce((sum,value,index)=>sum+Math.min(value,radarSkills[index].target)/radarSkills[index].target,0)/radarSkills.length*100);
 const selectedScores=active?scoreSkills([active]):[0,0,0,0,0,0],strongest=radarSkills[selectedScores.indexOf(Math.max(...selectedScores))]?.label;
 if(mode==='future')return <FuturePathway onPast={()=>setMode('past')}/>;
 return <main className='pathways-career-page'><nav className='pathways-mode-tabs'><button className='is-active'>PAST</button><button onClick={()=>setMode('future')}>FUTURE</button></nav>
  <header className='pathways-career-head'><span>{K.past}</span><h1>{K.title}</h1><p>{K.desc}</p></header>
  <section className='pathways-career-top'>
   <div className='pathways-career-timeline'><div className='pathways-year-row'><span>{'2023 · 1\uD559\uB144 1\uD559\uAE30'}</span><span>{'2024 · 2\uD559\uB144 1\uD559\uAE30'}</span><span>{'2025 · 3\uD559\uB144 1\uD559\uAE30'}</span></div><div className='pathways-career-track'><i/>{milestones.map((item,index)=>{const Icon=index===0?Home:index===milestones.length-1?Target:icons[item.category];return <button key={item.id}className={selected===index?'is-active':''}onClick={()=>setSelected(index)}><span className={`is-${item.category}`}><Icon size={17}/></span><strong>{item.title}</strong><small>{item.date.slice(0,7).replace('-','.')}</small></button>})}</div></div>
   <aside className='pathways-career-goal'><span><BriefcaseBusiness size={17}/>{K.career}</span><h2>{career}</h2><p>{K.careerDesc}</p><section className='pathways-career-keywords'><strong>{K.needed}</strong><div>{careerKeywords.map(keyword=><span key={keyword}>#{keyword}</span>)}</div></section><button onClick={()=>setCurrentPage('settings')}><Settings size={14}/>{K.change}</button></aside>
  </section>
  <section className='pathways-career-bottom'>
   <article className='pathways-experience-panel'>{active?<><header><div><span>{K.experience}</span><small>{active.category.toUpperCase()} · {active.date.replaceAll('-','.')}</small></div><strong>+{active.points}P</strong></header><div className='pathways-experience-card'><div className={`pathways-experience-visual is-${active.category}`}><span>{active.title.slice(0,2)}</span></div><div><h2>{active.title}</h2><p>{active.summary}</p><small>{active.visibility.toUpperCase()}</small></div></div><section className='pathways-career-insight'><h3>{K.insight}</h3><p>{active.detail}</p><ArrowRight size={16}/><strong>{career}</strong></section><section className='pathways-skill-growth'><h3>{K.growth}</h3><div>{skills[active.category].map(([label,value])=><span key={label}><b>{label}</b><strong>+{value}</strong></span>)}</div></section></>:<p>{K.empty}</p>}</article>
   <aside className='pathways-radar-panel'><header><div><h2>{K.venn}</h2><p>{career}</p></div><strong>{fit}%<small>FIT</small></strong></header><div className='pathways-radar-chart'><svg viewBox='0 0 360 300'role='img'aria-label='career competency radar chart'>{[20,40,60,80,100].map(level=><polygon key={level}points={radarSkills.map((_,index)=>radarPoint(level,index)).join(' ')}className='radar-grid'/>) }{radarSkills.map((skill,index)=><g key={skill.label}><line x1='180'y1='142'x2={radarPoint(100,index).split(',')[0]}y2={radarPoint(100,index).split(',')[1]}className='radar-axis'/><text x={radarPoint(122,index).split(',')[0]}y={radarPoint(122,index).split(',')[1]}textAnchor='middle'dominantBaseline='middle'>{skill.label}</text></g>)}<polygon points={targetPoints}className='radar-target'/><polygon points={currentPoints}className='radar-current'/>{radarScores.map((value,index)=>{const[x,y]=radarPoint(value,index).split(',');return <circle key={index}cx={x}cy={y}r='3.5'className='radar-dot'/>})}</svg></div><div className='pathways-radar-legend'><span><i className='is-current'/>{'\uD604\uC7AC \uC5ED\uB7C9'}</span><span><i className='is-target'/>{'\uC9C4\uB85C \uBAA9\uD45C'}</span></div><footer><span>{'\uC120\uD0DD\uD55C \uACBD\uD5D8\uC758 \uD575\uC2EC \uC131\uC7A5'}</span><strong>{strongest??'-'} +{Math.max(...selectedScores)}</strong></footer></aside>
  </section>
 </main>
}
