const $ = (x) => document.getElementById(x);

const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

if (user.role !== 'admin') {
  $('denied').hidden = false;
  $('page').hidden = true;
} else {
  let expenses = [];
  $('date').value = today();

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
    const tbody = $('expenseRows');
    tbody.replaceChildren();
    expenses.forEach((e) => {
      const tr = document.createElement('tr');
      tr.append(cell(e.date), cell(e.description), cell(money(e.amount)), cell(e.recordedBy));
      tbody.appendChild(tr);
    });
    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    $('totalEl').textContent = 'Total: ' + money(Math.round(total * 100) / 100);
    $('empty').hidden = expenses.length > 0;
  };

  const loadExpenses = async () => {
    try {
      expenses = await API.get('/expenses');
      showPageError('');
      render();
    } catch (err) {
      showPageError(err.message);
    }
  };

  $('expenseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('message').hidden = true;
    const description = $('desc').value.trim();
    const amount = Number($('amount').value);
    const date = $('date').value;

    if (!description) return showError('Enter a description.');
    if (!(amount > 0)) return showError('Enter an amount above 0.');
    if (!date) return showError('Choose a date.');

    try {
      await API.post('/expenses', { description, amount, date });
      $('expenseForm').reset();
      $('date').value = today();
      await loadExpenses();
    } catch (err) {
      showError(err.message);
    }
  });

  loadExpenses();
}
