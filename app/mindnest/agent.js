(() => {
  const q = (selector) => document.querySelector(selector);
  const dialog = q('#agent-dialog');
  if (!dialog) return;
  const copy = {
    vi: { title:'AI Agent', intro:'Hỏi về ghi chú và GitHub đã đồng bộ. Câu trả lời hiển thị nguồn để bạn kiểm tra.', questionLabel:'Bạn muốn tìm hiểu điều gì?', ask:'Hỏi Agent', asking:'Đang tìm trong workspace…', answerLabel:'Trả lời có nguồn', draftTask:'Tạo bản nháp task', taskTitle:'Tên task', taskProject:'Dự án', preview:'Xem trước thao tác', approving:'Đang cập nhật…', approved:'Đã thêm task và đưa vào hàng đợi đồng bộ.', rejected:'Đã bỏ bản nháp.', login:'Đăng nhập để dùng Agent trong workspace.', noSources:'Chưa có trích dẫn phù hợp.', source:'Nguồn', githubHelp:'Token chỉ gửi tới API mindNest qua kết nối bảo mật và được mã hóa trước khi lưu. Chỉ đồng bộ repo đã chọn.', tokenLabel:'GitHub fine-grained token (read-only)', connect:'Kết nối repo', sync:'Đồng bộ repo', disconnect:'Ngắt kết nối', connected:'Đã kết nối', notConnected:'Chưa kết nối', syncing:'Đang đồng bộ GitHub…', synced:'Đã cập nhật', bad:'Không thể hoàn tất. Hãy kiểm tra quyền, cấu hình máy chủ và thử lại.', repo:'Repo', inbox:'Mục đang mở', none:'Chưa có PR hoặc issue đang mở.' },
    en: { title:'AI Agent', intro:'Ask about synced notes and GitHub. Answers show sources so you can verify them.', questionLabel:'What would you like to know?', ask:'Ask Agent', asking:'Searching your workspace…', answerLabel:'Grounded answer', draftTask:'Draft a task', taskTitle:'Task title', taskProject:'Project', preview:'Preview action', approving:'Updating…', approved:'Task added and queued for sync.', rejected:'Draft rejected.', login:'Sign in to use the Agent in your workspace.', noSources:'No matching citations were found.', source:'Source', githubHelp:'The token is sent only to the mindNest API over a secure connection and encrypted before storage. Only the selected repository is synced.', tokenLabel:'GitHub fine-grained token (read-only)', connect:'Connect repository', sync:'Sync repository', disconnect:'Disconnect', connected:'Connected', notConnected:'Not connected', syncing:'Syncing GitHub…', synced:'Updated', bad:'Could not complete this action. Check permissions and server configuration, then try again.', repo:'Repository', inbox:'Open items', none:'No open pull requests or issues.' },
    zh: { title:'AI 助手', intro:'询问已同步的笔记和 GitHub 内容。回答会显示来源，方便核对。', questionLabel:'你想了解什么？', ask:'询问助手', asking:'正在搜索工作区…', answerLabel:'带来源的回答', draftTask:'创建任务草稿', taskTitle:'任务名称', taskProject:'项目', preview:'预览操作', approving:'正在更新…', approved:'任务已添加并排队同步。', rejected:'草稿已拒绝。', login:'登录后即可在工作区使用助手。', noSources:'没有找到匹配的引用来源。', source:'来源', githubHelp:'令牌只会通过安全连接发送到 mindNest API，并在保存前加密。只同步所选仓库。', tokenLabel:'GitHub 只读细粒度令牌', connect:'连接仓库', sync:'同步仓库', disconnect:'断开连接', connected:'已连接', notConnected:'未连接', syncing:'正在同步 GitHub…', synced:'已更新', bad:'操作失败。请检查权限和服务器配置后重试。', repo:'仓库', inbox:'未关闭的事项', none:'没有未关闭的 PR 或 Issue。' }
  };
  const language = () => localStorage.getItem('mn.locale') || 'vi';
  const t = (key) => copy[language()]?.[key] || copy.vi[key] || key;
  const api = () => window.mindNestApi;
  const message = (value, bad = false) => { const el = q('#agent-message'); el.textContent = value; el.classList.toggle('error', bad); };
  let currentAction = null;
  document.querySelectorAll('[data-agent]').forEach((el) => { const key = el.dataset.agent; if (copy.vi[key]) el.textContent = t(key); });
  q('#agent-open')?.addEventListener('click', () => {
    if (!api()?.isSignedIn()) { q('#sync-open')?.click(); message(t('login'), true); return; }
    dialog.showModal(); loadConnector();
  });
  q('#agent-close')?.addEventListener('click', () => dialog.close());
  q('#agent-ask-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!api()?.isSignedIn()) { message(t('login'), true); return; }
    const button = q('#agent-ask-button'); button.disabled = true; button.textContent = t('asking');
    try {
      const result = await api().call('/agent/ask', { method:'POST', body:JSON.stringify({ prompt:q('#agent-question').value.trim() }) });
      q('#agent-answer').hidden = false;
      q('#agent-answer-text').textContent = result.answer;
      q('#agent-model-label').textContent = result.model;
      const root = q('#agent-citations'); root.replaceChildren();
      if (!result.citations?.length) { const empty = document.createElement('small'); empty.textContent = t('noSources'); root.append(empty); }
      for (const citation of result.citations || []) {
        const item = document.createElement('article'); item.className = 'agent-citation';
        const title = citation.url ? document.createElement('a') : document.createElement('b');
        title.textContent = citation.title; if (citation.url) { title.href = citation.url; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
        const excerpt = document.createElement('p'); excerpt.textContent = citation.excerpt;
        item.append(title, excerpt); root.append(item);
      }
      message('');
    } catch (error) { message(error.message || t('bad'), true); }
    finally { button.disabled = false; button.textContent = t('ask'); }
  });
  q('#agent-task-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      currentAction = await api().call('/agent/actions', { method:'POST', body:JSON.stringify({ title:q('#agent-task-title').value.trim(), project:q('#agent-task-project').value.trim() || 'Inbox' }) });
      const root = q('#agent-pending-action'); root.hidden = false; root.replaceChildren();
      const title = document.createElement('b'); title.textContent = `${currentAction.preview.title} · ${currentAction.preview.project}`;
      const hint = document.createElement('p'); hint.textContent = language()==='en' ? 'This action will write one task to your workspace after approval.' : language()==='zh' ? '确认后，此操作会向工作区写入一个任务。' : 'Chỉ khi bạn xác nhận, thao tác này mới thêm một task vào workspace.';
      const approve = document.createElement('button'); approve.type='button'; approve.className='primary-button'; approve.textContent=language()==='en'?'Approve':language()==='zh'?'确认':'Duyệt và thêm';
      const reject = document.createElement('button'); reject.type='button'; reject.className='secondary-button'; reject.textContent=language()==='en'?'Reject':language()==='zh'?'拒绝':'Bỏ qua';
      approve.onclick=()=>review('approve'); reject.onclick=()=>review('reject'); root.append(title,hint,approve,reject); message('');
    } catch (error) { message(error.message || t('bad'), true); }
  });
  async function review(decision) {
    if (!currentAction) return;
    const buttons = q('#agent-pending-action').querySelectorAll('button'); buttons.forEach((button)=>button.disabled=true);
    message(t('approving'));
    try {
      const result = await api().call(`/agent/actions/${encodeURIComponent(currentAction.id)}/review`, { method:'POST', body:JSON.stringify({ decision }) });
      message(decision==='approve' && result.status==='approved' ? t('approved') : t('rejected'));
      if (decision==='approve') await api().syncNow();
      currentAction = null; q('#agent-pending-action').hidden = true;
    } catch (error) { message(error.message || t('bad'), true); buttons.forEach((button)=>button.disabled=false); }
  }
  async function loadConnector() {
    try {
      const result = await api().call('/connectors'); const github = result.connectors.find((item)=>item.provider==='github');
      q('#agent-connector-status').textContent = github ? `${t('connected')} · ${github.repository}` : t('notConnected');
      q('#agent-github-repo').value = github?.repository || '';
      q('#agent-github-token').required = !github;
      q('#agent-github-token').placeholder = github ? '••••••••  (already encrypted on server)' : 'github_pat_…';
      q('#agent-github-disconnect').hidden = !github; q('#agent-github-sync').hidden = !github;
      if (github) await loadInbox(); else { q('#agent-inbox').replaceChildren(); q('#agent-digest').textContent=''; }
    } catch (error) { message(error.message || t('bad'), true); }
  }
  async function loadInbox() {
    const [result, digestResult] = await Promise.all([api().call('/connectors/github/inbox'),api().call('/connectors/github/digest')]); const root = q('#agent-inbox'); root.replaceChildren();
    const digest = digestResult.digest;
    q('#agent-digest').textContent = digest ? `24h: ${digest.updatedPullRequests24h} PR · ${digest.updatedIssues24h} issue | Open: ${digest.openPullRequests} PR · ${digest.openIssues} issue` : '';
    if (!result.items.length) { const empty = document.createElement('small'); empty.textContent = t('none'); root.append(empty); return; }
    const heading = document.createElement('b'); heading.className='agent-inbox-heading'; heading.textContent=`${t('inbox')} · ${result.items.length}`; root.append(heading);
    for (const item of result.items.slice(0, 12)) { const row=document.createElement('a'); row.className='agent-inbox-item'; row.href=item.url; row.target='_blank'; row.rel='noopener noreferrer'; const name=document.createElement('span'); name.textContent=`${item.kind==='pull_request'?'PR':'Issue'} #${item.external_id} · ${item.title}`; const state=document.createElement('small'); state.textContent=`${item.repository} · ${item.assignee||item.state}`; row.append(name,state); root.append(row); }
  }
  q('#agent-github-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); const tokenField=q('#agent-github-token'); const token=tokenField.value; const repository=q('#agent-github-repo').value.trim(); if (!token) { message(t('bad'),true); return; }
    message(t('syncing'));
    try { await api().call('/connectors/github/connect',{method:'POST',body:JSON.stringify({token,repository})}); tokenField.value=''; tokenField.required=false; await loadConnector(); message(t('connected')); }
    catch (error) { message(error.message || t('bad'),true); }
    finally { tokenField.value=''; }
  });
  q('#agent-github-sync')?.addEventListener('click', async () => { message(t('syncing')); try { const result=await api().call('/connectors/github/sync',{method:'POST'}); await loadInbox(); message(`${t('synced')} · ${result.synced}`); } catch (error) { message(error.message||t('bad'),true); } });
  q('#agent-github-disconnect')?.addEventListener('click', async () => { try { await api().call('/connectors/github',{method:'DELETE'}); await loadConnector(); message(t('notConnected')); } catch (error) { message(error.message||t('bad'),true); } });
})();
