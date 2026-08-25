'use client';

import {
  ProfessorProfile,
  type FacultyProfileContent,
} from '@/components/pages/public/ProfessorProfile';

interface EmeritusProfessorProfileProps {
  profile: FacultyProfileContent;
  nameHeadingLevel?: 'h1' | 'h2';
}

/**
 * Renders the professor profile contract for emeritus professors while keeping
 * the professor-only career timeline out of the public emeritus page.
 */
export function EmeritusProfessorProfile({
  profile,
  nameHeadingLevel = 'h2',
}: EmeritusProfessorProfileProps) {
  const profileWithoutCareer = { ...profile };
  delete profileWithoutCareer.experience;

  return (
    <ProfessorProfile
      profile={profileWithoutCareer}
      nameHeadingLevel={nameHeadingLevel}
    />
  );
}
