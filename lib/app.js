import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLimiter } from './limiter.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function cleanNumber(input) {
  if (typeof input !== 'string') return null;
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^0\d{9}$/.test(digits)) digits = `94${digits.slice(1)}`; // 07X XXX XXXX → Sri Lanka
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export function createApp({ startPairing, getJob, limits = {} }) {
  const app = express();
  const byIp = createLimiter({ max: limits.ip ?? 6, windowMs: 10 * 60_000 });
  const byNumber = createLimiter({ max: limits.number ?? 3, windowMs: 10 * 60_000 });
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2kb' }));
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'",
    });
    next();
  });
  app.get('/health', (req, res) => res.json({ status: 'ok', uptime: Math.round(process.uptime()) }));

  app.post('/api/pair', async (req, res) => {
    const wantsQr = req.body?.method === 'qr';
    const number = wantsQr ? null : cleanNumber(req.body?.number);
    if (!wantsQr && !number) return res.status(400).json({ error: 'Number එක වැරදියි. උදා: 94771234567' });
    if (!byIp(req.ip) || (number && !byNumber(number))) {
      return res.status(429).json({ error: 'වාර ගණන වැඩියි. විනාඩි 10කින් ආයෙ try කරන්න.' });
    }
    try {
      const job = await startPairing({ number });
      res.status(201).json({ id: job.id });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error' });
    }
  });

  app.get('/api/pair/:id', (req, res) => {
    const job = getJob(req.params.id);
    res.set('Cache-Control', 'no-store');
    if (!job) return res.status(404).json({ error: 'Not found' });
    const { status, code, qr, error } = job;
    res.json({ status, code, qr, error });
  });

  app.use(express.static(PUBLIC));
  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.status === 400 ? 'Bad request' : 'Server error' }));
  return app;
}
