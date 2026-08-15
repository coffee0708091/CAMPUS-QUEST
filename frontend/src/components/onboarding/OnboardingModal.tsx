import { ArrowLeft, ArrowRight, Check, Gamepad2, GraduationCap, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../../contexts/AppContext';
import type { UserProfile } from '../../types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * 시작 정보 입력 흐름입니다.
 * Study 비율이 60% 이상일 때 전공·취업 관련 항목을 한 단계 더 보여줍니다.
 * 기준값은 제품 정책에 따라 STUDY_DETAIL_THRESHOLD만 변경하면 됩니다.
 */
const STUDY_DETAIL_THRESHOLD = 60;

export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { profile: serverProfile, updateProfile } = useApp();
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState<UserProfile>(serverProfile);
  const [hobbyText, setHobbyText] = useState(profile.hobbies.join(', '));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setProfile(serverProfile);
    setHobbyText(serverProfile.hobbies.join(', '));
    setError('');
  }, [open, serverProfile]);

  const needsStudyDetails = profile.studyRatio >= STUDY_DETAIL_THRESHOLD;
  const totalSteps = needsStudyDetails ? 3 : 2;

  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setProfile((previous) => ({ ...previous, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await updateProfile({
        ...profile,
        hobbies: hobbyText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '시작 설정을 저장하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="CQ 시작하기"
      description="기본 프로필과 기록 기반 자가진단 기준을 설정합니다."
      width="lg"
      closeOnBackdrop={false}
    >
      <form onSubmit={handleSubmit}>
        <div className="onboarding-progress" aria-label={`${step}/${totalSteps} 단계`}>
          {Array.from({ length: totalSteps }).map((_, index) => (
            <span key={index} className={index + 1 <= step ? 'is-active' : ''} />
          ))}
        </div>

        {step === 1 && (
          <section className="onboarding-step">
            <div className="onboarding-step__intro">
              <span className="onboarding-step__icon">👋</span>
              <div>
                <h3>먼저 기본 정보를 알려주세요.</h3>
                <p>닉네임과 학교 정보는 프로필 및 활동 예시 구성에 사용됩니다.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field">
                <span>닉네임 *</span>
                <input
                  value={profile.nickname}
                  onChange={(event) => update('nickname', event.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>학년 *</span>
                <select
                  value={profile.grade}
                  onChange={(event) => update('grade', event.target.value)}
                >
                  <option>1학년</option>
                  <option>2학년</option>
                  <option>3학년</option>
                  <option>4학년</option>
                  <option>5학년</option>
                  <option>6학년</option>
                </select>
              </label>
              <label className="field">
                <span>학번 *</span>
                <input
                  value={profile.studentId}
                  onChange={(event) => update('studentId', event.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>학교</span>
                <input
                  value={profile.university}
                  onChange={(event) => update('university', event.target.value)}
                />
              </label>
              <label className="field field--wide">
                <span>취미 · 관심사 <small>(선택)</small></span>
                <input
                  value={hobbyText}
                  onChange={(event) => setHobbyText(event.target.value)}
                  placeholder="예: 사진, 러닝, 게임, 독서 (쉼표로 구분)"
                />
              </label>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="onboarding-step">
            <div className="onboarding-step__intro">
              <span className="onboarding-step__icon">⚖️</span>
              <div>
                <h3>지금 나의 Study / Play 비율은 어떤가요?</h3>
                <p>정답은 없습니다. 현재 생활에 가까운 비율을 선택하세요.</p>
              </div>
            </div>

            <div className="ratio-visual">
              <div className="ratio-visual__label ratio-visual__label--study">
                <GraduationCap size={24} />
                <strong>STUDY {profile.studyRatio}%</strong>
              </div>
              <div className="ratio-visual__bar">
                <div style={{ width: `${profile.studyRatio}%` }} />
              </div>
              <div className="ratio-visual__label ratio-visual__label--play">
                <Gamepad2 size={24} />
                <strong>PLAY {100 - profile.studyRatio}%</strong>
              </div>
            </div>

            <input
              className="ratio-slider"
              type="range"
              min="0"
              max="100"
              step="5"
              value={profile.studyRatio}
              onChange={(event) => update('studyRatio', Number(event.target.value))}
              aria-label="Study 비율"
            />

            <div className="ratio-presets">
              {[30, 50, 60, 70, 80].map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  className={profile.studyRatio === ratio ? 'is-active' : ''}
                  onClick={() => update('studyRatio', ratio)}
                >
                  {ratio}:{100 - ratio}
                </button>
              ))}
            </div>

            <div className="info-callout">
              <Sparkles size={18} />
              <span>
                STUDY가 {STUDY_DETAIL_THRESHOLD}% 이상이면 전공·취업 관련 정보를 추가로 받아 활동 예시를 구성합니다.
              </span>
            </div>
          </section>
        )}

        {step === 3 && needsStudyDetails && (
          <section className="onboarding-step">
            <div className="onboarding-step__intro">
              <span className="onboarding-step__icon">🎯</span>
              <div>
                <h3>학업과 진로 방향을 조금 더 알려주세요.</h3>
                <p>이 정보는 기록 기반 자가진단과 활동 아이디어 예시에 사용됩니다.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field field--wide">
                <span>전공</span>
                <input
                  value={profile.major}
                  onChange={(event) => update('major', event.target.value)}
                  placeholder="예: 컴퓨터공학과"
                />
              </label>
              <label className="field field--wide">
                <span>관심 직무 · 진로</span>
                <input
                  value={profile.careerInterest}
                  onChange={(event) => update('careerInterest', event.target.value)}
                  placeholder="예: 프론트엔드 개발, UX 엔지니어, 대학원"
                />
              </label>
              <label className="field field--wide">
                <span>한 줄 소개</span>
                <textarea
                  rows={3}
                  value={profile.bio}
                  onChange={(event) => update('bio', event.target.value)}
                  placeholder="어떤 경험을 쌓고 싶은지 자유롭게 적어주세요."
                />
              </label>
            </div>
          </section>
        )}

        <div className="onboarding-actions">
          <div>
            {step > 1 && (
              <Button
                type="button"
                variant="ghost"
                icon={<ArrowLeft size={17} />}
                onClick={() => setStep((value) => value - 1)}
              >
                이전
              </Button>
            )}
          </div>
          {step < totalSteps ? (
            <Button
              key="onboarding-next"
              type="button"
              icon={<ArrowRight size={17} />}
              onClick={() => setStep((value) => value + 1)}
              disabled={step === 1 && (!profile.nickname || !profile.studentId)}
            >
              다음
            </Button>
          ) : (
            <Button
              key="onboarding-submit"
              type="submit"
              icon={<Check size={17} />}
              disabled={submitting}
            >
              {submitting ? '저장 중…' : '시작하기'}
            </Button>
          )}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
