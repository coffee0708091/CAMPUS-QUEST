import{ArrowLeft,ImagePlus,LockKeyhole,Plus,Users}from'lucide-react';
import{useState,type ChangeEvent,type FormEvent}from'react';
import{useApp}from'../../contexts/AppContext';
import type{ActivityCategory,Visibility}from'../../types';
import{Modal}from'../common/Modal';
const K={title:'\uACBD\uD5D8 \uAE30\uB85D',desc:'\uC0AC\uC18C\uD55C \uACBD\uD5D8\uC774 \uB098\uC758 \uC131\uC7A5\uC744 \uC99D\uBA85\uD574\uC694.',info:'\uAE30\uBCF8 \uC815\uBCF4',infoDesc:'\uD65C\uB3D9\uC744 \uB5A0\uC62C\uB9B4 \uC218 \uC788\uB3C4\uB85D \uD575\uC2EC \uB0B4\uC6A9\uC744 \uC791\uC131\uD574\uC8FC\uC138\uC694.',name:'\uC81C\uBAA9',kind:'\uD65C\uB3D9 \uC720\uD615',date:'\uD65C\uB3D9 \uB0A0\uC9DC',scope:'\uACF5\uAC1C \uBC94\uC704',detail:'\uACBD\uD5D8 \uB0B4\uC6A9',photo:'\uC0AC\uC9C4 \uCD94\uAC00',photoDesc:'\uD65C\uB3D9 \uC0AC\uC9C4\uC744 \uCD94\uAC00\uD574 \uAE30\uB85D\uC744 \uB354 \uC0DD\uC0DD\uD558\uAC8C \uB0A8\uACA8\uBCF4\uC138\uC694.',pick:'\uC0AC\uC9C4\uC744 \uB4DC\uB798\uADF8\uD558\uAC70\uB098 \uD074\uB9AD\uD574 \uCD94\uAC00',cancel:'\uCDE8\uC18C',save:'\uACBD\uD5D8 \uAE30\uB85D\uD558\uAE30'};
const categories:Array<{label:string,value:ActivityCategory}>=[['STUDY','study'],['PLAY','play'],['CREW','community'],['PROJECT','project'],['CAREER','career']].map(([label,value])=>({label,value:value as ActivityCategory}));
const accent:Record<ActivityCategory,string>={study:'blue',play:'orange',community:'amber',project:'indigo',career:'green'};
export function ExperienceCardModal({open,onClose}:{open:boolean,onClose:()=>void}){
 const{addExperience}=useApp(),[title,setTitle]=useState(''),[category,setCategory]=useState<ActivityCategory>('study'),[date,setDate]=useState(new Date().toISOString().slice(0,10)),[detail,setDetail]=useState(''),[visibility,setVisibility]=useState<Visibility>('private'),[fileName,setFileName]=useState(''),[preview,setPreview]=useState('');
 const pick=(e:ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0];if(!file)return;setFileName(file.name);const reader=new FileReader();reader.onload=()=>setPreview(String(reader.result));reader.readAsDataURL(file)};
 const submit=(e:FormEvent)=>{e.preventDefault();const clean=detail.trim();if(!title.trim()||!clean)return;addExperience({title:title.trim(),category,date,detail:clean,summary:clean.length>72?`${clean.slice(0,72)}...`:clean,evidenceName:fileName||undefined,points:fileName?30:20,visibility,accent:accent[category]});setTitle('');setDetail('');setFileName('');setPreview('');onClose()};
 return <Modal open={open}onClose={onClose}title={K.title}description={K.desc}width='lg'>
  <form className='experience-entry-form'onSubmit={submit}>
   <section className='experience-form-card experience-form-main'><div className='experience-form-heading'><h3>{K.info}</h3><p>{K.infoDesc}</p></div>
    <label className='experience-field'><span>{K.name}</span><input value={title}onChange={e=>setTitle(e.target.value)}placeholder='e.g. Campus design club exhibition'required/></label>
    <div className='experience-field'><span>{K.kind}</span><div className='experience-category-pills'>{categories.map(item=><button type='button'key={item.value}className={category===item.value?'is-active':''}onClick={()=>setCategory(item.value)}>{item.label}</button>)}</div></div>
    <div className='experience-field-row'><label className='experience-field'><span>{K.date}</span><input type='date'value={date}onChange={e=>setDate(e.target.value)}required/></label>
     <div className='experience-field'><span>{K.scope}</span><div className='experience-visibility'><button type='button'className={visibility==='private'?'is-active':''}onClick={()=>setVisibility('private')}><LockKeyhole size={13}/>PRIVATE</button><button type='button'className={visibility==='public'?'is-active':''}onClick={()=>setVisibility('public')}><Users size={13}/>PUBLIC</button></div></div>
    </div>
    <label className='experience-field'><span>{K.detail}</span><textarea value={detail}onChange={e=>setDetail(e.target.value)}rows={5}required/></label>
   </section>
   <section className='experience-form-card experience-photo-card'><div className='experience-form-heading'><h3>{K.photo}</h3><p>{K.photoDesc}</p></div>
    <label className={`experience-photo-drop ${preview?'has-preview':''}`}>{preview?<img src={preview}alt='preview'/>:<><ImagePlus size={28}/><strong>{K.pick}</strong></>}<input type='file'accept='image/*'onChange={pick}/></label>
    {fileName&&<p className='experience-file-name'>{fileName}</p>}
    <button type='button'className='experience-photo-add'onClick={()=>document.querySelector<HTMLInputElement>('.experience-photo-drop input')?.click()}><Plus size={14}/>{K.photo}</button>
   </section>
   <footer className='experience-form-actions'><button type='button'onClick={onClose}><ArrowLeft size={15}/>{K.cancel}</button><button type='submit'>{K.save}</button></footer>
  </form>
 </Modal>
}
