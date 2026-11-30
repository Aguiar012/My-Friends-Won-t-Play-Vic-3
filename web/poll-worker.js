// Background poll ticker for My Friends Won't Play Vic 3 web bridge.
// Runs in a dedicated Web Worker so Edge/Chrome do not throttle timers to ~1/min when tabbed into Victoria 3.
setInterval(function () {
  postMessage(0);
}, 120);
