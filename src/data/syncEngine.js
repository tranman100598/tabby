import { getSupabase, isSupabaseConfigured } from './supabaseClient.js';
import { getAuthState, setSyncStatus } from './auth.js';
import { getState, hydrateStateFromCloud, subscribe } from './store.js';

let syncTimer = null;
let storeUnsub = null;
let isPulling = false;

/**
 * Start bidirectional Supabase cloud sync for the authenticated Supabase user.
 * Pulls workspace state + waiting e-receipts on start, and debounces writes on edits.
 */
export async function startCloudSync() {
  stopCloudSync();

  const { user, mode } = getAuthState();
  if (!user || mode !== 'supabase' || !isSupabaseConfigured()) {
    return;
  }

  await pullFromCloud();

  storeUnsub = subscribe(() => {
    if (isPulling) return;
    schedulePush();
  });
}

export function stopCloudSync() {
  if (syncTimer) {
    window.clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (storeUnsub) {
    storeUnsub();
    storeUnsub = null;
  }
}

function schedulePush() {
  if (syncTimer) window.clearTimeout(syncTimer);
  setSyncStatus('syncing');
  syncTimer = window.setTimeout(() => {
    pushToCloud();
  }, 750);
}

export async function pullFromCloud() {
  const { user, mode } = getAuthState();
  if (!user || mode !== 'supabase' || !isSupabaseConfigured()) return false;

  const sb = getSupabase();
  setSyncStatus('syncing');
  isPulling = true;

  try {
    const { data, error } = await sb
      .from('user_workspaces')
      .select('state_json, updated_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      console.warn('Supabase pull warning:', error.message);
      setSyncStatus('error');
      return false;
    }

    if (data?.state_json && typeof data.state_json === 'object') {
      hydrateStateFromCloud(data.state_json);
    } else {
      // Brand new cloud user: push their initial personalized workspace
      await pushToCloud();
    }

    // Also fetch any newly arrived e-receipts for the user's checkout email
    const checkoutEmail = (getState().settings?.profile?.checkoutEmail || '').trim().toLowerCase();
    if (checkoutEmail) {
      const { data: inboxRows } = await sb
        .from('e_receipt_inbox')
        .select('*')
        .ilike('recipient_email', checkoutEmail)
        .eq('status', 'waiting')
        .order('received_at', { ascending: false })
        .limit(20);

      if (Array.isArray(inboxRows) && inboxRows.length > 0) {
        const current = getState();
        const existingIds = new Set((current.eReceipts || []).map((er) => er.id));
        const incoming = inboxRows
          .filter((row) => !existingIds.has(row.id))
          .map((row) => ({
            id: row.id,
            merchant: row.merchant,
            provider: row.provider || 'E-Receipt',
            receivedAt: row.received_at,
            sourceEmail: row.recipient_email,
            tax: Number(row.tax) || 0,
            tipPct: Number(row.tip_pct ?? 18),
            items: Array.isArray(row.items) ? row.items : [],
          }));
        if (incoming.length > 0) {
          hydrateStateFromCloud({
            ...current,
            eReceipts: [...incoming, ...(current.eReceipts || [])],
          });
        }
      }
    }

    setSyncStatus('synced', new Date().toISOString());
    return true;
  } catch (err) {
    console.warn('Cloud pull failed:', err);
    setSyncStatus('offline');
    return false;
  } finally {
    isPulling = false;
  }
}

export async function pushToCloud() {
  const { user, mode } = getAuthState();
  if (!user || mode !== 'supabase' || !isSupabaseConfigured()) return false;

  const sb = getSupabase();
  const snapshot = getState();
  setSyncStatus('syncing');

  try {
    const nowIso = new Date().toISOString();
    const { error } = await sb.from('user_workspaces').upsert(
      {
        user_id: user.id,
        state_json: snapshot,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      console.warn('Supabase push warning:', error.message);
      setSyncStatus('error');
      return false;
    }

    // Keep profile row updated for checkout_email e-receipt routing
    const profile = snapshot.settings?.profile || {};
    await sb.from('profiles').upsert(
      {
        id: user.id,
        display_name: profile.name || user.name || 'You',
        checkout_email: (profile.checkoutEmail || '').trim().toLowerCase() || null,
        zelle_bank: snapshot.settings?.zelleBank || 'amex',
        zelle_handle: profile.handles?.zelle || '',
        venmo_handle: profile.handles?.venmo || '',
        apple_cash_handle: profile.handles?.appleCash || '',
        cash_app_handle: profile.handles?.cashApp || '',
        paypal_handle: profile.handles?.paypal || '',
        theme: snapshot.settings?.theme || 'light',
        accent: snapshot.settings?.accent || 'blue',
      },
      { onConflict: 'id' }
    );

    setSyncStatus('synced', nowIso);
    return true;
  } catch (err) {
    console.warn('Cloud push failed:', err);
    setSyncStatus('offline');
    return false;
  }
}
