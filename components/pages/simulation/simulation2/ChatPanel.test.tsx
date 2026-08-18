import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatPanel } from './ChatPanel';

type ChatPanelProps = ComponentProps<typeof ChatPanel>;

const baseWorkflow: ChatPanelProps['workflow'] = {
  chatSessionId: null,
  currentStep: '',
  error: null,
  errorDetails: null,
  events: [],
  missingFields: [],
  progress: 0,
  stage: 'idle',
};

function createProps(overrides: Partial<ChatPanelProps> = {}): ChatPanelProps {
  return {
    className: 'h-full',
    isActive: true,
    messages: [
      {
        id: 'message-1',
        role: 'assistant',
        content: 'Ready to configure the simulation.',
        timestamp: new Date('2026-07-15T00:00:00.000Z'),
      },
    ],
    isWorkflowActive: true,
    displayNickname: 'Researcher',
    examplePrompts: [],
    isLoading: false,
    isStartSimulationPending: false,
    isAwaitingAssistantResponse: false,
    workflow: baseWorkflow,
    displayMissingFields: [],
    needsLlmValidationReview: false,
    globalError: null,
    input: '',
    onInputChange: vi.fn(),
    currentSession: null,
    isBackendActionPending: false,
    onDeletedSession: vi.fn(),
    onRenamedSession: vi.fn(),
    onSendMessage: vi.fn(),
    onRestoreFailedMessage: vi.fn(),
    canShowStartSimulationNotice: false,
    onStartSimulation: vi.fn(),
    canStopJob: false,
    isStopJobDisabled: false,
    stopJobButtonTitle: '',
    stopJobButtonLabel: '',
    isCancelJobPending: false,
    onStopWorkflow: vi.fn(),
    canShowOpenViz: false,
    canOpenViz: false,
    openVizButtonTitle: '',
    isOpenVizPending: false,
    onOpenLatestResultVisualization: vi.fn(),
    canCloseViz: false,
    isCloseVizPending: false,
    onCloseCurrentVisualization: vi.fn(),
    canRateAssistantMessages: false,
    onShowParameters: vi.fn(),
    ...overrides,
  };
}

describe('ChatPanel', () => {
  const scrollTo = vi.fn();

  beforeEach(() => {
    scrollTo.mockReset();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
  });

  it('shows missing fields while chatting and opens Parameters from a touch-sized action', () => {
    const onShowParameters = vi.fn();

    render(
      <ChatPanel
        {...createProps({
          workflow: {
            ...baseWorkflow,
            stage: 'chatting',
            missingFields: ['alloySystem'],
          },
          displayMissingFields: ['Alloy system'],
          onShowParameters,
        })}
      />,
    );

    expect(screen.getByText('누락된 파라미터: Alloy system')).toBeInTheDocument();
    const parametersButton = screen.getByRole('button', { name: 'Parameters 열기' });
    expect(parametersButton).toHaveClass('min-h-11');

    fireEvent.click(parametersButton);

    expect(onShowParameters).toHaveBeenCalledTimes(1);
  });

  it.each(['queued', 'running'] as const)(
    'does not show validation-review missing fields after the workflow reaches %s',
    (stage) => {
      render(
        <ChatPanel
          {...createProps({
            workflow: {
              ...baseWorkflow,
              stage,
              missingFields: ['llm_validation_review'],
            },
            needsLlmValidationReview: true,
          })}
        />,
      );

      expect(screen.queryByText('파라미터 검토가 필요합니다')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Parameters 열기' })).not.toBeInTheDocument();
    },
  );

  it('shows the initial start notice only while its contextual gate is open', () => {
    const props = createProps({ canShowStartSimulationNotice: true });
    const { rerender } = render(<ChatPanel {...props} />);

    expect(screen.getByRole('button', { name: 'Start simulation' })).toBeInTheDocument();

    rerender(<ChatPanel {...props} canShowStartSimulationNotice={false} />);

    expect(screen.queryByRole('button', { name: 'Start simulation' })).not.toBeInTheDocument();
  });

  it('labels the composer from translations', () => {
    render(<ChatPanel {...createProps()} />);

    expect(screen.getByRole('textbox', { name: 'Simulation request message' })).toHaveAttribute(
      'placeholder',
      'Enter the alloy and conditions to simulate (e.g. equiaxed solidification of Al-Si 7% alloy)',
    );
  });

  it('shows explicit outgoing delivery states and restores an unconfirmed message as a draft', () => {
    const onRestoreFailedMessage = vi.fn();
    const failedMessage = {
      clientId: 'local-failed',
      role: 'user' as const,
      content: 'Unconfirmed simulation request',
      timestamp: new Date('2026-07-15T00:02:00.000Z'),
      deliveryStatus: 'failed' as const,
      deliveryError: 'network timeout',
    };

    render(
      <ChatPanel
        {...createProps({
          messages: [
            {
              clientId: 'local-sending',
              role: 'user',
              content: 'Sending request',
              timestamp: new Date('2026-07-15T00:00:00.000Z'),
              deliveryStatus: 'sending',
            },
            {
              id: 'message-sent',
              clientId: 'local-sent',
              role: 'user',
              content: 'Accepted request',
              timestamp: new Date('2026-07-15T00:01:00.000Z'),
              deliveryStatus: 'sent',
            },
            failedMessage,
          ],
          onRestoreFailedMessage,
        })}
      />,
    );

    expect(screen.getByText('Sending…')).toBeInTheDocument();
    expect(screen.getByText('Sent')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Delivery could not be confirmed.');
    expect(screen.getByText(/check the session history/i)).toBeInTheDocument();

    const restoreButton = screen.getByRole('button', { name: 'Restore draft' });
    expect(restoreButton).toHaveClass('[@media(pointer:coarse)]:min-h-11');
    fireEvent.click(restoreButton);
    expect(onRestoreFailedMessage).toHaveBeenCalledWith(failedMessage);
  });

  it('keeps message and event live logs stable without rendering job progress', () => {
    const initialProps = createProps({
      workflow: {
        ...baseWorkflow,
        events: [
          {
            eventId: 'event-1',
            type: 'job_queued',
            message: 'Job queued',
            createdAt: '2026-07-15T00:00:00.000Z',
          },
        ],
      },
    });
    const { rerender } = render(<ChatPanel {...initialProps} />);
    const messageLog = screen.getByRole('log', { name: 'Chat messages' });
    const eventLog = screen.getByRole('log', { name: 'Simulation job events' });

    [messageLog, eventLog].forEach((log) => {
      expect(log).toHaveAttribute('aria-live', 'polite');
      expect(log).toHaveAttribute('aria-relevant', 'additions');
      expect(log).toHaveAttribute('aria-atomic', 'false');
    });

    rerender(
      <ChatPanel
        {...initialProps}
        messages={[
          ...initialProps.messages,
          {
            id: 'message-2',
            role: 'assistant',
            content: 'The queued job is now running.',
            timestamp: new Date('2026-07-15T00:01:00.000Z'),
          },
        ]}
        isLoading
        workflow={{
          ...initialProps.workflow,
          currentStep: 'Solving timestep 1',
          stage: 'running',
          events: [
            ...initialProps.workflow.events,
            {
              eventId: 'event-2',
              type: 'job_running',
              message: 'Job running',
              createdAt: '2026-07-15T00:01:00.000Z',
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole('log', { name: 'Chat messages' })).toBe(messageLog);
    expect(screen.getByRole('log', { name: 'Simulation job events' })).toBe(eventLog);
    expect(screen.getAllByText('Ready to configure the simulation.')).toHaveLength(1);
    expect(screen.getAllByText('Job queued')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Solving timestep 1');
    expect(screen.getByRole('status')).toHaveAttribute('aria-atomic', 'true');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('Job progress')).not.toBeInTheDocument();
  });

  it('auto-scrolls only while the reader remains near the bottom', () => {
    const initialProps = createProps();
    const { rerender, container } = render(<ChatPanel {...initialProps} />);
    const viewport = container.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]');

    expect(viewport).not.toBeNull();
    Object.defineProperties(viewport as HTMLElement, {
      clientHeight: { configurable: true, value: 300 },
      scrollHeight: { configurable: true, value: 1000 },
    });

    scrollTo.mockClear();
    (viewport as HTMLElement).scrollTop = 200;
    fireEvent.scroll(viewport as HTMLElement);

    rerender(
      <ChatPanel
        {...initialProps}
        messages={[
          ...initialProps.messages,
          {
            id: 'message-2',
            role: 'assistant',
            content: 'A new result arrived.',
            timestamp: new Date('2026-07-15T00:01:00.000Z'),
          },
        ]}
      />,
    );

    expect(scrollTo).not.toHaveBeenCalled();

    (viewport as HTMLElement).scrollTop = 650;
    fireEvent.scroll(viewport as HTMLElement);

    rerender(
      <ChatPanel
        {...initialProps}
        isAwaitingAssistantResponse
      />,
    );

    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'smooth' });
  });

  it('keeps failed event text readable and disables spinner motion when requested', () => {
    const { container } = render(
      <ChatPanel
        {...createProps({
          isLoading: true,
          isAwaitingAssistantResponse: true,
          workflow: {
            ...baseWorkflow,
            currentStep: 'Retrying',
            events: [
              {
                eventId: 'event-1',
                type: 'job_failed',
                message: 'A'.repeat(240),
                createdAt: '2026-07-15T00:00:00.000Z',
              },
            ],
          },
        })}
      />,
    );

    const failedText = screen.getByText('A'.repeat(240));
    expect(failedText).toHaveClass('text-[var(--pfm-status-danger,#b23b47)]', '[overflow-wrap:anywhere]');
    const spinners = container.querySelectorAll('svg.animate-spin');
    expect(spinners.length).toBeGreaterThan(0);
    spinners.forEach((spinner) => {
      expect(spinner).toHaveClass('motion-reduce:animate-none');
    });
  });

  it('remeasures a preserved chat draft when the hidden Chat view becomes active again', () => {
    const props = createProps({
      isActive: false,
      input: 'first line\nsecond line\nthird line',
    });
    const { rerender } = render(<ChatPanel {...props} />);
    const textarea = screen.getByRole('textbox');

    Object.defineProperty(textarea, 'scrollHeight', {
      configurable: true,
      value: 116,
    });
    expect(textarea.style.height).toBe('');

    rerender(<ChatPanel {...props} isActive />);

    expect(textarea.style.height).toBe('116px');
    expect(textarea.style.overflowY).toBe('hidden');
  });
});
