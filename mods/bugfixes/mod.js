// Отдельный мод багфиксов оригинальной игры «Газила» (mods/bugfixes/mod.js)
// Исправляет 9 багов оригинального байт-кода, не затрагивая ванильную логику при отключении мода.
window.GazilaMods.register('bugfixes', {
  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[Bugfixes Mod] Паттерн не найден в ' + name + ':', needle.slice(0, 60));
        return false;
      }
      src = src.replace(needle, repl);
    }
    const compiled = src.startsWith('function') ? new Function('return (' + src + ')')() : new Function('return ({ ' + src + ' }).' + name)();
    owner[name] = compiled;
    return true;
  },

  onInit() {
    let applied = 0;

    // 1. f.d(int): выход за границы iArr[iAbs + i4] без % length + защита слота игрока [0]
    if (this._patchMethod(f.prototype, 'm_d__I_V', [
      [
        'case 915: S.push(L[4]); S.push(L[5]); {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);} if((S.pop()|0)===0){pc=941;continue;} pc=923;break;',
        'case 915: if((((L[4]+L[5])|0)%f.f_g_AI.length)===0){pc=941;continue;} pc=923;break;'
      ],
      [
        'case 947: S.push(L[2]); S.push(L[4]); S.push(L[5]); {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);}',
        'case 947: S.push(L[2]); S.push((((L[4]+L[5])|0)%f.f_g_AI.length));'
      ]
    ])) applied++;

    // 2. f.a(String, int, int): кэш ширины символов (c2 >> 16 всегда 0 -> c2 >>> 8)
    if (this._patchMethod(f, 'm_a__Ljava_lang_String_II_ALjava_lang_String_', [
      [
        'L[12]=S.pop(); S.push(16); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} L[13]=S.pop();',
        'L[12]=S.pop(); S.push(8); {const _b=S.pop(),_a=S.pop();S.push(_a>>>_b);} L[13]=S.pop();'
      ]
    ])) applied++;

    // 3. f.D(): переключатель звука в меню паузы сразу применяет настройку к аудиоплееру d
    if (this._patchMethod(f.prototype, 'm_D___V', [
      [
        'case 283: f.f_e_Z=S.pop();',
        'case 283: f.f_e_Z=S.pop(); if(f.f_e_Z){d.m_b___V();}else{d.m_d___V();d.m_c___V();}'
      ]
    ])) applied++;

    // 4. b.a(): сброс флага переполнения буфера следов крови b.p при смене уровня
    if (window.b && typeof b.m_a___V === 'function') {
      const origBA = b.m_a___V;
      b.m_a___V = function() {
        origBA.call(b);
        b.f_p_Z = 0;
      };
      applied++;
    }

    // 5. b.l() + b.b(int, int): точные мировые координаты наезда и поиск ближайшего колеса без int32-переполнения
    if (this._patchMethod(b.prototype, 'm_l___V', [
      [
        'S.push(L[0]); S.push(L[4]); S.push(S.pop().f_d_I); S.push(16); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} S.push(k.f_a_I); {const _b=S.pop(),_a=S.pop();S.push((_a-_b)|0);} S.push(L[4]); S.push(S.pop().f_e_I); S.push(16); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} S.push(k.f_a_I); {const _b=S.pop(),_a=S.pop();S.push((_a-_b)|0);} S.push(j.f_b_ALjavax_microedition_lcdui_Image_); S.push(L[4]); S.push(S.pop().f_l_I); {const _i=S.pop(),_a=S.pop();S.push(_a[_i]);} {const _o=S.pop();S.push(_o.getHeight());} S.push(4); {const _b=S.pop(),_a=S.pop();S.push(J2ME.idiv(_a,_b));} {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);} {const a1=S.pop();const a0=S.pop();const _o=S.pop();b.prototype.m_b__II_V.call(_o,a0,a1);}',
        'b.prototype.m_b__II_V.call(L[0], L[4].f_aA_I, L[4].f_aB_I);'
      ]
    ])) {
      b.prototype.m_b__II_V = function(p0, p1) {
        this.f_f_I = 0;
        let best = Infinity;
        for (let idx = 0; idx < 4; idx++) {
          const dx = (this.f_e_AAI[idx][0] - p0) / 65536;
          const dy = (this.f_e_AAI[idx][1] - p1) / 65536;
          const d2 = dx * dx + dy * dy;
          if (d2 < best) {
            best = d2;
            this.f_f_I = idx;
          }
        }
        this.f_h_Z = 1;
        this.f_g_I = 655360;
        this.f_h_I = 2000;
        if (this === g.f_a_Lb_) {
          this.f_i_I = (this.f_i_I + 1) | 0;
          const lbl = h.$new();
          h.prototype.init__Ljava_lang_String_I_V.call(lbl, 'x' + this.f_i_I, 1);
          g.f_a_Lh_ = lbl;
          g.f_A_I = lbl.m_b___I();
        }
      };
      applied++;
    }

    // 6. g.a(int, int, int, int): защита физического цикла while (i2 > 0) от зависания при i10 == 0
    if (this._patchMethod(g.prototype, 'm_a__IIII_V', [
      [
        'let pc=0,_pc=0;',
        'let pc=0,_pc=0,_subSteps=0;'
      ],
      [
        'case 448: S.push(L[1]); if((S.pop()|0)<=0){pc=854;continue;} pc=452;break;',
        'case 448: if((L[1]|0)<=0 || ++_subSteps>16){pc=854;continue;} pc=452;break;'
      ],
      [
        'case 822: S.push(L[1]); S.push(L[8]); {const _b=S.pop(),_a=S.pop();S.push((_a-_b)|0);} L[1]=S.pop();',
        'case 822: L[1]=(L[1]-Math.max(1,L[8]|0))|0;'
      ]
    ])) applied++;

    // 7. j.f182a: устранение дрожания (-1 -> 0) и выхода последнего кадра за край PNG (149->148, 143->142)
    if (window.j && j.f_a_AAI) {
      const maxW = [132, 148, 148, 142, 120];
      for (let idx = 1; idx <= 3; idx++) {
        const row = j.f_a_AAI[idx];
        if (!row) continue;
        if (row[0] === -1) row[0] = 0;
        const last = row.length - 1;
        if (row[last] > maxW[idx]) row[last] = maxW[idx];
      }
      applied++;
    }

    // 8. b.a(b): корректное ограничение скорости второй машины по bVar.B вместо this.B
    if (this._patchMethod(b.prototype, 'm_a__Lb__V', [
      [
        'S.push(L[1]); S.push(S.pop().f_ap_I); S.push(L[0]); S.push(S.pop().f_B_I); {const _b=S.pop(),_a=S.pop();if((_a|0)<=(_b|0)){pc=1000;continue;}} pc=992;break;',
        'S.push(L[1]); S.push(S.pop().f_ap_I); S.push(L[1]); S.push(S.pop().f_B_I); {const _b=S.pop(),_a=S.pop();if((_a|0)<=(_b|0)){pc=1000;continue;}} pc=992;break;'
      ],
      [
        'case 992: S.push(L[1]); S.push(L[0]); S.push(S.pop().f_B_I); {const _v=S.pop(),_o=S.pop();_o.f_ap_I=_v;} pc=1000;break;',
        'case 992: S.push(L[1]); S.push(L[1]); S.push(S.pop().f_B_I); {const _v=S.pop(),_o=S.pop();_o.f_ap_I=_v;} pc=1000;break;'
      ]
    ])) applied++;

    // 9. f.A(): подгрузка стрелок прокрутки справки f.o() после выхода из режима «Обучение»
    if (window.f && typeof f.prototype.m_A___V === 'function') {
      const origFA = f.prototype.m_A___V;
      f.prototype.m_A___V = function() {
        if (f.f_I_I === 0) f.m_o___V();
        return origFA.call(this);
      };
      applied++;
    }

    console.log('[Bugfixes Mod] Успешно применено исправлений: ' + applied + '/9');
  }
});
