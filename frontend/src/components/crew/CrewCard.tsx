import { Globe2, LockKeyhole, Trophy, Users } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { Crew } from '../../types';
import { Button } from '../common/Button';
import { ProgressBar } from '../common/ProgressBar';

export function CrewCard({ crew }: { crew: Crew }) {
  const { toggleCrewJoin } = useApp();

  return (
    <article className={`crew-card ${crew.joined ? 'is-joined' : ''}`}>
      <div className="crew-card__cover">
        <span>{crew.name.slice(0, 2).toUpperCase()}</span>
        <div className="crew-card__rank">
          <Trophy size={14} /> {crew.rank}위
        </div>
      </div>
      <div className="crew-card__body">
        <div className="crew-card__title-row">
          <div>
            <h3>{crew.name}</h3>
            <span className="crew-card__visibility">
              {crew.visibility === 'public' ? <Globe2 size={14} /> : <LockKeyhole size={14} />}
              {crew.visibility === 'public' ? '공개 크루' : '비공개 크루'}
            </span>
          </div>
          {crew.joined && <span className="joined-badge">참여 중</span>}
        </div>
        <p>{crew.description}</p>
        <div className="tag-row">
          {crew.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
        <div className="crew-card__members">
          <Users size={16} />
          <span>
            {crew.memberCount}/{crew.capacity}명
          </span>
          <ProgressBar value={crew.memberCount} max={crew.capacity} compact tone="orange" />
        </div>
        <div className="crew-card__next">
          <span>다음 활동</span>
          <strong>{crew.nextActivity}</strong>
        </div>
        <Button
          variant={crew.joined ? 'secondary' : 'primary'}
          onClick={() => toggleCrewJoin(crew.id)}
          disabled={!crew.joined && crew.memberCount >= crew.capacity}
        >
          {crew.joined ? '크루 나가기' : crew.memberCount >= crew.capacity ? '모집 마감' : '크루 참여'}
        </Button>
      </div>
    </article>
  );
}
