const $ = (x) => document.getElementById(x);

if (user.role !== 'admin') {
  $('denied').hidden = false;
  $('page').hidden = true;
} else {
  let staff = [];

  const showError = (text) => {
    $('message').textContent = text;
    $('message').hidden = false;
  };

  const showPageError = (text) => {
    $('pageError').textContent = text;
    $('pageError').hidden = !text;
  };

  window.addEventListener('error', (e) => showPageError('Script error: ' + e.message));

  const render = () => {
    const tbody = $('staffRows');
    tbody.replaceChildren();
    staff.forEach((s) => {
      const tr = document.createElement('tr');
      tr.append(cell(s.name), cell(s.username));

      const statusTd = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'badge ' + (s.active ? 'paid' : 'void');
      badge.textContent = s.active ? 'active' : 'disabled';
      statusTd.appendChild(badge);

      const actionTd = document.createElement('td');
      actionTd.appendChild(
        button(s.active ? 'Disable' : 'Enable', s.active ? 'small danger' : 'small', async () => {
          try {
            await API.request('PATCH', '/users/' + s.id, { active: !s.active });
            await loadStaff();
          } catch (err) {
            showPageError(err.message);
          }
        })
      );

      tr.append(statusTd, actionTd);
      tbody.appendChild(tr);
    });
  };

  const loadStaff = async () => {
    try {
      const all = await API.get('/users');
      staff = all.filter((u) => u.role === 'staff');
      showPageError('');
      render();
    } catch (err) {
      showPageError(err.message);
    }
  };

  $('staffForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('message').hidden = true;
    const name = $('fullName').value.trim();
    const username = $('uname').value.trim().toLowerCase();
    const password = $('pass').value;

    if (!name) return showError('Enter the full name.');
    if (!/^[a-z0-9_]{3,}$/.test(username)) return showError('Username: 3 or more letters, numbers or underscores.');
    if (password.length < 6) return showError('Password must be at least 6 characters.');

    try {
      await API.post('/users', { name, username, password });
      $('staffForm').reset();
      await loadStaff();
    } catch (err) {
      showError(err.message);
    }
  });

  loadStaff();
}
