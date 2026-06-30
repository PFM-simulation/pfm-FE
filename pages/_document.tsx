import { Head, Html, Main, NextScript } from 'next/document';

/**
 * Next production build compatibility document.
 *
 * Runtime routes are owned by the App Router, but the production build can still
 * load the Pages Router document while collecting page data.
 */
export default function Document() {
  return (
    <Html lang="ko-KR">
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
