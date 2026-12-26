const canEdit = user.role === 'admin';
let products = [];
let editingId = null;

const tbody = document.getElementById('productRows');
const form = document.getElementById('productForm');
const message = document.getElementById('message');
const pageError = document.getElementById('pageError');
const formTitle = document.getElementById('formTitle');
const cancelBtn = document.getElementById('cancelBtn');
const fields = {
  name: document.getElementById('name'),
  price: document.getElementById('price'),
  stock: document.getElementById('stock'),
  reorder: document.getElementById('reorder'),
};

function showError(text) {
  message.textContent = text;
  message.hidden = false;
}

function showPageError(text) {
  pageError.textContent = text;
  pageError.hidden = !text;
}

window.addEventListener('error', (e) => showPageError('Script error: ' + e.message));

// Staff can view products but not change them.
if (!canEdit) {
  document.getElementById('formPanel').hidden = true;
  document.getElementById('actionsHead').hidden = true;
}

function resetForm() {
  editingId = null;
  form.reset();
  fields.reorder.value = 5;
  formTitle.textContent = 'Add product';
  cancelBtn.hidden = true;
  message.hidden = true;
}

function render() {
  tbody.replaceChildren();
  products.forEach((p) => {
    const tr = document.createElement('tr');
    tr.append(cell(p.name), cell(money(p.price)), cell(p.stock), cell(p.reorder));
    if (p.stock <= p.reorder) tr.classList.add('low');
    if (canEdit) {
      const td = document.createElement('td');
      td.append(
        button('Edit', 'small', () => startEdit(p.id)),
        button('Delete', 'small danger', () => remove(p.id))
      );
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });
}

async function loadProducts() {
  try {
    products = await API.get('/products');
    showPageError('');
    render();
  } catch (err) {
    showPageError(err.message);
  }
}

function startEdit(id) {
  const p = products.find((x) => x.id === id);
  editingId = id;
  fields.name.value = p.name;
  fields.price.value = p.price;
  fields.stock.value = p.stock;
  fields.reorder.value = p.reorder;
  formTitle.textContent = 'Edit product';
  cancelBtn.hidden = false;
  message.hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function remove(id) {
  if (!confirm('Delete this product?')) return;
  try {
    await API.del('/products/' + id);
    showPageError('');
    await loadProducts();
  } catch (err) {
    showPageError(err.message);
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.hidden = true;
  const name = fields.name.value.trim();
  const price = Number(fields.price.value);
  const stock = Number(fields.stock.value);
  const reorder = Number(fields.reorder.value);

  if (!name) return showError('Enter a product name.');
  if (fields.price.value === '' || price < 0) return showError('Enter a valid price.');
  if (!Number.isInteger(stock) || stock < 0) return showError('Stock must be a whole number, 0 or more.');
  if (!Number.isInteger(reorder) || reorder < 0) return showError('Reorder level must be a whole number, 0 or more.');

  try {
    const payload = { name, price, stock, reorder };
    if (editingId) await API.put('/products/' + editingId, payload);
    else await API.post('/products', payload);
    resetForm();
    await loadProducts();
  } catch (err) {
    showError(err.message);
  }
});

cancelBtn.addEventListener('click', resetForm);
loadProducts();
