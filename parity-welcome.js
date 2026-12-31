(() => {
  'use strict';
  // Krea no tiene mascotas ni tutorial de bienvenida: la app abre directamente
  // en el menú de inicio. Este módulo se conserva solo como API vacía por
  // compatibilidad con llamadas antiguas (KreaWelcome.open/markSeen).
  window.KreaWelcome = {
    open() {},
    markSeen() {},
    _setPanel() {},
    _state: () => ({ index: 0, panel: 'pc', open: false })
  };
})();
