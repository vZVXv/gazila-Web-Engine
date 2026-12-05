// Мод нормального ПК-управления машиной для «Газилы» (mods/pc-controls/mod.js)
// 1. Исправляет баг двойного отрицания угловой скорости в b.b() при движении задним ходом:
//    теперь при сдаче назад + поворот влево (A/◄) корма машины поворачивает ВЛЕВО (как в реальном авто).
// 2. Переводит газ/тормоз/задний ход с неудобного мобильного 2-тап режима на нормальные ПК-педали:
//    - удерживайте W / ▲ для разгона вперёд (при отпускании машина плавно катится и останавливается);
//    - удерживайте S / ▼ для торможения, а после остановки (через 110 мс или повторное нажатие) — плавный задний ход;
//    - отпускание S сразу прекращает движение назад.
// 3. Ускоряет отклик руля A/D (◄/►) в 2× и контрруление в 4× для машины игрока (ИИ-трафик не затрагивается).
window.GazilaMods.register('pc-controls', {
  _reverseHoldMs: 0,
  _wasStoppedBeforeBrake: false,

  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[PC Controls] Паттерн не найден в ' + name);
        return false;
      }
      src = src.replace(needle, repl);
    }
    owner[name] = src.startsWith('function')
      ? new Function('return (' + src + ')')()
      : new Function('return ({ ' + src + ' }).' + name)();
    return true;
  },

  onInit() {
    const self = this;
    let applied = 0;

    // ------------------------------------------------------------------
    // 1. ФИКС ИНВЕРСИИ РУЛЯ ЗАДНИМ ХОДОМ (b.prototype.m_b___V)
    //    В оригинале b.b(int) менял знак угловой скорости as при f11c=true,
    //    а b.b() по ошибке менял его ОБРАТНО перед записью в ak!
    //    Оставляем восстановление только скорости ap -> задний ход рулится правильно.
    // ------------------------------------------------------------------
    if (window.b && this._patchMethod(b.prototype, 'm_b___V', [
      [
        'case 7: S.push(L[0]); S.push(L[0]); S.push(S.pop().f_as_I); S.push((-S.pop())|0); {const _v=S.pop(),_o=S.pop();_o.f_as_I=_v;} S.push(L[0]); S.push(L[0]); S.push(S.pop().f_ap_I); S.push((-S.pop())|0); {const _v=S.pop(),_o=S.pop();_o.f_ap_I=_v;} pc=25;break;',
        'case 7: L[0].f_ap_I=(-L[0].f_ap_I)|0; pc=25;break;'
      ]
    ])) {
      applied++;
    }

    // ------------------------------------------------------------------
    // 2. БОЛЕЕ ОТЗЫВЧИВЫЙ РУЛЬ И БЫСТРОЕ КОНТРРУЛЕНИЕ ДЛЯ ИГРОКА (b.prototype.m_c__I_I)
    //    Не трогает радиус разворота K и не влияет на ИИ-машины (f_j_I !== 0).
    // ------------------------------------------------------------------
    if (window.b && typeof b.prototype.m_c__I_I === 'function') {
      const origSteer = b.prototype.m_c__I_I;
      b.prototype.m_c__I_I = function(dt) {
        if (this.f_j_I !== 0) return origSteer.call(this, dt);

        const M = this.f_M_I;
        const L = this.f_L_I;
        const K = this.f_K_I;
        let J = this.f_J_I;

        if (M === 0) {
          // Быстрый возврат руля в центр
          const step = Math.imul(L * 5, dt);
          if (J < 0) {
            J = (J + step) | 0;
            if (J > 0) J = 0;
          } else if (J > 0) {
            J = (J - step) | 0;
            if (J < 0) J = 0;
          }
        } else if (M === 1) {
          // Поворот влево (при контррулении из правого угла — в 2× быстрее)
          const mult = J > 0 ? 4 : 2;
          J = (J - Math.imul(L * mult, dt)) | 0;
          if (J < -K) J = -K;
        } else if (M === 2) {
          // Поворот вправо (при контррулении из левого угла — в 2× быстрее)
          const mult = J < 0 ? 4 : 2;
          J = (J + Math.imul(L * mult, dt)) | 0;
          if (J > K) J = K;
        }

        this.f_J_I = J;
        if (J !== 0) {
          return J2ME.idiv(c.m_a__II_I(this.f_ah_I, c.m_b__I_I(J)), 16);
        }
        return 0;
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 3. НОРМАЛЬНЫЕ ПК-ПЕДАЛИ ГАЗА, ТОРМОЗА И ЗАДНЕГО ХОДА (g.prototype.m_a__IIII_V)
    // ------------------------------------------------------------------
    if (window.g && typeof g.prototype.m_a__IIII_V === 'function') {
      const origTick = g.prototype.m_a__IIII_V;
      const DRIVE_MASK = 2052 | 8200 | 513 | 32770; // Left | Right | Up | Down

      g.prototype.m_a__IIII_V = function(dt, heldD, pressedB, releasedC) {
        const car = g.f_a_Lb_;
        const manualControl = !!(
          car &&
          window.f &&
          f.f_z_I === 0 &&
          !g.f_b_Z &&
          !(f.f_H_I === 13 && f.f_I_I >= 6)
        );

        if (!manualControl) {
          self._reverseHoldMs = 0;
          self._wasStoppedBeforeBrake = false;
          return origTick.call(this, dt, heldD, pressedB, releasedC);
        }

        const leftHeld  = (heldD & 2052) !== 0;
        const rightHeld = (heldD & 8200) !== 0;
        const gasHeld   = (heldD & 513) !== 0;
        const brakeHeld = (heldD & 32770) !== 0;
        const brakeJust = (pressedB & 32770) !== 0;

        // 3a. Руль (чистое состояние без залипаний)
        if (leftHeld && !rightHeld) car.f_M_I = 1;
        else if (rightHeld && !leftHeld) car.f_M_I = 2;
        else car.f_M_I = 0;

        // 3b. Педали газа, тормоза и заднего хода
        let coasting = false;

        if (gasHeld && !brakeHeld) {
          self._reverseHoldMs = 0;
          self._wasStoppedBeforeBrake = false;
          if (car.f_c_Z) {
            // Едем назад и нажали газ -> тормозим до 0, затем сразу едем вперёд
            if (car.f_ah_I > 0) {
              car.f_a_Z = 1;
              car.f_b_Z = 0;
            } else {
              car.f_c_Z = 0;
              car.f_a_Z = 0;
              car.f_B_I = car.f_E_I;
              car.f_b_Z = 1;
            }
          } else {
            car.f_a_Z = 0;
            car.f_B_I = car.f_E_I;
            car.f_b_Z = 1;
          }
        } else if (brakeHeld) {
          car.f_b_Z = 0;
          if (!car.f_c_Z) {
            if (car.f_ah_I > 0) {
              // Едем вперёд -> полноценный тормоз
              car.f_a_Z = 1;
              self._reverseHoldMs = 0;
              self._wasStoppedBeforeBrake = false;
              if (brakeJust && car.f_ah_I > (car.f_B_I >> 2) && window.d) {
                d.m_a__I_V(5); // звук тормозов
              }
            } else {
              // Стоим на месте -> если нажали S уже стоя, сразу включаем задний ход;
              // если докатились до 0 при торможении, ждём 110 мс (удобно для остановок!)
              if (brakeJust) self._wasStoppedBeforeBrake = true;
              self._reverseHoldMs += dt;
              if (self._wasStoppedBeforeBrake || self._reverseHoldMs >= 110) {
                car.f_c_Z = 1;
                car.f_a_Z = 0;
                car.f_B_I = car.f_F_I;
              } else {
                car.f_a_Z = 1;
              }
            }
          } else {
            // Продолжаем плавно сдавать назад пока зажата S / ▼
            car.f_a_Z = 0;
            car.f_B_I = car.f_F_I;
          }
        } else {
          // Педали отпущены -> плавный накат до остановки (вместо бесконечного автокруиза)
          self._reverseHoldMs = 0;
          self._wasStoppedBeforeBrake = false;
          car.f_b_Z = 0;
          car.f_a_Z = 1;
          if (car.f_ah_I <= 0) {
            car.f_c_Z = 0;
            car.f_B_I = car.f_E_I;
          } else if (!car.f_c_Z) {
            coasting = true;
          }
        }

        // При свободном накате вперёд замедляемся мягче (~45% тормозного усилия),
        // чтобы комфортно подкатываться к остановкам и вписываться в повороты
        const savedBrakeDecel = car.f_I_I;
        if (coasting) {
          car.f_I_I = Math.max(4, Math.round(savedBrakeDecel * 0.45));
        }

        // Передаём в оригинальный g.a() только не-водительские клавиши (пауза Esc, оплата штрафа ГИБДД и т. д.)
        try {
          return origTick.call(this, dt, heldD & ~DRIVE_MASK, pressedB & ~DRIVE_MASK, releasedC & ~DRIVE_MASK);
        } finally {
          car.f_I_I = savedBrakeDecel;
        }
      };
      applied++;
    }

    console.log('[PC Controls Mod] Успешно применено улучшений управления: ' + applied + '/3');
  }
});
