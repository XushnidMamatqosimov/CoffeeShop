(() => {
  'use strict';

  const controls = new WeakMap();
  const list = document.createElement('div');
  list.id = 'coffee-dropdown-options';
  list.className = 'coffee-dropdown-menu';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  document.body.append(list);
  let openControl = null;
  let activeIndex = -1;
  let typeahead = '';
  let typeaheadTimer;

  const statusTones = {
    ACTIVE: 'success', PROSSESS: 'success', FINISH: 'success',
    PAUSE: 'warning', BLOCK: 'danger', DELETED: 'danger', DELETE: 'danger',
    PROCESS: 'processing'
  };
  const isStatus = select => select.matches('.product-status, .member-status, [name="productStatus"], .order-update select');
  const tone = (select, value) => isStatus(select) ? (statusTones[value] || 'neutral') : 'neutral';
  const visibleOptions = select => Array.from(select.options).filter(option => !option.hidden && !option.closest('optgroup[hidden]'));
  const enabled = option => !option.disabled && !option.closest('optgroup[disabled]');

  function sync(control) {
    const {select, button} = control;
    const option = select.options[select.selectedIndex];
    button.querySelector('.coffee-dropdown-label').textContent = option ? option.textContent.trim() : 'Select an option';
    button.dataset.tone = tone(select, select.value);
    button.disabled = select.disabled;
    button.setAttribute('aria-required', String(select.required));
    if (select.validity.valid) { button.removeAttribute('aria-invalid'); control.error.hidden = true; }
    if (select.disabled && openControl === control) close();
    if (openControl === control && !select.disabled) renderMenu();
  }

  function positionMenu() {
    if (!openControl) return;
    const rect = openControl.button.getBoundingClientRect();
    if (!rect.width || !rect.height) { close(); return; }
    const margin = 8;
    const below = window.innerHeight - rect.bottom - margin;
    const above = rect.top - margin;
    const upwards = below < 160 && above > below;
    const available = Math.max(40, (upwards ? above : below) - 6);
    list.style.maxHeight = `${Math.min(256, available)}px`;
    const width = Math.min(Math.max(rect.width, 160), Math.max(0, window.innerWidth - margin * 2));
    list.style.width = `${width}px`;
    list.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))}px`;
    list.style.top = upwards ? 'auto' : `${rect.bottom + 6}px`;
    list.style.bottom = upwards ? `${window.innerHeight - rect.top + 6}px` : 'auto';
    list.dataset.direction = upwards ? 'up' : 'down';
  }

  function setActive(index, scroll = true) {
    if (!openControl) return;
    const options = visibleOptions(openControl.select);
    if (index < 0 || index >= options.length || !enabled(options[index])) return;
    activeIndex = index;
    Array.from(list.children).forEach((element, i) => {
      element.classList.toggle('is-active', i === index);
    });
    const element = list.children[index];
    if (element) {
      openControl.button.setAttribute('aria-activedescendant', element.id);
      if (scroll) element.scrollIntoView({block: 'nearest'});
    }
  }

  function renderMenu() {
    if (!openControl) return;
    const options = visibleOptions(openControl.select);
    const selectedIndex = options.indexOf(openControl.select.options[openControl.select.selectedIndex]);
    if (activeIndex < 0 || !options[activeIndex] || !enabled(options[activeIndex])) {
      activeIndex = selectedIndex >= 0 && enabled(options[selectedIndex]) ? selectedIndex : options.findIndex(enabled);
    }
    list.replaceChildren();
    options.forEach((option, index) => {
      const item = document.createElement('div');
      item.id = `coffee-dropdown-option-${index}`;
      item.className = 'coffee-dropdown-option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.selected));
      if (!enabled(option)) item.setAttribute('aria-disabled', 'true');
      item.dataset.tone = tone(openControl.select, option.value);
      item.textContent = option.textContent.trim();
      item.addEventListener('pointermove', () => { if (enabled(option)) setActive(index, false); });
      item.addEventListener('pointerdown', event => event.preventDefault());
      item.addEventListener('click', () => { if (enabled(option)) choose(index); });
      list.append(item);
    });
    if (activeIndex >= 0) setActive(activeIndex, false);
    else openControl.button.removeAttribute('aria-activedescendant');
    positionMenu();
  }

  function close(restoreFocus = false) {
    if (!openControl) return;
    const control = openControl;
    openControl = null;
    activeIndex = -1;
    list.hidden = true;
    control.wrapper.classList.remove('is-open');
    control.button.setAttribute('aria-expanded', 'false');
    control.button.removeAttribute('aria-activedescendant');
    if (restoreFocus && !control.button.disabled) control.button.focus();
  }

  function open(control) {
    if (control.select.disabled) return;
    if (openControl === control) return;
    close();
    openControl = control;
    activeIndex = -1;
    control.wrapper.classList.add('is-open');
    control.button.setAttribute('aria-expanded', 'true');
    list.setAttribute('aria-label', control.name);
    list.hidden = false;
    renderMenu();
    if (activeIndex >= 0) setActive(activeIndex);
  }

  function choose(index) {
    if (!openControl) return;
    const control = openControl;
    const option = visibleOptions(control.select)[index];
    if (!option || !enabled(option)) return;
    const changed = control.select.selectedIndex !== option.index;
    control.select.selectedIndex = option.index;
    close(true);
    sync(control);
    if (changed) {
      control.select.dispatchEvent(new Event('input', {bubbles: true}));
      control.select.dispatchEvent(new Event('change', {bubbles: true}));
    }
  }

  function move(control, direction, edge) {
    if (openControl !== control) open(control);
    const options = visibleOptions(control.select);
    if (!options.length) return;
    let index = edge === 'first' ? -1 : edge === 'last' ? options.length : activeIndex;
    for (index += direction; index >= 0 && index < options.length; index += direction) {
      if (enabled(options[index])) { setActive(index); return; }
    }
  }

  function setup(select) {
    if (controls.has(select) || select.multiple || select.size > 1) return;
    const names = Array.from(select.labels || []).map(labelElement => {
      const copy = labelElement.cloneNode(true);
      copy.querySelectorAll('select, input, button, textarea').forEach(element => element.remove());
      return copy.textContent.trim();
    }).filter(Boolean);
    const name = select.getAttribute('aria-label') || names.join(' ') || select.name || 'Select an option';
    const wrapper = document.createElement('span');
    wrapper.className = 'coffee-dropdown';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'coffee-dropdown-trigger';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-controls', list.id);
    button.setAttribute('aria-expanded', 'false');
    const label = document.createElement('span');
    label.className = 'coffee-dropdown-label';
    button.append(label);
    const error = document.createElement('span');
    error.className = 'coffee-dropdown-error';
    error.textContent = 'Please select an option.';
    error.hidden = true;
    error.setAttribute('role', 'alert');
    wrapper.append(button, error);
    select.insertAdjacentElement('afterend', wrapper);
    select.classList.add('coffee-dropdown-native');
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;
    const control = {select, wrapper, button, name, error};
    controls.set(select, control);
    sync(control);

    button.addEventListener('click', () => openControl === control ? close() : open(control));
    button.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (openControl !== control) open(control);
        else move(control, event.key === 'ArrowDown' ? 1 : -1);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault(); move(control, event.key === 'Home' ? 1 : -1, event.key === 'Home' ? 'first' : 'last');
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (openControl === control) choose(activeIndex); else open(control);
      } else if (event.key === 'Escape' && openControl === control) {
        event.preventDefault(); close(true);
      } else if (event.key === 'Tab') {
        close();
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        typeahead += event.key.toLocaleLowerCase();
        clearTimeout(typeaheadTimer);
        typeaheadTimer = setTimeout(() => { typeahead = ''; }, 600);
        if (openControl !== control) open(control);
        const options = visibleOptions(select);
        const index = options.findIndex(option => enabled(option) && option.textContent.trim().toLocaleLowerCase().startsWith(typeahead));
        if (index >= 0) setActive(index);
      }
    });
    select.addEventListener('change', () => sync(control));
    select.addEventListener('dropdown:refresh', () => sync(control));
    select.addEventListener('focus', () => button.focus());
    select.addEventListener('invalid', event => {
      event.preventDefault();
      button.setAttribute('aria-invalid', 'true');
      error.hidden = false;
      button.focus();
    });
    Array.from(select.labels || []).forEach(labelElement => {
      labelElement.addEventListener('click', event => {
        if (event.target === labelElement) { event.preventDefault(); button.focus(); }
      });
    });
    new MutationObserver(() => sync(control)).observe(select, {attributes: true, childList: true, characterData: true, subtree: true});
    if (select.form) select.form.addEventListener('reset', () => setTimeout(() => sync(control), 0));
  }

  document.querySelectorAll('select').forEach(setup);
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (!(node instanceof Element)) return;
    if (node.matches('select')) setup(node);
    node.querySelectorAll('select').forEach(setup);
  }))).observe(document.body, {childList: true, subtree: true});
  document.addEventListener('pointerdown', event => {
    if (openControl && !openControl.wrapper.contains(event.target) && !list.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (openControl && !openControl.wrapper.contains(event.target) && !list.contains(event.target)) close();
  });
  window.addEventListener('blur', () => close());
  window.addEventListener('resize', positionMenu);
  document.addEventListener('scroll', positionMenu, true);
})();
