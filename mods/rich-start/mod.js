// Мод стартового капитала и подмены строки загрузки (mods/rich-start/mod.js)
window.GazilaMods.register('rich-start', {
  _granted: false,
  onInit(bridge) {
    this._granted = false;
    // Перехватываем f.g() (loadParams), чтобы при старте уровня баланс не откатился к 0
    if (window.f && typeof f.m_g___V === 'function' && !f._richStartWrapped) {
      f._richStartWrapped = true;
      const origLoad = f.m_g___V;
      const self = this;
      f.m_g___V = function() {
        origLoad.call(f);
        if (!self._granted && f.f_g_AI && f.f_g_AI[0] < 50000) {
          f.f_g_AI[0] = 50000;
          self._granted = true;
          f.m_h___V();
        }
      };
    }
    if (bridge.getMoney() < 50000) {
      bridge.setMoney(50000);
    }
  },
  onTick() {
    if (!this._granted && window.f && f.f_H_I >= 2 && f.f_g_AI) {
      this._granted = true;
      if (f.f_g_AI[0] < 50000) {
        f.f_g_AI[0] = 50000;
        f.m_h___V();
      }
    }
  }
});
