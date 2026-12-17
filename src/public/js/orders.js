document.querySelectorAll('.order-update').forEach(form => form.addEventListener('submit', async event => {
  event.preventDefault(); const button = form.querySelector('button[type="submit"]'); button.disabled = true;
  try { const response = await fetch(`/admin/order/${form.dataset.id}`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderStatus:form.querySelector('select').value})}); if (!response.ok) throw new Error(); location.reload(); }
  catch { document.querySelector('.feedback').textContent = 'Could not update the order. It may have already changed; refresh and try again.'; button.disabled = false; }
}));
