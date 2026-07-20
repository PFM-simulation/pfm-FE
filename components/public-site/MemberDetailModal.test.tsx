import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { MemberDetailModal } from './MemberDetailModal';
import type { Member } from '@/types';

const member: Member = {
  id: 1,
  name: 'Ada Lovelace',
  position: 'Ph.D. Student',
  year: '2026',
  research_focus: 'PFM / Solidification',
  email: 'ada@example.com',
  image_url: '/members/ada.jpg',
  education: ['M.S. Materials Science'],
  awards: ['Best Research Award'],
};

describe('MemberDetailModal', () => {
  it('renders as an accessible dialog labelled by the member name and position', () => {
    render(<MemberDetailModal member={member} onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: member.name });

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(member.position)).toBeInTheDocument();
    expect(screen.getByText('PFM')).toBeInTheDocument();
    expect(screen.getByText('Solidification')).toBeInTheDocument();
  });

  it('calls onClose when Escape is pressed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<MemberDetailModal member={member} onClose={onClose} />);

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('returns focus to the exact opener after the controlled dialog closes', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [selectedMember, setSelectedMember] = useState<Member | null>(null);
      return (
        <>
          <button type="button" onClick={() => setSelectedMember(member)}>Ada 상세 열기</button>
          <button type="button">다른 작업</button>
          <MemberDetailModal member={selectedMember} onClose={() => setSelectedMember(null)} />
        </>
      );
    }

    render(<Harness />);

    const opener = screen.getByRole('button', { name: 'Ada 상세 열기' });
    await user.click(opener);
    expect(await screen.findByRole('dialog', { name: member.name })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('renders nothing when no member is selected', () => {
    render(<MemberDetailModal member={null} onClose={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
