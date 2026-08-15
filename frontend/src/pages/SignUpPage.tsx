import { ArrowRight, Eye, EyeOff, GraduationCap, Hash, LockKeyhole, Mail, School, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import '../styles/signup.css';

const STUDY_CAREER_THRESHOLD = 60;

export function SignUpPage() {
  const { profile: defaultProfile, setCurrentPage } = useApp();
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState('1학년');
  const [studentId, setStudentId] = useState('');
  const [university, setUniversity] = useState('');
  const [studyRatio, setStudyRatio] = useState(60);
  const [careerInterest, setCareerInterest] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const needsCareerInterest = studyRatio >= STUDY_CAREER_THRESHOLD;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) return setError('이름을 2자 이상 입력해주세요.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('올바른 이메일을 입력해주세요.');
    if (!studentId.trim()) return setError('학번을 입력해주세요.');
    if (university.trim().length < 2) return setError('대학교 이름을 입력해주세요.');
    if (needsCareerInterest && careerInterest.trim().length < 2) return setError('취업 관련 관심 분야를 입력해주세요.');
    if (password.length < 8) return setError('비밀번호는 8자 이상이어야 합니다.');
    if (password !== confirm) return setError('비밀번호가 서로 일치하지 않습니다.');

    const profile = {
      ...defaultProfile,
      nickname: trimmedName,
      grade,
      studentId: studentId.trim(),
      university: university.trim(),
      studyRatio,
      careerInterest: needsCareerInterest ? careerInterest.trim() : '',
      rankingVisible: false,
    };
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const result = await signUp(email.trim(), password, profile);
      if (result.confirmationRequired) {
        setSuccess('인증 메일을 보냈습니다. 이메일 인증 후 로그인해주세요.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '회원가입하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className='signup-page'>
      <section className='signup-intro'>
        <span>CAMPUS QUEST</span>
        <h1>경험을 기록하고<br />나의 가능성을 발견하세요.</h1>
        <p>대학생활의 작은 활동도 업무역량과 진로를 만드는 중요한 경험이 됩니다.</p>
        <div><b>STUDY</b><i /><b>PLAY</b></div>
      </section>

      <section className='signup-card'>
        <header><span>WELCOME</span><h2>회원가입</h2><p>나에게 맞는 경험을 추천받기 위한 기본 정보를 입력해주세요.</p></header>
        <form onSubmit={submit} noValidate>
          <div className='signup-field-row'>
            <label><span>이름</span><div><UserRound size={17}/><input value={name} onChange={(event)=>setName(event.target.value)} placeholder='홍길동' autoComplete='name'/></div></label>
            <label><span>이메일 · 아이디</span><div><Mail size={17}/><input type='email' value={email} onChange={(event)=>setEmail(event.target.value)} placeholder='name@university.ac.kr' autoComplete='email'/></div></label>
          </div>
          <div className='signup-field-row signup-field-row--three'>
            <label><span>학년</span><div><GraduationCap size={17}/><select value={grade} onChange={(event)=>setGrade(event.target.value)}><option>1학년</option><option>2학년</option><option>3학년</option><option>4학년</option><option>5학년</option><option>6학년</option></select></div></label>
            <label><span>학번</span><div><Hash size={17}/><input value={studentId} onChange={(event)=>setStudentId(event.target.value)} placeholder='20260001' inputMode='numeric'/></div></label>
            <label><span>대학교 이름</span><div><School size={17}/><input value={university} onChange={(event)=>setUniversity(event.target.value)} placeholder='캠퍼스대학교'/></div></label>
          </div>

          <div className='signup-ratio'>
            <div className='signup-ratio-head'><span>관심 활동 비율</span><p><b>STUDY {studyRatio}%</b><b>PLAY {100-studyRatio}%</b></p></div>
            <input type='range' min='0' max='100' step='5' value={100-studyRatio} onChange={(event)=>setStudyRatio(100-Number(event.target.value))} aria-label='Study Play 비율'/>
            <small>슬라이더를 움직여 원하는 대학생활의 방향을 알려주세요.</small>
          </div>

          {needsCareerInterest&&<label className='signup-career'><span>취업 관련 관심 분야 <em>STUDY 60% 이상 필수</em></span><div><GraduationCap size={17}/><input value={careerInterest} onChange={(event)=>setCareerInterest(event.target.value)} placeholder='예: UX 디자인, 데이터 분석, 공기업'/></div></label>}

          <div className='signup-field-row'>
            <label><span>비밀번호</span><div><LockKeyhole size={17}/><input type={showPassword?'text':'password'} value={password} onChange={(event)=>setPassword(event.target.value)} placeholder='8자 이상 입력' autoComplete='new-password'/><button type='button' onClick={()=>setShowPassword((value)=>!value)} aria-label={showPassword?'비밀번호 숨기기':'비밀번호 보기'}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
            <label><span>비밀번호 확인</span><div><LockKeyhole size={17}/><input type={showPassword?'text':'password'} value={confirm} onChange={(event)=>setConfirm(event.target.value)} placeholder='비밀번호 다시 입력' autoComplete='new-password'/></div></label>
          </div>
          {error&&<p className='signup-error' role='alert'>{error}</p>}
          {success&&<p className='signup-success' role='status'>{success}</p>}
          <button className='signup-submit' type='submit' disabled={submitting}>{submitting?'가입 중…':'가입하고 시작하기'}<ArrowRight size={17}/></button>
          <button className='auth-switch' type='button' onClick={()=>setCurrentPage('login')}>이미 계정이 있나요? <strong>로그인</strong></button>
          <small>가입 정보는 Supabase Auth와 프로필에 저장됩니다.</small>
        </form>
      </section>
    </main>
  );
}
