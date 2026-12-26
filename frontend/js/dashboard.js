const pageError = document.getElementById('pageError');

function showPageError(text) {
  pageError.textContent = text;
  pageError.hidden = !text;
}

window.addEventListener('error', (e) => showPageError('Script error: ' + e.message));

async function loadDashboard() {
  try {
    const d = await API.get('/dashboard');
    showPageError('');

    const summary = [
      { label: "Today's sales", value: money(d.todaySales) },
      { label: 'Collected today', value: money(d.collectedToday) },
      { label: 'Outstanding balance', value: money(d.outstanding) },
      { label: 'Unpaid invoices', value: d.unpaidCount },
      { label: 'Low-stock items', value: d.lowStockCount },
    ];
    const cards = document.getElementById('cards');
    cards.replaceChildren();
    summary.forEach((s) => {
      const div = document.createElement('div');
      div.className = 'card';
      const label = document.createElement('div');
      label.className = 'label';
      label.textContent = s.label;
      const value = document.createElement('div');
      value.className = 'value';
      value.textContent = s.value;
      div.append(label, value);
      cards.appendChild(div);
    });

    const rows = document.getElementById('invoiceRows');
    rows.replaceChildren();
    document.getElementById('noInvoices').hidden = d.recentInvoices.length > 0;
    d.recentInvoices.forEach((inv) => {
      const tr = document.createElement('tr');
      const numTd = document.createElement('td');
      const link = document.createElement('a');
      link.href = 'invoice.html?id=' + inv.id;
      link.textContent = inv.number;
      numTd.appendChild(link);
      tr.append(numTd, cell(inv.customerName), cell(money(inv.total)), cell(money(inv.amountPaid)));

      const statusTd = document.createElement('td');
      const badge = document.createElement('span');
      const status = inv.voided ? 'void' : statusOf(inv);
      badge.className = 'badge ' + status;
      badge.textContent = status;
      statusTd.appendChild(badge);
      tr.appendChild(statusTd);
      rows.appendChild(tr);
    });

    const list = document.getElementById('lowStock');
    list.replaceChildren();
    document.getElementById('noLow').hidden = d.lowStock.length > 0;
    d.lowStock.forEach((p) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = p.name;
      const qty = document.createElement('strong');
      qty.textContent = p.stock + ' left';
      li.append(name, qty);
      list.appendChild(li);
    });
  } catch (err) {
    showPageError(err.message);
  }
}

loadDashboard();
