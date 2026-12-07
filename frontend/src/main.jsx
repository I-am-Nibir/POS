// Self-hosted fonts (Fontsource): Inter + Hind Siliguri + Noto Sans Bengali,
// bundled into dist/assets so the app works offline after first load. Only
// the weights the UI uses are imported. SolaimanLipi is NOT bundled (no
// Fontsource package exists) — it stays in the font stack as a system fallback.
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import '@fontsource/noto-sans-bengali/400.css';
import '@fontsource/noto-sans-bengali/600.css';
import '@fontsource/noto-sans-bengali/700.css';
import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/600.css';
import '@fontsource/hind-siliguri/700.css';
import './styles.css';
import React from 'react';import {createRoot} from 'react-dom/client';import App from './App.jsx';import SuperAdmin from './Super.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
createRoot(document.getElementById('root')).render(<ErrorBoundary>{location.pathname.replace(/\/+$/,'')==='/super'?<SuperAdmin/>:<App/>}</ErrorBoundary>);
if('serviceWorker' in navigator&&import.meta.env.PROD)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
