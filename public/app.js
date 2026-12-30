const $ = (id) => document.getElementById(id);
let method = 'code';
let run = 0;

function setMethod(next) {
  method = next;
  run += 1;
  $('tab-code').setAttribute('aria-selected', String(next === 'code'));
  $('tab-qr').setAttribute('aria-selected', String(next === 'qr'));
  $('number-row').hidden = next === 'qr';
  $('go').textContent = next === 'qr' ? 'QR එක පෙන්වන්න' : 'Code එක ගන්න';
  $('go').disabled = false;
  $('step2').innerHTML = next === 'qr' ? 'Phone එකෙන් මේ QR එක scan කරන්න' : '<b>Link with phone number instead</b> ඔබලා code එක ගහන්න';
  $('result').hidden = true;
}
$('tab-code').onclick = () => setMethod('code');
$('tab-qr').onclick = () => setMethod('qr');

function say(text, kind = '') { $('result').hidden = false; $('status').textContent = text; $('status').className = kind; }

$('code').onclick = async () => {
  try { await navigator.clipboard.writeText($('code').dataset.raw); say('Copy වුණා ✓', 'ok'); } catch { /* clipboard blocked */ }
};

const WAIT = { starting: 'WhatsApp එකට connect වෙනවා…', waiting: 'Phone එකෙන් link කරනකම් ඉන්නවා…', linking: 'Link වුණා! Session ID එක හදනවා…' };

$('form').onsubmit = async (e) => {
  e.preventDefault();
  const mine = ++run;
  $('go').disabled = true;
  $('code').hidden = $('qr').hidden = true;
  say(WAIT.starting);
  try {
    const res = await fetch('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method, number: $('number').value }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    for (;;) {
      await new Promise((r) => setTimeout(r, 1500));
      if (mine !== run) return;
      const r = await fetch(`/api/pair/${data.id}`);
      const job = await r.json();
      if (mine !== run) return;
      if (!r.ok) throw new Error(job.error);
      $('code').hidden = !job.code;
      if (job.code) { $('code').dataset.raw = job.code; $('code').textContent = `${job.code.slice(0, 4)}-${job.code.slice(4)}`; }
      $('qr').hidden = !job.qr;
      if (job.qr) $('qr').src = job.qr;
      if (job.status === 'done') { say('හරි! WhatsApp එකේ ඔයාගේම chat එකට Session ID එක ආවා ✓', 'ok'); break; }
      if (job.error) throw new Error(job.error);
      if (!$('status').classList.contains('ok')) say(WAIT[job.status] || '');
    }
  } catch (err) { if (mine === run) say(err.message || 'වැරදීමක් වුණා', 'bad'); }
  if (mine === run) $('go').disabled = false;
};
