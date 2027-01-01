(() => {
  const desktop = window.mindNestDesktop;
  const dialog = document.querySelector('#desktop-update-dialog');
  if (!desktop?.isDesktop || !dialog) return;

  const strings = {
    vi: { title: 'Có bản cập nhật mới', body: 'mindNest {{version}} đã sẵn sàng. Cài đặt sẽ đóng và mở lại ứng dụng.', install: 'Cập nhật và khởi động lại', later: 'Để sau', installing: 'Đang tải và cài đặt bản cập nhật…', failed: 'Không thể cài đặt cập nhật. Hãy thử lại khi mạng ổn định.' },
    en: { title: 'Update available', body: 'mindNest {{version}} is ready. Installing will close and restart the app.', install: 'Update and restart', later: 'Later', installing: 'Downloading and installing the update…', failed: 'Could not install the update. Try again when your connection is stable.' },
    zh: { title: '发现新版本', body: 'mindNest {{version}} 已就绪。安装时应用将关闭并重新启动。', install: '更新并重新启动', later: '稍后', installing: '正在下载并安装更新…', failed: '无法安装更新。请在网络稳定后重试。' },
  };
  const copy = (key, version = '') => (strings[localStorage.getItem('mn.locale') || 'vi'] || strings.vi)[key].replace('{{version}}', version);
  const versionNode = document.querySelector('#desktop-update-version');
  const message = document.querySelector('#desktop-update-message');
  const install = document.querySelector('#desktop-update-install');
  const later = document.querySelector('#desktop-update-later');
  let availableVersion = '';

  function paint() {
    dialog.querySelector('h2').textContent = copy('title');
    install.textContent = copy('install');
    later.textContent = copy('later');
    message.textContent = copy('body', availableVersion);
  }

  install.addEventListener('click', async () => {
    install.disabled = true;
    later.disabled = true;
    message.textContent = copy('installing');
    try { await desktop.installUpdate(); }
    catch {
      message.textContent = copy('failed');
      install.disabled = false;
      later.disabled = false;
    }
  });
  later.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { install.disabled = false; later.disabled = false; });

  setTimeout(async () => {
    try {
      availableVersion = await desktop.checkUpdate();
      if (!availableVersion) return;
      versionNode.textContent = `v${availableVersion}`;
      paint();
      dialog.showModal();
    } catch { /* Offline, first release, or unavailable update service. */ }
  }, 6500);
})();
