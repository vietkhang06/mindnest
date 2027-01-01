(() => {
  const $ = (selector) => document.querySelector(selector);
  const dialog = $('#notifications-dialog');
  const copy = {
    vi: { title: 'Thông báo', empty: 'Chưa có thông báo mới.', markAll: 'Đánh dấu đã đọc', task: 'Nhắc việc', event: 'Nhắc lịch', github: 'GitHub', newTask: 'Đến hạn', newEvent: 'Sắp diễn ra' },
    en: { title: 'Notifications', empty: 'You are all caught up.', markAll: 'Mark all as read', task: 'Task reminder', event: 'Calendar reminder', github: 'GitHub', newTask: 'Deadline reached', newEvent: 'Coming up' },
    zh: { title: '通知', empty: '目前没有新通知。', markAll: '全部标为已读', task: '任务提醒', event: '日历提醒', github: 'GitHub', newTask: '即将到期', newEvent: '即将开始' },
  };
  const t = (key) => copy[localStorage.getItem('mn.locale') || 'vi']?.[key] || copy.vi[key];
  const button = $('#notification-button');
  if (!button || !dialog) return;
  let knownIds = null;
  let polling = false;
  let notifications = [];

  function setCount(value) {
    const count = $('#notification-count');
    count.hidden = value <= 0;
    count.textContent = value > 99 ? '99+' : String(value);
    button.setAttribute('aria-label', `${t('title')}${value ? ` (${value})` : ''}`);
  }

  function nativeNotify(item) {
    if (localStorage.getItem('mn.reminders') !== 'on') return;
    const seen = JSON.parse(localStorage.getItem('mn.notificationSeen') || '{}');
    if (seen[item.id]) return;
    seen[item.id] = Date.now();
    for (const [id, at] of Object.entries(seen)) if (Date.now() - at > 7 * 86400_000) delete seen[id];
    localStorage.setItem('mn.notificationSeen', JSON.stringify(seen));
    const title = item.kind === 'task' ? t('task') : item.kind === 'event' ? t('event') : t('github');
    if (window.mindNestDesktop?.isDesktop) {
      window.mindNestDesktop.notify(title, item.title, item.id);
    } else if ('Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification(title, { body: item.title, tag: item.id, silent: true });
      notification.onclick = () => { window.focus(); if (item.target_url) location.hash = item.target_url; notification.close(); };
    }
  }

  function render() {
    const root = $('#notifications-list'); root.replaceChildren();
    $('#notifications-title').textContent = t('title');
    $('#notifications-read-all').textContent = t('markAll');
    if (!notifications.length) {
      const empty = document.createElement('p'); empty.className = 'notifications-empty'; empty.textContent = t('empty'); root.append(empty); return;
    }
    for (const item of notifications) {
      const row = document.createElement('article'); row.className = `notification-row${item.read_at ? '' : ' unread'}`;
      const marker = document.createElement('span'); marker.className = 'notification-row-mark'; marker.textContent = item.kind === 'task' ? '✓' : item.kind === 'event' ? '◷' : '↗';
      const content = document.createElement('div'); content.className = 'notification-row-copy';
      const title = document.createElement('b'); title.textContent = item.title;
      const body = document.createElement('small'); body.textContent = item.body;
      const time = document.createElement('time'); time.dateTime = item.created_at; time.textContent = new Intl.DateTimeFormat(localStorage.getItem('mn.locale') === 'en' ? 'en-US' : localStorage.getItem('mn.locale') === 'zh' ? 'zh-CN' : 'vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.created_at));
      content.append(title, body, time); row.append(marker, content);
      row.addEventListener('click', async () => {
        if (!item.read_at) { try { await window.mindNestApi.call(`/notifications/${encodeURIComponent(item.id)}/read`, { method: 'POST' }); item.read_at = new Date().toISOString(); render(); } catch {} }
        if (item.target_url) { dialog.close(); location.hash = item.target_url; }
      });
      root.append(row);
    }
  }

  async function refresh(announce = false) {
    if (polling || !window.mindNestApi?.isSignedIn()) return;
    polling = true;
    try {
      const result = await window.mindNestApi.call('/notifications');
      notifications = result.items || [];
      setCount(Number(result.unreadCount) || 0);
      if (knownIds === null) knownIds = new Set(notifications.map((item) => item.id));
      else {
        if (announce) for (const item of notifications) if (!knownIds.has(item.id)) nativeNotify(item);
        knownIds = new Set(notifications.map((item) => item.id));
      }
      if (dialog.open) render();
    } catch { /* Auth and offline recovery are handled by the sync client. */ }
    finally { polling = false; }
  }

  button.addEventListener('click', async () => {
    if (!window.mindNestApi?.isSignedIn()) { $('#sync-open')?.click(); return; }
    await refresh(); render(); dialog.showModal();
  });
  $('#notifications-close')?.addEventListener('click', () => dialog.close());
  $('#notifications-read-all')?.addEventListener('click', async () => {
    try { await window.mindNestApi.call('/notifications/read-all', { method: 'POST' }); notifications.forEach((item) => { item.read_at ||= new Date().toISOString(); }); setCount(0); render(); } catch {}
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
  window.addEventListener('online', () => refresh(true));
  setInterval(() => { if (!document.hidden) refresh(true); }, 60_000);
  refresh(false);
})();
