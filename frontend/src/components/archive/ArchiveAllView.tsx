import{ArrowLeft,BookOpen,Code2,Gamepad2,Grid2X2,Users}from'lucide-react';
import{useMemo,useState}from'react';
import type{ActivityCategory,ExperienceCard}from'../../types';
import{ArchiveDetailView}from'./ArchiveDetailView';
const tabs:Array<{label:string,value:'all'|ActivityCategory}>=[['ALL','all'],['PLAY','play'],['STUDY','study'],['CREW','community'],['PROJECT','project'],['CAREER','career']].map(([label,value])=>({label,value:value as'all'|ActivityCategory}));
const icons={study:BookOpen,play:Gamepad2,community:Users,project:Code2,career:Code2};
const K={back:'\uC544\uCE74\uC774\uBE0C',newest:'\uCD5C\uC2E0\uC21C',oldest:'\uC624\uB798\uB41C\uC21C',empty:'\uD574\uB2F9 \uD65C\uB3D9 \uAE30\uB85D\uC774 \uC5C6\uC5B4\uC694.'};
export function ArchiveAllView({cards,onBack,onAdd}:{cards:ExperienceCard[];onBack:()=>void;onAdd:()=>void}){
 const[filter,setFilter]=useState<'all'|ActivityCategory>('all'),[sort,setSort]=useState('new'),[selected,setSelected]=useState<ExperienceCard|null>(null);
 const shown=useMemo(()=>cards.filter(x=>filter==='all'||x.category===filter).sort((a,b)=>sort==='new'?b.date.localeCompare(a.date):a.date.localeCompare(b.date)),[cards,filter,sort]);
 if(selected)return <ArchiveDetailView card={selected}onBack={()=>setSelected(null)}onAdd={onAdd}/>;
 return <div className='archive-gallery-page'><section className='archive-gallery-panel'>
  <div className='archive-gallery-top'><button className='archive-gallery-back'onClick={onBack}><ArrowLeft size={14}/>{K.back}</button><div className='archive-gallery-tabs'>{tabs.map(tab=><button key={tab.value}className={filter===tab.value?'is-active':''}onClick={()=>setFilter(tab.value)}>{tab.label}</button>)}</div><div className='archive-gallery-tools'><select value={sort}onChange={e=>setSort(e.target.value)}><option value='new'>{K.newest}</option><option value='old'>{K.oldest}</option></select><button aria-label='grid'><Grid2X2 size={16}/></button></div></div>
  {!shown.length?<p className='archive-gallery-empty'>{K.empty}</p>:<div className='archive-gallery-grid'>{shown.map((card,index)=>{const Icon=icons[card.category];return <article key={card.id}className={`archive-gallery-card archive-gallery-card--${card.category}`}onClick={()=>setSelected(card)}tabIndex={0}onKeyDown={e=>{if(e.key==='Enter')setSelected(card)}}>
   <div className='archive-gallery-visual'><div className='archive-gallery-art'><Icon size={30}/><span>{String(index+1).padStart(2,'0')}</span></div></div>
   <div className='archive-gallery-copy'><div><span>{card.category.toUpperCase()}</span><time>{card.date.replaceAll('-','.')}</time></div><h3>{card.title}</h3><p>{card.summary}</p><footer><strong>+{card.points}P</strong><span>{card.visibility==='public'?'PUBLIC':'PRIVATE'}</span></footer></div>
  </article>})}</div>}
 </section></div>
}
