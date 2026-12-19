/* Forward check. Only archive a genuine pre-match forecast, once, on this device. */
(() => {
  'use strict';
  const { done, id } = Lab;
  const week = 7 * 86400000;
  function capture(S, book, now = Date.now()) {
    const next = { ...book };
    for (const f of S.future) {
      const gap = Date.parse(f.d) - now,
        key = id(f);
      if (!(gap > 0 && gap <= week) || f.pending || f.rearranged || next[key]) continue;
      const { probs, x, y, pick } = S.predictions[key];
      next[key] = { saved: new Date(now).toISOString(), x, y, pick, probs: [...probs] };
    }
    return next;
  }
  function review(S, book) {
    return S.fs.flatMap((f) => {
      const r = book[id(f)];
      if (
        !r ||
        !Array.isArray(r.probs) ||
        r.probs.length !== 3 ||
        !r.probs.every((p) => Number.isFinite(p) && p >= 0 && p <= 1) ||
        !(Date.parse(r.saved) < Date.parse(f.d))
      )
        return [];
      const result = done(f) ? (f.x === f.y ? 1 : f.x > f.y ? 0 : 2) : null;
      return [
        {
          ...r,
          f,
          correct: result == null ? null : r.pick === result,
          exact: result == null ? null : r.x === f.x && r.y === f.y,
        },
      ];
    });
  }
  globalThis.RecordBook = { capture, review };
})();
