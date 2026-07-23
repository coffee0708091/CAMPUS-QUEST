import { useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../../contexts/AuthContext';

export function AuthGate({ children }: { children: ReactNode }) {
  const { configured, loading, user, signIn, signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  if (loading) {
    return <main className="auth-gate"><p>로그인 상태를 확인하고 있습니다.</p></main>;
  }
  if (!configured) {
    return (
      <main className="auth-gate">
        <section className="auth-card">
          <span className="brand-mark">C<span>•</span>Q</span>
          <h1>Supabase 연결이 필요합니다.</h1>
          <p><code>frontend/.env</code>에 공개 프로젝트 URL과 anon key를 입력해주세요.</p>
          <pre>VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...</pre>
        </section>
      </main>
    );
  }
  if (user) return children;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password);
      } else {
        const { confirmationRequired } = await signUp(email.trim(), password);
        setMessage(
          confirmationRequired
            ? '확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.'
            : '가입과 로그인이 완료되었습니다.',
        );
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '인증에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-gate">
      <form className="auth-card" onSubmit={submit}>
        <span className="brand-mark">C<span>•</span>Q</span>
        <h1>{mode === 'signin' ? 'Campus Quest 로그인' : 'Campus Quest 시작하기'}</h1>
        <p>
          {mode === 'signin'
            ? '기록과 증빙은 로그인한 본인만 볼 수 있습니다.'
            : '등록된 학교 이메일을 확인하면 가입 보상 10장이 한 번 지급됩니다.'}
        </p>
        <label className="field">
          <span>{mode === 'signup' ? '학교 이메일' : '이메일'}</span>
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {message && <p className="auth-message" role="status">{message}</p>}
        <button className="record-submit" type="submit" disabled={submitting}>
          {submitting ? '처리 중…' : mode === 'signin' ? '로그인' : '가입하기'}
        </button>
        <button
          className="auth-mode-button"
          type="button"
          onClick={() => setMode((current) => current === 'signin' ? 'signup' : 'signin')}
        >
          {mode === 'signin' ? '처음이라면 가입하기' : '이미 계정이 있다면 로그인'}
        </button>
      </form>
    </main>
  );
}
