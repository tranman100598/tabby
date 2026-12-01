import { getSupabase, isSupabaseConfigured } from './supabaseClient.js';

const LOCAL_ACCOUNTS_KEY = 'tabby_local_accounts_v1';
const LOCAL_SESSION_KEY = 'tabby_local_session_v1';

const authListeners = new Set();

let authState = {
  initialized: false,
  user: null, // { id, name, email, phone, avatarUrl, provider: 'google' | 'email' | 'phone' | 'demo' }
  mode: null, // 'supabase' | 'local' | 'demo' | null
  syncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
  lastSyncedAt: null,
};

function notifyAuth() {
  authListeners.forEach((fn) => fn(authState));
}

export function subscribeAuth(fn) {
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

export function getAuthState() {
  return authState;
}

export function setSyncStatus(syncStatus, lastSyncedAt = authState.lastSyncedAt) {
  authState = { ...authState, syncStatus, lastSyncedAt };
  notifyAuth();
}

/**
 * Normalize phone numbers into E.164 format (defaults 10-digit US numbers to +1).
 */
export function normalizePhone(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (str.startsWith('+')) {
    return '+' + str.slice(1).replace(/\D/g, '');
  }
  const digits = str.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return digits ? `+${digits}` : '';
}

function mapSupabaseUser(sbUser) {
  if (!sbUser) return null;
  const meta = sbUser.user_metadata || {};
  const provider =
    sbUser.app_metadata?.provider === 'google'
      ? 'google'
      : sbUser.phone
      ? 'phone'
      : 'email';

  const fallbackName =
    meta.full_name ||
    meta.name ||
    (sbUser.email ? sbUser.email.split('@')[0] : '') ||
    (sbUser.phone ? 'Tabby Member' : 'You');

  return {
    id: sbUser.id,
    name: String(fallbackName).trim() || 'You',
    email: sbUser.email || '',
    phone: sbUser.phone || '',
    avatarUrl: meta.avatar_url || meta.picture || '',
    provider,
  };
}

export async function initAuth() {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        authState = {
          initialized: true,
          user: mapSupabaseUser(data.session.user),
          mode: 'supabase',
          syncStatus: 'idle',
          lastSyncedAt: null,
        };
      } else {
        // Also check if user opted into demo mode locally
        const localSess = readLocalSession();
        if (localSess && localSess.mode === 'demo') {
          authState = {
            initialized: true,
            user: localSess.user,
            mode: 'demo',
            syncStatus: 'offline',
            lastSyncedAt: null,
          };
        } else {
          authState = {
            initialized: true,
            user: null,
            mode: null,
            syncStatus: 'idle',
            lastSyncedAt: null,
          };
        }
      }

      sb.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          clearLocalSession();
          authState = {
            initialized: true,
            user: mapSupabaseUser(session.user),
            mode: 'supabase',
            syncStatus: 'idle',
            lastSyncedAt: authState.lastSyncedAt,
          };
        } else if (authState.mode === 'supabase') {
          authState = {
            initialized: true,
            user: null,
            mode: null,
            syncStatus: 'idle',
            lastSyncedAt: null,
          };
        }
        notifyAuth();
      });

      notifyAuth();
      return authState;
    } catch (err) {
      console.warn('Supabase auth init fallback:', err);
    }
  }

  // Local / Demo session restore when Supabase env vars are not configured yet
  const localSess = readLocalSession();
  if (localSess && localSess.user) {
    authState = {
      initialized: true,
      user: localSess.user,
      mode: localSess.mode || 'local',
      syncStatus: 'offline',
      lastSyncedAt: null,
    };
  } else {
    authState = {
      initialized: true,
      user: null,
      mode: null,
      syncStatus: 'idle',
      lastSyncedAt: null,
    };
  }

  notifyAuth();
  return authState;
}

/**
 * Google Sign-In ONLY (via Supabase OAuth).
 */
export async function signInWithGoogle() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Google Sign-In requires VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY in Vercel. You can create an Email or Phone account locally right now!'
    );
  }
  const sb = getSupabase();
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw new Error(error.message || 'Google Sign-In failed');
}

/**
 * Create Account with Email + Password OR Phone + Password.
 */
export async function createAccount({ name, channel, identifier, password }) {
  const cleanName = String(name || '').trim();
  const cleanPass = String(password || '');
  if (!cleanName) throw new Error('Please enter your name.');
  if (cleanPass.length < 6) throw new Error('Password must be at least 6 characters.');

  const isPhone = channel === 'phone';
  const normalizedId = isPhone
    ? normalizePhone(identifier)
    : String(identifier || '').trim().toLowerCase();

  if (isPhone && normalizedId.length < 10) {
    throw new Error('Please enter a valid phone number (e.g. +1 415 555 0142).');
  }
  if (!isPhone && (!normalizedId || !normalizedId.includes('@'))) {
    throw new Error('Please enter a valid email address.');
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const creds = isPhone
      ? {
          phone: normalizedId,
          password: cleanPass,
          options: { data: { full_name: cleanName } },
        }
      : {
          email: normalizedId,
          password: cleanPass,
          options: {
            data: { full_name: cleanName },
            emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
          },
        };

    const { data, error } = await sb.auth.signUp(creds);
    if (error) throw new Error(error.message || 'Could not create account');

    if (data?.session?.user) {
      authState = {
        initialized: true,
        user: mapSupabaseUser(data.session.user),
        mode: 'supabase',
        syncStatus: 'idle',
        lastSyncedAt: null,
      };
      notifyAuth();
      return { needsVerification: false, user: authState.user };
    }

    return {
      needsVerification: true,
      channel: isPhone ? 'phone' : 'email',
      phone: isPhone ? normalizedId : '',
      message: isPhone
        ? `Enter the 6-digit code sent to ${normalizedId}`
        : `Account created! Check ${normalizedId} for your confirmation link, then sign in.`,
    };
  }

  // Local account fallback (hashed password via Web Crypto SHA-256)
  const accounts = readLocalAccounts();
  if (accounts.some((a) => a.channel === channel && a.identifier === normalizedId)) {
    throw new Error(`An account with this ${isPhone ? 'phone number' : 'email'} already exists. Try signing in.`);
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(cleanPass, salt);
  const newAccount = {
    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    channel,
    identifier: normalizedId,
    email: isPhone ? '' : normalizedId,
    phone: isPhone ? normalizedId : '',
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  accounts.push(newAccount);
  writeLocalAccounts(accounts);

  const user = {
    id: newAccount.id,
    name: newAccount.name,
    email: newAccount.email,
    phone: newAccount.phone,
    avatarUrl: '',
    provider: isPhone ? 'phone' : 'email',
  };

  saveLocalSession({ mode: 'local', user });
  authState = {
    initialized: true,
    user,
    mode: 'local',
    syncStatus: 'offline',
    lastSyncedAt: null,
  };
  notifyAuth();
  return { needsVerification: false, user };
}

/**
 * Verify 6-digit SMS OTP code sent via Twilio / Supabase Phone Auth.
 */
export async function verifyPhoneOtp({ phone, token }) {
  const normalized = normalizePhone(phone);
  const digits = String(token || '').replace(/\D/g, '');
  if (digits.length !== 6) {
    throw new Error('Please enter the 6-digit SMS code.');
  }
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured on this deployment.');
  }

  const sb = getSupabase();
  const { data, error } = await sb.auth.verifyOtp({
    phone: normalized,
    token: digits,
    type: 'sms',
  });
  if (error) {
    throw new Error(error.message || 'Invalid or expired code. Try resending.');
  }

  const userObj = data?.user || data?.session?.user;
  if (!userObj) {
    throw new Error('Verification succeeded but no session was returned. Try signing in.');
  }

  clearLocalSession();
  authState = {
    initialized: true,
    user: mapSupabaseUser(userObj),
    mode: 'supabase',
    syncStatus: 'idle',
    lastSyncedAt: null,
  };
  notifyAuth();
  return authState.user;
}

/**
 * Resend 6-digit SMS verification code for a phone signup.
 */
export async function resendPhoneOtp(phone) {
  const normalized = normalizePhone(phone);
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured on this deployment.');
  }
  const sb = getSupabase();
  const { error } = await sb.auth.resend({
    type: 'sms',
    phone: normalized,
  });
  if (error) {
    throw new Error(error.message || 'Could not resend verification code.');
  }
  return true;
}

/**
 * Sign In with Email + Password OR Phone + Password.
 */
export async function signInWithPassword({ channel, identifier, password }) {
  const cleanPass = String(password || '');
  if (!cleanPass) throw new Error('Please enter your password.');

  const isPhone = channel === 'phone';
  const normalizedId = isPhone
    ? normalizePhone(identifier)
    : String(identifier || '').trim().toLowerCase();

  if (!normalizedId) {
    throw new Error(`Please enter your ${isPhone ? 'phone number' : 'email'}.`);
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const creds = isPhone
      ? { phone: normalizedId, password: cleanPass }
      : { email: normalizedId, password: cleanPass };
    const { data, error } = await sb.auth.signInWithPassword(creds);
    if (error) {
      if (isPhone && /phone not confirmed/i.test(error.message || '')) {
        try {
          await sb.auth.resend({ type: 'sms', phone: normalizedId });
        } catch {
          // still let user enter an already-sent code
        }
        return {
          needsVerification: true,
          channel: 'phone',
          phone: normalizedId,
          message: `Your phone isn't verified yet. Enter the 6-digit code sent to ${normalizedId}.`,
        };
      }
      throw new Error(error.message || 'Invalid credentials');
    }

    authState = {
      initialized: true,
      user: mapSupabaseUser(data.user),
      mode: 'supabase',
      syncStatus: 'idle',
      lastSyncedAt: null,
    };
    notifyAuth();
    return { needsVerification: false, user: authState.user };
  }

  // Local account verification
  const accounts = readLocalAccounts();
  const match = accounts.find((a) => a.channel === channel && a.identifier === normalizedId);
  if (!match) {
    throw new Error(`No account found for that ${isPhone ? 'phone number' : 'email'}. Create an account first.`);
  }
  const candidateHash = await hashPassword(cleanPass, match.salt);
  if (candidateHash !== match.passwordHash) {
    throw new Error('Incorrect password. Please try again.');
  }

  const user = {
    id: match.id,
    name: match.name,
    email: match.email || '',
    phone: match.phone || '',
    avatarUrl: '',
    provider: isPhone ? 'phone' : 'email',
  };
  saveLocalSession({ mode: 'local', user });
  authState = {
    initialized: true,
    user,
    mode: 'local',
    syncStatus: 'offline',
    lastSyncedAt: null,
  };
  notifyAuth();
  return { needsVerification: false, user };
}

/**
 * Enter Demo Mode (lets user explore sample data without creating an account).
 */
export function enterDemoMode() {
  const user = {
    id: 'demo_user',
    name: 'Alex',
    email: 'alex@tabby.app',
    phone: '',
    avatarUrl: '',
    provider: 'demo',
  };
  saveLocalSession({ mode: 'demo', user });
  authState = {
    initialized: true,
    user,
    mode: 'demo',
    syncStatus: 'offline',
    lastSyncedAt: null,
  };
  notifyAuth();
  return user;
}

export async function signOut() {
  clearLocalSession();
  if (isSupabaseConfigured()) {
    try {
      await getSupabase().auth.signOut();
    } catch {
      // ignore network sign-out error
    }
  }
  authState = {
    initialized: true,
    user: null,
    mode: null,
    syncStatus: 'idle',
    lastSyncedAt: null,
  };
  notifyAuth();
}

/* ---------- Local Account Storage & Crypto Helpers ---------- */

function readLocalAccounts() {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts) {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

function readLocalSession() {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLocalSession(session) {
  try {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

function clearLocalSession() {
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // ignore
  }
}

function generateSalt() {
  const bytes = new Uint8Array(12);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password, salt) {
  const text = `${salt}:${password}`;
  if (window.crypto?.subtle) {
    const enc = new TextEncoder().encode(text);
    const buf = await window.crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for non-HTTPS test contexts
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}
