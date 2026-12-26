const $ = (x) => document.getElementById(x);
const invoiceId = Number(new URLSearchParams(window.location.search).get('id'));
let inv = null;

const round2 = (n) => Math.round(n * 100) / 100;
const balanceOf = () => round2(inv.total - inv.amountPaid);

function showPayError(text) {
  $('payMessage').textContent = text;
  $('payMessage').hidden = false;
}

window.addEventListener('error', (e) => showPayError('Script error: ' + e.message));

function render() {
  const status = inv.voided ? 'void' : statusOf(inv);
  $('title').textContent = 'Invoice ' + inv.number;
  $('statusBadge').className = 'badge ' + status;
  $('statusBadge').textContent = status;
  $('meta').textContent = inv.customerName + ' \u00B7 ' + inv.date + ' \u00B7 Created by ' + inv.createdBy;

  const itemRows = $('itemRows');
  itemRows.replaceChildren();
  inv.items.forEach((i) => {
    const tr = document.createElement('tr');
    tr.append(cell(i.name), cell(i.qty), cell(money(i.unitPrice)), cell(money(i.qty * i.unitPrice)));
    itemRows.appendChild(tr);
  });

  $('totalEl').textContent = money(inv.total);
  $('paidEl').textContent = money(inv.amountPaid);
  $('balanceEl').textContent = money(balanceOf());

  const paymentRows = $('paymentRows');
  paymentRows.replaceChildren();
  inv.payments.forEach((p) => {
    const tr = document.createElement('tr');
    tr.append(cell(p.date), cell(p.method.toUpperCase()), cell(money(p.amount)), cell(p.recordedBy));
    paymentRows.appendChild(tr);
  });
  $('noPayments').hidden = inv.payments.length > 0;

  $('voidedNote').hidden = !inv.voided;
  $('payPanel').hidden = inv.voided || balanceOf() <= 0;
  $('voidBtn').hidden = user.role !== 'admin' || inv.voided;
}

async function loadInvoice() {
  try {
    inv = await API.get('/invoices/' + invoiceId);
    $('detail').hidden = false;
    render();
  } catch (err) {
    $('detail').hidden = true;
    $('errText').textContent = err.message + '.';
    $('notFound').hidden = false;
  }
}

$('printBtn').addEventListener('click', () => window.print());

$('payForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('payMessage').hidden = true;
  if (!inv) return;
  const amount = Number($('amount').value);
  if (!(amount > 0)) return showPayError('Enter an amount above 0.');
  try {
    inv = await API.post('/invoices/' + invoiceId + '/payments', { amount, method: $('method').value });
    $('payForm').reset();
    render();
  } catch (err) {
    showPayError(err.message);
  }
});

$('voidBtn').addEventListener('click', async () => {
  if (!inv || user.role !== 'admin' || inv.voided) return;
  if (!confirm('Void this invoice? Its stock will be returned. This cannot be undone.')) return;
  try {
    inv = await API.post('/invoices/' + invoiceId + '/void');
    render();
  } catch (err) {
    alert(err.message);
  }
});

loadInvoice();
