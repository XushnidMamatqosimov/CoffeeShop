(() => {
  const products = JSON.parse(document.querySelector('#product-data').textContent);
  const editor = document.querySelector('#editor'), form = document.querySelector('#product-form');
  const feedback = document.querySelector('.feedback'), typeGroup = document.querySelector('#type-group');
  const priceFields = document.querySelector('#option-prices'), warning = document.querySelector('#legacy-options-message');
  const allowedSizes = ['SMALL','REGULAR','LARGE','STANDARD'], allowedTypes = ['HOT','ICE'];
  const sizeLabels = { SMALL:'Small', REGULAR:'Regular', LARGE:'Large', STANDARD:'Standard size' };
  let editing = null, locked = false, legacyInventory = false, prices = {};
  const typed = () => ['COFFEE','TEA'].includes(form.elements.productCollection.value);
  const selected = name => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map(el => el.value);
  const message = text => { feedback.textContent = text; };
  const key = (size, type) => `${size}|${type || ''}`;
  function renderOptions() {
    typeGroup.hidden = !typed();
    priceFields.querySelectorAll('input').forEach(input => { prices[input.dataset.key] = input.value; });
    priceFields.replaceChildren();
    const sizes = selected('size'), types = typed() ? selected('type') : [''];
    for (const size of sizes) for (const type of types) {
      const optionKey = key(size,type), label = document.createElement('label'), input = document.createElement('input');
      label.textContent = sizeLabels[size] + (type ? ` / ${type === 'HOT' ? 'Hot' : 'Ice'}` : '');
      input.type = 'number'; input.min = '0'; input.step = '0.01'; input.placeholder = 'Base price'; input.dataset.key = optionKey; input.value = prices[optionKey] || '';
      label.append(input); priceFields.append(label);
    }
  }
  function legacyOptionsAreEditable(product, variants) {
    if (!['COFFEE','TEA','CAKE','DRINK','OTHER'].includes(product.productCollection)) return false;
    const hasType = ['COFFEE','TEA'].includes(product.productCollection), keys = new Set();
    for (const variant of variants) {
      if (!allowedSizes.includes(variant.variantSize) || (hasType ? !allowedTypes.includes(variant.variantType) : !!variant.variantType)) return false;
      const k = key(variant.variantSize,variant.variantType); if (keys.has(k)) return false; keys.add(k);
    }
    const active = variants.filter(v => v.variantAvailable), sizes = new Set(active.map(v => v.variantSize)), types = new Set(active.map(v => v.variantType));
    return active.length > 0 && active.length === sizes.size * (hasType ? types.size : 1);
  }
  function open(product) {
    editing = product || null; locked = false; legacyInventory = false; prices = {};
    form.reset(); priceFields.replaceChildren(); document.querySelector('#image-previews').replaceChildren(); warning.hidden = true; warning.textContent = '';
    document.querySelector('#editor-title').textContent = product ? 'Edit product' : 'New product';
    const category = form.elements.productCollection;
    category.querySelectorAll('[data-legacy]').forEach(option => option.remove());
    if (product) {
      for (const name of ['productName','productStatus','productDesc']) form.elements[name].value = product[name] || '';
      if (![...category.options].some(o => o.value === product.productCollection)) { const opt = new Option(`${product.productCollection} (legacy)`, product.productCollection); opt.dataset.legacy = 'true'; category.add(opt); }
      category.value = product.productCollection;
      form.elements.productPrice.value = product.productBasePrice ?? product.productPrice;
      form.elements.productCount.value = product.productCount;
      const variants = product.productVariants || [], active = variants.filter(v => v.variantAvailable);
      legacyInventory = variants.length > 0 && product.productInventoryMode !== 'SHARED';
      locked = legacyInventory && !legacyOptionsAreEditable(product, variants);
      if (variants.length && !locked) {
        form.querySelectorAll('input[name="size"]').forEach(el => { el.checked = active.some(v => v.variantSize === el.value); });
        form.querySelectorAll('input[name="type"]').forEach(el => { el.checked = active.some(v => v.variantType === el.value); });
        variants.forEach(v => { if (v.variantPriceOverride != null) prices[key(v.variantSize,v.variantType)] = String(v.variantPriceOverride); });
      }
      if (legacyInventory) {
        warning.textContent = locked ? 'These older options contain custom or ambiguous values. Their options, prices and stock are preserved; review the migration report before changing them.' : 'This product uses existing per-option stock and prices. You may disable or restore existing combinations; adding new combinations requires an inventory migration.';
        warning.hidden = false;
      } else if (!variants.length) {
        form.querySelectorAll('input[name="size"]').forEach(el => { el.checked = el.value === product.productSize; });
        form.querySelectorAll('input[name="type"]').forEach(el => { el.checked = el.value === product.productTemperature; });
        warning.textContent = 'This older product has no options. Select its sizes and types before saving; legacy values are not converted automatically.' + (!['COFFEE','TEA','CAKE','DRINK','OTHER'].includes(product.productCollection) ? ' Choose a current category.' : '');
        warning.hidden = false;
      }
    }
    form.elements.productCollection.disabled = legacyInventory;
    ['productPrice','productCount'].forEach(name => { form.elements[name].disabled = legacyInventory; form.elements[name].required = !legacyInventory; });
    document.querySelector('#option-selectors').hidden = locked;
    document.querySelector('#price-overrides').hidden = legacyInventory;
    renderOptions(); editor.hidden = false; form.querySelectorAll('select').forEach(select => select.dispatchEvent(new Event('dropdown:refresh'))); editor.scrollIntoView({behavior:'smooth', block:'start'}); form.elements.productName.focus();
  }
  document.querySelector('#new-product-button').addEventListener('click', () => open(null));
  document.querySelectorAll('.edit-product').forEach(button => button.addEventListener('click', () => open(products[Number(button.dataset.index)])));
  document.querySelector('#cancel-editor').addEventListener('click', () => { editor.hidden = true; });
  form.elements.productCollection.addEventListener('change', renderOptions);
  form.querySelectorAll('input[name="size"],input[name="type"]').forEach(input => input.addEventListener('change',renderOptions));
  form.elements.productImages.addEventListener('change', event => {
    const previews = document.querySelector('#image-previews'); previews.replaceChildren();
    [...event.target.files].slice(0,5).forEach(file => { const img = document.createElement('img'); img.alt = 'Selected product image preview'; img.src = URL.createObjectURL(file); img.onload = () => URL.revokeObjectURL(img.src); previews.append(img); });
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.elements.productImages.files.length > 5) { message('Please select at most five images.'); return; }
    const data = new FormData(form);
    if (editing && !['COFFEE','TEA','CAKE','DRINK','OTHER'].includes(editing.productCollection) && form.elements.productCollection.value === editing.productCollection) data.delete('productCollection');
    if (!locked) {
      const sizes = selected('size'), types = typed() ? selected('type') : [];
      if (!sizes.length || (typed() && !types.length)) { message('Select at least one size and, for coffee or tea, one type.'); return; }
      data.set('availableSizes',JSON.stringify(sizes)); data.set('availableTypes',JSON.stringify(types));
      if (!legacyInventory) { const overrides = {}; priceFields.querySelectorAll('input').forEach(input => { if (input.value !== '') overrides[input.dataset.key] = input.value; }); data.set('optionPrices',JSON.stringify(overrides)); }
    }
    try {
      const response = await fetch(editing ? `/admin/product/${editing._id}` : '/admin/product/create', {method:'POST', body:data, headers:{'Accept':'application/json'}});
      const result = await response.json(); if (!response.ok || !result.data) throw new Error(); location.reload();
    } catch { message('Could not save the product. Check the selected options and inventory; older options may require migration.'); }
  });
  document.querySelectorAll('.product-status').forEach(select => {
    let previous = select.value;
    select.addEventListener('change', async () => { select.disabled = true; try { const response = await fetch(`/admin/product/${select.dataset.id}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({productStatus:select.value})}); if (!response.ok) throw new Error(); const result = await response.json(); previous = result.data.productStatus; select.value = previous; message('Product status updated.'); } catch { select.value = previous; message('Could not update the product status.'); } finally { select.disabled = false; select.dispatchEvent(new Event('dropdown:refresh')); } });
  });
})();
