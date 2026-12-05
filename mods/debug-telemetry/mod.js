// Диагностический мод для сбора точной телеметрии рендера и изоляции багов оптимизации
// Горячая клавиша: F8 (открыть/скрыть панель инспектора поверх игры)
window.GazilaMods.register('debug-telemetry', {
  _stats: null,
  _anomalies: [],
  _anomalySet: new Set(),
  _frameClips: [],
  _ui: null,
  _visible: false,
  _btn: null,
  _frameCounter: 0,

  onInit() {
    const self = this;
    this._anomalies = [];
    this._anomalySet = new Set();
    this._stats = {
      drawCallsTotal: 0,
      drawCallsLastFrame: 0,
      oobCount: 0,
      notCompleteCount: 0,
      zeroDimCount: 0,
      drawThrowCount: 0,
      clipResets: 0,
      lastFrameClips: [],
      errors: []
    };

    const recordAnomaly = (kind, info) => {
      const sig = kind + '|' + info;
      if (self._anomalySet.has(sig)) return;
      self._anomalySet.add(sig);
      if (self._anomalies.length < 60) {
        self._anomalies.push({
          t: Math.round(performance.now()),
          state: window.f ? f.f_H_I : -1,
          lvl: window.g ? g.f_B_I : -1,
          kind,
          info
        });
      }
    };

    // 1. Instrument main canvas 2D context drawImage (captures OOB rects, unloaded images, throws!)
    const gObj = window.J2ME && J2ME.Scheduler && J2ME.Scheduler.graphics;
    if (gObj && gObj.ctx && !gObj.ctx._dbgWrapped) {
      const ctx = gObj.ctx;
      ctx._dbgWrapped = true;
      const rawDraw = ctx.drawImage.bind(ctx);
      ctx.drawImage = function(...args) {
        self._stats.drawCallsTotal++;
        self._stats.drawCallsLastFrame++;
        const img = args[0];
        if (!img) {
          self._stats.zeroDimCount++;
          recordAnomaly('NULL_IMG', 'args=' + args.length);
          return;
        }
        const iw = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
        const ih = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
        if (img.complete === false) {
          self._stats.notCompleteCount++;
          recordAnomaly('INCOMPLETE_IMG', `w=${iw} h=${ih}`);
        }
        if (!iw || !ih) {
          self._stats.zeroDimCount++;
          recordAnomaly('ZERO_IMG', `tag=${img.tagName} w=${iw} h=${ih}`);
        }
        if (args.length === 9) {
          const [, sx, sy, sw, sh, dx, dy, dw, dh] = args;
          if (sx < 0 || sy < 0 || sw <= 0 || sh <= 0 || sx + sw > iw || sy + sh > ih) {
            self._stats.oobCount++;
            recordAnomaly(
              'OOB_DRAW9',
              `src=${iw}x${ih} rect=(${sx},${sy},${sw},${sh}) dst=(${dx},${dy},${dw},${dh}) clip=(${gObj._cx},${gObj._cy},${gObj._cw},${gObj._ch},${gObj._clipped})`
            );
          }
        }
        try {
          return rawDraw(...args);
        } catch (err) {
          self._stats.drawThrowCount++;
          recordAnomaly('DRAW_THROW', (err && err.message ? err.message : String(err)) + ' args=' + JSON.stringify(args.slice(1)));
        }
      };

      // Also track clip anomalies on Graphics.setClip / clipRect
      const rawSetClip = gObj.setClip.bind(gObj);
      gObj.setClip = function(x, y, w, h) {
        if ((w | 0) <= 0 || (h | 0) <= 0) {
          recordAnomaly('EMPTY_CLIP', `setClip(${x},${y},${w},${h}) prev=(${gObj._cx},${gObj._cy},${gObj._cw},${gObj._ch})`);
        }
        return rawSetClip(x, y, w, h);
      };
    }

    // 2. Wrap g.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V to sample clip & entity counts
    if (window.g && typeof g.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V === 'function') {
      const origGA = g.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V;
      g.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gr) {
        self._stats.drawCallsLastFrame = 0;
        const cBefore = gr ? [gr._cx, gr._cy, gr._cw, gr._ch, gr._clipped] : null;
        try {
          origGA.call(this, gr);
        } catch (err) {
          self._stats.errors.push(err && err.message ? err.message : String(err));
          recordAnomaly('RENDER_ERR', err && err.stack ? err.stack.split('\n').slice(0, 2).join(' ') : String(err));
        }
        const cAfter = gr ? [gr._cx, gr._cy, gr._cw, gr._ch, gr._clipped] : null;
        self._stats.lastFrameClips = { before: cBefore, after: cAfter };
        self._frameCounter++;
      };
    }

    // 3. Build compact floating Debug Panel + wire bottom bar button & F8
    this._createPanel();
    if (this._ui) this._ui.style.display = 'none';

    const btn = document.getElementById('btn-debug-toggle');
    if (btn) {
      this._btn = btn;
      btn.hidden = false;
      btn.addEventListener('click', () => self._togglePanel());
    }
    const drawerBtn = document.getElementById('btn-drawer-debug');
    if (drawerBtn) {
      this._drawerBtn = drawerBtn;
      drawerBtn.hidden = false;
      drawerBtn.addEventListener('click', () => self._togglePanel());
    }
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'F8') {
        ev.preventDefault();
        self._togglePanel();
      }
    });
    console.log('[Debug Telemetry] Активен — кнопка «🛠 Дебаг» на нижней панели (или F8)');
  },

  _collectReport() {
    const imgInfo = (im) => {
      if (!im) return null;
      const s = im.source;
      return {
        w: im.width, h: im.height,
        nw: s && s.naturalWidth !== undefined ? s.naturalWidth : (s ? s.width : 0),
        nh: s && s.naturalHeight !== undefined ? s.naturalHeight : (s ? s.height : 0),
        ok: s ? (s.complete !== false) : false
      };
    };

    const cars = [];
    if (window.b && b.f_a_ALjavax_microedition_lcdui_Image_) {
      for (let idx = 0; idx < b.f_a_ALjavax_microedition_lcdui_Image_.length; idx++) {
        const ii = imgInfo(b.f_a_ALjavax_microedition_lcdui_Image_[idx]);
        if (ii) {
          const tbl = b.f_a_AAAI && b.f_a_AAAI[idx];
          let maxEnd = 0;
          if (tbl) for (let f = 0; f < tbl.length; f++) maxEnd = Math.max(maxEnd, (tbl[f][0] || 0) + (tbl[f][2] || 0));
          ii.maxFrameEnd = maxEnd;
          cars.push({ i: idx, ...ii });
        }
      }
    }

    const shadows = [];
    if (window.b && b.f_b_ALjavax_microedition_lcdui_Image_) {
      for (let idx = 0; idx < b.f_b_ALjavax_microedition_lcdui_Image_.length; idx++) {
        const ii = imgInfo(b.f_b_ALjavax_microedition_lcdui_Image_[idx]);
        if (ii) {
          const tbl = b.f_b_AAAI && b.f_b_AAAI[idx];
          let maxEnd = 0;
          if (tbl) for (let f = 0; f < tbl.length; f++) maxEnd = Math.max(maxEnd, (tbl[f][0] || 0) + (tbl[f][2] || 0));
          ii.maxFrameEnd = maxEnd;
          shadows.push({ i: idx, ...ii });
        }
      }
    }

    const peds = [];
    if (window.j && j.f_a_ALjavax_microedition_lcdui_Image_) {
      for (let idx = 0; idx < j.f_a_ALjavax_microedition_lcdui_Image_.length; idx++) {
        const ii = imgInfo(j.f_a_ALjavax_microedition_lcdui_Image_[idx]);
        if (ii) peds.push({ i: idx, ...ii });
      }
    }

    const lights = window.i ? {
      a0: imgInfo(i.f_a_ALjavax_microedition_lcdui_Image_ && i.f_a_ALjavax_microedition_lcdui_Image_[0]),
      a1: imgInfo(i.f_a_ALjavax_microedition_lcdui_Image_ && i.f_a_ALjavax_microedition_lcdui_Image_[1]),
      b0: imgInfo(i.f_b_ALjavax_microedition_lcdui_Image_ && i.f_b_ALjavax_microedition_lcdui_Image_[0]),
      b1: imgInfo(i.f_b_ALjavax_microedition_lcdui_Image_ && i.f_b_ALjavax_microedition_lcdui_Image_[1]),
      phaseIdx: i.f_b_I
    } : null;

    const tiles = window.k ? {
      t0: imgInfo(k.f_a_ALjavax_microedition_lcdui_Image_ && k.f_a_ALjavax_microedition_lcdui_Image_[0]),
      t1: imgInfo(k.f_a_ALjavax_microedition_lcdui_Image_ && k.f_a_ALjavax_microedition_lcdui_Image_[1]),
      bonuses: imgInfo(k.f_a_Ljavax_microedition_lcdui_Image_),
      camX: k.f_a_I, camY: k.f_b_I
    } : null;

    const pCar = window.g && g.f_a_Lb_ ? {
      x: g.f_a_Lb_.f_aA_I >> 16,
      y: g.f_a_Lb_.f_aB_I >> 16,
      V: g.f_a_Lb_.f_V_I,
      W: g.f_a_Lb_.f_W_I,
      speed: g.f_a_Lb_.f_ah_I,
      angle: g.f_a_Lb_.f_ai_I
    } : null;

    const gObj = window.J2ME && J2ME.Scheduler && J2ME.Scheduler.graphics;

    return {
      ua: navigator.userAgent.slice(0, 90),
      fps: window.J2ME ? { cur: J2ME.Scheduler.fps, target: J2ME.Scheduler.targetFps, ms: J2ME.Scheduler.avgFrameMs } : null,
      state: { H: window.f ? f.f_H_I : -1, I: window.f ? f.f_I_I : -1, B: window.g ? g.f_B_I : -1, winter: window.g ? g.f_d_Z : -1 },
      vfs: window.J2ME ? { decodedPngs: J2ME.VFS.decodedPngCount, sliceCacheSize: J2ME.VFS.sliceImages.size } : null,
      opt: window.GazilaOptCtrl ? window.GazilaOptCtrl.getStats() : null,
      entities: window.e ? { total: e.f_az_I, visible: e.f_a_I } : null,
      clipNow: gObj ? [gObj._cx, gObj._cy, gObj._cw, gObj._ch, gObj._clipped] : null,
      pCar,
      tiles,
      cars,
      shadows,
      peds,
      lights,
      stats: this._stats,
      anomalies: this._anomalies
    };
  },

  _createPanel() {
    if (document.getElementById('gaz-dbg-panel')) return;
    const el = document.createElement('div');
    el.id = 'gaz-dbg-panel';
    el.style.cssText = [
      'position:fixed;left:10px;top:10px;z-index:9999;width:300px;max-height:86vh;overflow-y:auto;',
      'background:rgba(8,12,20,0.92);color:#e2e8f0;border:1px solid #38bdf8;border-radius:8px;',
      'font-family:Consolas,monospace;font-size:11px;padding:8px 10px;box-shadow:0 10px 30px rgba(0,0,0,0.75);'
    ].join('');

    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;border-bottom:1px solid #1e293b;padding-bottom:4px;">
        <b style="color:#38bdf8;">🛠 ДЕБАГ ОПТИМИЗАЦИИ (F8)</b>
        <button id="dbg-hide-btn" style="background:#1e293b;color:#cbd5e1;border:1px solid #334155;border-radius:4px;padding:1px 6px;cursor:pointer;">✕</button>
      </div>
      <div id="dbg-live" style="color:#94a3b8;line-height:1.45;margin-bottom:6px;">Запуск...</div>
      <div style="margin-bottom:6px;padding:5px;background:#060a10;border:1px solid #1e293b;border-radius:5px;">
        <div style="color:#fbbf24;margin-bottom:4px;font-weight:700;">Отключай по 1, чтобы найти виновника:</div>
        <div id="dbg-flags" style="display:grid;grid-template-columns:1fr 1fr;gap:4px;"></div>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <button id="dbg-copy-btn" style="flex:1;background:#16a34a;color:#052e16;font-weight:700;border:none;border-radius:5px;padding:5px 8px;cursor:pointer;">📋 Копировать JSON</button>
        <button id="dbg-clear-btn" style="background:#1e293b;color:#cbd5e1;border:1px solid #334155;border-radius:5px;padding:5px 8px;cursor:pointer;">Сброс</button>
      </div>
      <textarea id="dbg-out" readonly rows="5" style="width:100%;background:#05080e;color:#7dd3fc;border:1px solid #1e293b;border-radius:4px;font-family:Consolas,monospace;font-size:10px;padding:4px;resize:vertical;" placeholder="Нажмите «Копировать JSON» — здесь также появится отчёт для ручного копирования..."></textarea>
    `;
    document.body.appendChild(el);
    this._ui = el;

    const flagDefs = [
      ['math', '1. Math c'],
      ['rotCache', '2. RotCache'],
      ['bakedMap', '3. BakedMap k'],
      ['fontCache', '4. Font h'],
      ['fastEntities', '5. Sprites e/b/j/i'],
      ['camSpring', '6. CamSpring']
    ];
    const flagsWrap = el.querySelector('#dbg-flags');
    const curFlags = window.GazilaOptFlags || {};
    for (const [key, label] of flagDefs) {
      const lb = document.createElement('label');
      lb.style.cssText = 'display:flex;align-items:center;gap:4px;cursor:pointer;color:#cbd5e1;';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = curFlags[key] !== false;
      cb.addEventListener('change', () => {
        if (window.GazilaOptCtrl) window.GazilaOptCtrl.setFlag(key, cb.checked);
      });
      lb.appendChild(cb);
      lb.appendChild(document.createTextNode(label));
      flagsWrap.appendChild(lb);
    }

    el.querySelector('#dbg-hide-btn').addEventListener('click', () => this._togglePanel());
    el.querySelector('#dbg-clear-btn').addEventListener('click', () => {
      this._anomalies = [];
      this._anomalySet.clear();
      this._stats.oobCount = 0;
      this._stats.notCompleteCount = 0;
      this._stats.zeroDimCount = 0;
      this._stats.drawThrowCount = 0;
      this._stats.errors = [];
    });
    el.querySelector('#dbg-copy-btn').addEventListener('click', () => {
      const json = JSON.stringify(this._collectReport());
      const ta = el.querySelector('#dbg-out');
      ta.value = json;
      ta.select();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).catch(() => {});
      }
      const btn = el.querySelector('#dbg-copy-btn');
      btn.textContent = '✅ Скопировано!';
      setTimeout(() => { btn.textContent = '📋 Копировать JSON'; }, 1400);
    });

    setInterval(() => {
      const an = this._anomalies.length;
      const errs = this._stats.drawThrowCount + this._stats.errors.length + this._stats.oobCount;
      if (this._btn) {
        this._btn.textContent = (an > 0 || errs > 0) ? `🛠 Дебаг (${an})` : '🛠 Дебаг';
        this._btn.classList.toggle('has-warn', an > 0 || errs > 0);
      }
      if (this._drawerBtn) {
        this._drawerBtn.textContent = (an > 0 || errs > 0) ? `🛠 Дебаг-инспектор (${an})` : '🛠 Дебаг-инспектор (F8)';
      }
      if (!this._visible || !this._ui) return;
      const live = this._ui.querySelector('#dbg-live');
      const s = this._stats;
      const pCar = window.g && g.f_a_Lb_;
      const carTxt = pCar ? `V=${pCar.f_V_I} W=${pCar.f_W_I} (${pCar.f_aA_I >> 16},${pCar.f_aB_I >> 16})` : 'нет';
      live.innerHTML =
        `draw/f: <b>${s.drawCallsLastFrame}</b> | vis: <b>${window.e ? e.f_a_I : 0}/${window.e ? e.f_az_I : 0}</b><br>` +
        `OOB: <b style="color:${s.oobCount ? '#f87171' : '#4ade80'}">${s.oobCount}</b> | ` +
        `Zero: <b style="color:${s.zeroDimCount ? '#f87171' : '#4ade80'}">${s.zeroDimCount}</b> | ` +
        `Err: <b style="color:${s.drawThrowCount + s.errors.length ? '#f87171' : '#4ade80'}">${s.drawThrowCount + s.errors.length}</b><br>` +
        `Авто: <b>${carTxt}</b> | Аномалий: <b>${this._anomalies.length}</b>`;
    }, 350);
  },

  _togglePanel() {
    if (!this._ui) return;
    this._visible = !this._visible;
    this._ui.style.display = this._visible ? 'block' : 'none';
  }
});
