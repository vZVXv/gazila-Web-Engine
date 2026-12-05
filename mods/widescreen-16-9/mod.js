// Мод нативного 16:9 (426×240) для «Газилы» (mods/widescreen-16-9/mod.js)
// Работает как с модом оптимизации, так и без него, а также с ZVX UI и классическим меню.
window.GazilaMods.register('widescreen-16-9', {
  W: 426,
  H: 240,
  CX: 213,
  OX: 53,      // (426 - 320) / 2
  MAX_CAM_X: 598, // 1024 - 426

  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[Widescreen 16:9] Паттерн не найден в ' + name);
        return false;
      }
      src = src.split(needle).join(repl);
    }
    owner[name] = src.startsWith('function')
      ? new Function('return (' + src + ')')()
      : new Function('return ({ ' + src + ' }).' + name)();
    return true;
  },

  onInit() {
    const W = this.W, H = this.H, CX = this.CX, OX = this.OX, MAX_CAM_X = this.MAX_CAM_X;
    window.GAZ_VIEW = { w: W, h: H, cx: CX, ox: OX, maxCamX: MAX_CAM_X, isWide: true };

    // 1. Resize main game canvas & Graphics to 426×240 (crisp 16:9)
    const canvas = document.getElementById('game-canvas');
    if (canvas) {
      canvas.width = W;
      canvas.height = H;
    }
    if (window.J2ME && J2ME.Scheduler) {
      if (J2ME.Scheduler.graphics) {
        J2ME.Scheduler.graphics.w = W;
        J2ME.Scheduler.graphics.h = H;
        J2ME.Scheduler.graphics._cx = 0;
        J2ME.Scheduler.graphics._cy = 0;
        J2ME.Scheduler.graphics._cw = W;
        J2ME.Scheduler.graphics._ch = H;
        J2ME.Scheduler.graphics.ctx.imageSmoothingEnabled = false;
      }
    }
    const resBadge = document.querySelector('.badge-res');
    if (resBadge) resBadge.textContent = `${W}×${H} · 16:9`;

    // 2. Update g viewport constants (f115a = 426, c = 213)
    if (window.g) {
      g.f_a_I = W;
      g.f_c_I = CX;
    }

    // 3. Camera bounds for 426×240 viewport (1024 - 426 = 598)
    if (window.k) {
      k.m_a__II_V = function(px, py) {
        let nx = (px | 0) - CX;
        let ny = (py | 0) - 120;
        if (nx < 0) nx = 0;
        if (ny < 0) ny = 0;
        if (nx > MAX_CAM_X) nx = MAX_CAM_X;
        if (ny > 1840) ny = 1840;
        k.f_a_I = nx;
        k.f_b_I = ny;
      };
      // Off-screen bonus spawning check
      this._patchMethod(k, 'm_a__IIII_Z', [
        ['S.push(320);', 'S.push(' + W + ');']
      ]);
      // Vanilla k.m_a (used when optimization mod is OFF)
      if (!window.GazilaOptCtrl) {
        this._patchMethod(k.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [
          ['S.push(320);', 'S.push(' + W + ');'],
          ['S.push(10);', 'S.push(14);']
        ]);
      }
      this._patchMethod(k, 'm_a__Ljavax_microedition_lcdui_Graphics_IIII_V', [
        ['S.push(320);', 'S.push(' + W + ');']
      ]);
    }

    // 4. Entity culling & rendering (supports both vanilla and optimization mod!)
    if (window.e && !window.GazilaOptCtrl) {
      this._patchMethod(e, 'm_h___V', [['S.push(320);', 'S.push(' + W + ');']]);
      this._patchMethod(e, 'm_d__Ljavax_microedition_lcdui_Graphics__V', [['S.push(320);', 'S.push(' + W + ');']]);
    }
    if (window.b) {
      if (!window.GazilaOptCtrl) {
        this._patchMethod(b.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [['S.push(320);', 'S.push(' + W + ');']]);
        this._patchMethod(b.prototype, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [['S.push(320);', 'S.push(' + W + ');']]);
      }
      // Blood splatters clip
      this._patchMethod(b, 'm_c__Ljavax_microedition_lcdui_Graphics__V', [['S.push(320);', 'S.push(' + W + ');']]);
    }
    if (window.j) {
      if (!window.GazilaOptCtrl) {
        this._patchMethod(j.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [
          ['S.push(320);', 'S.push(' + W + ');'],
          ['S.push(336);', 'S.push(' + (W + 16) + ');']
        ]);
      }
      // Dead pedestrians on road
      this._patchMethod(j.prototype, 'm_c__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(320);', 'S.push(' + W + ');'],
        ['S.push(336);', 'S.push(' + (W + 16) + ');']
      ]);
    }
    if (window.i && !window.GazilaOptCtrl) {
      this._patchMethod(i.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [['S.push(320);', 'S.push(' + W + ');']]);
      this._patchMethod(i.prototype, 'm_c__Ljavax_microedition_lcdui_Graphics__V', [['S.push(320);', 'S.push(' + W + ');']]);
    }
    if (window.h && !window.GazilaOptCtrl) {
      this._patchMethod(h.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics_III_V', [['S.push(320);', 'S.push(' + W + ');']]);
    }

    // 5. Gameplay HUD & Overlays (Dashboard centered cleanly inside sleek 426×32 bar!)
    if (window.g) {
      const drawWideDashBackdrop = (gObj) => {
        const ctx = gObj.ctx;
        gObj.setClip(0, H - 32, W, 32);
        const grad = ctx.createLinearGradient(0, H - 32, 0, H);
        grad.addColorStop(0, '#272c35');
        grad.addColorStop(0.18, '#171b22');
        grad.addColorStop(1, '#0d1015');
        ctx.fillStyle = grad;
        ctx.fillRect(0, H - 32, W, 32);
        ctx.fillStyle = '#475569';
        ctx.fillRect(0, H - 32, W, 1);
        ctx.fillStyle = '#090b0f';
        ctx.fillRect(OX - 2, H - 31, 2, 31);
        ctx.fillRect(OX + 320, H - 31, 2, 31);
      };

      const origGB = g.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V;
      g.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        drawWideDashBackdrop(gObj);
        gObj.setClip(0, 0, W, H);
        gObj.ctx.save();
        gObj.ctx.translate(OX, 0);
        origGB.call(this, gObj);
        gObj.endFrame();
        gObj.ctx.restore();
        gObj.setClip(0, 0, W, H - 32);
      };

      const origGC = g.prototype.m_c__Ljavax_microedition_lcdui_Graphics__V;
      g.prototype.m_c__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        gObj.setClip(0, 0, W, H);
        gObj.ctx.save();
        gObj.ctx.translate(OX, 0);
        origGC.call(this, gObj);
        gObj.endFrame();
        gObj.ctx.restore();
        gObj.setClip(0, 0, W, H);
      };

      // Shift dashboard cap f141a (x = 37 -> 37 + OX) to stay aligned with centered dashboard
      this._patchMethod(g, 'm_d__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(g.f_a_Ljavax_microedition_lcdui_Image_); S.push(37);', 'S.push(g.f_a_Ljavax_microedition_lcdui_Image_); S.push(' + (37 + OX) + ');']
      ]);

      // Top sliding news banner -> full 426 width
      this._patchMethod(g, 'm_f__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(320);', 'S.push(' + W + ');']
      ]);

      // Bus stop directional arrow -> clamps to true 16:9 screen edges (0 .. 426 - v)
      this._patchMethod(g, 'm_a__Ljavax_microedition_lcdui_Graphics_Z_V', [
        ['S.push(320);', 'S.push(' + W + ');']
      ]);
    }

    // 6. Gameplay softkeys, banners, countdown & centered J2ME menus (when ZVX UI is off)
    if (window.f) {
      this._patchMethod(f, 'm_w__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(320);', 'S.push(' + W + ');'],
        ['S.push(160);', 'S.push(' + CX + ');']
      ]);
      this._patchMethod(f.prototype, 'm_x__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(320);', 'S.push(' + W + ');'],
        ['S.push(160);', 'S.push(' + CX + ');']
      ]);
      this._patchMethod(f, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [
        ['case 0: S.push(L[0]); S.push(0); S.push(0); S.push(320);', 'case 0: S.push(L[0]); S.push(0); S.push(0); S.push(' + W + ');'],
        ['case 97: S.push(320);', 'case 97: S.push(' + W + ');']
      ]);

      // Wrap f.prototype.paint: full 426×240 for gameplay (H=3,13), cleanly centered 320×240 for classic menus!
      const origFPaint = f.prototype.paint;
      const origRawPaint = f.prototype.m_paint__Ljavax_microedition_lcdui_Graphics__V;
      // Patch raw paint initial clip 320 -> 426 so gameplay isn't clipped to 320
      this._patchMethod(f.prototype, 'm_paint__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(320);', 'S.push(' + W + ');']
      ]);

      f.prototype.paint = function(gObj) {
        const isPlay = (f.f_H_I === 3 || f.f_H_I === 13);
        if (isPlay) {
          gObj.w = W;
          gObj.h = H;
          g.f_a_I = W;
          g.f_c_I = CX;
          if (f.f_I_I === 0) {
            // Loading screen inside H=3/13: fill full 426×240 backdrop and center loading text
            gObj.setClip(0, 0, W, H);
            gObj.ctx.fillStyle = '#150101';
            gObj.ctx.fillRect(0, 0, W, H);
            gObj.ctx.save();
            gObj.ctx.translate(OX, 0);
            origFPaint.call(this, gObj);
            gObj.endFrame();
            gObj.ctx.restore();
            return;
          }
          origFPaint.call(this, gObj);
        } else {
          // Classic menus (when ZVX UI is off): clean dark crimson #150101 pillars + centered 320×240 UI
          gObj.w = W;
          gObj.h = H;
          gObj.setClip(0, 0, W, H);
          gObj.ctx.fillStyle = '#150101';
          gObj.ctx.fillRect(0, 0, W, H);
          gObj.w = 320;
          gObj.ctx.save();
          gObj.ctx.translate(OX, 0);
          origFPaint.call(this, gObj);
          gObj.endFrame();
          gObj.ctx.restore();
          gObj.w = W;
        }
      };
    }

    console.log('[Widescreen 16:9] Активен нативный 16:9 (426×240)');
  },

  onTick() {
    if (window.g && g.f_a_I !== this.W) {
      g.f_a_I = this.W;
      g.f_c_I = this.CX;
    }
  }
});
