// Keep a screen lock only while the stage is open and the page is visible.
export function createStageWakeLock() {
  let open = false;
  let epoch = 0;
  let pending = false;
  let current = null;

  const wanted = () => open && !document.hidden;
  const release = lock => lock.release().catch(() => {});

  function invalidate() {
    epoch += 1;
    const lock = current;
    current = null;
    if (lock && !lock.released) void release(lock);
  }

  async function acquire() {
    if (!wanted() || pending || (current && !current.released)) return;
    const api = navigator.wakeLock;
    if (!api) return;
    current = null;
    const requestEpoch = epoch;
    pending = true;
    try {
      const lock = await api.request('screen');
      if (!wanted() || requestEpoch !== epoch) {
        if (!lock.released) void release(lock);
      } else if (!lock.released) {
        current = lock;
        lock.addEventListener('release', () => {
          if (current === lock) current = null;
        }, { once: true });
      }
    } catch {
      // Permission, power state, and browser support may prevent a lock.
    } finally {
      pending = false;
      // A new visible stage may have started while the old request settled.
      if (requestEpoch !== epoch && wanted()) void acquire();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) invalidate();
    else void acquire();
  });

  return {
    enter() {
      open = true;
      void acquire();
    },
    exit() {
      open = false;
      invalidate();
    },
  };
}
