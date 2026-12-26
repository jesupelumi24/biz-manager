const money = (n) => '\u20A6' + Number(n).toLocaleString('en-NG');

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore and use fallback */ }
  localStorage.setItem(key, JSON.stringify(fallback));
  return fallback;
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function nextId(list) {
  return list.reduce((max, x) => Math.max(max, x.id), 0) + 1;
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function button(text, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

const defaultProducts = [
  { id: 1, name: 'Black Hoodie (L)', price: 15000, stock: 2, reorder: 5 },
  { id: 2, name: 'Cap - Grey', price: 5000, stock: 4, reorder: 5 },
  { id: 3, name: 'Joggers (M)', price: 12000, stock: 1, reorder: 5 },
  { id: 4, name: 'White Tee (M)', price: 8000, stock: 25, reorder: 5 },
];

const defaultCustomers = [
  { id: 1, name: 'Ade Stores', phone: '08011111111', email: '', address: 'Ikeja, Lagos', createdBy: 'admin' },
  { id: 2, name: 'Chioma Ventures', phone: '08022222222', email: '', address: 'Yaba, Lagos', createdBy: 'admin' },
  { id: 3, name: 'Tunde Fashion', phone: '08033333333', email: '', address: 'Surulere, Lagos', createdBy: 'admin' },
];

const defaultInvoices = [];

function statusOf(inv) {
  if (inv.amountPaid >= inv.total) return 'paid';
  if (inv.amountPaid > 0) return 'partial';
  return 'unpaid';
}

const defaultExpenses = [];

const defaultStaff = [
  { id: 1, name: 'Staff One', username: 'staff1', active: true },
];
