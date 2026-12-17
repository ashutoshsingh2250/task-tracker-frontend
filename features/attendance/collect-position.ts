/** Sample fresh browser readings within one deadline, retaining the most precise fix. */
export function collectPosition(threshold: number | undefined, signal: AbortSignal): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (window.isSecureContext === false) throw new Error('location-insecure-context');
    if (!navigator.geolocation) throw new Error('location-unavailable');
    signal.throwIfAborted();
    const deadline = Date.now() + 10_000;
    let best: GeolocationPosition | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let done = false;

    function finish(error?: unknown) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(retry);
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else if (best) resolve(best);
      else reject({ code: 3 });
    }
    function abort() { finish(signal.reason); }
    const timer = setTimeout(() => finish(), 10_000);
    signal.addEventListener('abort', abort, { once: true });

    function sample(highAccuracy: boolean) {
      if (done) return;
      const remaining = deadline - Date.now();
      if (remaining <= 0) return finish();
      navigator.geolocation.getCurrentPosition((position) => {
        if (done) return;
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (threshold !== undefined && best.coords.accuracy <= threshold) return finish();
        retry = setTimeout(() => sample(true), 750);
      }, (error) => {
        if (done) return;
        if (error.code === 1) return finish(error);
        if (highAccuracy) sample(false);
        else finish(best ? undefined : error);
      }, { enableHighAccuracy: highAccuracy, maximumAge: 0, timeout: Math.min(remaining, 5_000) });
    }
    sample(true);
  });
}
