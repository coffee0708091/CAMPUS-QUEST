import type { AppState } from '../types';

export const defaultState: AppState = {
  profile: {
    nickname: 'CampusQuester',
    hobbies: [],
    grade: '1학년',
    studentId: '',
    studyRatio: 60,
    major: '',
    careerInterest: '',
    university: '',
    bio: '',
    rankingVisible: false,
  },
  experiences: [],
  crews: [],
  goals: [],
};
