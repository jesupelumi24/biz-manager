const form = document.getElementById('loginForm');
const message = document.getElementById('message');

function showMessage(text) {
  message.textContent = text;
  message.hidden = false;
}

window.addEventListener('error', (e) => showMessage('Script error: ' + e.message));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.hidden = true;
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  if (!username || !password) return showMessage('Enter your username and password.');

  try {
    const login = await API.post('/auth/login', { username, password });
    localStorage.setItem('token', login.token);
    const me = await API.get('/auth/me');
    localStorage.setItem('user', JSON.stringify({
      id: me.id, name: me.name, username: me.username, role: me.role,
    }));
    window.location.href = 'dashboard.html';
  } catch (err) {
    showMessage(err.message);
  }
});
