import assert from 'node:assert/strict';
import test from 'node:test';

class Element extends EventTarget {
  hidden = false;
  style = {};
  classList = { add() {}, remove() {}, toggle() {} };
  setAttribute() {}
  replaceChildren() {}
  append() {}
  click() { this.dispatchEvent(new Event('click')); }
}

class Lock extends EventTarget {
  released = false;
  releaseCalls = 0;
  async release() {
    this.releaseCalls += 1;
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
  revoke() {
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

async function setupScreen(name) {
  const els = new Map();
  const doc = new EventTarget();
  doc.hidden = false;
  doc.querySelectorAll = () => [];
  doc.createElement = () => new Element();
  doc.getElementById = id => {
    if (!els.has(id)) els.set(id, new Element());
    return els.get(id);
  };
  doc.getElementById('stage').hidden = true;
  const requests = [];
  globalThis.document = doc;
  globalThis.cancelAnimationFrame = () => {};
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { wakeLock: { request(type) {
      assert.equal(type, 'screen');
      return new Promise((resolve, reject) => requests.push({ resolve, reject }));
    } } },
  });
  await import(`../src/${name}.mjs`);
  return {
    requests,
    els,
    visible(value) {
      doc.hidden = !value;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    open() { els.get('go').click(); },
    close() { els.get('back').click(); },
  };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

for (const screen of ['lighting', 'serifu']) {
  test(`${screen}: acquires on visible resume before startup tap; exit drops late requests`, async () => {
    const x = await setupScreen(screen);
    x.open();
    assert.equal(x.requests.length, 1);
    const beforeHide = new Lock();
    x.requests[0].resolve(beforeHide);
    await settle();

    beforeHide.revoke();
    x.visible(false);
    x.visible(true); // No timing tap performed in this test.
    x.visible(true); // A repeated event must not duplicate requests.
    assert.equal(x.requests.length, 2);

    x.close();
    const late = new Lock();
    x.requests[1].resolve(late);
    await settle();
    assert.equal(late.releaseCalls, 1);
    x.visible(false);
    x.visible(true);
    assert.equal(x.requests.length, 2, 'setup keeps no screen lock');

    x.open();
    const beforeNewStage = new Lock();
    x.close();
    x.open();
    x.requests[2].resolve(beforeNewStage);
    await settle();
    assert.equal(beforeNewStage.releaseCalls, 1);
    assert.equal(x.requests.length, 4, 'new stage attempts independently');

    const beforeSecondHide = new Lock();
    x.visible(false);
    x.visible(true);
    x.requests[3].resolve(beforeSecondHide);
    await settle();
    assert.equal(beforeSecondHide.releaseCalls, 1);
    assert.equal(x.requests.length, 5, 'resumed visibility retries stale request');

    x.requests[4].reject(new Error('Wake Lock denied'));
    await settle();
    assert.equal(x.requests.length, 5, 'denial does not spin a retry');
    x.visible(false);
    x.visible(true);
    assert.equal(x.requests.length, 6);
    const final = new Lock();
    x.requests[5].resolve(final);
    await settle();
    x.close();
    assert.equal(final.releaseCalls, 1);
    assert.equal(x.els.get('stage').hidden, true);
  });
}
