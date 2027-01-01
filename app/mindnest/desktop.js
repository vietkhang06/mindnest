(() => {
  const isDesktop = location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
  const invoke = window.__TAURI__?.core?.invoke?.bind(window.__TAURI__.core);
  const notifications = window.__TAURI__?.notification;
  window.mindNestDesktop = {
    isDesktop,
    async requestNotifications() {
      if (!isDesktop || !notifications) return false;
      try {
        if (await notifications.isPermissionGranted()) return true;
        return (await notifications.requestPermission()) === 'granted';
      } catch { return false; }
    },
    async notify(title, body, id) {
      if (!isDesktop || !notifications) return false;
      try {
        if (!(await notifications.isPermissionGranted())) return false;
        notifications.sendNotification({ title, body, id });
        return true;
      } catch { return false; }
    },
    async checkUpdate() {
      if (!isDesktop || !invoke) return null;
      return invoke('check_for_update');
    },
    async installUpdate() {
      if (!isDesktop || !invoke) throw new Error('Desktop updater is unavailable.');
      return invoke('install_desktop_update');
    },
  };
})();
