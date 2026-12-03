/* Runs the simulations off the main thread. */
importScripts('engine.js', 'sim.js');
self.onmessage = (e) => {
  const { id, opts } = e.data;
  try {
    const result = self.TFASim.runAll(self.TFAEngine, opts, (f) => self.postMessage({ id, progress: f }));
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};
