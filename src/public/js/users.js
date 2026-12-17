document.querySelectorAll('.member-status').forEach(select => {
  let previous = select.value;
  select.addEventListener('change', async () => {
    select.disabled = true;
    try {
      const response = await fetch('/admin/user/edit', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({_id:select.dataset.id,memberStatus:select.value}) });
      if (!response.ok) throw new Error();
      const result = await response.json(); previous = result.user.memberStatus; select.value = previous;
      document.querySelector('.feedback').textContent = 'Customer status updated.';
    } catch { select.value = previous; document.querySelector('.feedback').textContent = 'Could not update the customer status.'; }
    finally { select.disabled = false; select.dispatchEvent(new Event('dropdown:refresh')); }
  });
});
