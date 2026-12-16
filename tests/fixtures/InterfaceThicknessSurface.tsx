import { createRoot } from 'react-dom/client';
import { InterfaceThicknessPanel } from '@/components/simulation/interface-thickness/InterfaceThicknessPanel';

// 로컬 browser contract fixture의 토큰이며 실제 서비스 계정과 연결되지 않는다.
sessionStorage.setItem('access_token', 'interface-thickness-browser-test');
createRoot(document.getElementById('root')!).render(
  <main style={{ maxWidth: 800, width: '100%', padding: 16, margin: '0 auto', boxSizing: 'border-box' }}>
    <InterfaceThicknessPanel resultId="fixture" />
  </main>,
);
