import{Award,Crown,Flame,Medal,TrendingUp,Users}from'lucide-react';
import{useMemo,useState}from'react';
import{useApp}from'../contexts/AppContext';
import'../styles/achievement-rank.css';
type Entry={name:string,detail:string,score:number,badges:number,streak:number,mine?:boolean};
const people:Entry[]=[
 {name:'\uAE40\uC9C0\uC6B0',detail:'\uCEF4\uD4E8\uD130\uACF5\uD559\uACFC 3\uD559\uB144',score:1480,badges:26,streak:21},
 {name:'\uC774\uC11C\uC724',detail:'\uB514\uC790\uC778\uD559\uACFC 2\uD559\uB144',score:1395,badges:23,streak:18},
 {name:'\uBC15\uBBFC\uC900',detail:'\uACBD\uC601\uD559\uACFC 4\uD559\uB144',score:1310,badges:22,streak:15},
 {name:'\uCD5C\uC720\uC9C4',detail:'\uC804\uC790\uC815\uBCF4\uD1B5\uC2E0\uACF5\uD559\uACFC 3\uD559\uB144',score:1225,badges:20,streak:14},
 {name:'\uC815\uB2E4\uC740',detail:'\uBBF8\uB514\uC5B4\uCEE4\uBBA4\uB2C8\uCF00\uC774\uC158\uD559\uACFC 2\uD559\uB144',score:1170,badges:18,streak:12},
 {name:'\uAC15\uD558\uB298',detail:'\uD589\uC815\uD559\uACFC 3\uD559\uB144',score:1090,badges:17,streak:11},
 {name:'\uD55C\uC11C\uC900',detail:'\uCEE8\uD150\uCE20\uC18C\uD504\uD2B8\uC6E8\uC5B4\uD559\uACFC 2\uD559\uB144',score:1015,badges:16,streak:9}
];
const crews:Entry[]=[
 {name:'Campus Makers',detail:'8 MEMBERS · PROJECT',score:1620,badges:29,streak:24},
 {name:'Study Spark',detail:'6 MEMBERS · STUDY',score:1510,badges:27,streak:22},
 {name:'Sejong Explorers',detail:'7 MEMBERS · PLAY',score:1435,badges:25,streak:19},
 {name:'Pixel Pioneers',detail:'5 MEMBERS · DESIGN',score:1320,badges:23,streak:17},
 {name:'Code & Coffee',detail:'8 MEMBERS · DEV',score:1260,badges:21,streak:16},
 {name:'Career Bridge',detail:'6 MEMBERS · CAREER',score:1185,badges:19,streak:13},
 {name:'Green Campus',detail:'9 MEMBERS · COMMUNITY',score:1100,badges:18,streak:12}
];
const K={ach:'\uC5C5\uC801 \uBCF4\uAE30',title:'\uB7AD\uD0B9',personal:'\uAC1C\uC778 \uB7AD\uD0B9',crew:'\uD06C\uB8E8 \uB7AD\uD0B9',score:'\uD65C\uB3D9 \uC810\uC218',badge:'\uC5C5\uC801',streak:'\uC5F0\uC18D \uAE30\uB85D'};
function Board({title,entries,crew}:{title:string;entries:Entry[];crew?:boolean}){
 const podium=[entries[1],entries[0],entries[2]];
 return <section className='rank-board'><header>{crew?<Users size={18}/>:<Award size={18}/>}<h2>{title}</h2></header><div className='rank-podium'>{podium.map((x,i)=>{const rank=i===0?2:i===1?1:3;return <article key={x.name}className={`rank-podium-item is-${rank}`}><span className='rank-medal'>{rank===1?<Crown size={20}/>:<Medal size={18}/>}</span><div className='rank-avatar'>{x.name.slice(0,1)}</div><strong>{x.name}</strong><small>{x.score.toLocaleString()} P</small></article>})}</div>
 <div className='rank-list'>{entries.map((x,i)=><article key={x.name}className={x.mine?'is-mine':''}><b>{i+1}</b><span className='rank-mini-avatar'>{x.name.slice(0,1)}</span><div><strong>{x.name}</strong><small>{x.detail}</small></div><span>{x.badges} BADGES</span><em>{x.score.toLocaleString()} P</em></article>)}</div></section>
}
export function RankingPage(){
 const{state,setCurrentPage}=useApp(),[period,setPeriod]=useState('semester'),points=state.experiences.reduce((n,x)=>n+x.points,0);
 const personal=useMemo(()=>[...people,{name:state.profile.nickname||'MY',detail:`${state.profile.major} ${state.profile.grade}`,score:points,badges:Math.max(1,Math.floor(state.experiences.length/2)),streak:state.experiences.length,mine:true}].sort((a,b)=>b.score-a.score),[points,state]);
 return <main className='rank-reference'><nav className='achievement-rank-tabs'><button onClick={()=>setCurrentPage('achievements')}>{K.ach}</button><button className='is-active'>{K.title}</button></nav>
  <header className='rank-head'><div><span><TrendingUp size={15}/>CAMPUS QUEST RANKING</span><h1>{K.title}</h1><p>EXPERIENCE · BADGE · STREAK</p></div><select value={period}onChange={e=>setPeriod(e.target.value)}><option value='semester'>2026 SEMESTER</option><option value='month'>THIS MONTH</option><option value='all'>ALL TIME</option></select></header>
  <div className='rank-board-grid'><Board title={K.personal}entries={personal}/><Board title={K.crew}entries={crews}crew/></div>
  <footer className='rank-legend'><span><Flame size={14}/>{K.streak}</span><span>{K.badge}</span><strong>{K.score}</strong></footer>
 </main>
}
