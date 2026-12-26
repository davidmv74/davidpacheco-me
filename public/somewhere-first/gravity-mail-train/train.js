// The train on the slope. One number, trip progress, moves the cars, the cable and the pulley together.
(() => {
  const MINUTES = 11;
  const part = (name) => document.querySelector(`#train [data-part="${name}"]`);
  const button = document.getElementById("run");
  const slider = document.getElementById("scrub");
  const clock = document.getElementById("clock");

  const TOP = { x: 170, y: 150 };
  const END = { x: 880, y: 520 };
  const WHEEL = 44; // pulley radius, to the cable
  const HUB = -0.1; // where the pulley sits, as a share of the slope
  const MARGIN = 0.095; // how far from each end the cars stop

  const length = Math.hypot(END.x - TOP.x, END.y - TOP.y);
  const along = { x: (END.x - TOP.x) / length, y: (END.y - TOP.y) / length };
  const across = { x: along.y, y: -along.x };
  const angle = (Math.atan2(along.y, along.x) * 180) / Math.PI;

  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  // A short speed-up, a steady middle, a short slow-down: controlled, not falling.
  const ease = (x, ramp) => {
    const v = 1 / (1 - ramp);
    if (x < ramp) return (v * x * x) / (2 * ramp);
    if (x > 1 - ramp) return 1 - (v * (1 - x) * (1 - x)) / (2 * ramp);
    return v * (x - ramp / 2);
  };

  const at = (u, off) => ({
    x: TOP.x + along.x * u * length + across.x * off,
    y: TOP.y + along.y * u * length + across.y * off,
  });
  // The track splits into two lanes around the halfway point.
  const lane = (u, side) => side * 40 * smooth((u - 0.34) / 0.08) * smooth((0.66 - u) / 0.08);
  const cable = (u, side) => lane(u, side) + side * lerp(5, WHEEL, smooth((0.03 - u) / (0.03 - HUB)));
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const path = (points) => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
  const place = (p) => `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;

  const hub = at(HUB, 0);
  const arc = range(0, Math.PI, 24).map((q) => ({
    x: hub.x + WHEEL * (Math.cos(q) * across.x - Math.sin(q) * along.x),
    y: hub.y + WHEEL * (Math.cos(q) * across.y - Math.sin(q) * along.y),
  }));

  part("ties").setAttribute("d", range(0, 1, 52).flatMap((u) =>
    [1, -1].map((side) => path([at(u, lane(u, side) - 11), at(u, lane(u, side) + 11)]))).join(""));
  part("railA").setAttribute("d", path(range(0, 1, 100).map((u) => at(u, lane(u, 1)))));
  part("railB").setAttribute("d", path(range(0, 1, 100).map((u) => at(u, lane(u, -1)))));

  let minute = 0;
  let running = false;
  let raf = 0;

  function draw() {
    const k = ease(minute / MINUTES, 0.12);
    const heavy = lerp(MARGIN, 1 - MARGIN, k);
    const light = lerp(1 - MARGIN, MARGIN, k);
    const rope = path([
      ...range(heavy, HUB, 70).map((u) => at(u, cable(u, 1))),
      ...arc,
      ...range(HUB, light, 70).map((u) => at(u, cable(u, -1))),
    ]);
    const turn = (-(k * (1 - 2 * MARGIN) * length) / WHEEL) * (180 / Math.PI);
    part("rope").setAttribute("d", rope);
    part("ropeMarks").setAttribute("d", rope);
    part("wheel").setAttribute("transform", `${place(hub)} rotate(${turn.toFixed(1)})`);
    part("heavy").setAttribute("transform", `${place(at(heavy, lane(heavy, 1) + 24))} rotate(${angle.toFixed(1)})`);
    part("light").setAttribute("transform", `${place(at(light, lane(light, -1) + 24))} rotate(${angle.toFixed(1)})`);
    part("heavyTag").setAttribute("transform", place(at(heavy + 0.05, lane(heavy, 1) + 134)));
    part("lightTag").setAttribute("transform", place(at(light, lane(light, -1) - 66)));

    const done = minute >= MINUTES;
    slider.value = minute;
    clock.textContent = done ? "11 minutes: the mail is in town" : `Minute ${Math.floor(minute + 0.001)} of ${MINUTES}`;
    button.textContent = running ? "Hold the brake" : done ? "Run it again" : "Release the brake";
  }

  function stop() {
    cancelAnimationFrame(raf);
    running = false;
  }

  button.addEventListener("click", () => {
    if (running) { stop(); draw(); return; }
    const from = minute >= MINUTES ? 0 : minute;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      minute = minute >= MINUTES ? 0 : MINUTES;
      draw();
      return;
    }
    let start;
    running = true;
    const step = (now) => {
      start ??= now;
      minute = Math.min(MINUTES, from + (now - start) / 1000); // one second stands for a minute
      if (minute >= MINUTES) running = false;
      draw();
      if (running) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
  slider.addEventListener("input", () => { stop(); minute = Number(slider.value); draw(); });

  document.getElementById("controls").hidden = false;
  draw();
})();
