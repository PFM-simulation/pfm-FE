import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import SmoothScroll from '@/components/layout/SmoothScroll';
import { Section4_Demo } from '@/components/pages/public/introduction/Section4_Demo';

Object.assign(window, {
  getDemoTriggers: () => ScrollTrigger.getAll().map(trigger => ({ start: trigger.start, end: trigger.end, progress: trigger.progress })),
});

/** Real Lenis, GSAP, native video decoding, and the production demo component. */
function Surface() {
  const [isMounted, setIsMounted] = useState(true);
  const failure = new URLSearchParams(location.search).has('failure');
  const delayed = new URLSearchParams(location.search).has('delayed');
  return <SmoothScroll>
    <div style={{ background: '#000', color: 'white' }}>
      <div style={{ height: '100vh', padding: 80 }}><h1>Introduction</h1></div>
      <button id="toggle-demo" onClick={() => setIsMounted(current => !current)} style={{ position: 'fixed', right: 10, top: 10, zIndex: 100 }}>Toggle demo</button>
      {isMounted && <Section4_Demo title="Phase-Field Simulation" description="Explore microstructure evolution."
        items={[1, 2, 3].map(index => ({ title: `Phase-field simulation ${index}`, videoUrl: failure ? '/missing.mp4' : `/video.mp4${delayed ? '?delayed' : ''}` }))} />}
      <section id="impact" style={{ minHeight: '100vh', padding: 80 }}><h2>Impact</h2></section>
    </div>
  </SmoothScroll>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Surface /></StrictMode>);
