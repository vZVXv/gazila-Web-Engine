// ZVX UI v1.2 — Современный ПК-интерфейс с нуля поверх движка «Газила» (mods/zvx-ui/mod.js)
// Все тексты, цены, иконки деталей, бонусы и аватары берутся на лету из оригинального JAR пользователя.
window.GazilaMods.register('zvx-ui', {
  _root: null,
  _tab: 'districts',
  _booted: false,
  _visibleMode: 'none', // 'none' | 'hub' | 'pause' | 'result'
  _showWelcome: false,
  _confirm: null, // { title, tone, warning, origText, rows, okLabel, okCls, onConfirm }
  _lastRenderSig: '',
  _iconCache: {},
  _avatarCache: {},
  _bonusCache: {},
  _logoUrl: null,
  _toastTimer: 0,

  _LS_WELCOME: 'zvx_ui_welcome_seen_v1',
  _LS_SCHOOL_DONE: 'zvx_ui_school_done_v1',
  _LS_BANNER_HIDE: 'zvx_ui_school_banner_hide_v1',

  _s(idx, fallback) {
    const arr = window.a && a.f_a_ALjava_lang_String_;
    if (arr && arr[idx] != null && arr[idx] !== '') return String(arr[idx]);
    return fallback || '';
  },

  _esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;');
  },

  _imgToUrl(jImg) {
    if (!jImg || !jImg.source) return null;
    try {
      const cv = document.createElement('canvas');
      cv.width = jImg.width || jImg.source.naturalWidth || 1;
      cv.height = jImg.height || jImg.source.naturalHeight || 1;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(jImg.source, 0, 0);
      return cv.toDataURL();
    } catch (e) { return null; }
  },

  _sliceToUrl(jImg, sx, sy, sw, sh) {
    if (!jImg || !jImg.source || sw <= 0 || sh <= 0) return null;
    try {
      const cv = document.createElement('canvas');
      cv.width = sw;
      cv.height = sh;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(jImg.source, sx, sy, sw, sh, 0, 0, sw, sh);
      return cv.toDataURL();
    } catch (e) { return null; }
  },

  _ensureMenuIcons() {
    if (!window.f) return;
    if (!f.f_a_ALjavax_microedition_lcdui_Image_ || !f.f_a_ALjavax_microedition_lcdui_Image_[0] || !f.f_i_Ljavax_microedition_lcdui_Image_) {
      try { f.m_o___V(); } catch (e) {}
    }
    if (!this._logoUrl && f.f_f_Ljavax_microedition_lcdui_Image_) {
      this._logoUrl = this._imgToUrl(f.f_f_Ljavax_microedition_lcdui_Image_);
    }
    if (f.f_a_ALjavax_microedition_lcdui_Image_) {
      for (let i = 0; i < f.f_a_ALjavax_microedition_lcdui_Image_.length; i++) {
        if (!this._iconCache[i] && f.f_a_ALjavax_microedition_lcdui_Image_[i]) {
          this._iconCache[i] = this._imgToUrl(f.f_a_ALjavax_microedition_lcdui_Image_[i]);
        }
      }
    }
    // Avatars (6 rivals)
    const av = f.f_i_Ljavax_microedition_lcdui_Image_;
    if (av && av.source) {
      const sz = av.height;
      for (let idx = 1; idx <= 6; idx++) {
        if (!this._avatarCache[idx] && (idx - 1) * sz + sz <= av.width) {
          this._avatarCache[idx] = this._sliceToUrl(av, (idx - 1) * sz, 0, sz, sz);
        }
      }
    }
    // 7 Road Bonus Icons from f.f67e (f.f_e_Ljavax_microedition_lcdui_Image_, 168x24 -> 7x 24x24)
    const bImg = f.f_e_Ljavax_microedition_lcdui_Image_;
    if (bImg && bImg.source) {
      const bw = Math.floor(bImg.width / 7);
      const bh = bImg.height;
      for (let idx = 0; idx < 7; idx++) {
        if (!this._bonusCache[idx] && bw > 0 && bh > 0) {
          this._bonusCache[idx] = this._sliceToUrl(bImg, idx * bw, 0, bw, bh);
        }
      }
    }
  },

  _parseHelpContent(raw) {
    const text = String(raw || '').replace(/\r\n/g, '\n');
    const introLines = [];
    const bonuses = [];
    const outroLines = [];
    let currentBonus = null;
    let inOutro = false;

    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      const m = trimmed.match(/^#([0-6])\s*(.*)$/);
      if (m) {
        if (currentBonus) bonuses.push(currentBonus);
        currentBonus = { idx: parseInt(m[1], 10), lines: [] };
        if (m[2] && m[2].trim()) currentBonus.lines.push(m[2].trim());
        inOutro = false;
        continue;
      }
      if (!currentBonus) {
        introLines.push(rawLine);
      } else if (inOutro) {
        outroLines.push(rawLine);
      } else {
        // After the 7th bonus (#6) if a blank line separates trailing rules, send the rest to outro
        if (bonuses.length >= 6 && trimmed === '' && currentBonus.lines.length > 0) {
          inOutro = true;
        } else if (trimmed !== '') {
          currentBonus.lines.push(trimmed);
        }
      }
    }
    if (currentBonus) bonuses.push(currentBonus);

    return {
      intro: introLines.join('\n').trim(),
      bonuses,
      outro: outroLines.join('\n').trim()
    };
  },

  _injectStyles() {
    if (document.getElementById('zvx-ui-style')) return;
    const st = document.createElement('style');
    st.id = 'zvx-ui-style';
    st.textContent = `
      .zvx-overlay {
        position: absolute; inset: 0; z-index: 18;
        display: flex; align-items: center; justify-content: center;
        padding: 14px;
        background: radial-gradient(circle at 20% 0%, rgba(127, 29, 29, 0.35) 0%, rgba(7, 10, 16, 0.96) 65%);
        backdrop-filter: blur(4px);
        color: #e2e8f0;
        font-family: "Segoe UI", system-ui, sans-serif;
      }
      .zvx-overlay.zvx-modal-bg {
        background: rgba(5, 8, 14, 0.78);
        backdrop-filter: blur(5px);
      }
      .zvx-overlay[hidden] { display: none !important; }

      .zvx-shell {
        position: relative;
        width: min(1060px, 98%); height: min(690px, 96%);
        display: flex; flex-direction: column;
        background: #0b1019; border: 1px solid #263549; border-radius: 12px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85);
        overflow: hidden;
      }
      .zvx-header {
        display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
        padding: 12px 16px;
        background: linear-gradient(90deg, #161018 0%, #111827 55%, #0f172a 100%);
        border-bottom: 1px solid #253348;
      }
      .zvx-brand { display: flex; align-items: center; gap: 12px; }
      .zvx-logo-img { height: 34px; image-rendering: pixelated; filter: drop-shadow(0 2px 6px rgba(0,0,0,0.6)); }
      .zvx-brand-tag {
        font-family: Consolas, monospace; font-size: 11px; font-weight: 700;
        padding: 2px 8px; border-radius: 999px;
        background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.45); color: #fbbf24;
      }
      .zvx-stats-bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .zvx-stat-pill {
        display: flex; flex-direction: column; padding: 4px 10px; border-radius: 7px;
        background: #080c14; border: 1px solid #1e2d42; min-width: 90px;
      }
      .zvx-stat-pill small { font-size: 10px; color: #7c8ea8; text-transform: uppercase; letter-spacing: 0.04em; }
      .zvx-stat-pill b { font-family: Consolas, monospace; font-size: 14px; color: #4ade80; }
      .zvx-stat-pill.fare b { color: #fbbf24; }
      .zvx-mini-bars { display: flex; gap: 8px; }
      .zvx-mini-bar { display: flex; flex-direction: column; gap: 2px; font-size: 10px; color: #94a3b8; }
      .zvx-pips { display: flex; gap: 2px; }
      .zvx-pip { width: 10px; height: 6px; border-radius: 2px; background: #1e293b; border: 1px solid #334155; }
      .zvx-pip.on { background: #38bdf8; border-color: #7dd3fc; box-shadow: 0 0 6px rgba(56, 189, 248, 0.45); }

      .zvx-nav {
        display: flex; align-items: center; gap: 6px; padding: 8px 14px;
        background: #0e1522; border-bottom: 1px solid #1f2d40; flex-wrap: wrap;
      }
      .zvx-tab {
        padding: 7px 13px; border-radius: 7px; border: 1px solid #243347;
        background: #131d2d; color: #94a3b8; font-size: 12.5px; font-weight: 700; cursor: pointer;
        transition: all 0.14s ease;
      }
      .zvx-tab:hover { background: #1a273b; color: #f1f5f9; }
      .zvx-tab.active {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        border-color: #fbbf24; color: #0b0f17;
      }
      .zvx-nav-spacer { flex: 1; }
      .zvx-tut-btn {
        padding: 7px 12px; border-radius: 7px; border: 1px solid rgba(56, 189, 248, 0.5);
        background: rgba(56, 189, 248, 0.14); color: #7dd3fc; font-size: 12px; font-weight: 700; cursor: pointer;
        transition: all 0.14s ease;
      }
      .zvx-tut-btn:hover { background: rgba(56, 189, 248, 0.28); color: #e0f2fe; }
      .zvx-tut-btn.pulse {
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.35);
      }

      .zvx-body {
        flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px;
        scrollbar-width: thin; scrollbar-color: #334a66 #080d14;
      }
      .zvx-body::-webkit-scrollbar { width: 9px; }
      .zvx-body::-webkit-scrollbar-track { background: #070b12; }
      .zvx-body::-webkit-scrollbar-thumb {
        background: linear-gradient(180deg, rgba(245, 158, 11, 0.55), rgba(56, 189, 248, 0.55));
        border: 2px solid #070b12; border-radius: 999px;
      }

      /* Driving School Recommendation Banner */
      .zvx-school-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        margin-bottom: 12px; padding: 10px 14px; border-radius: 9px;
        background: linear-gradient(90deg, rgba(14, 116, 144, 0.24) 0%, rgba(16, 23, 36, 0.92) 70%);
        border: 1px solid rgba(56, 189, 248, 0.48);
      }
      .zvx-school-banner-text { display: flex; flex-direction: column; gap: 2px; }
      .zvx-school-banner-text b { font-size: 13px; color: #7dd3fc; }
      .zvx-school-banner-text span { font-size: 12px; color: #cbd5e1; }
      .zvx-school-banner-actions { display: flex; align-items: center; gap: 8px; }
      .zvx-school-close {
        background: transparent; border: 1px solid #334155; color: #94a3b8;
        border-radius: 6px; padding: 6px 9px; cursor: pointer; font-size: 12px;
      }
      .zvx-school-close:hover { background: #1e293b; color: #f8fafc; }

      /* Startup Driving School Welcome Modal inside ZVX Shell */
      .zvx-welcome-scrim {
        position: absolute; inset: 0; z-index: 25;
        display: flex; align-items: center; justify-content: center; padding: 16px;
        background: rgba(4, 7, 13, 0.84); backdrop-filter: blur(5px);
      }
      .zvx-welcome-card {
        width: min(500px, 95%); background: #0e1522;
        border: 1px solid rgba(56, 189, 248, 0.55); border-radius: 12px;
        padding: 20px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85);
        display: flex; flex-direction: column; gap: 12px;
      }
      .zvx-welcome-card h2 { font-size: 18px; color: #7dd3fc; display: flex; align-items: center; gap: 8px; }
      .zvx-welcome-card p { font-size: 13px; color: #cbd5e1; line-height: 1.5; }
      .zvx-welcome-keys {
        display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px;
        padding: 10px 12px; border-radius: 8px; background: #070b12; border: 1px solid #1e2d42;
        font-size: 12px; color: #94a3b8;
      }
      .zvx-welcome-keys b { font-family: Consolas, monospace; color: #fbbf24; margin-right: 4px; }
      .zvx-welcome-btns { display: flex; gap: 10px; margin-top: 4px; }
      .zvx-confirm-card {
        width: min(500px, 95%); background: #0e1522;
        border: 1px solid rgba(245, 158, 11, 0.55); border-radius: 12px;
        padding: 18px 20px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.88);
        display: flex; flex-direction: column; gap: 12px;
      }
      .zvx-confirm-card.danger { border-color: rgba(239, 68, 68, 0.65); }
      .zvx-confirm-card h2 { font-size: 17px; color: #fbbf24; display: flex; align-items: center; gap: 8px; }
      .zvx-confirm-card.danger h2 { color: #fca5a5; }
      .zvx-confirm-warn {
        padding: 9px 11px; border-radius: 7px; font-size: 12.5px; line-height: 1.45; font-weight: 600;
        background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.45); color: #fecaca;
      }
      .zvx-confirm-orig {
        font-size: 12.5px; line-height: 1.48; color: #cbd5e1; white-space: pre-wrap;
        background: #080c14; border: 1px solid #1e2d42; border-radius: 7px; padding: 9px 11px;
      }
      .zvx-confirm-rows {
        display: flex; flex-direction: column; gap: 5px;
        background: #070b12; border: 1px solid #1e2d42; border-radius: 7px; padding: 10px 12px;
        font-family: Consolas, monospace; font-size: 12.5px;
      }
      .zvx-confirm-row { display: flex; justify-content: space-between; gap: 12px; }
      .zvx-confirm-row.sep { border-top: 1px solid #263549; padding-top: 6px; margin-top: 2px; font-weight: 800; }

      /* Districts Grid */
      .zvx-dist-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(225px, 1fr)); gap: 11px;
      }
      .zvx-card {
        display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
        padding: 12px; border-radius: 9px;
        background: #101724; border: 1px solid #223044;
        transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .zvx-card.unlocked:hover { border-color: #4ade80; transform: translateY(-2px); box-shadow: 0 8px 20px rgba(0,0,0,0.45); }
      .zvx-card.buyable { border-color: rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.05); }
      .zvx-card.locked { opacity: 0.56; }
      .zvx-card.bonus { border-color: rgba(239, 68, 68, 0.55); background: linear-gradient(160deg, rgba(127, 29, 29, 0.22) 0%, #101724 70%); }
      .zvx-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; }
      .zvx-card-num { font-family: Consolas, monospace; font-size: 11px; color: #64748b; font-weight: 700; }
      .zvx-card-title { font-size: 14px; font-weight: 800; color: #f8fafc; margin-top: 2px; }
      .zvx-card-desc { font-size: 11.5px; color: #94a3b8; line-height: 1.4; }
      .zvx-badge {
        font-family: Consolas, monospace; font-size: 10px; font-weight: 700;
        padding: 2px 7px; border-radius: 4px; white-space: nowrap;
      }
      .zvx-badge.ok { background: rgba(34, 197, 94, 0.16); color: #4ade80; border: 1px solid rgba(34, 197, 94, 0.4); }
      .zvx-badge.warn { background: rgba(245, 158, 11, 0.16); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); }
      .zvx-badge.lock { background: #1e293b; color: #94a3b8; border: 1px solid #334155; }
      .zvx-badge.hot { background: rgba(239, 68, 68, 0.2); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
      .zvx-badge.info { background: rgba(56, 189, 248, 0.16); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.4); }

      .zvx-btn {
        width: 100%; padding: 8px 12px; border-radius: 7px; border: 1px solid #334155;
        background: #1e293b; color: #e2e8f0; font-size: 12.5px; font-weight: 700; cursor: pointer;
        transition: all 0.12s ease;
      }
      .zvx-btn:hover:not(:disabled) { filter: brightness(1.12); }
      .zvx-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .zvx-btn.go { background: linear-gradient(135deg, #16a34a, #22c55e); border-color: #4ade80; color: #052e16; }
      .zvx-btn.buy { background: linear-gradient(135deg, #d97706, #f59e0b); border-color: #fbbf24; color: #0b0f17; }
      .zvx-btn.sell { background: rgba(239, 68, 68, 0.16); border-color: rgba(239, 68, 68, 0.45); color: #fca5a5; }
      .zvx-btn.sec { background: #172132; border-color: #2d405a; color: #cbd5e1; }
      .zvx-btn.sky { background: linear-gradient(135deg, #0284c7, #38bdf8); border-color: #7dd3fc; color: #061826; }

      /* Garage Grid */
      .zvx-garage-list { display: flex; flex-direction: column; gap: 10px; }
      .zvx-cat-row {
        display: grid; grid-template-columns: 185px 1fr; gap: 12px; align-items: center;
        padding: 11px 12px; border-radius: 9px; background: #101724; border: 1px solid #223044;
      }
      @media (max-width: 720px) { .zvx-cat-row { grid-template-columns: 1fr; } }
      .zvx-cat-head { display: flex; align-items: center; gap: 10px; }
      .zvx-part-icon {
        width: 54px; height: 54px; object-fit: contain; image-rendering: pixelated;
        background: #070b12; border: 1px solid #1e2d42; border-radius: 7px; padding: 4px; flex-shrink: 0;
      }
      .zvx-cat-name { font-size: 13.5px; font-weight: 800; color: #f8fafc; }
      .zvx-cat-sub { font-size: 11px; color: #7c8ea8; margin-top: 2px; }
      .zvx-tiers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
      .zvx-tier {
        display: flex; flex-direction: column; justify-content: space-between; gap: 6px;
        padding: 9px; border-radius: 7px; background: #0a0f18; border: 1px solid #1e2a3c;
      }
      .zvx-tier.installed { border-color: #22c55e; background: rgba(34, 197, 94, 0.08); }
      .zvx-tier-name { font-size: 12px; font-weight: 700; color: #f1f5f9; }
      .zvx-tier-bonus { font-family: Consolas, monospace; font-size: 10.5px; color: #7dd3fc; }
      .zvx-tier-price { font-family: Consolas, monospace; font-size: 11.5px; color: #fbbf24; font-weight: 700; }

      /* Highscores */
      .zvx-rank-list { display: flex; flex-direction: column; gap: 7px; max-width: 680px; margin: 0 auto; }
      .zvx-rank-row {
        display: flex; align-items: center; gap: 12px; padding: 9px 14px; border-radius: 8px;
        background: #101724; border: 1px solid #223044;
      }
      .zvx-rank-row.me { border-color: #fbbf24; background: rgba(245, 158, 11, 0.1); }
      .zvx-rank-pos { font-family: Consolas, monospace; font-size: 16px; font-weight: 800; width: 28px; color: #94a3b8; }
      .zvx-rank-row:nth-child(1) .zvx-rank-pos { color: #fbbf24; }
      .zvx-rank-row:nth-child(2) .zvx-rank-pos { color: #cbd5e1; }
      .zvx-rank-row:nth-child(3) .zvx-rank-pos { color: #f97316; }
      .zvx-avatar {
        width: 34px; height: 34px; border-radius: 6px; object-fit: cover; image-rendering: pixelated;
        background: #070b12; border: 1px solid #334155; display: flex; align-items: center; justify-content: center; font-size: 16px;
      }
      .zvx-rank-name { flex: 1; font-size: 14px; font-weight: 700; }
      .zvx-rank-delta { font-family: Consolas, monospace; font-size: 12px; font-weight: 700; }
      .zvx-rank-score { font-family: Consolas, monospace; font-size: 15px; font-weight: 800; color: #4ade80; }

      /* Dedicated Help & Road Bonuses Tab */
      .zvx-help-layout { display: flex; flex-direction: column; gap: 14px; }
      .zvx-help-top-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 12px; }
      @media (max-width: 780px) { .zvx-help-top-grid { grid-template-columns: 1fr; } }
      .zvx-bonus-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(225px, 1fr)); gap: 10px;
      }
      .zvx-bonus-card {
        display: flex; align-items: center; gap: 11px;
        padding: 10px 11px; border-radius: 9px;
        background: #0b111c; border: 1px solid #223044;
      }
      .zvx-bonus-card.good { border-color: rgba(34, 197, 94, 0.38); background: rgba(34, 197, 94, 0.05); }
      .zvx-bonus-card.bad { border-color: rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.05); }
      .zvx-bonus-icon {
        width: 48px; height: 48px; flex-shrink: 0;
        image-rendering: pixelated; object-fit: contain;
        background: #05080f; border: 1px solid #263549; border-radius: 7px; padding: 4px;
      }
      .zvx-bonus-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .zvx-bonus-text { font-size: 12px; color: #e2e8f0; line-height: 1.35; }
      .zvx-pc-keys { display: grid; grid-template-columns: 1fr; gap: 6px; font-size: 12.5px; }
      .zvx-pc-keys div { display: flex; justify-content: space-between; gap: 8px; border-bottom: 1px dashed #1e293b; padding-bottom: 4px; }
      .zvx-pc-keys span { font-family: Consolas, monospace; color: #fbbf24; font-weight: 700; }
      .zvx-pc-keys b { color: #cbd5e1; font-weight: 500; text-align: right; }

      /* Settings */
      .zvx-settings-single { max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
      .zvx-box { background: #101724; border: 1px solid #223044; border-radius: 9px; padding: 13px; display: flex; flex-direction: column; gap: 10px; }
      .zvx-box h3 { font-size: 13px; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.04em; }
      .zvx-set-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 13px; }
      .zvx-help-text { font-size: 12.5px; line-height: 1.5; color: #cbd5e1; white-space: pre-wrap; }

      /* Pause & Results Modals */
      .zvx-modal {
        width: min(440px, 94%); background: #0c121d; border: 1px solid #334863; border-radius: 12px;
        padding: 18px; box-shadow: 0 24px 64px rgba(0,0,0,0.85);
        display: flex; flex-direction: column; gap: 12px;
      }
      .zvx-modal h2 { font-size: 18px; text-align: center; color: #fbbf24; }
      .zvx-res-table { display: flex; flex-direction: column; gap: 6px; background: #070b12; padding: 11px; border-radius: 8px; border: 1px solid #1e2d42; font-family: Consolas, monospace; font-size: 12.5px; }
      .zvx-res-row { display: flex; justify-content: space-between; }
      .zvx-res-row.total { border-top: 1px solid #263549; padding-top: 6px; margin-top: 2px; font-size: 14px; font-weight: 800; color: #4ade80; }
      .zvx-toast {
        position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%);
        background: #0f172a; border: 1px solid #fbbf24; color: #fde68a;
        padding: 7px 14px; border-radius: 999px; font-size: 12px; font-weight: 700;
        box-shadow: 0 8px 24px rgba(0,0,0,0.7); pointer-events: none; z-index: 30;
      }
    `;
    document.head.appendChild(st);
  },

  _showToast(msg) {
    if (!this._root) return;
    let el = this._root.querySelector('.zvx-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'zvx-toast';
      this._root.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.hidden = true; }, 1900);
  },

  _ensureOverlay() {
    if (this._root) return;
    this._injectStyles();
    const wrap = document.getElementById('stage-wrap') || document.body;
    const el = document.createElement('div');
    el.id = 'zvx-ui-overlay';
    el.className = 'zvx-overlay';
    el.hidden = true;
    wrap.appendChild(el);
    this._root = el;
  },

  _instantBootToHub() {
    if (this._booted || !window.f) return;
    const inst = GMidlet.f_a_Lf_;
    if (!inst) return;
    try {
      if (f.f_H_I === 0) {
        f.f_I_I = 0;
        f.m_m___V();
        f.f_e_Z = 1;
        f.m_a__ILjava_lang_String_Ljava_lang_String__V(1, null, null);
      }
      if (f.f_H_I === 1) {
        if (f.f_I_I === 0) f.m_b__I_V(0);
        f.f_K_I = 0;
        f.m_b__I_V(1);
      }
      f.m_o___V();
      f.m_K___V();
      if (f.f_e_Z && window.d) d.m_a__I_V(0);
      this._booted = true;

      // Show Driving School recommendation modal on first launch if not yet completed/seen
      const seen = localStorage.getItem(this._LS_WELCOME) === '1';
      const done = localStorage.getItem(this._LS_SCHOOL_DONE) === '1';
      if (!seen && !done) {
        this._showWelcome = true;
      }
    } catch (err) {
      console.error('[ZVX UI] Boot skip error:', err);
    }
  },

  _openConfirm(cfg) {
    this._confirm = cfg;
    this._lastRenderSig = '';
    this._renderHub();
  },

  _closeConfirm() {
    if (!this._confirm) return;
    this._confirm = null;
    this._lastRenderSig = '';
    this._renderHub();
  },

  _acceptConfirm() {
    if (!this._confirm) return;
    const fn = this._confirm.onConfirm;
    this._confirm = null;
    this._lastRenderSig = '';
    if (typeof fn === 'function') fn();
  },

  _requestStartDistrict(idx) {
    if (!window.f) return;
    if (idx === 7) {
      const money = f.f_g_AI[0];
      const stake = f.f_k_I * f.f_a_AI[7];
      const prize = stake * (g.f_a_AAAB[f.f_r_I][8][0] + 1);
      const cur = this._s(212, '');
      if (money < stake) {
        this._showToast(`Недостаточно средств для ставки (${stake})`);
        return;
      }
      const origText = `${this._s(213, 'Ставка: ')}${stake}${cur}\n${this._s(214, 'Выигрыш: ')}${prize}${cur}\n${this._s(215, 'На счёте: ')}${money}${cur}\n${this._s(216, 'Сделать ставку и начать гонку?')}`;
      this._openConfirm({
        title: `🏁 ${this._s(175, 'Гонка — подтверждение ставки')}`,
        tone: 'warn',
        warning: null,
        origText,
        rows: [
          { label: 'Ставка (спишется сразу)', val: `-${stake}${cur}`, color: '#f87171' },
          { label: 'Приз за 1-е место', val: `+${prize}${cur}`, color: '#4ade80' },
          { label: 'Остаток после ставки', val: `${money - stake}${cur}`, color: '#fbbf24', sep: true }
        ],
        okLabel: `🏁 ${this._s(33, 'Старт')}`,
        okCls: 'go',
        onConfirm: () => this._startDistrict(7)
      });
      return;
    }
    this._startDistrict(idx);
  },

  _startDistrict(idx) {
    if (!window.f) return;
    const money = f.f_g_AI[0];
    if (idx === 7) {
      const stake = f.f_k_I * f.f_a_AI[7];
      const prize = stake * (g.f_a_AAAB[f.f_r_I][8][0] + 1);
      if (money < stake) {
        this._showToast(`Недостаточно средств для ставки (${stake})`);
        return;
      }
      f.f_c_I = stake;
      f.f_d_I = prize;
      f.m_c__I_V(-stake);
      f.m_h___V();
    } else if (idx > f.f_b_I) {
      this._showToast('Сначала откройте этот район!');
      return;
    }
    f.f_a_I = idx;
    f.m_w___V();
    f.m_a__ILjava_lang_String_Ljava_lang_String__V(3, this._s(23, 'OK'), null);
    const loadLbl = h.$new();
    h.prototype.init__Ljava_lang_String_I_V.call(loadLbl, this._s(52, 'ЗАГРУЗКА...'), 1);
    f.f_h_Lh_ = loadLbl;
    this._hide();
  },

  _startTutorial() {
    if (!window.f) return;
    localStorage.setItem(this._LS_WELCOME, '1');
    localStorage.setItem(this._LS_SCHOOL_DONE, '1');
    this._showWelcome = false;
    this._confirm = null;
    f.f_a_I = 0;
    f.m_w___V();
    f.m_a__ILjava_lang_String_Ljava_lang_String__V(13, this._s(30, 'ДАЛЕЕ'), null);
    const loadLbl = h.$new();
    h.prototype.init__Ljava_lang_String_I_V.call(loadLbl, this._s(52, 'ЗАГРУЗКА...'), 1);
    f.f_h_Lh_ = loadLbl;
    this._hide();
  },

  _requestBuyDistrict(idx) {
    if (idx !== f.f_b_I + 1) return;
    const money = f.f_g_AI[0];
    const price = f.f_a_AI[idx];
    const cur = this._s(212, '');
    if (money < price) {
      this._showToast(`Не хватает ${price - money} для открытия района`);
      return;
    }
    const distName = this._s(168 + idx, `Район ${idx + 1}`);
    const origText = `${this._s(210, 'Стоимость открытия маршрута: ')}${price}${cur}\n${this._s(211, 'Купить доступ?')}`;
    this._openConfirm({
      title: `🔓 ${this._s(38, 'Покупка района')} · ${distName}`,
      tone: 'warn',
      warning: null,
      origText,
      rows: [
        { label: `Открытие «${distName}»`, val: `-${price}${cur}`, color: '#f87171' },
        { label: 'На счёте после покупки', val: `${money - price}${cur}`, color: '#4ade80', sep: true }
      ],
      okLabel: `✅ ${this._s(31, 'Купить')}`,
      okCls: 'buy',
      onConfirm: () => this._buyDistrict(idx)
    });
  },

  _buyDistrict(idx) {
    if (idx !== f.f_b_I + 1) return;
    const price = f.f_a_AI[idx];
    if (f.f_g_AI[0] < price) {
      this._showToast(`Не хватает ${price - f.f_g_AI[0]} для открытия района`);
      return;
    }
    f.f_b_I = (f.f_b_I + 1) | 0;
    f.m_c__I_V(-price);
    f.m_h___V();
    this._showToast(`Район «${this._s(168 + idx, 'Район ' + (idx + 1))}» открыт!`);
    this._lastRenderSig = '';
    this._renderHub();
  },

  _requestBuyUpgrade(cat, tier) {
    const money = f.f_g_AI[0];
    const installedTier = f.f_b_AI[cat] - 1;
    if (installedTier === tier) return;
    const catName = f.f_a_ALjava_lang_String_[cat];
    const newName = f.f_a_AALjava_lang_String_[cat][tier];
    const price = f.f_a_AAI[cat][tier];
    const hasOld = installedTier >= 0;
    const oldName = hasOld ? f.f_a_AALjava_lang_String_[cat][installedTier] : '';
    const refund = hasOld ? (f.f_a_AAI[cat][installedTier] >> 1) : 0;
    const netCost = price - refund;
    const afterMoney = (money + refund) - price;
    const cur = this._s(212, '');

    if (money < netCost) {
      this._showToast(`Не хватает ${netCost - money}`);
      return;
    }

    const isDowngrade = hasOld && installedTier > tier;
    // Exact original confirmation string format from f.java H() (strings 204..209, 212)
    let origText = `${this._s(204, 'Покупка: ')}${catName} ${newName}. ${this._s(205, 'Цена: ')}${price}${cur}`;
    if (hasOld) {
      origText += `\n${this._s(206, 'При этом будет продано: ')}${catName} ${oldName}${this._s(207, ' за ')}${refund}${cur}`;
    }
    origText += `\n${this._s(208, 'Остаток на счёте: ')}${afterMoney}${cur} ${this._s(209, 'Продолжить?')}`;

    let warning = null;
    if (isDowngrade) {
      warning = `⚠ ВНИМАНИЕ: у вас уже установлена более новая деталь «${catName} ${oldName}» (ур. ${installedTier + 1}). При покупке «${newName}» (ур. ${tier + 1}) текущая деталь будет АВТОМАТИЧЕСКИ ПРОДАНА за полцены (+${refund}${cur}), а характеристики машины понизятся!`;
    } else if (hasOld) {
      warning = `ℹ Установленная деталь «${catName} ${oldName}» (ур. ${installedTier + 1}) будет автоматически продана за полцены (+${refund}${cur}) в зачёт покупки.`;
    }

    const rows = [
      { label: `Покупка: ${newName} (ур. ${tier + 1})`, val: `-${price}${cur}`, color: '#f87171' }
    ];
    if (hasOld) {
      rows.push({ label: `Продажа: ${oldName} (ур. ${installedTier + 1}, 50%)`, val: `+${refund}${cur}`, color: '#4ade80' });
    }
    rows.push({ label: 'На счёте после сделки', val: `${afterMoney}${cur}`, color: '#fbbf24', sep: true });

    this._openConfirm({
      title: `${isDowngrade ? '⚠' : '🔧'} ${this._s(36, 'Покупка детали')} · ${catName}`,
      tone: isDowngrade ? 'danger' : 'warn',
      warning,
      origText,
      rows,
      okLabel: isDowngrade ? `⚠ Да, заменить и продать старую` : `✅ ${this._s(26, 'Да')}, ${this._s(34, 'купить')}`,
      okCls: isDowngrade ? 'sell' : 'buy',
      onConfirm: () => this._buyUpgrade(cat, tier)
    });
  },

  _buyUpgrade(cat, tier) {
    const installedTier = f.f_b_AI[cat] - 1;
    const price = f.f_a_AAI[cat][tier];
    const refund = installedTier >= 0 ? (f.f_a_AAI[cat][installedTier] >> 1) : 0;
    const netCost = price - refund;
    if (f.f_g_AI[0] < netCost) {
      this._showToast(`Не хватает ${netCost - f.f_g_AI[0]}`);
      return;
    }
    if (installedTier >= 0) {
      f.m_a__IIZ_V(cat, installedTier, 0);
    }
    f.m_a__IIZ_V(cat, tier, 1);
    f.m_h___V();
    this._showToast(`Установлено: ${f.f_a_AALjava_lang_String_[cat][tier]}`);
    this._lastRenderSig = '';
    this._renderHub();
  },

  _requestSellUpgrade(cat, tier) {
    if (f.f_b_AI[cat] - 1 !== tier) return;
    const money = f.f_g_AI[0];
    const catName = f.f_a_ALjava_lang_String_[cat];
    const partName = f.f_a_AALjava_lang_String_[cat][tier];
    const refund = f.f_a_AAI[cat][tier] >> 1;
    const afterMoney = money + refund;
    const cur = this._s(212, '');
    const origText = `${this._s(206, 'Продажа: ')}${catName} ${partName}${this._s(207, ' за ')}${refund}${cur}\n${this._s(208, 'На счёте станет: ')}${afterMoney}${cur} ${this._s(209, 'Продолжить?')}`;

    this._openConfirm({
      title: `💸 ${this._s(37, 'Продажа детали')} · ${catName}`,
      tone: 'danger',
      warning: `Деталь «${catName} ${partName}» будет снята с машины и продана за 50% стоимости (+${refund}${cur}).`,
      origText,
      rows: [
        { label: `Возврат за ${partName} (50%)`, val: `+${refund}${cur}`, color: '#4ade80' },
        { label: 'На счёте после продажи', val: `${afterMoney}${cur}`, color: '#fbbf24', sep: true }
      ],
      okLabel: `✅ ${this._s(26, 'Да')}, ${this._s(35, 'продать')}`,
      okCls: 'sell',
      onConfirm: () => this._sellUpgrade(cat, tier)
    });
  },

  _sellUpgrade(cat, tier) {
    if (f.f_b_AI[cat] - 1 !== tier) return;
    f.m_a__IIZ_V(cat, tier, 0);
    f.m_h___V();
    this._showToast(`Продано (+${f.f_a_AAI[cat][tier] >> 1})`);
    this._lastRenderSig = '';
    this._renderHub();
  },

  _resumeFromPause() {
    const inst = GMidlet.f_a_Lf_;
    if (!inst || f.f_H_I !== 23) return;
    f.f_H_I = inst.f_s_I;
    f.f_I_I = inst.f_t_I;
    f.prototype.m_B___V.call(inst);
    f.f_b_Z = 1;
    if (f.f_a_Lg_) f.f_a_Lg_.m_c___V();
    f.f_D_I = 0; f.f_B_I = 0; f.f_C_I = 0; f.f_E_I = 0;
    this._hide();
  },

  _quitRaceToHub(tabName) {
    const inst = GMidlet.f_a_Lf_;
    f.m_h___V();
    f.m_e___V();
    f.m_G___V();
    if (inst) f.prototype.m_B___V.call(inst);
    f.m_o___V();
    f.m_a__ILjava_lang_String_Ljava_lang_String__V(2, this._s(23, 'OK'), null);
    if (f.f_e_Z && window.d) d.m_a__I_V(0);
    this._tab = tabName || 'districts';
    this._lastRenderSig = '';
    this._renderHub();
  },

  _commitRaceResult(replay) {
    const curDistrict = f.f_a_I;
    f.m_e___V();
    const add = new Int32Array(f.f_g_AI.length);
    if (f.f_z_I === 3) {
      const profit = (((g.f_g_I + g.f_i_I) - g.f_j_I) - g.f_h_I) + g.f_k_I;
      add[0] = profit > 0 ? profit : 0;
    }
    if (f.f_z_I !== 4 && g.f_a_ALb_) {
      const oppCount = g.f_a_AAAB[f.f_r_I][curDistrict + 1][0];
      for (let i = 0; i < oppCount; i++) {
        let slot = (Math.abs(g.f_a_Ljava_util_Random_.nextInt() % (f.f_g_AI.length - 1))) + 1;
        let step = 0;
        while (step < f.f_g_AI.length && (((slot + step) % f.f_g_AI.length) === 0 || add[(slot + step) % f.f_g_AI.length] !== 0)) {
          step++;
        }
        const car = g.f_a_ALb_[i + 1];
        add[(slot + step) % f.f_g_AI.length] = (car ? car.f_U_I : 0) + 200;
      }
      f.m_a__AI_V(add);
    }
    f.m_G___V();
    f.m_h___V();
    f.m_o___V();
    if (replay) {
      f.m_a__ILjava_lang_String_Ljava_lang_String__V(2, this._s(23, 'OK'), null);
      this._startDistrict(curDistrict);
    } else {
      f.m_a__ILjava_lang_String_Ljava_lang_String__V(2, this._s(23, 'OK'), null);
      if (f.f_e_Z && window.d) d.m_a__I_V(0);
      this._tab = 'ranks';
      this._lastRenderSig = '';
      this._renderHub();
    }
  },

  _hide() {
    this._visibleMode = 'none';
    if (this._root) this._root.hidden = true;
  },

  _renderHelpTab() {
    const parsed = this._parseHelpContent(this._s(54, ''));
    // Exact mechanical effects from g.java (bonusType = idx + 1)
    const bonusEffects = [
      { badge: '🚓 -1 к розыску ГИБДД', cls: 'good', bCls: 'info' },
      { badge: '💰 +10 к балансу',       cls: 'good', bCls: 'ok' },
      { badge: '⚠ -10 штраф',            cls: 'bad',  bCls: 'hot' },
      { badge: '🔧 Ремонт -25%',         cls: 'good', bCls: 'ok' },
      { badge: '⚡ Ускорение (10 сек)',  cls: 'good', bCls: 'info' },
      { badge: '🐢 Замедление (10 сек)', cls: 'bad',  bCls: 'hot' },
      { badge: '🌀 Занос (10 сек)',      cls: 'bad',  bCls: 'hot' }
    ];

    // Build cards for all parsed bonuses (or fallback 0..6 if JAR has custom format)
    const list = parsed.bonuses.length > 0
      ? parsed.bonuses
      : [0, 1, 2, 3, 4, 5, 6].map((idx) => ({ idx, lines: ['Бонус #' + (idx + 1)] }));

    const bonusCardsHtml = list.map((item) => {
      const ef = bonusEffects[item.idx] || { badge: 'Объект', cls: '', bCls: 'lock' };
      const iconUrl = this._bonusCache[item.idx];
      const textHtml = this._esc(item.lines.join('\n')).replace(/\n/g, '<br>');
      return `
        <div class="zvx-bonus-card ${ef.cls}">
          ${iconUrl ? `<img class="zvx-bonus-icon" src="${iconUrl}" alt="">` : '<div class="zvx-bonus-icon">★</div>'}
          <div class="zvx-bonus-body">
            <span class="zvx-badge ${ef.bCls}" style="align-self:flex-start;">${ef.badge}</span>
            <div class="zvx-bonus-text">${textHtml}</div>
          </div>
        </div>`;
    }).join('');

    const introHtml = parsed.intro ? this._esc(parsed.intro) : 'Развозите пассажиров по остановкам, следите за светофорами и избегайте аварий.';
    const outroBlock = parsed.outro
      ? `<div class="zvx-box"><h3>📌 Дополнительно</h3><div class="zvx-help-text">${this._esc(parsed.outro)}</div></div>`
      : '';

    return `
      <div class="zvx-help-layout">
        <div class="zvx-help-top-grid">
          <div class="zvx-box">
            <h3>⌨ Управление на ПК</h3>
            <div class="zvx-pc-keys">
              <div><span>W / ▲</span><b>Газ / Нитро (удерживать)</b></div>
              <div><span>S / ▼</span><b>Тормоз / Задний ход</b></div>
              <div><span>A, D / ◄, ►</span><b>Поворот руля</b></div>
              <div><span>Enter / Space</span><b>Пропуск баннера / Подтвердить</b></div>
              <div><span>Esc</span><b>Пауза / Продолжить</b></div>
              <div><span>F2 / F11</span><b>Панель настроек / Полный экран</b></div>
            </div>
          </div>
          <div class="zvx-box" style="justify-content:space-between;">
            <div>
              <h3>📖 ${this._esc(this._s(6, 'Помощь'))} (из оригинала)</h3>
              <div class="zvx-help-text" style="margin-top:6px;">${introHtml}</div>
            </div>
            <button class="zvx-btn sky" data-act="tutorial">🎓 Пройти практику в Автошколе</button>
          </div>
        </div>

        <div class="zvx-box">
          <h3>✨ Объекты и бонусы на дороге (${list.length})</h3>
          <div class="zvx-bonus-grid">${bonusCardsHtml}</div>
        </div>

        ${outroBlock}
      </div>`;
  },

  _renderConfirmModal() {
    const c = this._confirm;
    if (!c) return '';
    const warnHtml = c.warning ? `<div class="zvx-confirm-warn">${this._esc(c.warning)}</div>` : '';
    const origHtml = c.origText ? `<div class="zvx-confirm-orig">${this._esc(c.origText)}</div>` : '';
    const rowsHtml = (c.rows && c.rows.length > 0)
      ? `<div class="zvx-confirm-rows">${c.rows.map((r) =>
          `<div class="zvx-confirm-row${r.sep ? ' sep' : ''}"><span>${this._esc(r.label)}</span><span style="color:${r.color || '#e2e8f0'};">${this._esc(r.val)}</span></div>`
        ).join('')}</div>`
      : '';
    return `
      <div class="zvx-welcome-scrim" data-act="confirm-cancel-bg">
        <div class="zvx-confirm-card${c.tone === 'danger' ? ' danger' : ''}">
          <h2>${this._esc(c.title)}</h2>
          ${warnHtml}
          ${origHtml}
          ${rowsHtml}
          <div class="zvx-welcome-btns">
            <button class="zvx-btn ${c.okCls || 'buy'}" data-act="confirm-ok">${this._esc(c.okLabel || this._s(26, 'Да'))}</button>
            <button class="zvx-btn sec" data-act="confirm-cancel">${this._esc(this._s(27, 'Нет'))} / Отмена</button>
          </div>
        </div>
      </div>`;
  },

  _renderHub() {
    this._ensureOverlay();
    this._ensureMenuIcons();
    this._visibleMode = 'hub';
    this._root.hidden = false;
    this._root.classList.remove('zvx-modal-bg');

    const money = f.f_g_AI ? f.f_g_AI[0] : 0;
    const fare = f.f_k_I || 50;
    const stats = f.f_c_AI || [0, 0, 0];
    const statNames = [this._s(100, 'Скорость'), this._s(101, 'Ускорение'), this._s(102, 'Управление')];
    const schoolDone = localStorage.getItem(this._LS_SCHOOL_DONE) === '1';
    const bannerHidden = localStorage.getItem(this._LS_BANNER_HIDE) === '1';

    const pipsHtml = (val) => {
      let out = '';
      for (let p = 0; p < 5; p++) out += `<span class="zvx-pip${p < val ? ' on' : ''}"></span>`;
      return out;
    };

    const logoHtml = this._logoUrl
      ? `<img class="zvx-logo-img" src="${this._logoUrl}" alt="Газила">`
      : `<b style="font-size:18px;color:#fbbf24;">ГАЗИЛА</b>`;

    let bodyHtml = '';

    // TAB 1: DISTRICTS (8 Levels)
    if (this._tab === 'districts') {
      if (!schoolDone && !bannerHidden) {
        bodyHtml += `
          <div class="zvx-school-banner">
            <div class="zvx-school-banner-text">
              <b>🎓 Рекомендуем начать с Автошколы!</b>
              <span>Короткое обучение поможет освоить руление, посадку пассажиров, светофоры и правила рейса.</span>
            </div>
            <div class="zvx-school-banner-actions">
              <button class="zvx-btn sky" style="width:auto;padding:7px 14px;" data-act="tutorial">🎓 Пройти Автошколу</button>
              <button class="zvx-school-close" data-act="hide-school-banner" title="Скрыть рекомендацию">✕</button>
            </div>
          </div>`;
      }

      bodyHtml += '<div class="zvx-dist-grid">';
      for (let idx = 0; idx < 8; idx++) {
        const name = this._s(168 + idx, `Район ${idx + 1}`);
        const desc = this._s(176 + idx, '');
        const isBonus = (idx === 7);
        const isUnlocked = (!isBonus && idx <= f.f_b_I);
        const isBuyable = (!isBonus && idx === f.f_b_I + 1);
        const price = f.f_a_AI[idx];
        const stake = isBonus ? fare * price : 0;
        const prize = isBonus ? stake * (g.f_a_AAAB[f.f_r_I][8][0] + 1) : 0;

        let cardCls = 'zvx-card';
        let badge = '';
        let actionBtn = '';
        let extraDesc = this._esc(desc);

        if (isBonus) {
          cardCls += ' bonus unlocked';
          badge = `<span class="zvx-badge hot">🔥 БОНУС</span>`;
          extraDesc = `${this._esc(desc)}<br><span style="color:#fbbf24;font-family:Consolas,monospace;">Ставка: ${stake} · Приз: ${prize}</span>`;
          const canBet = money >= stake;
          actionBtn = `<button class="zvx-btn ${canBet ? 'go' : 'sec'}" data-act="play" data-idx="${idx}" ${canBet ? '' : 'disabled'}>${canBet ? '🏁 Ставка и старт' : 'Не хватает на ставку'}</button>`;
        } else if (isUnlocked) {
          cardCls += ' unlocked';
          badge = `<span class="zvx-badge ok">ОТКРЫТ</span>`;
          actionBtn = `<button class="zvx-btn go" data-act="play" data-idx="${idx}">▶ Поехать</button>`;
        } else if (isBuyable) {
          cardCls += ' buyable';
          badge = `<span class="zvx-badge warn">КУПИТЬ: ${price}</span>`;
          const canBuy = money >= price;
          actionBtn = `<button class="zvx-btn buy" data-act="buy-dist" data-idx="${idx}" ${canBuy ? '' : 'disabled'}>🔓 Купить за ${price}</button>`;
        } else {
          cardCls += ' locked';
          badge = `<span class="zvx-badge lock">ЗАКРЫТ</span>`;
          actionBtn = `<button class="zvx-btn sec" disabled>🔒 Откройте предыдущий</button>`;
        }

        bodyHtml += `
          <div class="${cardCls}">
            <div>
              <div class="zvx-card-top">
                <div>
                  <div class="zvx-card-num">РАЙОН #${idx + 1}</div>
                  <div class="zvx-card-title">${this._esc(name)}</div>
                </div>
                ${badge}
              </div>
              <div class="zvx-card-desc" style="margin-top:6px;">${extraDesc}</div>
            </div>
            <div>${actionBtn}</div>
          </div>`;
      }
      bodyHtml += '</div>';
    }

    // TAB 2: GARAGE / UPGRADES
    else if (this._tab === 'garage') {
      bodyHtml = '<div class="zvx-garage-list">';
      const catNames = f.f_a_ALjava_lang_String_ || [];
      for (let cat = 0; cat < catNames.length; cat++) {
        const instTier = f.f_b_AI[cat] - 1;
        const iconUrl = this._iconCache[cat];
        const refund = instTier >= 0 ? (f.f_a_AAI[cat][instTier] >> 1) : 0;
        let tiersHtml = '';
        for (let t = 0; t < 3; t++) {
          const tName = f.f_a_AALjava_lang_String_[cat][t];
          const price = f.f_a_AAI[cat][t];
          const isInst = (instTier === t);
          const bonuses = [];
          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const bv = f.f_a_AAAI[cat][sIdx][t];
            if (bv > 0) bonuses.push(`+${bv} ${statNames[sIdx].slice(0, 4)}.`);
          }
          const fareAdd = Math.floor((f.f_d_AI[cat] * (t + 1)) / 3);
          if (fareAdd > 0) bonuses.push(`+${fareAdd} тариф`);

          let btn = '';
          if (isInst) {
            btn = `<button class="zvx-btn sell" data-act="sell-up" data-cat="${cat}" data-tier="${t}">Продать (+${price >> 1})</button>`;
          } else {
            const net = price - refund;
            const canBuy = money >= net;
            const isDown = instTier > t;
            let btnTxt = `Купить (${price})`;
            if (isDown) btnTxt = net < 0 ? `Понизить (+${-net})` : `Понизить (${net})`;
            else if (instTier >= 0) btnTxt = `Заменить (${net})`;
            const btnCls = !canBuy ? 'sec' : (isDown ? 'sell' : 'buy');
            btn = `<button class="zvx-btn ${btnCls}" data-act="buy-up" data-cat="${cat}" data-tier="${t}" ${canBuy ? '' : 'disabled'}>${btnTxt}</button>`;
          }

          tiersHtml += `
            <div class="zvx-tier${isInst ? ' installed' : ''}">
              <div>
                <div class="zvx-tier-name">${isInst ? '✅ ' : ''}${this._esc(tName)}</div>
                <div class="zvx-tier-bonus">${this._esc(bonuses.join(' · ') || 'Улучшение')}</div>
              </div>
              <div>
                <div class="zvx-tier-price" style="margin-bottom:5px;">Цена: ${price}</div>
                ${btn}
              </div>
            </div>`;
        }

        bodyHtml += `
          <div class="zvx-cat-row">
            <div class="zvx-cat-head">
              ${iconUrl ? `<img class="zvx-part-icon" src="${iconUrl}" alt="">` : '<div class="zvx-part-icon">🔧</div>'}
              <div>
                <div class="zvx-cat-name">${this._esc(catNames[cat])}</div>
                <div class="zvx-cat-sub">${instTier >= 0 ? 'Установлен ур. ' + (instTier + 1) : 'Не установлено'}</div>
              </div>
            </div>
            <div class="zvx-tiers">${tiersHtml}</div>
          </div>`;
      }
      bodyHtml += '</div>';
    }

    // TAB 3: HIGHSCORES
    else if (this._tab === 'ranks') {
      bodyHtml = '<div class="zvx-rank-list">';
      const order = f.f_b_AB;
      const deltas = f.f_c_AB;
      for (let pos = 0; pos < order.length; pos++) {
        const drvId = order[pos];
        const isMe = (drvId === 0);
        const name = this._s(220 + drvId, isMe ? 'Игрок' : `Водитель ${drvId}`);
        const score = f.f_g_AI[drvId];
        const dl = deltas[drvId];
        const avUrl = this._avatarCache[drvId];
        const deltaHtml = dl > 0
          ? `<span class="zvx-rank-delta" style="color:#4ade80;">▲ +${dl}</span>`
          : (dl < 0 ? `<span class="zvx-rank-delta" style="color:#f87171;">▼ ${dl}</span>` : '');
        bodyHtml += `
          <div class="zvx-rank-row${isMe ? ' me' : ''}">
            <div class="zvx-rank-pos">#${pos + 1}</div>
            ${avUrl ? `<img class="zvx-avatar" src="${avUrl}" alt="">` : `<div class="zvx-avatar">${isMe ? '🚐' : '👤'}</div>`}
            <div class="zvx-rank-name">${this._esc(name)}${isMe ? ' <span class="zvx-badge warn" style="margin-left:6px;">ВЫ</span>' : ''}</div>
            ${deltaHtml}
            <div class="zvx-rank-score">${score}</div>
          </div>`;
      }
      bodyHtml += `
        <div style="margin-top:10px;display:flex;justify-content:flex-end;">
          <button class="zvx-btn sell" style="width:auto;" data-act="reset-progress">🗑 Сбросить рейтинг и прогресс</button>
        </div>
      </div>`;
    }

    // TAB 4: HELP & ROAD BONUSES (Dedicated tab!)
    else if (this._tab === 'help') {
      bodyHtml = this._renderHelpTab();
    }

    // TAB 5: SETTINGS
    else if (this._tab === 'settings') {
      const diffNames = [this._s(10, 'Легко'), this._s(11, 'Средне'), this._s(12, 'Сложно')];
      bodyHtml = `
        <div class="zvx-settings-single">
          <div class="zvx-box">
            <h3>⚙ Параметры игры</h3>
            <label class="zvx-set-row">
              <span>🔊 Звук и музыка</span>
              <input type="checkbox" data-act="set-sound" ${f.f_e_Z ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22c55e;">
            </label>
            <label class="zvx-set-row">
              <span>💬 Внутриигровые подсказки</span>
              <input type="checkbox" data-act="set-tips" ${f.f_f_Z ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22c55e;">
            </label>
            <label class="zvx-set-row">
              <span>🔥 Сложность</span>
              <select data-act="set-diff" style="background:#080c14;color:#f1f5f9;border:1px solid #334155;border-radius:5px;padding:4px 8px;">
                <option value="0" ${f.f_r_I === 0 ? 'selected' : ''}>${this._esc(diffNames[0])}</option>
                <option value="1" ${f.f_r_I === 1 ? 'selected' : ''}>${this._esc(diffNames[1])}</option>
                <option value="2" ${f.f_r_I === 2 ? 'selected' : ''}>${this._esc(diffNames[2])}</option>
              </select>
            </label>
            <hr style="border:none;border-top:1px solid #1e2d42;">
            <div style="font-size:12px;color:#94a3b8;line-height:1.5;">
              <b>${this._esc(this._s(55, 'Газила'))}</b><br>
              ${this._esc(this._s(56, 'Версия: '))}${this._esc(GMidlet.f_a_Ljava_lang_String_ || '1.0')}<br>
              ${this._esc(this._s(58, ''))}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="zvx-btn sec" style="flex:1;" data-act="to-launcher">🧩 В лаунчер / моды</button>
              <button class="zvx-btn sec" style="flex:1;" data-act="show-welcome-again">🎓 Показать совет об Автошколе</button>
            </div>
          </div>
        </div>`;
    }

    // Startup Welcome Modal recommending Driving School
    const welcomeHtml = this._showWelcome ? `
      <div class="zvx-welcome-scrim">
        <div class="zvx-welcome-card">
          <h2>🎓 Добро пожаловать в «Газилу»!</h2>
          <p>
            Перед первым рейсом рекомендуем пройти короткое обучение в <strong>Автошколе</strong> —
            вы освоите физику Газели, посадку пассажиров на остановках и правила движения на перекрёстках.
          </p>
          <div class="zvx-welcome-keys">
            <div><b>W / ▲</b> Газ и нитро</div>
            <div><b>S / ▼</b> Тормоз / назад</div>
            <div><b>A, D / ◄, ►</b> Поворот руля</div>
            <div><b>Esc</b> Пауза в рейсе</div>
            <div><b>F2</b> Панель движка</div>
            <div><b>F11</b> Полный экран</div>
          </div>
          <div class="zvx-welcome-btns">
            <button class="zvx-btn go" data-act="welcome-school">🎓 Пройти Автошколу</button>
            <button class="zvx-btn sec" data-act="welcome-skip">Пропустить к районам</button>
          </div>
        </div>
      </div>` : '';

    this._root.innerHTML = `
      <div class="zvx-shell">
        <header class="zvx-header">
          <div class="zvx-brand">
            ${logoHtml}
            <span class="zvx-brand-tag">ZVX UI · PC EDITION</span>
          </div>
          <div class="zvx-stats-bar">
            <div class="zvx-mini-bars">
              ${[0, 1, 2].map((i) => `<div class="zvx-mini-bar"><span>${this._esc(statNames[i])}</span><div class="zvx-pips">${pipsHtml(stats[i])}</div></div>`).join('')}
            </div>
            <div class="zvx-stat-pill fare"><small>${this._esc(this._s(77, 'Тариф'))}</small><b>${fare}</b></div>
            <div class="zvx-stat-pill"><small>${this._esc(this._s(78, 'Баланс'))}</small><b>${money}</b></div>
          </div>
        </header>
        <nav class="zvx-nav">
          <button class="zvx-tab${this._tab === 'districts' ? ' active' : ''}" data-tab="districts">🏁 Районы</button>
          <button class="zvx-tab${this._tab === 'garage' ? ' active' : ''}" data-tab="garage">🔧 Гараж / Тюнинг</button>
          <button class="zvx-tab${this._tab === 'ranks' ? ' active' : ''}" data-tab="ranks">🏆 Рейтинг</button>
          <button class="zvx-tab${this._tab === 'help' ? ' active' : ''}" data-tab="help">📖 ${this._esc(this._s(6, 'Помощь'))}</button>
          <button class="zvx-tab${this._tab === 'settings' ? ' active' : ''}" data-tab="settings">⚙ Настройки</button>
          <div class="zvx-nav-spacer"></div>
          <button class="zvx-tut-btn${schoolDone ? '' : ' pulse'}" data-act="tutorial">🎓 ${this._esc(this._s(22, 'Автошкола'))}</button>
        </nav>
        <div class="zvx-body">${bodyHtml}</div>
        ${welcomeHtml}
        ${this._renderConfirmModal()}
      </div>`;

    this._bindHubEvents();
  },

  _bindHubEvents() {
    if (!this._root) return;
    this._root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._tab = btn.dataset.tab;
        this._renderHub();
      });
    });
    this._root.querySelectorAll('[data-act]').forEach((el) => {
      const act = el.dataset.act;
      if (act === 'play') el.addEventListener('click', () => this._requestStartDistrict(Number(el.dataset.idx)));
      else if (act === 'buy-dist') el.addEventListener('click', () => this._requestBuyDistrict(Number(el.dataset.idx)));
      else if (act === 'buy-up') el.addEventListener('click', () => this._requestBuyUpgrade(Number(el.dataset.cat), Number(el.dataset.tier)));
      else if (act === 'sell-up') el.addEventListener('click', () => this._requestSellUpgrade(Number(el.dataset.cat), Number(el.dataset.tier)));
      else if (act === 'confirm-ok') el.addEventListener('click', () => this._acceptConfirm());
      else if (act === 'confirm-cancel') el.addEventListener('click', () => this._closeConfirm());
      else if (act === 'confirm-cancel-bg') el.addEventListener('click', (ev) => { if (ev.target === el) this._closeConfirm(); });
      else if (act === 'tutorial' || act === 'welcome-school') el.addEventListener('click', () => this._startTutorial());
      else if (act === 'welcome-skip') el.addEventListener('click', () => {
        localStorage.setItem(this._LS_WELCOME, '1');
        this._showWelcome = false;
        this._lastRenderSig = '';
        this._renderHub();
      });
      else if (act === 'hide-school-banner') el.addEventListener('click', () => {
        localStorage.setItem(this._LS_BANNER_HIDE, '1');
        this._lastRenderSig = '';
        this._renderHub();
      });
      else if (act === 'show-welcome-again') el.addEventListener('click', () => {
        localStorage.removeItem(this._LS_WELCOME);
        localStorage.removeItem(this._LS_BANNER_HIDE);
        this._showWelcome = true;
        this._tab = 'districts';
        this._lastRenderSig = '';
        this._renderHub();
      });
      else if (act === 'to-launcher') el.addEventListener('click', () => location.reload());
      else if (act === 'reset-progress') el.addEventListener('click', () => {
        this._openConfirm({
          title: `🗑 ${this._s(53, 'Сброс прогресса')}`,
          tone: 'danger',
          warning: 'Все заработанные деньги, открытые районы, купленный тюнинг и таблица рейтинга будут сброшены к начальным значениям!',
          origText: this._s(51, 'Вы уверены, что хотите сбросить рекорды и сохранения?'),
          rows: [],
          okLabel: '🗑 Да, сбросить всё',
          okCls: 'sell',
          onConfirm: () => {
            for (let i = 0; i < f.f_f_AI.length; i++) {
              f.f_g_AI[i] = f.f_f_AI[i];
              f.f_b_AB[i] = f.f_a_AB[i];
              f.f_c_AB[i] = 0;
            }
            for (let i = 0; i < f.f_b_AI.length; i++) f.f_b_AI[i] = 0;
            f.m_K___V();
            f.f_b_I = 0;
            f.m_h___V();
            this._showToast('Прогресс сброшен');
            this._renderHub();
          }
        });
      });
      else if (act === 'set-sound') el.addEventListener('change', () => {
        f.f_e_Z = el.checked ? 1 : 0;
        if (window.d) {
          if (f.f_e_Z) { d.m_b___V(); d.m_a__I_V(0); }
          else { d.m_d___V(); d.m_c___V(); }
        }
        f.m_h___V();
      });
      else if (act === 'set-tips') el.addEventListener('change', () => {
        f.f_f_Z = el.checked ? 1 : 0;
        f.m_h___V();
      });
      else if (act === 'set-diff') el.addEventListener('change', () => {
        f.f_r_I = Number(el.value) | 0;
        f.m_h___V();
      });
    });
  },

  _renderPause() {
    this._ensureOverlay();
    this._visibleMode = 'pause';
    this._root.hidden = false;
    this._root.classList.add('zvx-modal-bg');
    const inst = GMidlet.f_a_Lf_;
    const isTut = inst && inst.f_s_I === 13;
    const titleSuffix = isTut ? this._s(22, 'Автошкола') : this._s(168 + f.f_a_I, `Район #${f.f_a_I + 1}`);
    this._root.innerHTML = `
      <div class="zvx-modal">
        <h2>⏸ ${this._esc(this._s(18, 'ПАУЗА'))} · ${this._esc(titleSuffix)}</h2>
        <button class="zvx-btn go" data-p="resume">▶ ${this._esc(this._s(19, 'Продолжить'))} (Esc)</button>
        <button class="zvx-btn buy" data-p="restart">🔄 Перезапустить ${isTut ? 'обучение' : 'район'}</button>
        <div class="zvx-box" style="padding:10px;">
          <label class="zvx-set-row">
            <span>🔊 Звук</span>
            <input type="checkbox" data-p="sound" ${f.f_e_Z ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22c55e;">
          </label>
          <label class="zvx-set-row">
            <span>💬 Подсказки</span>
            <input type="checkbox" data-p="tips" ${f.f_f_Z ? 'checked' : ''} style="width:16px;height:16px;accent-color:#22c55e;">
          </label>
        </div>
        <button class="zvx-btn sell" data-p="quit">🏁 Выйти в меню ZVX UI</button>
      </div>`;

    this._root.querySelector('[data-p="resume"]').addEventListener('click', () => this._resumeFromPause());
    this._root.querySelector('[data-p="restart"]').addEventListener('click', () => {
      const idx = f.f_a_I;
      const wasTut = inst && inst.f_s_I === 13;
      f.m_e___V();
      f.m_G___V();
      if (inst) f.prototype.m_B___V.call(inst);
      if (wasTut) this._startTutorial();
      else this._startDistrict(idx);
    });
    this._root.querySelector('[data-p="sound"]').addEventListener('change', (ev) => {
      f.f_e_Z = ev.target.checked ? 1 : 0;
      if (window.d) {
        if (f.f_e_Z) d.m_b___V();
        else { d.m_d___V(); d.m_c___V(); }
      }
      f.m_h___V();
    });
    this._root.querySelector('[data-p="tips"]').addEventListener('change', (ev) => {
      f.f_f_Z = ev.target.checked ? 1 : 0;
      if (!f.f_f_Z && window.g) g.f_y_I = 0;
      f.m_h___V();
    });
    this._root.querySelector('[data-p="quit"]').addEventListener('click', () => this._quitRaceToHub('districts'));
  },

  _renderResult() {
    this._ensureOverlay();
    this._visibleMode = 'result';
    this._root.hidden = false;
    this._root.classList.add('zvx-modal-bg');

    const z = f.f_z_I;
    const titles = {
      1: this._s(70, 'МАШИНА РАЗБИТА'),
      2: this._s(71, 'ВРЕМЯ ВЫШЛО'),
      3: this._s(72, 'МАРШРУТ ПРОЙДЕН!'),
      4: this._s(73, 'ПОБЕДА В ГОНКЕ!'),
      5: this._s(74, 'ПОРАЖЕНИЕ В ГОНКЕ')
    };
    const isWin = (z === 3 || z === 4);
    let detailsHtml = '';

    if (z === 3) {
      const total = Math.max(0, (((g.f_g_I + g.f_i_I) - g.f_j_I) - g.f_h_I) + g.f_k_I);
      detailsHtml = `
        <div class="zvx-res-table">
          <div class="zvx-res-row"><span>👥 Пассажиры</span><span style="color:#4ade80;">+${g.f_g_I}</span></div>
          <div class="zvx-res-row"><span>⭐ Бонусы</span><span style="color:#4ade80;">+${g.f_i_I}</span></div>
          <div class="zvx-res-row"><span>⚠ Штрафы</span><span style="color:#f87171;">-${g.f_j_I}</span></div>
          <div class="zvx-res-row"><span>🚓 ГИБДД</span><span style="color:#f87171;">-${g.f_h_I}</span></div>
          <div class="zvx-res-row"><span>⏱ ${this._esc(this._s(218, 'Бонус времени'))}</span><span style="color:#38bdf8;">+${g.f_k_I}</span></div>
          <div class="zvx-res-row total"><span>💰 ${this._esc(this._s(219, 'ИТОГО'))}</span><span>+${total}</span></div>
        </div>`;
    } else if (z === 4) {
      detailsHtml = `<div class="zvx-res-table" style="text-align:center;color:#4ade80;font-size:14px;">${this._esc(this._s(214, 'Выигрыш: '))}${f.f_d_I}${this._esc(this._s(212, ''))}</div>`;
    } else {
      const msgIdx = z === 1 ? 76 : 75;
      detailsHtml = `<div class="zvx-res-table" style="text-align:center;color:#fca5a5;">${this._esc(this._s(msgIdx, 'Попробуйте ещё раз!'))}</div>`;
    }

    this._root.innerHTML = `
      <div class="zvx-modal">
        <h2 style="color:${isWin ? '#4ade80' : '#f87171'};">${isWin ? '🏆 ' : '💥 '}${this._esc(titles[z] || 'ИТОГИ ЗАЕЗДА')}</h2>
        ${detailsHtml}
        <button class="zvx-btn go" data-r="next">🏆 Продолжить (Рейтинг)</button>
        <button class="zvx-btn buy" data-r="replay">🔄 Проехать район ещё раз</button>
      </div>`;

    this._root.querySelector('[data-r="next"]').addEventListener('click', () => this._commitRaceResult(false));
    this._root.querySelector('[data-r="replay"]').addEventListener('click', () => this._commitRaceResult(true));
  },

  onInit() {
    const self = this;
    this._ensureOverlay();

    if (window.f) {
      const origKP = f.prototype.keyPressed;
      const origKR = f.prototype.keyReleased;
      f.prototype.keyPressed = function(kc) {
        if (self._visibleMode === 'hub' && self._confirm) {
          if (kc === -7) { self._closeConfirm(); return; }
          if (kc === -5) { self._acceptConfirm(); return; }
          return;
        }
        if (self._visibleMode === 'pause' && (kc === -7)) {
          self._resumeFromPause();
          return;
        }
        if (self._visibleMode !== 'none') return;
        origKP.call(this, kc);
      };
      f.prototype.keyReleased = function(kc) {
        if (self._visibleMode !== 'none') return;
        origKR.call(this, kc);
      };
    }
    console.log('[ZVX UI v1.2] Инициализирован — ПК-меню, рекомендация Автошколы и Помощь с иконками бонусов');
  },

  onTick() {
    if (!window.f) return;
    if (!this._booted) {
      this._instantBootToHub();
    }

    const H = f.f_H_I;
    const I = f.f_I_I;

    if (H === 23) {
      const sig = `pause:${f.f_e_Z}:${f.f_f_Z}:${f.f_a_I}`;
      if (this._visibleMode !== 'pause' || this._lastRenderSig !== sig) {
        this._lastRenderSig = sig;
        this._renderPause();
      }
      return;
    }

    if (H === 3 && I === 4) {
      const sig = `result:${f.f_z_I}:${g.f_g_I}:${g.f_k_I}`;
      if (this._visibleMode !== 'result' || this._lastRenderSig !== sig) {
        this._lastRenderSig = sig;
        this._renderResult();
      }
      return;
    }

    if (H === 3 || H === 13) {
      if (this._visibleMode !== 'none') this._hide();
      return;
    }

    if (H >= 2 && H !== 3 && H !== 13) {
      const sig = `hub:${this._tab}:${this._showWelcome ? 1 : 0}:${this._confirm ? 1 : 0}:${f.f_g_AI ? f.f_g_AI[0] : 0}:${f.f_b_I}:${f.f_k_I}:${f.f_r_I}`;
      if (this._visibleMode !== 'hub' || this._lastRenderSig !== sig) {
        this._lastRenderSig = sig;
        this._renderHub();
      }
    }
  }
});
