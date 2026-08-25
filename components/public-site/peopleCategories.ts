export interface MemberGroupDefinition {
  position: string;
  labelKey: string;
  groupLabelKey: string;
}

export const MEMBER_GROUPS: MemberGroupDefinition[] = [
  {
    position: 'Research Professor',
    labelKey: 'members.position.researchProfessor',
    groupLabelKey: 'members.group.researchProfessors',
  },
  {
    position: 'Postdoctoral Researcher',
    labelKey: 'members.position.postdoctoralResearcher',
    groupLabelKey: 'members.group.postdoctoralResearchers',
  },
  {
    position: 'Researcher',
    labelKey: 'members.position.researcher',
    groupLabelKey: 'members.group.researchers',
  },
  {
    position: 'Ph.D. Student',
    labelKey: 'members.position.phdStudent',
    groupLabelKey: 'members.group.phdStudents',
  },
  {
    position: 'M.S. Student',
    labelKey: 'members.position.msStudent',
    groupLabelKey: 'members.group.msStudents',
  },
  {
    position: 'Undergraduate Student',
    labelKey: 'members.position.undergraduateStudent',
    groupLabelKey: 'members.group.undergraduateStudents',
  },
];

export function getMemberPositionLabel(
  position: string,
  translate: (key: string) => string,
): string {
  const group = MEMBER_GROUPS.find((item) => item.position === position);
  return group ? translate(group.labelKey) : position;
}

export interface AlumniGroupDefinition {
  key: string;
  categoryLabelKey: string;
  groupLabelKey: string;
  matches: (degree: string) => boolean;
}

export const ALUMNI_GROUPS: AlumniGroupDefinition[] = [
  {
    key: 'Research Professor',
    categoryLabelKey: 'alumni.category.researchProfessor',
    groupLabelKey: 'alumni.group.researchProfessors',
    matches: (degree) => degree.trim() === 'Research Professor',
  },
  {
    key: 'Ph.D.',
    categoryLabelKey: 'alumni.category.phd',
    groupLabelKey: 'alumni.group.doctoral',
    matches: (degree) => degree.includes('Ph.D.'),
  },
  {
    key: 'M.S.',
    categoryLabelKey: 'alumni.category.ms',
    groupLabelKey: 'alumni.group.masters',
    matches: (degree) => degree.includes('M.S.'),
  },
];

export function getAlumniCategoryLabel(
  degree: string,
  translate: (key: string) => string,
): string {
  const group = ALUMNI_GROUPS.find((item) => item.matches(degree));
  return group ? translate(group.categoryLabelKey) : degree;
}
