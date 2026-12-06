'use strict';
/* ARIYAN landing login gate.
   GitHub Pages is static, so real email OTP cannot be sent from here.
   The 6-digit code is shown on-screen in DEMO mode.
   Login is REQUIRED on every page load (no auto-login session). */

const LANDING_ADMIN_EMAIL = 'orpon6697@gmail.com';
const LANDING_ADMIN_PASSWORD_HASH = 'bf6de69d08fdfb16ee1490ada5279c016d98292c3538616d64a52fa675e4d123'; // hash only — password is never stored or shown in plain text
const L_USERS = 'ariyan-landing-gmail-users';
const L_PENDING = 'ariyan-landing-pending-code';
const L_SESSION = 'ariyan-landing-session';

let landingMode = 'login';
let landingVerified = '';

const $l = (id) => document.getElementById(id);
function lRead(key, fallback) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; }
}
function lWrite(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function lUsers() { const u = lRead(L_USERS, {}); return u && typeof u === 'object' ? u : {}; }
function lValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim()); }
function lMsg(message, ok) {
  const el = $l('authMsg');
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('ok', Boolean(ok));
}
function lToast(message) {
  const el = $l('landingToast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 2800);
}
async function lHash(text) {
  const str = String(text || '');
  try {
    if (crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return 'h' + h.toString(16);
}

function lSetMode(mode) {
  landingMode = mode;
  const reg = mode === 'register';
  $l('registerFields').classList.toggle('hidden', !reg);
  $l('sendCodeBtn').classList.toggle('hidden', !reg);
  $l('authSubmit').textContent = reg ? 'Create account' : 'Sign In';
  $l('authSwitchBtn').textContent = reg ? 'Back to Sign In' : 'Create account — Verify Gmail by code';
  $l('authTitle').textContent = reg ? 'Create account' : 'Sign in';
  $l('authSub').textContent = reg ? 'Gmail-এ code পাঠান → Verify করুন → account তৈরি হবে' : 'আপনার Gmail দিয়ে সাইন ইন করুন';
  lMsg('');
}

async function lSendCode() {
  const email = $l('authEmail').value.trim().toLowerCase();
  if (!lValidEmail(email)) { lMsg('সঠিক Gmail দিন (যেমন name@gmail.com)'); return; }
  if (email === LANDING_ADMIN_EMAIL.toLowerCase()) { lMsg('Admin Gmail শুধু Sign In-এর জন্য।'); return; }
  /* Real OTP backend (Oracle VM, see otp-backend/): code goes to the real inbox. */
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch('/api/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.ok) {
        lWrite(L_PENDING, { email, backend: true, expiresAt: Date.now() + 10 * 60 * 1000 });
        landingVerified = '';
        $l('verifyCodeBtn').textContent = 'Verify';
        $l('demoCodeBox').classList.add('hidden');
        lMsg('Code আপনার Gmail inbox-এ পাঠানো হয়েছে ✓ — চেক করুন।', true);
        lToast('Verification code sent to ' + email);
        return;
      }
    }
  } catch {}
  /* Static GitHub Pages fallback: demo code on screen (no real email possible here). */
  const code = String(Math.floor(100000 + Math.random() * 900000));
  lWrite(L_PENDING, { email, code, expiresAt: Date.now() + 10 * 60 * 1000 });
  landingVerified = '';
  $l('verifyCodeBtn').textContent = 'Verify';
  $l('demoCodeValue').textContent = code;
  $l('demoCodeBox').classList.remove('hidden');
  lMsg('Demo mode: GitHub Pages থেকে আসল ইমেইল পাঠানো যায় না — code উপরে দেখানো হলো।', true);
}

async function lVerifyCode() {
  const pending = lRead(L_PENDING, null);
  if (!pending) { lMsg('আগে "Send code to Gmail" চাপুন।'); return; }
  if (pending.backend) {
    if (Date.now() > pending.expiresAt) { lMsg('Code-এর মেয়াদ শেষ (10 min)। Resend করুন।'); return; }
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pending.email, code: $l('authCode').value.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.ok) {
        landingVerified = pending.email;
        $l('verifyCodeBtn').textContent = '✓ Verified';
        lMsg('Gmail verified ✓ — এখন password দিয়ে "Create account" চাপুন।', true);
      } else {
        lMsg((data && data.error) || 'ভুল code। আবার চেষ্টা করুন।');
      }
    } catch {
      lMsg('Backend পাওয়া যায়নি। আবার চেষ্টা করুন।');
    }
    return;
  }
  if (Date.now() > pending.expiresAt) { lMsg('Code-এর মেয়াদ শেষ (10 min)। Resend করুন।'); return; }
  if ($l('authEmail').value.trim().toLowerCase() !== pending.email) { lMsg('Gmail প্রথমে যেটায় code পাঠানো হয়েছে সেটাই দিন।'); return; }
  if ($l('authCode').value.trim() !== pending.code) { lMsg('ভুল code। আবার চেষ্টা করুন।'); return; }
  landingVerified = pending.email;
  $l('verifyCodeBtn').textContent = '✓ Verified';
  lMsg('Gmail verified ✓ — এখন password দিয়ে "Create account" চাপুন।', true);
}

async function lSubmit(event) {
  event.preventDefault();
  const email = $l('authEmail').value.trim().toLowerCase();
  const password = $l('authPassword').value || '';
  if (!lValidEmail(email)) { lMsg('সঠিক Gmail দিন।'); return; }
  if (landingMode === 'register') {
    if (landingVerified !== email) { lMsg('আগে Gmail code Verify করুন।'); return; }
    if (password.length < 4) { lMsg('Password অন্তত 4 অক্ষরের দিন।'); return; }
    const users = lUsers();
    if (users[email]) { lMsg('এই Gmail দিয়ে account আগেই আছে — Sign In করুন।'); return; }
    users[email] = { passHash: await lHash(password), verified: true, createdAt: Date.now() };
    lWrite(L_USERS, users);
    lEnter({ email, role: 'user' });
    return;
  }
  if (email === LANDING_ADMIN_EMAIL.toLowerCase() && (await lHash(password)) === LANDING_ADMIN_PASSWORD_HASH) {
    lEnter({ email: LANDING_ADMIN_EMAIL, role: 'admin' });
    return;
  }
  const user = lUsers()[email];
  if (!user || !user.verified) { lMsg('Account পাওয়া যায়নি — আগে "Create account" দিয়ে Gmail verify করুন।'); return; }
  if ((await lHash(password)) !== user.passHash) { lMsg('ভুল password।'); return; }
  lEnter({ email, role: 'user' });
}

function lEnter(session) {
  lWrite(L_SESSION, session);
  $l('loginScreen').classList.add('hidden');
  let bar = $l('landingUserBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'landingUserBar';
    bar.className = 'landing-user-bar';
    document.body.appendChild(bar);
  }
  const isAdmin = session.role === 'admin';
  bar.innerHTML = '';
  const who = document.createElement('span');
  who.textContent = (isAdmin ? '👑 ' : '👤 ') + session.email;
  bar.appendChild(who);
  if (isAdmin) {
    const a = document.createElement('a');
    a.href = 'https://orpon6697-cloud.github.io/ariyan-glory-hosting/';
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'Admin Panel ↗';
    a.className = 'chip chip-gold';
    bar.appendChild(a);
  }
  const out = document.createElement('button');
  out.type = 'button';
  out.className = 'chip';
  out.textContent = 'Sign out';
  out.addEventListener('click', () => {
    try { localStorage.removeItem(L_SESSION); } catch {}
    if (bar) bar.remove();
    landingVerified = '';
    $l('loginScreen').classList.remove('hidden');
    lSetMode('login');
  });
  bar.appendChild(out);
  lToast(isAdmin ? 'Welcome Admin 👑' : 'Welcome ' + session.email);
}

document.addEventListener('DOMContentLoaded', () => {
  /* Login REQUIRED on every page load: always clear old session. */
  try { localStorage.removeItem(L_SESSION); } catch {}
  $l('loginScreen').classList.remove('hidden');
  lSetMode('login');
  $l('authForm').addEventListener('submit', lSubmit);
  $l('authSwitchBtn').addEventListener('click', () => lSetMode(landingMode === 'register' ? 'login' : 'register'));
  $l('sendCodeBtn').addEventListener('click', lSendCode);
  $l('resendCodeBtn').addEventListener('click', lSendCode);
  $l('verifyCodeBtn').addEventListener('click', lVerifyCode);
});
