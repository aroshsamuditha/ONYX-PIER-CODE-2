import { createApp } from './lib/app.js';
import { cleanOldSessions, getJob, startPairing } from './lib/pairing.js';

const port = Number(process.env.PORT || 8000);
await cleanOldSessions();
createApp({ startPairing, getJob }).listen(port, '0.0.0.0', () => console.log(`ONYX pair site: http://localhost:${port}`));
process.on('unhandledRejection', (e) => console.error('Unhandled:', e?.message || e));
