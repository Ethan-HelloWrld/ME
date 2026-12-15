import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { retireLegacyOfflineState } from './services/offlineCleanup';
async function start() {
  if (await retireLegacyOfflineState()) { window.location.reload(); return; }
  ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
}
void start();
