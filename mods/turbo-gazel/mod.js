// Пример геймплейного мода для Газилы (mods/turbo-gazel/mod.js)
window.GazilaMods.register('turbo-gazel', {
  onInit() {
    // Увеличиваем таймеры прохождения всех районов на 50%
    if (window.g && g.f_a_AAJ) {
      for (let d = 0; d < g.f_a_AAJ.length; d++) {
        for (let l = 0; l < g.f_a_AAJ[d].length; l++) {
          g.f_a_AAJ[d][l] = (g.f_a_AAJ[d][l] * 3n) / 2n;
        }
      }
    }
  },
  onTick() {
    // При старте заезда подкручиваем физику машины игрока (однократно на экземпляр)
    const car = window.GazilaBridge && window.GazilaBridge.getPlayerCar();
    if (car && !car._turboPatched) {
      car._turboPatched = true;
      car.f_B_I = Math.round(car.f_B_I * 1.25); // базовая скорость +25%
      car.f_C_I = Math.round(car.f_C_I * 1.35); // нитро-скорость +35%
      car.f_E_I = car.f_B_I;
      car.f_H_I = Math.round(car.f_H_I * 1.4);  // ускорение +40%
      car.f_G_I = Math.round(car.f_G_I * 1.2);  // управляемость +20%
    }
  },
  onPaint(gObj) {
    if (!gObj || !gObj.ctx || !window.f || (f.f_H_I !== 3 && f.f_H_I !== 13)) return;
    const ctx = gObj.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.fillRect(262, 2, 55, 13);
    ctx.fillStyle = '#090d14';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TURBO ON', 289, 9);
    ctx.restore();
  }
});
