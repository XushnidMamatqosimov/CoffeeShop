const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// A small DOM harness exercises the component's public interaction with a native select.
function page({status = false, required = false} = {}) {
  let focused;
  class FakeEvent {
    constructor(type, init = {}) { this.type = type; Object.assign(this, init); this.defaultPrevented = false; }
    preventDefault() { this.defaultPrevented = true; }
  }
  class Element {
    constructor(tag = 'div') { this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this.dataset = {}; this.style = {}; this.listeners = {}; this.hidden = false; this.parent = null; this.disabled = false; this.textContent = ''; this.classList = { add() {}, remove() {}, toggle() {} }; }
    append(...nodes) { for (const node of nodes) { this.children.push(node); node.parent = this; } }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    removeAttribute(name) { delete this.attributes[name]; }
    addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
    dispatchEvent(event) { event.target ||= this; for (const callback of this.listeners[event.type] || []) callback(event); return !event.defaultPrevented; }
    querySelector(selector) { return selector === '.coffee-dropdown-label' ? this.children[0] : null; }
    querySelectorAll() { return []; }
    matches(selector) { return selector === 'select' ? this.tagName === 'SELECT' : status && selector.includes('.product-status'); }
    contains(node) { return this === node || this.children.some(child => child.contains(node)); }
    closest() { return null; }
    focus() { focused = this; }
    getBoundingClientRect() { return {left:20, top:100, bottom:138, width:150, height:38}; }
    scrollIntoView() {}
    insertAdjacentElement(_, element) { this.next = element; }
  }
  class Select extends Element {
    constructor() {
      super('select'); this.name = status ? 'productStatus' : 'productCollection'; this.labels = []; this.required = required; this.size = 0; this.multiple = false; this.form = null; this._index = 0;
      this.options = (status ? [['PAUSE','Paused'],['PROSSESS','Available'],['DELETED','Deleted']] : [['','Choose'],['COFFEE','Coffee'],['TEA','Tea']]).map(([value,text], index) => {
        const option = new Element('option'); option.value = value; option.textContent = text; option.index = index;
        Object.defineProperty(option, 'selected', {get: () => this._index === index}); return option;
      });
    }
    get selectedIndex() { return this._index; } set selectedIndex(index) { this._index = index; }
    get selectedOptions() { return this._index < 0 ? [] : [this.options[this._index]]; }
    get value() { return this.selectedOptions[0]?.value || ''; } set value(value) { this._index = this.options.findIndex(option => option.value === value); }
    get validity() { return {valid: !this.required || !!this.value}; }
  }
  const select = new Select();
  const body = new Element('body');
  const document = { body, listeners: {}, createElement: tag => new Element(tag), querySelectorAll: selector => selector === 'select' ? [select] : [], addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); } };
  const window = {innerHeight: 800, innerWidth: 1200, addEventListener() {}};
  class MutationObserver { observe() {} }
  const context = {document, window, Element, Event: FakeEvent, MutationObserver, setTimeout, clearTimeout};
  vm.runInNewContext(fs.readFileSync('src/public/js/dropdowns.js', 'utf8'), context);
  const wrapper = select.next, button = wrapper.children[0], error = wrapper.children[1], menu = body.children[0];
  return {select, button, error, menu, document, FakeEvent, focused: () => focused};
}

test('keyboard selection updates the original select and dispatches the normal events', () => {
  const {select, button, menu, FakeEvent} = page();
  const events = [];
  select.addEventListener('input', () => events.push('input'));
  select.addEventListener('change', () => events.push('change'));
  assert.equal(button.getAttribute('role'), 'combobox');
  button.dispatchEvent(new FakeEvent('keydown', {key:'ArrowDown'}));
  assert.equal(menu.hidden, false);
  button.dispatchEvent(new FakeEvent('keydown', {key:'ArrowDown'}));
  button.dispatchEvent(new FakeEvent('keydown', {key:'Enter'}));
  assert.equal(select.value, 'COFFEE');
  assert.equal(button.children[0].textContent, 'Coffee');
  assert.deepEqual(events, ['input','change']);
  assert.equal(menu.hidden, true);
});

test('Escape and outside clicks close without changing the selected value', () => {
  const {select, button, menu, document, FakeEvent} = page();
  button.dispatchEvent(new FakeEvent('click'));
  button.dispatchEvent(new FakeEvent('keydown', {key:'End'}));
  button.dispatchEvent(new FakeEvent('keydown', {key:'Escape'}));
  assert.equal(select.value, ''); assert.equal(menu.hidden, true);
  button.dispatchEvent(new FakeEvent('click'));
  for (const handler of document.listeners.pointerdown) handler(new FakeEvent('pointerdown', {target:{}}));
  assert.equal(menu.hidden, true); assert.equal(select.value, '');
});

test('validation and backend-driven status restoration update the visible control', () => {
  const required = page({required:true});
  const invalid = new required.FakeEvent('invalid'); required.select.dispatchEvent(invalid);
  assert.equal(invalid.defaultPrevented, true); assert.equal(required.focused(), required.button);
  assert.equal(required.button.getAttribute('aria-invalid'), 'true'); assert.equal(required.error.hidden, false);
  required.select.value = 'TEA'; required.select.dispatchEvent(new required.FakeEvent('dropdown:refresh'));
  assert.equal(required.error.hidden, true); assert.equal(required.button.children[0].textContent, 'Tea');
  const status = page({status:true});
  assert.equal(status.button.dataset.tone, 'warning');
  status.select.value = 'PROSSESS'; status.select.dispatchEvent(new status.FakeEvent('dropdown:refresh'));
  assert.equal(status.button.dataset.tone, 'success');
  status.select.value = 'PAUSE'; status.select.dispatchEvent(new status.FakeEvent('dropdown:refresh'));
  assert.equal(status.button.children[0].textContent, 'Paused');
});
