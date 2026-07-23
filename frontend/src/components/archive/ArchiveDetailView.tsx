import{ArrowLeft,CalendarDays,FileText,LockKeyhole,MoreVertical,Plus,Share2,UserRound}from'lucide-react';
import type{ExperienceCard}from'../../types';
const labels={study:'STUDY',play:'PLAY',community:'CREW',project:'PROJECT',career:'CAREER'};
const K={back:'\uBAA9\uB85D\uC73C\uB85C \uB3CC\uC544\uAC00\uAE30',add:'\uC0C8 \uACBD\uD5D8 \uAE30\uB85D',hero:'\uB300\uD45C \uC0AC\uC9C4',about:'\uACBD\uD5D8 \uC774\uC57C\uAE30',learn:'\uC774 \uACBD\uD5D8\uC73C\uB85C \uBC30\uC6B4 \uC810',evidence:'\uCCA8\uBD80 \uC790\uB8CC',author:'\uCC44\uC6D0'};
export function ArchiveDetailView({card,onBack,onAdd}:{card:ExperienceCard;onBack:()=>void;onAdd:()=>void}){
 const tag=labels[card.category];
 return <div className={`archive-detail-page archive-detail--${card.category}`}>
  <div className='archive-detail-nav'><button onClick={onBack}><ArrowLeft size={15}/>{K.back}</button><button className='archive-detail-add'onClick={onAdd}><Plus size={15}/>{K.add}</button></div>
  <main className='archive-detail-layout'>
   <aside className='archive-detail-hero'><div className='archive-detail-photo'><span>{K.hero}</span><strong>{tag}</strong><i/></div><div className='archive-detail-points'><span>EXPERIENCE POINT</span><strong>+{card.points}P</strong></div></aside>
   <article className='archive-detail-card'>
    <header><div className='archive-detail-meta'><span>{tag}</span><time><CalendarDays size={12}/>{card.date.replaceAll('-','.')}</time><i/><span><UserRound size={12}/>{K.author}</span></div><button aria-label='more'><MoreVertical size={18}/></button></header>
    <h1>{card.title}</h1><p className='archive-detail-lead'>{card.summary}</p>
    <section><h2>{K.about}</h2><p>{card.detail}</p></section>
    <section className='archive-detail-learning'><h2>{K.learn}</h2><p>{card.summary}</p><div><span>#{tag.toLowerCase()}</span><span>#campusquest</span><span>#experience</span></div></section>
    <section className='archive-detail-evidence'><h2>{K.evidence}</h2>{card.evidenceName?<div><FileText size={18}/><span>{card.evidenceName}</span><button><Share2 size={14}/></button></div>:<p>NO ATTACHMENT</p>}</section>
    <footer><span>{card.visibility==='public'?<Share2 size={13}/>:<LockKeyhole size={13}/>} {card.visibility.toUpperCase()}</span><strong>{tag} ARCHIVE</strong></footer>
   </article>
  </main>
 </div>
}
