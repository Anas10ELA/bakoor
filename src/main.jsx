import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/App.jsx';
import AppErrorBoundary from '@/components/AppErrorBoundary';
import '@/fonts.css';
import '@/index.css';
import { registerServiceWorker } from '@/lib/serviceWorker';
import { installErrorCapture } from '@/lib/errorLog';
import { captureInstallPrompt } from '@/lib/install';
import { watchKeyboard } from '@/lib/keyboard';

installErrorCapture();
// Launch L3: the browser's install offer arrives early; the keyboard is watched for the bottom bar.
captureInstallPrompt();
watchKeyboard();
ReactDOM.createRoot(document.getElementById('root')).render(<AppErrorBoundary><App /></AppErrorBoundary>);
registerServiceWorker();
