import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import '../styles/signup.css';

export function LoginPage() {
  const { setCurrentPage } = useApp();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('올바른 이메일을 입력해주세요.');
    if (!password) return setError('비밀번호를 입력해주세요.');
    setSubmitting(true);
    setError('');
    try {
      await signIn(email.trim(), password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '로그인하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className='signup-page login-page'>
      <section className='signup-intro'>
        <span>CAMPUS QUEST</span>
        <h1>다시 만난 경험에서<br />성장을 이어가세요.</h1>
        <p>저장된 계정으로 로그인하고 나의 아카이브와 Pathways를 계속 확인해보세요.</p>
        <div><b>STUDY</b><i /><b>PLAY</b></div>
      </section>
      <section className='signup-card login-card'>
        <header><span>WELCOME BACK</span><h2>로그인</h2><p>회원가입할 때 사용한 이메일과 비밀번호를 입력해주세요.</p></header>
        <form onSubmit={submit} noValidate>
          <label><span>이메일 · 아이디</span><div><Mail size={17}/><input type='email' value={email} onChange={(event)=>setEmail(event.target.value)} placeholder='name@university.ac.kr' autoComplete='email'/></div></label>
          <label><span>비밀번호</span><div><LockKeyhole size={17}/><input type={showPassword?'text':'password'} value={password} onChange={(event)=>setPassword(event.target.value)} placeholder='비밀번호 입력' autoComplete='current-password'/><button type='button' onClick={()=>setShowPassword((value)=>!value)} aria-label={showPassword?'비밀번호 숨기기':'비밀번호 보기'}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
          {error&&<p className='signup-error' role='alert'>{error}</p>}
          <button className='signup-submit' type='submit' disabled={submitting}>{submitting?'로그인 중…':'로그인'}<ArrowRight size={17}/></button>
          <button className='auth-switch' type='button' onClick={()=>setCurrentPage('signup')}>아직 계정이 없나요? <strong>회원가입</strong></button>
          <small>계정과 경험 데이터는 Supabase에 안전하게 저장됩니다.</small>
        </form>
      </section>
    </main>
  );
}
