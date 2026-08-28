import { Fragment, type ReactNode } from 'react';

type InputFileTokenKind = 'comment' | 'parameter' | 'plain' | 'section' | 'value';

interface InputFileToken {
  kind: InputFileTokenKind;
  text: string;
}

interface InputFileSyntaxHighlightProps {
  content: string;
}

const TOKEN_CLASS_NAMES: Readonly<Record<InputFileTokenKind, string | undefined>> = {
  comment: 'italic text-[var(--pfm-text-muted,#64748b)]',
  parameter: 'text-[var(--pfm-status-success,#166a4f)]',
  plain: undefined,
  section: 'font-bold text-[var(--pfm-primary,#07539a)]',
  value: 'font-semibold text-[var(--pfm-text,#132238)]',
};

/**
 * Classifies one solver-input line without changing its original whitespace.
 * The token rules mirror the reference webgui preview renderer.
 */
function tokenizeInputFileLine(line: string): InputFileToken[] {
  const trimmedLine = line.trim();

  if (trimmedLine.startsWith('!')) {
    return [{
      kind: /^!\s*[=-]+\s*$/.test(trimmedLine) ? 'section' : 'comment',
      text: line,
    }];
  }

  const assignmentIndex = line.indexOf('=');
  if (assignmentIndex < 0) return [{ kind: 'plain', text: line }];

  const parameter = line.slice(0, assignmentIndex);
  const assignmentContent = line.slice(assignmentIndex + 1);
  const commentIndex = assignmentContent.indexOf('!');
  const value = commentIndex >= 0
    ? assignmentContent.slice(0, commentIndex)
    : assignmentContent;
  const comment = commentIndex >= 0
    ? assignmentContent.slice(commentIndex)
    : '';

  return [
    { kind: 'parameter', text: parameter },
    { kind: 'plain', text: '=' },
    { kind: 'value', text: value },
    ...(comment ? [{ kind: 'comment' as const, text: comment }] : []),
  ];
}

/** Renders highlighted AA_PFM_input.TXT content while React escapes all text. */
export function InputFileSyntaxHighlight({
  content,
}: InputFileSyntaxHighlightProps) {
  const lineSegments = content.split(/(\r?\n)/);

  return lineSegments.map((lineSegment, lineIndex) => {
    if (/^\r?\n$/.test(lineSegment)) {
      return <Fragment key={`newline-${lineIndex}`}>{lineSegment}</Fragment>;
    }

    const tokens = tokenizeInputFileLine(lineSegment);

    return (
      <Fragment key={`line-${lineIndex}`}>
        {tokens.map((token, tokenIndex): ReactNode => {
          const className = TOKEN_CLASS_NAMES[token.kind];

          return className ? (
            <span key={`${token.kind}-${tokenIndex}`} className={className}>
              {token.text}
            </span>
          ) : (
            <Fragment key={`${token.kind}-${tokenIndex}`}>{token.text}</Fragment>
          );
        })}
      </Fragment>
    );
  });
}
