/** Render the real chat component, including GFM tables and untrusted text. */
import React from 'react';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MarkdownMessage } from '../components/simulation/sessions/MarkdownMessage';

const content = process.argv[2] ? readFileSync(process.argv[2] === '-' ? 0 : process.argv[2], 'utf8') : `## 현재 설정된 파라미터

조회만 수행했으며 값은 변경하지 않았습니다.

| 항목 | 입력 이름 | 설정값 |
| --- | --- | --- |
| 조성 | \`WF2\` | 0.07 (7 wt%) |
| 냉각 속도 | \`COOLRATE\` | -2.0D+02 |
`;

const html = renderToStaticMarkup(<MarkdownMessage content={content} />);
assert.match(html, /<h2>현재 설정된 파라미터<\/h2>/);
assert.match(html, /<table/);
assert.match(html, /<th[^>]*>설정값<\/th>/);
assert.match(html, /<code>WF2<\/code>/);
assert.match(html, /7 wt%/);
assert.match(html, /overflow-x-auto/);
assert.match(html, /tabindex="0"/);

const escaped = renderToStaticMarkup(<MarkdownMessage content={
  '| 항목 | 값 |\n| --- | --- |\n| A\\|B | &lt;img src=x onerror=alert(1)&gt; |'
} />);
assert.match(escaped, /A\|B/);
assert.equal((escaped.match(/<td[\s>]/g) || []).length, 2);
assert.doesNotMatch(escaped, /<img/);
const unsafe = renderToStaticMarkup(<MarkdownMessage content={'<script>alert(1)</script>\n\n[bad](javascript:alert(1))'} />);
assert.doesNotMatch(unsafe, /<script|href="javascript:/);
assert.equal(renderToStaticMarkup(<MarkdownMessage content=" " />), '');
console.log('PASS: chat Markdown headings, tables, values, overflow region and unsafe content');
