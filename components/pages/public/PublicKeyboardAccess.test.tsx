import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AlumniPage } from './AlumniPage';
import { MembersPage } from './MembersPage';

const cmsMocks = vi.hoisted(() => ({
  collectAllCmsRecords: vi.fn(),
}));

vi.mock('@/lib/api/cms', () => cmsMocks);

vi.mock('@/components/public-site/ScrollAnimation', () => ({
  ScrollAnimation: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/providers/LanguageProvider', () => ({
  useLanguage: () => ({
    language: 'en',
    t: (key: string) => key,
  }),
}));

const members = [
  {
    id: 1,
    name: 'Ada Lovelace',
    position: 'Ph.D. Student',
    year: '2026',
    research_focus: 'Phase field / Solidification',
    email: 'ada@example.com',
    education: ['M.S. Materials Science'],
    awards: [],
  },
  {
    id: 2,
    name: 'Grace Hopper',
    position: 'M.S. Student',
    year: '2027',
    research_focus: 'Simulation',
    email: 'grace@example.com',
    education: [],
    awards: [],
  },
];

const alumni = [
  {
    id: 10,
    name: 'Katherine Johnson',
    degree: 'Ph.D.',
    thesis: 'Computational materials',
    current_position: 'Researcher',
    achievements: [],
    graduation_year: '2024',
  },
  {
    id: 11,
    name: 'Dorothy Vaughan',
    degree: 'M.S.',
    thesis: null,
    current_position: null,
    achievements: [],
    graduation_year: '2023',
  },
];

describe('public people page keyboard access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes member filters and detail cards as keyboard-operable buttons', async () => {
    const user = userEvent.setup();
    cmsMocks.collectAllCmsRecords.mockResolvedValue(members);

    render(<MembersPage />);

    const filter = await screen.findByRole('button', { name: /1 Ph\.D\./ });
    expect(filter).toHaveAttribute('aria-pressed', 'false');

    filter.focus();
    await user.keyboard('{Enter}');
    expect(filter).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { name: 'M.S. Students' })).not.toBeInTheDocument();

    const memberButton = screen.getByRole('button', { name: 'Ada Lovelace 상세 정보 열기' });
    expect(memberButton).toHaveAttribute('aria-haspopup', 'dialog');

    memberButton.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Ada Lovelace' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('toggles alumni filters with standard button semantics and pressed state', async () => {
    const user = userEvent.setup();
    cmsMocks.collectAllCmsRecords.mockResolvedValue(alumni);

    render(<AlumniPage />);

    const doctoralFilter = await screen.findByRole('button', { name: /1 Ph\.D\. Alumni/ });
    expect(doctoralFilter).toHaveAttribute('aria-pressed', 'false');

    doctoralFilter.focus();
    await user.keyboard(' ');

    expect(doctoralFilter).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'Doctoral Alumni (Ph.D.)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: "Master's Alumni (M.S.)" })).not.toBeInTheDocument();
  });
});
