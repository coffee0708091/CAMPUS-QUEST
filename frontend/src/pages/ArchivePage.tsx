import{BookOpen,ChevronRight,FileText,Gamepad2,Plus,Users}from'lucide-react';
import{useState}from'react';
import{useApp}from'../contexts/AppContext';
import{ArchiveAllView}from'../components/archive/ArchiveAllView';
import type{ActivityCategory}from'../types';
import'../styles/archive-reference.css';
import{archiveSamples}from'../data/archiveSamples';
const K={title:'\uC544\uCE74\uC774\uBE0C',desc:'\uB098\uC758 \uACBD\uD5D8\uACFC \uD65C\uB3D9\uC744 \uD55C\uACF3\uC5D0\uC11C \uCC28\uACE1\uCC28\uACE1 \uAE30\uB85D\uD574\uC694.',add:'\uC0C8 \uACBD\uD5D8 \uAE30\uB85D',all:'\uC804\uCCB4 \uACBD\uD5D8',pub:'\uACF5\uAC1C \uAE30\uB85D',point:'\uB204\uC801 \uD3EC\uC778\uD2B8',recent:'\uCD5C\uADFC \uD65C\uB3D9 \uAE30\uB85D',recentDesc:'\uCD5C\uADFC\uC5D0 \uC313\uC740 \uACBD\uD5D8\uC744 \uD655\uC778\uD574 \uBCF4\uC138\uC694.',view:'\uC804\uCCB4\uBCF4\uAE30',by:'\uD65C\uB3D9\uBCC4 \uC544\uCE74\uC774\uBE0C',month:'\uC774\uBC88 \uB2EC \uAE30\uB85D',goal:'\uC870\uAE08\uB9CC \uB354 \uAE30\uB85D\uD558\uBA74 \uC774\uBC88 \uB2EC \uBAA9\uD45C\uB97C \uB2EC\uC131\uD574\uC694!',note:'\uC790\uB8CC\uB97C \uCCA8\uBD80\uD558\uBA74 \uB354 \uD48D\uC131\uD55C \uAE30\uB85D\uC774 \uB3FC\uC694.'};
const filters:Array<{label:string,value:'all'|ActivityCategory}>=[['ALL','all'],['STUDY','study'],['PLAY','play'],['CREW','community'],['PROJECT','project'],['CAREER','career']].map(([label,value])=>({label,value:value as'all'|ActivityCategory}));
const icons={study:BookOpen,play:Gamepad2,community:Users,project:FileText,career:FileText};
export function ArchivePage(){
 const{state,setExperienceModalOpen}=useApp(),[filter,setFilter]=useState<'all'|ActivityCategory>('all'),[showAll,setShowAll]=useState(false);
 const cards=state.experiences.filter(x=>filter==='all'||x.category===filter),pub=state.experiences.filter(x=>x.visibility==='public').length,points=state.experiences.reduce((n,x)=>n+x.points,0);
 if(showAll)return <ArchiveAllView cards={[...archiveSamples,...state.experiences]}onBack={()=>setShowAll(false)}onAdd={()=>setExperienceModalOpen(true)}/>;
 return <div className='archive-reference-page'><section className='archive-reference-panel'>
  <header className='archive-reference-heading'><div><p>MY ACTIVITY</p><h1>{K.title}</h1><span>{K.desc}</span></div><button className='archive-add-button'onClick={()=>setExperienceModalOpen(true)}><Plus size={15}/>{K.add}</button></header>
  <div className='archive-stat-grid'><article><span>{K.all}</span><strong>{state.experiences.length}<small>items</small></strong></article><article><span>{K.pub}</span><strong>{pub}<small>items</small></strong></article><article><span>{K.point}</span><strong>{points}<small>P</small></strong></article></div>
  <div className='archive-reference-content'><section className='archive-recent-section'>
   <div className='archive-section-title'><div><h2>{K.recent}</h2><p>{K.recentDesc}</p></div><button onClick={()=>setShowAll(true)}>{K.view}<ChevronRight size={13}/></button></div>
   <div className='archive-activity-list'>{cards.slice(0,3).map(card=>{const Icon=icons[card.category];return <article key={card.id}className={`archive-activity archive-activity--${card.category}`}><div className='archive-activity-icon'><Icon size={17}/></div><div className='archive-activity-copy'><div><span>{card.category.toUpperCase()}</span><time>{card.date.replaceAll('-','.')}</time></div><h3>{card.title}</h3><p>{card.summary}</p></div><strong>+{card.points}P</strong><ChevronRight className='archive-activity-arrow'size={15}/></article>})}</div>
  </section><aside className='archive-side-column'><section className='archive-filter-card'><div className='archive-section-title'><h2>{K.by}</h2></div><div className='archive-filter-list'>{filters.map(item=><button key={item.value}className={filter===item.value?'is-active':''}onClick={()=>setFilter(item.value)}><span>{item.label}</span><strong>{item.value==='all'?state.experiences.length:state.experiences.filter(x=>x.category===item.value).length}</strong></button>)}</div></section>
  <section className='archive-progress-card'><div className='archive-progress-heading'><span>{K.month}</span><strong>4 / 6</strong></div><div className='archive-progress-track'><i/></div><p>{K.goal}</p><div className='archive-evidence-note'><FileText size={14}/>{K.note}</div></section></aside></div>
 </section></div>
}
