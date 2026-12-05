// Мод оптимизации рендера, физики и высоких FPS для «Газилы» (mods/optimization/mod.js)
window.GazilaMods.register('optimization', {
  _bakedMap: null,
  _bakedKey: '',
  _bakedCount: 0,
  _rotGlobalCache: new WeakMap(),

  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[Optimization Mod] Паттерн не найден в ' + name);
        return false;
      }
      src = src.replace(needle, repl);
    }
    owner[name] = src.startsWith('function') ? new Function('return (' + src + ')')() : new Function('return ({ ' + src + ' }).' + name)();
    return true;
  },

  onInit() {
    const self = this;
    if (!self._rotGlobalCache) self._rotGlobalCache = new WeakMap();
    let applied = 0;

    // Live sub-module flags (can be toggled at runtime by debug-telemetry mod)
    const flags = (window.GazilaOptFlags = Object.assign({
      math: true,
      rotCache: true,
      bakedMap: true,
      fontCache: true,
      fastEntities: true,
      camSpring: true
    }, window.GazilaOptFlags || {}));

    const orig = (window.GazilaOptOrig = {});

    // ------------------------------------------------------------------
    // 1. ZERO-GC NATIVE FIXED-POINT MATH (class c)
    // ------------------------------------------------------------------
    if (window.c) {
      orig.c_mul = c.m_a__II_I;
      orig.c_div = c.m_b__II_I;
      orig.c_sqrt = c.m_a__I_I;
      orig.c_sin = c.m_b__I_I;
      orig.c_cos = c.m_c__I_I;
      orig.c_atan = c.m_d__I_I;
      orig.c_side = c.m_a__IIIIII_I;
      orig.c_obb = c.m_a__AAIII_Z;
      orig.c_seg = c.m_a__IIIIIIII_Z;

      const INV65536 = 1 / 65536;
      const fmul = (a, b) => {
        const p = a * b;
        if (p < 4.5e15 && p > -4.5e15) return Math.floor(p * INV65536) | 0;
        return Number((BigInt(a | 0) * BigInt(b | 0)) >> 16n) | 0;
      };
      const fdiv = (a, b) => {
        if (b === 0) return 0;
        if (a < 134217728 && a > -134217728) return Math.floor((a * 65536) / b) | 0;
        return Number(((BigInt(a | 0) << 32n) / BigInt(b | 0)) >> 16n) | 0;
      };

      const fast = {
        c_mul: fmul,
        c_div: fdiv,
        c_sqrt(val) {
          let r = (val + 65536) >> 1;
          for (let idx = 0; idx < 8; idx++) r = (r + fdiv(val, r)) >> 1;
          return r | 0;
        },
        c_sin(ang) {
          if (ang === 0 || ang === 205887) return 0;
          let sign = 1;
          if (ang > 102943 && ang <= 205887) { ang = 205887 - ang; }
          else if (ang > 205887 && ang <= 308830) { ang -= 205887; sign = -1; }
          else if (ang > 308830) { ang = 411774 - ang; sign = -1; }
          const a2 = fmul(ang, ang);
          return Math.imul(sign, fmul(fmul(fmul(498, a2) - 10882, a2) + 65536, ang));
        },
        c_cos(ang) {
          if (ang === 102943) return 0;
          let sign = 1;
          if (ang > 102943 && ang <= 205887) { ang = 205887 - ang; sign = -1; }
          else if (ang > 205887 && ang <= 308830) { ang -= 205887; sign = -1; }
          else if (ang > 308830) { ang = 411774 - ang; }
          const a2 = fmul(ang, ang);
          return Math.imul(fmul(fmul(2328, a2) - 32551, a2) + 65536, sign);
        },
        c_atan(x) {
          const x2 = fmul(x, x);
          return fmul(fmul(fmul(fmul(fmul(1365, x2) - 5579, x2) + 11805, x2) - 21646, x2) + 65527, x);
        },
        c_side(x1, y1, x2, y2, x3, y3) {
          const v = fmul(x1 - x3, y2 - y3) - fmul(y1 - y3, x2 - x3);
          return v > 0 ? 1 : (v < 0 ? -1 : 0);
        },
        c_obb(poly, px, py) {
          for (let idx = 0; idx < 4; idx++) {
            const p0 = poly[idx], p1 = poly[(idx + 1) & 3];
            if ((fmul(p0[0] - px, p1[1] - py) - fmul(p0[1] - py, p1[0] - px)) < 0) return 0;
          }
          return 1;
        },
        c_seg(x1, y1, x2, y2, x3, y3, x4, y4) {
          const d = fmul(y4 - y3, x2 - x1) - fmul(x4 - x3, y2 - y1);
          if (d === 0) return 0;
          const a2 = fmul(x4 - x3, y1 - y3) - fmul(y4 - y3, x1 - x3);
          const absD = d < 0 ? -d : d;
          if ((a2 < 0 ? -a2 : a2) > absD) return 0;
          if ((a2 > 0 && d < 0) || (a2 < 0 && d > 0)) return 0;
          const a3 = fmul(x2 - x1, y1 - y3) - fmul(y2 - y1, x1 - x3);
          if ((a3 < 0 ? -a3 : a3) > absD) return 0;
          if ((a3 > 0 && d < 0) || (a3 < 0 && d > 0)) return 0;
          const t = fdiv(a2, d);
          c.f_b_I = (x1 + fmul(t, x2 - x1)) | 0;
          c.f_c_I = (y1 + fmul(t, y2 - y1)) | 0;
          return 1;
        }
      };

      const applyMath = () => {
        const src = flags.math ? fast : orig;
        c.m_a__II_I = src.c_mul;
        c.m_b__II_I = src.c_div;
        c.m_a__I_I = src.c_sqrt;
        c.m_b__I_I = src.c_sin;
        c.m_c__I_I = src.c_cos;
        c.m_d__I_I = src.c_atan;
        c.m_a__IIIIII_I = src.c_side;
        c.m_a__AAIII_Z = src.c_obb;
        c.m_a__IIIIIIII_Z = src.c_seg;
      };
      self._applyMath = applyMath;
      applyMath();
      applied++;
    }

    // ------------------------------------------------------------------
    // 2. PERSISTENT GLOBAL ROTATION CACHE (JImage.prototype.getRotated)
    // ------------------------------------------------------------------
    if (window.J2ME && J2ME.Image && J2ME.Image.prototype) {
      orig.getRotated = J2ME.Image.prototype.getRotated;
      J2ME.Image.prototype.getRotated = function(manip) {
        if (!flags.rotCache) return orig.getRotated.call(this, manip);
        if (this.source && typeof this.source === 'object') {
          let m = self._rotGlobalCache.get(this.source);
          if (!m) { m = new Map(); self._rotGlobalCache.set(this.source, m); }
          const hit = m.get(manip);
          if (hit) return hit;
          const built = orig.getRotated.call(this, manip);
          m.set(manip, built);
          return built;
        }
        return orig.getRotated.call(this, manip);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 3. BAKED FULL-LEVEL TILEMAP CANVAS (class k)
    // ------------------------------------------------------------------
    if (window.k) {
      orig.k_clear = k.m_a___V;
      orig.k_draw = k.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V;

      k.m_a___V = function() {
        self._bakedMap = null;
        self._bakedKey = '';
        orig.k_clear.call(k);
      };

      const bakeLevelMap = () => {
        const map = k.f_a_AB;
        const t0 = k.f_a_ALjavax_microedition_lcdui_Image_[0];
        const t1 = k.f_a_ALjavax_microedition_lcdui_Image_[1];
        if (!map || !t0 || !t0.source || !t1 || !t1.source) return null;
        const cv = document.createElement('canvas');
        cv.width = 1024;
        cv.height = 2048;
        const ctx = cv.getContext('2d', { alpha: false });
        ctx.imageSmoothingEnabled = false;
        const s0 = t0.source, s1 = t1.source;
        for (let ty = 0; ty < 64; ty++) {
          const rowOff = ty << 5;
          const dy = ty << 5;
          for (let tx = 0; tx < 32; tx++) {
            const tile = map[rowOff + tx] - 1;
            if (tile < 0) continue;
            if (tile < 20) ctx.drawImage(s0, tile << 5, 0, 32, 32, tx << 5, dy, 32, 32);
            else ctx.drawImage(s1, (tile - 20) << 5, 0, 32, 32, tx << 5, dy, 32, 32);
          }
        }
        self._bakedCount++;
        return cv;
      };

      k.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.bakedMap) return orig.k_draw.call(this, gObj);
        const t0 = k.f_a_ALjavax_microedition_lcdui_Image_[0];
        const key = (g.f_B_I | 0) + ':' + (t0 && t0.source ? t0.width : 0) + ':' + (k.f_a_AB ? k.f_a_AB[0] : 0);
        if (!self._bakedMap || self._bakedKey !== key) {
          self._bakedMap = bakeLevelMap();
          self._bakedKey = key;
        }
        const VW = (window.GAZ_VIEW && window.GAZ_VIEW.w) || 320;
        const cx = k.f_a_I | 0, cy = k.f_b_I | 0;
        gObj.setClip(0, 0, VW, 208);
        if (self._bakedMap) {
          gObj.ctx.imageSmoothingEnabled = false;
          gObj.ctx.drawImage(self._bakedMap, cx, cy, VW, 208, 0, 0, VW, 208);
        }
        const types = k.f_e_AI;
        const iconImg = k.f_a_Ljavax_microedition_lcdui_Image_;
        if (types && iconImg && iconImg.source) {
          const bx = k.f_c_AI, by = k.f_d_AI;
          const dw = k.f_d_I, dh = k.f_e_I, ox = k.f_f_I, oy = k.f_g_I;
          const minX = cx >> 5, minY = cy >> 5;
          const maxX = minX + (VW >> 5) + 2, maxY = minY + 8;
          const src = iconImg.source;
          const ctx = gObj.ctx;
          for (let idx = 0; idx < types.length; idx++) {
            const tp = types[idx];
            if (tp !== 0 && bx[idx] >= minX && bx[idx] <= maxX && by[idx] >= minY && by[idx] <= maxY) {
              ctx.drawImage(src, (tp - 1) * dw, 0, dw, dh, ((bx[idx] << 5) - cx) + ox, ((by[idx] << 5) - cy) + oy, dw, dh);
            }
          }
        }
        gObj.setClip(0, 0, VW, 240);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 4. DIRECT 9-ARG BLIT + PER-STRING CANVAS CACHE FOR BITMAP FONT (class h)
    // ------------------------------------------------------------------
    if (window.h) {
      orig.h_reset = h.prototype.m_a___V;
      orig.h_draw = h.prototype.m_a__Ljavax_microedition_lcdui_Graphics_III_V;

      h.prototype.m_a___V = function() {
        this._optCv = null;
        orig.h_reset.call(this);
      };

      h.prototype.m_a__Ljavax_microedition_lcdui_Graphics_III_V = function(gObj, x, y, anchor) {
        if (!flags.fontCache) return orig.h_draw.call(this, gObj, x, y, anchor);
        if (this.f_a_Ljava_lang_String_ == null || !this.f_d_AI) return;
        const fontIdx = this.f_a_I;
        const fh = h.f_c_AI[fontIdx];
        const fw = this.f_b_I;
        if (fw <= 0 || fh <= 0) return;

        let dx = x | 0, dy = y | 0;
        if (anchor & 32) dy -= fh;
        if (anchor & 1) dx -= (fw >> 1);
        else if (anchor & 8) dx -= fw;

        if (!this._optCv) {
          const sheets = h.f_a_AALjavax_microedition_lcdui_Image_[fontIdx];
          const widths = h.f_a_AAAS[fontIdx];
          const spW = h.f_b_AI[fontIdx];
          const gap = h.f_a_AI[fontIdx];
          const glyphs = this.f_d_AI;
          let allReady = true;
          const cv = document.createElement('canvas');
          cv.width = fw;
          cv.height = fh;
          const c2 = cv.getContext('2d');
          c2.imageSmoothingEnabled = false;
          let px = 0;
          for (let idx = 0; idx < glyphs.length; idx++) {
            const gCode = glyphs[idx];
            if ((gCode & -65536) < 0) {
              px += spW;
            } else {
              const shIdx = (gCode & 268369920) >> 24;
              const chIdx = gCode & 65535;
              const img = sheets[shIdx];
              const sx = widths[shIdx][chIdx];
              const sw = widths[shIdx][chIdx + 1] - sx;
              if (img && img.source) {
                c2.drawImage(img.source, sx, 0, sw, fh, px, 0, sw, fh);
              } else {
                allReady = false;
              }
              px += sw + gap;
            }
          }
          if (allReady) this._optCv = cv;
          gObj.ctx.imageSmoothingEnabled = false;
          gObj.ctx.drawImage(cv, dx, dy);
          return;
        }
        gObj.ctx.imageSmoothingEnabled = false;
        gObj.ctx.drawImage(this._optCv, dx, dy);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 5. FAST NATIVE ENTITY CULLING & ZERO-CLIP SPRITE BLITS (e, b, j, i)
    // ------------------------------------------------------------------
    if (window.e && window.b && window.j && window.i) {
      orig.e_sort = e.m_h___V;
      orig.e_draw = e.m_d__Ljavax_microedition_lcdui_Graphics__V;
      orig.b_draw = b.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V;
      orig.b_shadow = b.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V;
      orig.j_draw = j.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V;
      orig.i_draw = i.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V;
      orig.i_broken = i.prototype.m_c__Ljavax_microedition_lcdui_Graphics__V;

      e.m_h___V = function() {
        if (!flags.fastEntities) return orig.e_sort.call(e);
        const arr = e.f_a_ALe_;
        const n = e.f_az_I;
        for (let idx = 1; idx < n; idx++) {
          const cur = arr[idx];
          const curY = cur.f_aB_I;
          let jIdx = idx - 1;
          while (jIdx >= 0 && arr[jIdx].f_aB_I > curY) {
            arr[jIdx + 1] = arr[jIdx];
            jIdx--;
          }
          arr[jIdx + 1] = cur;
        }
        const VW = (window.GAZ_VIEW && window.GAZ_VIEW.w) || 320;
        const minX = k.f_a_I - 32, maxX = k.f_a_I + VW + 32;
        const minY = k.f_b_I - 32, maxY = k.f_b_I + 272;
        const vis = e.f_b_ALe_;
        let cnt = 0;
        for (let idx = 0; idx < n; idx++) {
          const item = arr[idx];
          const py = item.f_aB_I >> 16;
          if (py >= minY) {
            if (py > maxY) break;
            const px = item.f_aA_I >> 16;
            if (px >= minX && px <= maxX) vis[cnt++] = item;
          }
        }
        e.f_a_I = cnt;
      };

      e.m_d__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.fastEntities) return orig.e_draw.call(e, gObj);
        const vis = e.f_b_ALe_;
        const cnt = e.f_a_I;
        const VW = (window.GAZ_VIEW && window.GAZ_VIEW.w) || 320;
        const hudH = g.f_b_Ljavax_microedition_lcdui_Image_ ? g.f_b_Ljavax_microedition_lcdui_Image_.getHeight() : 32;
        const viewH = 240 - hudH;

        gObj.setClip(0, 0, VW, viewH);
        for (let idx = 0; idx < cnt; idx++) {
          if (gObj._cx !== 0 || gObj._cy !== 0 || gObj._cw !== VW || gObj._ch !== viewH) {
            gObj.setClip(0, 0, VW, viewH);
          }
          vis[idx].m_b__Ljavax_microedition_lcdui_Graphics__V(gObj);
        }

        gObj.setClip(0, 0, VW, viewH);
        for (let idx = 0; idx < cnt; idx++) {
          if (gObj._cx !== 0 || gObj._cy !== 0 || gObj._cw !== VW || gObj._ch !== viewH) {
            gObj.setClip(0, 0, VW, viewH);
          }
          vis[idx].m_a__Ljavax_microedition_lcdui_Graphics__V(gObj);
        }
        gObj.setClip(0, 0, VW, 240);
      };

      const drawCarFrameFast = (gObj, img, frameRect, rotAngle, cx, cy) => {
        if (!img || !img.source) return;
        const ox = frameRect[0], fw = frameRect[2], fh = frameRect[3];
        const swap = (rotAngle === 90 || rotAngle === 270);
        const dw = swap ? fh : fw;
        const dh = swap ? fw : fh;
        const dx = cx - (dw >> 1);
        const dy = cy - (dh >> 1);
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (rotAngle === -999) {
          ctx.drawImage(img.source, ox, 0, fw, fh, dx, dy, fw, fh);
        } else {
          const rot = img.getRotated(rotAngle);
          let sx = 0, sy = 0;
          if (rotAngle === 180) { sx = img.width - ox - fw; sy = 0; }
          else if (rotAngle === 270) { sx = 0; sy = ox; }
          else if (rotAngle === 90) { sx = 0; sy = img.width - ox - fw; }
          ctx.drawImage(rot.canvas, sx, sy, dw, dh, dx, dy, dw, dh);
        }
      };

      b.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.fastEntities) return orig.b_draw.call(this, gObj);
        this.f_R_I = -1;
        const type = this.f_a_I;
        drawCarFrameFast(
          gObj,
          b.f_a_ALjavax_microedition_lcdui_Image_[type],
          b.f_a_AAAI[type][this.f_V_I],
          this.f_W_I,
          (this.f_aA_I >> 16) - k.f_a_I,
          (this.f_aB_I >> 16) - k.f_b_I
        );
      };

      b.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.fastEntities) return orig.b_shadow.call(this, gObj);
        const type = this.f_a_I;
        const shIdx = type === 0 ? 0 : (type === 9 ? 2 : 1);
        drawCarFrameFast(
          gObj,
          b.f_b_ALjavax_microedition_lcdui_Image_[shIdx],
          b.f_b_AAAI[shIdx][this.f_V_I],
          this.f_W_I,
          ((this.f_aA_I >> 16) - k.f_a_I) + 5,
          ((this.f_aB_I >> 16) - k.f_b_I) + 3
        );
      };

      j.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.fastEntities) return orig.j_draw.call(this, gObj);
        if (this.f_m_I === 3) return;
        const VW = (window.GAZ_VIEW && window.GAZ_VIEW.w) || 320;
        const dx = ((this.f_aA_I - (this.f_a_I >> 1)) >> 16) - k.f_a_I;
        if (dx < -16 || dx > VW + 16) return;
        const img = this.f_b_Ljavax_microedition_lcdui_Image_;
        if (!img || !img.source) return;
        const fw = this.f_a_I >> 16;
        const fh = img.height;
        const dy = ((this.f_aB_I >> 16) - k.f_b_I) - fh + 4;
        const sx = Math.max(0, j.f_a_AAI[this.f_l_I][this.f_i_I]);
        const sw = Math.min(fw, img.width - sx);
        if (sw <= 0) return;
        gObj.ctx.imageSmoothingEnabled = false;
        gObj.ctx.drawImage(img.source, sx, 0, sw, fh, dx, dy, sw, fh);
      };

      i.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.fastEntities) return orig.i_draw.call(this, gObj);
        if (this.f_a_Z) return;
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (this.f_a_I !== 0) {
          if (!this.f_b_Z) return;
          const img = i.f_a_ALjavax_microedition_lcdui_Image_[1];
          if (!img || !img.source) return;
          const dx = ((this.f_aA_I >> 16) - k.f_a_I) - 6;
          const dy = ((this.f_aB_I >> 16) - k.f_b_I) + 10 - img.height;
          ctx.drawImage(img.source, dx, dy);
          return;
        }
        const img = i.f_a_ALjavax_microedition_lcdui_Image_[0];
        if (!img || !img.source) return;
        const w = img.width;
        const hImg = img.height;
        const dx = ((this.f_aA_I >> 16) - k.f_a_I) - 6;
        const dy = (((this.f_aB_I >> 16) - k.f_b_I) + 9) - 19;
        ctx.drawImage(img.source, 0, Math.max(0, hImg - 19), w, 19, dx, dy, w, 19);
        const phase = i.f_a_AI[i.f_b_I] | 0;
        ctx.drawImage(img.source, 0, phase * 18, w, 18, dx, dy - 18, w, 18);
      };

      i.prototype.m_c__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!flags.fastEntities) return orig.i_broken.call(this, gObj);
        if (!this.f_a_Z) return;
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (this.f_a_I === 0) {
          const img = i.f_b_ALjavax_microedition_lcdui_Image_[0];
          if (!img || !img.source) return;
          const cx = ((this.f_aA_I >> 16) - k.f_a_I) - 12;
          const cy = (((this.f_aB_I >> 16) - k.f_b_I) + 12) - img.height;
          ctx.drawImage(img.source, cx - (img.width >> 1), cy - (img.height >> 1));
        } else if (this.f_b_Z) {
          const img = i.f_b_ALjavax_microedition_lcdui_Image_[1];
          if (!img || !img.source) return;
          const cx = ((this.f_aA_I >> 16) - k.f_a_I) - 6;
          const cy = (((this.f_aB_I >> 16) - k.f_b_I) + 10) - img.height;
          ctx.drawImage(img.source, cx - (img.width >> 1), cy - (img.height >> 1));
        }
      };

      applied++;
    }

    // ------------------------------------------------------------------
    // 6. FPS-INDEPENDENT CAMERA SPRING (g.prototype.m_a__IIII_V)
    // ------------------------------------------------------------------
    if (this._patchMethod(g.prototype, 'm_a__IIII_V', [
      [
        'case 1605: S.push(L[7]); S.push(L[7]); {const _b=S.pop(),_a=S.pop();S.push(Math.imul(_a,_b));} S.push(1); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} L[10]=S.pop();',
        'case 1605: L[10]=(window.GazilaOptFlags&&!window.GazilaOptFlags.camSpring)?((Math.imul(L[7],L[7]))>>1):Math.imul(L[7],28);'
      ]
    ])) applied++;

    window.GazilaOptCtrl = {
      flags,
      setFlag(key, val) {
        flags[key] = !!val;
        if (key === 'math' && self._applyMath) self._applyMath();
        if (key === 'bakedMap') { self._bakedMap = null; self._bakedKey = ''; }
      },
      getStats() {
        return {
          bakedMapExists: !!self._bakedMap,
          bakedKey: self._bakedKey,
          bakedCount: self._bakedCount,
          flags: Object.assign({}, flags)
        };
      }
    };

    console.log('[Optimization Mod] Успешно применено оптимизаций: ' + applied + '/6');
  }
});
