let customers = [];

const tbody = document.getElementById('customerRows');
const form = document.getElementById('customerForm');
const message = document.getElementById('message');
const pageError = document.getElementById('pageError');

window.addEventListener('error', (e) => {
  pageError.textContent = 'Script error: ' + e.message;
  pageError.hidden = false;
});

// The server decides which customers you may see:
// admin gets all, staff get only the ones they added.
function render() {
  tbody.replaceChildren();
  customers.forEach((c) => {
    const tr = document.createElement('tr');
    tr.append(cell(c.name), cell(c.phone), cell(c.email), cell(c.address), cell(c.createdBy));
    tbody.appendChild(tr);
  });
}

async function loadCustomers() {
  try {
    customers = await API.get('/customers');
    pageError.hidden = true;
    render();
  } catch (err) {
    pageError.textContent = err.message;
    pageError.hidden = false;
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  message.hidden = true;
  const name = document.getElementById('name').value.trim();
  if (!name) {
    message.textContent = 'Enter the customer name.';
    message.hidden = false;
    return;
  }
  try {
    await API.post('/customers', {
      name,
      phone: document.getElementById('phone').value.trim(),
      email: document.getElementById('email').value.trim(),
      address: document.getElementById('address').value.trim(),
    });
    form.reset();
    await loadCustomers();
  } catch (err) {
    message.textContent = err.message;
    message.hidden = false;
  }
});

loadCustomers();
