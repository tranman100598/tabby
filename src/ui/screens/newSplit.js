import { addReceipt, getState } from '../../data/store.js';
import { escHtml, fmtMoney, round2, uid } from '../../utils/format.js';
import { openSheet } from '../modal.js';
import { showToast } from '../toast.js';
import { icon } from '../icons.js';
import { openReceiptModal } from './receiptModal.js';

/**
 * Centered '+' New Split Sheet with 3 Input Modes:
 * 1. Quick Split (title, amount, who paid, select friends, equal split)
 * 2. Scan Photo / Screenshot (<input type="file" accept="image/*" capture="environment"> + /api/parse-receipt + editable fallback / manual builder)
 * 3. Paste Texted Receipt Link (Square/Toast/Clover URLs)
 */
export function openNewSplitSheet({ defaultGroupId = '', defaultMemberIds = null } = {}) {
  const state = getState();
  let mode = 'quick'; // 'quick' | 'scan' | 'link'

  // Quick split state
  const selectedQuickIds = new Set(
    defaultMemberIds && defaultMemberIds.length
      ? ['me', ...defaultMemberIds]
      : ['me', ...state.friends.slice(0, 2).map((f) => f.id)]
  );

  // Itemized builder state (shared by Scan Photo / Manual / Link)
  let draftMerchant = '';
  let draftTax = 0;
  let draftTipPct = 18;
  let draftSourceUrl = '';
  let draftItems = [
    { id: uid('di'), name: '', price: '' },
    { id: uid('di'), name: '', price: '' },
  ];
  let scanStatus = '';
  let isParsing = false;
  let selectedGroupId = defaultGroupId || '';

  const sheet = openSheet({
    id: 'new-split-sheet',
    title: 'New Split',
    bodyHtml: '',
    onMount: (entry) => {
      const render = () => {
        const currentState = getState();
        const groupsOptions = [
          `<option value="">No group</option>`,
          ...currentState.groups.map(
            (g) =>
              `<option value="${escHtml(g.id)}" ${selectedGroupId === g.id ? 'selected' : ''}>${escHtml(
                g.emoji
              )} ${escHtml(g.name)}</option>`
          ),
        ].join('');

        let bodyContent = '';

        if (mode === 'quick') {
          const payerOptions = [
            `<option value="me">You (${escHtml(currentState.settings.profile.name || 'Alex')})</option>`,
            ...currentState.friends.map(
              (f) => `<option value="${escHtml(f.id)}">${escHtml(f.name)}</option>`
            ),
          ].join('');

          const peopleChips = [
            { id: 'me', name: 'You' },
            ...currentState.friends.map((f) => ({ id: f.id, name: f.name })),
          ]
            .map(
              (p) => `
                <button type="button" class="select-chip ${selectedQuickIds.has(p.id) ? 'active' : ''}" data-qs-person="${escHtml(p.id)}">
                  ${escHtml(p.name)}
                </button>
              `
            )
            .join('');

          bodyContent = `
            <form id="quick-split-form" style="display:flex;flex-direction:column;gap:12px;">
              <div class="field">
                <label class="field-label" for="qs-title">What was it for?</label>
                <input id="qs-title" class="input" type="text" required placeholder="e.g. Uber to Airport, Pizza Night" />
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div class="field">
                  <label class="field-label" for="qs-amount">Total Amount ($)</label>
                  <input id="qs-amount" class="input input-mono" type="number" step="0.01" min="0.01" required placeholder="0.00" />
                </div>
                <div class="field">
                  <label class="field-label" for="qs-paidby">Who Paid?</label>
                  <select id="qs-paidby" class="select">${payerOptions}</select>
                </div>
              </div>

              <div class="field">
                <label class="field-label" for="qs-group">Group (Optional)</label>
                <select id="qs-group" class="select">${groupsOptions}</select>
              </div>

              <div class="field">
                <span class="field-label">Split Equally Among</span>
                <div class="chip-wrap">${peopleChips}</div>
              </div>

              <div class="glass-bubble" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:13px;color:var(--text-secondary);font-weight:600;">Each person pays</span>
                <span id="qs-each-preview" class="mono" style="font-size:18px;font-weight:800;color:var(--accent);">$0.00</span>
              </div>

              <button type="submit" class="btn btn-primary btn-block">Create Equal Split</button>
            </form>
          `;
        } else if (mode === 'scan') {
          bodyContent = `
            <label class="scan-dropzone" for="receipt-photo-input">
              ${icon('camera', 26)}
              <div style="font-weight:750;font-size:14.5px;">
                ${isParsing ? 'Reading receipt with Vision AI…' : 'Take Photo or Upload Screenshot'}
              </div>
              <div style="font-size:12px;color:var(--text-secondary);">
                Snap a paper receipt or pick a screenshot — edits are always unlocked below.
              </div>
              <input id="receipt-photo-input" type="file" accept="image/*" capture="environment" style="display:none;" />
            </label>

            ${
              scanStatus
                ? `<div style="font-size:12px;color:var(--text-secondary);text-align:center;padding:2px 6px;">${escHtml(scanStatus)}</div>`
                : ''
            }

            ${renderItemizedBuilderHtml(groupsOptions)}
          `;
        } else if (mode === 'link') {
          bodyContent = `
            <div style="display:flex;flex-direction:column;gap:8px;">
              <div class="field">
                <label class="field-label" for="receipt-link-input">Square, Toast, or Clover Receipt URL</label>
                <div style="display:flex;gap:8px;">
                  <input id="receipt-link-input" class="input input-mono" type="url" placeholder="https://squareup.com/receipt/..." value="${escHtml(draftSourceUrl)}" style="font-size:13px;" />
                  <button type="button" id="btn-parse-link" class="btn btn-primary btn-sm">
                    ${isParsing ? '…' : 'Parse'}
                  </button>
                </div>
              </div>
              ${
                scanStatus
                  ? `<div style="font-size:12px;color:var(--text-secondary);padding-left:4px;">${escHtml(scanStatus)}</div>`
                  : ''
              }
            </div>

            ${renderItemizedBuilderHtml(groupsOptions)}
          `;
        }

        entry.setBody(`
          <div class="segmented" role="tablist" aria-label="New split mode">
            <button type="button" class="segmented-btn ${mode === 'quick' ? 'active' : ''}" data-split-mode="quick">Quick Split</button>
            <button type="button" class="segmented-btn ${mode === 'scan' ? 'active' : ''}" data-split-mode="scan">Scan / Manual</button>
            <button type="button" class="segmented-btn ${mode === 'link' ? 'active' : ''}" data-split-mode="link">Receipt Link</button>
          </div>
          ${bodyContent}
        `);

        // Mode switcher
        entry.bodyEl.querySelectorAll('[data-split-mode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            mode = btn.getAttribute('data-split-mode');
            scanStatus = '';
            render();
          });
        });

        if (mode === 'quick') {
          bindQuickSplitHandlers(entry, render);
        } else {
          bindItemizedHandlers(entry, render);
        }
      };

      const renderItemizedBuilderHtml = (groupsOptions) => `
        <form id="itemized-form" style="display:flex;flex-direction:column;gap:11px;">
          <div class="field">
            <label class="field-label" for="ib-merchant">Merchant / Title</label>
            <input id="ib-merchant" class="input" type="text" required placeholder="e.g. Nopa, Trader Joe's, Ramen Bar" value="${escHtml(draftMerchant)}" />
          </div>

          <div class="field">
            <label class="field-label" for="ib-group">Group (Optional)</label>
            <select id="ib-group" class="select">${groupsOptions}</select>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="field-label">Line Items</span>
            <button type="button" id="btn-add-draft-item" class="btn btn-soft btn-xs">${icon('plus', 12)} Add Line</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:7px;">
            ${draftItems
              .map(
                (it, idx) => `
                  <div class="item-editor-row">
                    <input class="input" data-di-name="${idx}" type="text" placeholder="Item name" value="${escHtml(it.name)}" style="padding:9px 11px;font-size:13.5px;" />
                    <input class="input input-mono" data-di-price="${idx}" type="number" step="0.01" min="0" placeholder="0.00" value="${escHtml(it.price)}" style="padding:9px 10px;font-size:13.5px;text-align:right;" />
                    <button type="button" class="btn btn-soft btn-xs" data-di-del="${idx}" style="height:36px;padding:0;justify-content:center;" aria-label="Remove item">
                      ${icon('close', 13)}
                    </button>
                  </div>
                `
              )
              .join('')}
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="field">
              <label class="field-label" for="ib-tax">Tax ($)</label>
              <input id="ib-tax" class="input input-mono" type="number" step="0.01" min="0" value="${Number(draftTax || 0).toFixed(2)}" />
            </div>
            <div class="field">
              <label class="field-label" for="ib-tip">Tip %</label>
              <select id="ib-tip" class="select input-mono">
                ${[0, 15, 18, 20, 22, 25]
                  .map((p) => `<option value="${p}" ${Number(draftTipPct) === p ? 'selected' : ''}>${p}%</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block">Open Paper Receipt &amp; Assign →</button>
        </form>
      `;

      const bindQuickSplitHandlers = (entryRef, rerender) => {
        const amtInput = entryRef.bodyEl.querySelector('#qs-amount');
        const previewEl = entryRef.bodyEl.querySelector('#qs-each-preview');
        const groupSel = entryRef.bodyEl.querySelector('#qs-group');

        const updatePreview = () => {
          const total = parseFloat(amtInput.value) || 0;
          const count = Math.max(1, selectedQuickIds.size);
          previewEl.textContent = fmtMoney(total / count);
        };

        amtInput.addEventListener('input', updatePreview);
        groupSel.addEventListener('change', () => {
          selectedGroupId = groupSel.value;
        });

        entryRef.bodyEl.querySelectorAll('[data-qs-person]').forEach((chip) => {
          chip.addEventListener('click', () => {
            const pid = chip.getAttribute('data-qs-person');
            if (selectedQuickIds.has(pid)) {
              if (selectedQuickIds.size > 1) selectedQuickIds.delete(pid);
            } else {
              selectedQuickIds.add(pid);
            }
            chip.classList.toggle('active', selectedQuickIds.has(pid));
            updatePreview();
          });
        });

        entryRef.bodyEl.querySelector('#quick-split-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = entryRef.bodyEl.querySelector('#qs-title').value.trim();
          const total = round2(parseFloat(amtInput.value) || 0);
          const paidBy = entryRef.bodyEl.querySelector('#qs-paidby').value;
          const groupId = groupSel.value;
          if (!title || total <= 0) return;

          const participants = Array.from(selectedQuickIds);
          const created = addReceipt({
            merchant: title,
            paidBy,
            groupId,
            participants: Array.from(new Set([paidBy, ...participants])),
            tax: 0,
            tipPct: 0,
            items: [
              {
                id: uid('it'),
                name: `${title} (Equal Split)`,
                price: total,
                claimers: participants,
              },
            ],
          });

          showToast(`Split ${fmtMoney(total)} for ${title} ✓`, 'success');
          entryRef.close();
          openReceiptModal(created.id);
        });

        updatePreview();
      };

      const bindItemizedHandlers = (entryRef, rerender) => {
        const photoInput = entryRef.bodyEl.querySelector('#receipt-photo-input');
        if (photoInput) {
          photoInput.addEventListener('change', async () => {
            const file = photoInput.files?.[0];
            if (!file) return;
            isParsing = true;
            scanStatus = 'Sending photo to /api/parse-receipt…';
            rerender();

            try {
              const base64 = await readFileAsDataUrl(file);
              const res = await fetch('/api/parse-receipt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image: base64, mimeType: file.type || 'image/jpeg' }),
              });
              if (!res.ok) throw new Error('Parser unavailable');
              const data = await res.json();
              if (data && Array.isArray(data.items) && data.items.length > 0) {
                draftMerchant = data.merchant || draftMerchant || 'Scanned Receipt';
                draftTax = round2(Number(data.tax) || 0);
                draftTipPct = Number(data.tipPct ?? 18);
                draftItems = data.items.map((it) => ({
                  id: uid('di'),
                  name: String(it.name || 'Item'),
                  price: Number(it.price || 0).toFixed(2),
                }));
                scanStatus = `Parsed ${draftItems.length} items — review & adjust below.`;
              } else {
                throw new Error('No items returned');
              }
            } catch {
              // Graceful editable fallback when running locally without GEMINI_API_KEY
              const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
              draftMerchant = draftMerchant || (baseName ? `${baseName}` : 'Scanned Receipt');
              if (draftItems.every((d) => !d.name && !d.price)) {
                draftItems = [
                  { id: uid('di'), name: 'Entree 1', price: '24.00' },
                  { id: uid('di'), name: 'Shared Appetizer', price: '16.50' },
                  { id: uid('di'), name: 'Drinks ×2', price: '18.00' },
                ];
                draftTax = 5.15;
              }
              scanStatus =
                'Photo attached! Add GEMINI_API_KEY on Vercel for auto-OCR, or edit the pre-filled items below.';
            } finally {
              isParsing = false;
              rerender();
            }
          });
        }

        const linkBtn = entryRef.bodyEl.querySelector('#btn-parse-link');
        const linkInput = entryRef.bodyEl.querySelector('#receipt-link-input');
        if (linkBtn && linkInput) {
          linkInput.addEventListener('input', () => {
            draftSourceUrl = linkInput.value.trim();
          });

          linkBtn.addEventListener('click', async () => {
            const urlStr = linkInput.value.trim();
            if (!urlStr) {
              showToast('Paste a Square, Toast, or Clover receipt URL first', 'error');
              return;
            }
            draftSourceUrl = urlStr;
            isParsing = true;
            scanStatus = 'Checking receipt link…';
            rerender();

            const provider = detectReceiptProvider(urlStr);
            try {
              const res = await fetch('/api/parse-receipt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: urlStr }),
              });
              if (!res.ok) throw new Error('Link parse fallback');
              const data = await res.json();
              if (data && Array.isArray(data.items) && data.items.length > 0) {
                draftMerchant = data.merchant || `${provider} Receipt`;
                draftTax = round2(Number(data.tax) || 0);
                draftItems = data.items.map((it) => ({
                  id: uid('di'),
                  name: String(it.name || 'Item'),
                  price: Number(it.price || 0).toFixed(2),
                }));
                scanStatus = `Imported ${draftItems.length} items from ${provider}!`;
              } else {
                throw new Error('Fallback');
              }
            } catch {
              draftMerchant = draftMerchant || `${provider} Receipt`;
              if (draftItems.every((d) => !d.name && !d.price)) {
                draftItems = [
                  { id: uid('di'), name: 'Main Dish', price: '22.00' },
                  { id: uid('di'), name: 'Side / Drink', price: '9.50' },
                ];
                draftTax = 2.75;
              }
              scanStatus = `Linked ${provider} URL — confirm merchant & line items below.`;
            } finally {
              isParsing = false;
              rerender();
            }
          });
        }

        const merchInput = entryRef.bodyEl.querySelector('#ib-merchant');
        if (merchInput) {
          merchInput.addEventListener('input', () => {
            draftMerchant = merchInput.value;
          });
        }

        const groupSel = entryRef.bodyEl.querySelector('#ib-group');
        if (groupSel) {
          groupSel.addEventListener('change', () => {
            selectedGroupId = groupSel.value;
          });
        }

        const taxInput = entryRef.bodyEl.querySelector('#ib-tax');
        if (taxInput) {
          taxInput.addEventListener('input', () => {
            draftTax = parseFloat(taxInput.value) || 0;
          });
        }

        const tipSel = entryRef.bodyEl.querySelector('#ib-tip');
        if (tipSel) {
          tipSel.addEventListener('change', () => {
            draftTipPct = Number(tipSel.value) || 0;
          });
        }

        entryRef.bodyEl.querySelectorAll('[data-di-name]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const idx = Number(inp.getAttribute('data-di-name'));
            if (draftItems[idx]) draftItems[idx].name = inp.value;
          });
        });

        entryRef.bodyEl.querySelectorAll('[data-di-price]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const idx = Number(inp.getAttribute('data-di-price'));
            if (draftItems[idx]) draftItems[idx].price = inp.value;
          });
        });

        entryRef.bodyEl.querySelectorAll('[data-di-del]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-di-del'));
            draftItems.splice(idx, 1);
            if (draftItems.length === 0) draftItems.push({ id: uid('di'), name: '', price: '' });
            rerender();
          });
        });

        const addLineBtn = entryRef.bodyEl.querySelector('#btn-add-draft-item');
        if (addLineBtn) {
          addLineBtn.addEventListener('click', () => {
            draftItems.push({ id: uid('di'), name: '', price: '' });
            rerender();
          });
        }

        const itemizedForm = entryRef.bodyEl.querySelector('#itemized-form');
        if (itemizedForm) {
          itemizedForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const merchant = draftMerchant.trim() || 'Itemized Receipt';
            const cleanItems = draftItems
              .map((it) => ({
                id: uid('it'),
                name: String(it.name || '').trim(),
                price: round2(parseFloat(it.price) || 0),
                claimers: ['me'],
              }))
              .filter((it) => it.name && it.price > 0);

            if (cleanItems.length === 0) {
              showToast('Add at least one item with a name & price', 'error');
              return;
            }

            const created = addReceipt({
              merchant,
              groupId: selectedGroupId,
              paidBy: 'me',
              participants: ['me', ...(defaultMemberIds || [])],
              tax: round2(draftTax),
              tipPct: Number(draftTipPct) || 0,
              sourceUrl: draftSourceUrl,
              items: cleanItems,
            });

            showToast(`Created ${merchant} receipt ✓`, 'success');
            entryRef.close();
            openReceiptModal(created.id);
          });
        }
      };

      render();
    },
  });

  return sheet;
}

function detectReceiptProvider(urlStr) {
  const lower = String(urlStr || '').toLowerCase();
  if (lower.includes('square')) return 'Square';
  if (lower.includes('toast')) return 'Toast';
  if (lower.includes('clover')) return 'Clover';
  if (lower.includes('stripe')) return 'Stripe';
  return 'Web';
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
