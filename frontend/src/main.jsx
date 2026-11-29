import './styles.css';
import React from 'react';import {createRoot} from 'react-dom/client';import App from './App.jsx';import SuperAdmin from './Super.jsx';
createRoot(document.getElementById('root')).render(location.pathname.replace(/\/+$/,'')==='/super'?<SuperAdmin/>:<App/>);
if('serviceWorker' in navigator&&import.meta.env.PROD)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
