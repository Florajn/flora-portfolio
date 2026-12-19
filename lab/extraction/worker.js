import { batch } from './model.js';
self.onmessage = ({ data }) => {
  try {
    const rows = batch(data, (done) => self.postMessage({ done }));
    self.postMessage({ rows });
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};
