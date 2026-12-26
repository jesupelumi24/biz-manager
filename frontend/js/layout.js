const user = JSON.parse(localStorage.getItem('user') || 'null');

if (!user || !localStorage.getItem('token')) {
  window.location.href = 'index.html';
} else {
  const links = [
    { href: 'dashboard.html', label: 'Dashboard' },
    { href: 'products.html', label: 'Products' },
    { href: 'customers.html', label: 'Customers' },
    { href: 'invoices.html', label: 'Invoices' },
    { href: 'expenses.html', label: 'Expenses', admin: true },
    { href: 'users.html', label: 'Staff', admin: true },
  ];

  const page = location.pathname.split('/').pop();
  const navHtml = links
    .filter((l) => !l.admin || user.role === 'admin')
    .map((l) => `<a href="${l.href}" class="${l.href === page ? 'active' : ''}">${l.label}</a>`)
    .join('');

  document.body.insertAdjacentHTML('afterbegin', `
    <header class="topbar">
      <button id="menuBtn" class="menu-btn" aria-label="Menu">&#9776;</button>
      <strong class="brand">Business Manager</strong>
      <span id="who" class="who"></span>
      <button id="logoutBtn" class="logout">Log out</button>
    </header>
    <nav id="sidenav" class="sidenav">${navHtml}</nav>
  `);

  document.getElementById('who').textContent = `${user.name} (${user.role})`;
  document.getElementById('menuBtn').addEventListener('click', () =>
    document.getElementById('sidenav').classList.toggle('open'));
  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    window.location.href = 'index.html';
  });
}