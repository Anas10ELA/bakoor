import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/App.jsx';
import AppErrorBoundary from '@/components/AppErrorBoundary';
import '@/fonts.css';
import '@/index.css';
import { registerServiceWorker } from '@/lib/serviceWorker';
import { installErrorCapture } from '@/lib/errorLog';

installErrorCapture();
ReactDOM.createRoot(document.getElementById('root')).render(<AppErrorBoundary><App /></AppErrorBoundary>);
registerServiceWorker();
