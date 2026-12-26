let customers = [];
let products = [];

const form = document.getElementById('invoiceForm');
const customerSel = document.getElementById('customer');
const itemsBox = document.getElementById('items');
const totalEl = document.getElementById('total');
const message = document.getElementById('message');
const saveBtn = document.getElementById('saveBtn');

function showError(text) {
  message.textContent = text;
  message.hidden = false;
}

window.addEventListener('error', (e) => showError('Script error: ' + e.message));

function readRows() {
  return Array.from(itemsBox.querySelectorAll('.item-row')).map((row) => ({
    row,
    product: products.find((p) => p.id === Number(row.querySelector('select').value)),
    qty: Number(row.querySelector('input').value),
  }));
}

function recalc() {
  let total = 0;
  readRows().forEach((r) => {
    const amount = r.product && r.qty > 0 ? r.product.price * r.qty : 0;
    r.row.querySelector('.line-total').textContent = money(amount);
    total += amount;
  });
  totalEl.textContent = money(Math.round(total * 100) / 100);
}

function addRow() {
  const row = document.createElement('div');
  row.className = 'item-row';

  const sel = document.createElement('select');
  products.forEach((p) => {
    const label = p.name + ' (' + p.stock + ' in stock) - ' + money(p.price);
    sel.add(new Option(label, p.id));
  });

  const qty = document.createElement('input');
  qty.type = 'number';
  qty.min = '1';
  qty.step = '1';
  qty.value = '1';

  const line = document.createElement('span');
  line.className = 'line-total';

  const remove = button('Remove', 'small danger', () => { row.remove(); recalc(); });

  sel.addEventListener('change', recalc);
  qty.addEventListener('input', recalc);
  row.append(sel, qty, line, remove);
  itemsBox.appendChild(row);
  recalc();
}

async function init() {
  try {
    customers = await API.get('/customers');
    products = await API.get('/products');
  } catch (err) {
    return showError(err.message);
  }
  customers.forEach((c) => customerSel.add(new Option(c.name, c.id)));
  if (!customers.length) showError('No customers yet. Add a customer first on the Customers page.');
  else if (!products.length) showError('No products yet. The admin must add products first.');
  if (products.length) addRow();
}

document.getElementById('addItem').addEventListener('click', () => {
  if (products.length) addRow();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.hidden = true;

  if (!customerSel.value) return showError('Choose a customer.');
  const rows = readRows();
  if (!rows.length) return showError('Add at least one item.');

  const items = [];
  for (const r of rows) {
    if (!r.product || !Number.isInteger(r.qty) || r.qty <= 0) {
      return showError('Quantities must be whole numbers above 0.');
    }
    items.push({ productId: r.product.id, qty: r.qty });
  }

  saveBtn.disabled = true;
  try {
    const inv = await API.post('/invoices', { customerId: Number(customerSel.value), items });
    window.location.href = 'invoice.html?id=' + inv.id;
  } catch (err) {
    showError(err.message);
    saveBtn.disabled = false;
  }
});

init();
