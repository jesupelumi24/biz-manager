const tbody = document.getElementById('invoiceRows');
const pageError = document.getElementById('pageError');

function showPageError(text) {
  pageError.textContent = text;
  pageError.hidden = !text;
}

window.addEventListener('error', (e) => showPageError('Script error: ' + e.message));

// The server decides what you may see: admin gets all invoices,
// staff get only the ones they created.
async function loadInvoices() {
  try {
    const invoices = await API.get('/invoices');
    showPageError('');
    document.getElementById('empty').hidden = invoices.length > 0;
    tbody.replaceChildren();

    invoices.forEach((inv) => {
      const tr = document.createElement('tr');
      const balance = Math.round((inv.total - inv.amountPaid) * 100) / 100;
      tr.append(
        cell(inv.number),
        cell(inv.date),
        cell(inv.customerName),
        cell(money(inv.total)),
        cell(money(inv.amountPaid)),
        cell(money(balance))
      );

      const statusTd = document.createElement('td');
      const badge = document.createElement('span');
      const status = inv.voided ? 'void' : statusOf(inv);
      badge.className = 'badge ' + status;
      badge.textContent = status;
      statusTd.appendChild(badge);

      const linkTd = document.createElement('td');
      const link = document.createElement('a');
      link.href = 'invoice.html?id=' + inv.id;
      link.textContent = 'View';
      linkTd.appendChild(link);

      tr.append(statusTd, linkTd);
      tbody.appendChild(tr);
    });
  } catch (err) {
    showPageError(err.message);
  }
}

loadInvoices();
