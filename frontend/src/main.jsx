import './styles.css';
import React from 'react';import {createRoot} from 'react-dom/client';import App from './App.jsx';import SuperAdmin from './Super.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
createRoot(document.getElementById('root')).render(<ErrorBoundary>{location.pathname.replace(/\/+$/,'')==='/super'?<SuperAdmin/>:<App/>}</ErrorBoundary>);
if('serviceWorker' in navigator&&import.meta.env.PROD)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
