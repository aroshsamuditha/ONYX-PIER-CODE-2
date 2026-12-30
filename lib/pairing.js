import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import makeWASocket, {
  Browsers, DisconnectReason, delay, jidNormalizedUser, makeCacheableSignalKeyStore, useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { encodeSession } from './session-id.js';

const logger = pino({ level: 'silent' });
const ROOT = path.resolve('sessions');
const LIFETIME_MS = 3 * 60_000;
const MAX_JOBS = Number(process.env.MAX_JOBS || 10);
const jobs = new Map();

export const activeJobs = () => [...jobs.values()].filter((j) => !j.closed).length;
export const getJob = (id) => jobs.get(id);

/** Starts one pairing. Every visitor gets a separate folder, so two people can never share a login. */
export async function startPairing({ number = null }) {
  if (activeJobs() >= MAX_JOBS) throw Object.assign(new Error('Server is busy. Try again in a minute.'), { status: 503 });
  const id = randomUUID();
  const job = { id, dir: path.join(ROOT, id), status: 'starting', code: null, qr: null, error: null, closed: false, retries: 0, number };
  jobs.set(id, job);
  await fs.mkdir(job.dir, { recursive: true });
  job.timer = setTimeout(() => finish(job, 'expired', 'Time is up. Please start again.'), LIFETIME_MS);
  connect(job).catch((e) => finish(job, 'error', e.message));
  return job;
}

async function connect(job) {
  const { state, saveCreds } = await useMultiFileAuthState(job.dir);
  if (job.closed) return;
  const sock = makeWASocket({
    logger,
    browser: Browsers.macOS('Chrome'),
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    markOnlineOnConnect: false,
  });
  job.sock = sock;
  sock.ev.on('creds.update', saveCreds);
  let asked = false;

  sock.ev.on('connection.update', async ({ connection, qr, lastDisconnect }) => {
    if (job.closed || job.sock !== sock) return;
    try {
      if (qr && !job.number) {
        job.qr = await QRCode.toDataURL(qr, { margin: 2, width: 320 });
        if (job.status === 'starting') job.status = 'waiting';
      }
      // The first QR event means the socket is ready to accept a pairing-code request.
      if (qr && job.number && !asked && !state.creds.registered) {
        asked = true;
        job.code = await sock.requestPairingCode(job.number);
        job.status = 'waiting';
      }
      if (connection === 'open') await deliver(job, sock, saveCreds);
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const linked = code === DisconnectReason.restartRequired;
        if (linked) { job.status = 'linking'; return await connect(job); }
        if (code === DisconnectReason.loggedOut || job.retries >= 3 || job.code) {
          return finish(job, 'error', 'WhatsApp closed the connection. Please start again.');
        }
        job.retries += 1;
        await delay(1500 * job.retries);
        if (!job.closed) await connect(job);
      }
    } catch (e) {
      finish(job, 'error', job.number && !job.code ? 'WhatsApp refused this number. Check it and try again later.' : e.message);
    }
  });
}

async function deliver(job, sock, saveCreds) {
  job.status = 'linking';
  await delay(6000); // let WhatsApp finish the first sync
  await saveCreds();
  const sessionId = encodeSession(await fs.readFile(path.join(job.dir, 'creds.json'), 'utf8'));
  const me = jidNormalizedUser(sock.user.id);
  // The ID goes only to the owner's own WhatsApp chat, never to the web page. Someone who tricks
  // another person into typing a code therefore still cannot read that person's session here.
  const sent = await sock.sendMessage(me, { text: sessionId });
  await sock.sendMessage(me, {
    text: '*🌀 ONYX MD 🔥*\n\n☝️ උඩ තියෙන්නේ ඔයාගේ *SESSION_ID* එක. ඒක copy කරලා bot එකේ SESSION_ID variable එකට දාන්න.\n\n'
      + '🛑 *මේක කාටවත් දෙන්න එපා.* මේක තියෙන කෙනෙක්ට ඔයාගේ WhatsApp එක පාවිච්චි කරන්න පුළුවන්.\n'
      + 'වැරදිලා share වුණොත්: WhatsApp → Linked devices → log out.\n\n> By Arosh Samuditha',
  }, { quoted: sent });
  await delay(3000);
  await finish(job, 'done');
}

async function finish(job, status, error = null) {
  if (job.closed) return;
  Object.assign(job, { closed: true, status, error, qr: null, code: null });
  clearTimeout(job.timer);
  // end(), not logout(): logging out would cancel the Session ID we just created.
  try { job.sock?.end?.(undefined); } catch { /* already closed */ }
  await delay(500);
  await fs.rm(job.dir, { recursive: true, force: true }).catch(() => {});
  setTimeout(() => jobs.delete(job.id), 5 * 60_000).unref();
}

/** Removes folders that an earlier crash may have left behind. */
export async function cleanOldSessions() {
  await fs.rm(ROOT, { recursive: true, force: true });
}
