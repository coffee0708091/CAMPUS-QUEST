import{Bell,CalendarDays,ChevronLeft,ChevronRight,Globe2,LockKeyhole,MessageCircle,Plus,Search,Users}from'lucide-react';
import{useMemo,useState}from'react';
import{CreateCrewModal}from'../components/crew/CreateCrewModal';
import{useApp}from'../contexts/AppContext';
import'../styles/crew-reference.css';
import type{Crew}from'../types';
type Tab='friends'|'crew'|'messages';
const K={title:'CREW',desc:'\uCE5C\uAD6C, \uD06C\uB8E8 \uD65C\uB3D9, \uBA54\uC2DC\uC9C0\uB97C \uD55C\uACF3\uC5D0\uC11C \uAD00\uB9AC\uD558\uC138\uC694.',friends:'\uCE5C\uAD6C',crew:'\uD06C\uB8E8',messages:'\uBA54\uC2DC\uC9C0',hello:'\uC0C8\uB85C\uC6B4 \uD06C\uB8E8\uB97C \uB9CC\uB098 \uBCF4\uC138\uC694',helloDesc:'\uAD00\uC2EC\uC0AC\uAC00 \uB9DE\uB294 \uD06C\uB8E8\uB97C \uCC3E\uC544 \uD568\uAED8 \uD65C\uB3D9\uD574\uBCF4\uC138\uC694.',joinCta:'\uD06C\uB8E8 \uD569\uB958\uD558\uAE30',createTitle:'\uC0C8 \uD06C\uB8E8\uB97C \uB9CC\uB4E4\uC5B4\uBCF4\uC138\uC694',createDesc:'\uB098\uB9CC\uC758 \uC8FC\uC81C\uB85C \uCE5C\uAD6C\uB4E4\uACFC \uC0C8\uB85C\uC6B4 \uD65C\uB3D9\uC744 \uC2DC\uC791\uD574\uBCF4\uC138\uC694.',make:'\uD06C\uB8E8 \uB9CC\uB4E4\uAE30',discover:'\uD569\uB958\uD560 \uD06C\uB8E8',mine:'\uB0B4\uAC00 \uD569\uB958\uD55C \uD06C\uB8E8',join:'\uD06C\uB8E8 \uCC38\uC5EC',leave:'\uD06C\uB8E8 \uB098\uAC00\uAE30',full:'\uBAA8\uC9D1 \uB9C8\uAC10',empty:'\uC544\uC9C1 \uD569\uB958\uD55C \uD06C\uB8E8\uAC00 \uC5C6\uC5B4\uC694.'};
const discovery: Crew[]=[
 {id:'demo-basketball',name:'\uCEA0\uD37C\uC2A4 \uB18D\uAD6C\uB2E8',description:'\uB18D\uAD6C\uB97C \uC88B\uC544\uD558\uB294 \uD559\uC6B0\uB4E4\uACFC \uB9E4\uC8FC \uCE5C\uC120 \uACBD\uAE30\uB97C \uC5F4\uC5B4\uC694.',visibility:'public',memberCount:8,capacity:12,rank:4,activityScore:76,tags:['\uB18D\uAD6C','\uC6B4\uB3D9','\uC8FC\uB9D0'],nextActivity:'\uD1A0\uC694\uC77C 16:00 · \uCCB4\uC721\uAD00',joined:false},
 {id:'demo-running',name:'\uC138\uC885 \uB7EC\uB2DD \uD06C\uB8E8',description:'\uCEA0\uD37C\uC2A4 \uC8FC\uBCC0\uC744 \uD568\uAED8 \uB2EC\uB9AC\uBA70 5KM\uBD80\uD130 \uCC9C\uCC9C\uD788 \uC2DC\uC791\uD574\uC694.',visibility:'public',memberCount:10,capacity:16,rank:6,activityScore:69,tags:['\uB7EC\uB2DD','5\uD0AC\uB85C','\uC544\uCE68'],nextActivity:'\uC77C\uC694\uC77C 08:00 · \uC815\uBB38',joined:false},
 {id:'demo-photo',name:'\uCEA0\uD37C\uC2A4 \uC0AC\uC9C4\uAC00\uB4E4',description:'\uD559\uAD50\uC758 \uACC4\uC808\uACFC \uC21C\uAC04\uC744 \uC0AC\uC9C4\uC73C\uB85C \uB0A8\uAE30\uB294 \uCD9C\uC0AC \uD06C\uB8E8\uC608\uC694.',visibility:'public',memberCount:6,capacity:10,rank:8,activityScore:63,tags:['\uC0AC\uC9C4','\uC0B0\uCC45','\uCE74\uBA54\uB77C'],nextActivity:'\uAE08\uC694\uC77C 18:30 · \uD638\uC218',joined:false},
 {id:'demo-band',name:'\uBC29\uACFC \uD6C4 \uBC34\uB4DC',description:'\uC218\uC5C5 \uD6C4 \uD568\uAED8 \uC5F0\uC8FC\uD558\uACE0 \uD559\uAE30\uB9D0 \uC18C\uADDC\uBAA8 \uACF5\uC5F0\uC744 \uC900\uBE44\uD574\uC694.',visibility:'public',memberCount:5,capacity:8,rank:10,activityScore:58,tags:['\uBC34\uB4DC','\uC74C\uC545','\uACF5\uC5F0'],nextActivity:'\uC218\uC694\uC77C 19:00 · \uC5F0\uC2B5\uC2E4',joined:false},
 {id:'demo-volunteer',name:'\uB530\uB73B\uD55C \uC190\uAE38',description:'\uC9C0\uC5ED \uC0AC\uD68C\uC640 \uD568\uAED8\uD558\uB294 \uC18C\uADDC\uBAA8 \uBD09\uC0AC \uD65C\uB3D9\uC744 \uAE30\uD68D\uD574\uC694.',visibility:'public',memberCount:9,capacity:14,rank:12,activityScore:55,tags:['\uBD09\uC0AC','\uC9C0\uC5ED','\uD568\uAED8'],nextActivity:'\uD1A0\uC694\uC77C 10:00 · \uBCF5\uC9C0\uAD00',joined:false},
 {id:'demo-hiking',name:'\uC8FC\uB9D0 \uB4F1\uC0B0\uB300',description:'\uC8FC\uB9D0\uB9C8\uB2E4 \uAC00\uAE4C\uC6B4 \uC0B0\uACFC \uB458\uB808\uAE38\uC744 \uCC3E\uC544 \uD568\uAED8 \uAC78\uC5B4\uC694.',visibility:'public',memberCount:7,capacity:12,rank:14,activityScore:51,tags:['\uB4F1\uC0B0','\uC790\uC5F0','\uC8FC\uB9D0'],nextActivity:'\uC77C\uC694\uC77C 09:00 · \uD130\uBBF8\uB110',joined:false}
];
export function CrewPage(){
 const{state,toggleCrewJoin}=useApp(),[tab,setTab]=useState<Tab>('crew'),[create,setCreate]=useState(false),[query,setQuery]=useState(''),[scope,setScope]=useState<'all'|'joined'>('joined'),[joinedDemo,setJoinedDemo]=useState<string[]>([]),[slide,setSlide]=useState(0);
 const available=discovery.map(c=>({...c,joined:joinedDemo.includes(c.id)}));
 const joinedCrews=[...state.crews.filter(c=>c.joined),...available.filter(c=>c.joined)];
 const source=scope==='all'?available.filter(c=>!c.joined):joinedCrews;
 const filtered=useMemo(()=>source.filter(c=>!query||[c.name,c.description,...c.tags].some(x=>x.toLowerCase().includes(query.toLowerCase()))),[query,scope,state.crews,joinedDemo]);
 const pages=Math.max(1,Math.ceil(filtered.length/4)),crews=filtered.slice(slide*4,slide*4+4);
 const toggle=(id:string)=>{setSlide(0);if(id.startsWith('demo-'))setJoinedDemo(list=>list.includes(id)?list.filter(x=>x!==id):[...list,id]);else toggleCrewJoin(id)};
 return <main className='crew-reference'>
  <header className='crew-reference-head'><div><h1>{K.title}</h1><p>{K.desc}</p></div><div className='crew-head-tools'><label><Search size={14}/><input value={query}onChange={e=>setQuery(e.target.value)}placeholder='Search crew, friends, keywords'/></label><button><Bell size={17}/><i/></button></div></header>
  <nav className='crew-reference-tabs'>{([['friends',K.friends],['crew',K.crew],['messages',K.messages]]as const).map(([id,label])=><button key={id}className={tab===id?'is-active':''}onClick={()=>setTab(id)}>{label}</button>)}</nav>
  {tab!=='crew'?<section className='crew-placeholder'><MessageCircle size={28}/><p>{K.empty}</p></section>:<>
   <section className='crew-action-grid'><article className='crew-action-banner crew-action-banner--join'><div><h2>{K.hello}</h2><p>{K.helloDesc}</p></div><button onClick={()=>{setScope('all');setSlide(0)}}><Users size={15}/>{K.joinCta}</button></article><article className='crew-action-banner crew-action-banner--create'><div><h2>{K.createTitle}</h2><p>{K.createDesc}</p></div><button onClick={()=>setCreate(true)}><Plus size={15}/>{K.make}</button></article></section>
   <section className='crew-reference-list'><header><div><h2>{scope==='all'?K.discover:K.mine}</h2><span>{filtered.length} CREWS · {slide+1}/{pages}</span></div><div><button className={scope==='all'?'is-active':''}onClick={()=>{setScope('all');setSlide(0)}}>ALL</button><button className={scope==='joined'?'is-active':''}onClick={()=>{setScope('joined');setSlide(0)}}>JOINED</button></div></header>
    <div className='crew-carousel'><button className='crew-carousel-arrow is-left'disabled={slide===0}onClick={()=>setSlide(x=>Math.max(0,x-1))}><ChevronLeft size={20}/></button><div className='crew-reference-grid'>{crews.map((crew,index)=><article key={crew.id}className={`crew-reference-card crew-reference-card--${index%4}`}>
     <div className='crew-card-cover'><span>{crew.name.slice(0,2).toUpperCase()}</span><b>#{crew.rank}</b></div>
     <div className='crew-card-info'><div className='crew-card-title'><div><h3>{crew.name}</h3><span>{crew.visibility==='public'?<Globe2 size={12}/>:<LockKeyhole size={12}/>} {crew.visibility.toUpperCase()}</span></div>{crew.joined&&<em>JOINED</em>}</div>
      <p>{crew.description}</p><div className='crew-card-tags'>{crew.tags.map(tag=><span key={tag}>#{tag}</span>)}</div>
      <div className='crew-card-meta'><span><Users size={13}/>{crew.memberCount}/{crew.capacity}</span><span><CalendarDays size={13}/>{crew.nextActivity}</span></div>
      <div className='crew-member-progress'><i style={{width:`${Math.min(100,crew.memberCount/crew.capacity*100)}%`}}/></div>
      <button className={crew.joined?'is-joined':''}disabled={!crew.joined&&crew.memberCount>=crew.capacity}onClick={()=>toggle(crew.id)}>{crew.joined?K.leave:crew.memberCount>=crew.capacity?K.full:K.join}</button>
     </div>
    </article>)}</div><button className='crew-carousel-arrow is-right'disabled={slide>=pages-1}onClick={()=>setSlide(x=>Math.min(pages-1,x+1))}><ChevronRight size={20}/></button></div>
   </section>
  </>}
  <CreateCrewModal open={create}onClose={()=>setCreate(false)}/>
 </main>
}
