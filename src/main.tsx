import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { brandLogoUrl } from './shared/BrandLogo';
import './app/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing app root');

const favicon = document.createElement('link');
favicon.rel = 'icon';
favicon.type = 'image/png';
favicon.href = brandLogoUrl;
document.head.append(favicon);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
