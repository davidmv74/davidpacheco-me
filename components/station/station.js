// The picture: lays the rooms out, draws them, moves cards through the air tubes, and zooms.
// It knows nothing about saving. app.js gives it the cards and hears what you pressed or dropped.
import {
  ITEM,
  ORANGE,
  TAU,
  box,
  calm,
  clamp,
  dot,
  ease,
  glow,
  line,
  mix,
  paintSky,
  planet,
  prop,
  rnd,
  robot,
  sky,
  text,
} from "./art";
import { DECKS, roomOf } from "./rooms";

export function createStation() {
  const cv = document.getElementById("sky"),
    c = cv.getContext("2d"),
    on = {};
  let W = 1,
    H = 1,
    top = 70,
    dpr = 1,
    p = false,
    w = 1440,
    h = 900,
    t = 0,
    real = 0,
    parts = [],
    actors = new Map(),
    pool = 0,
    ends = [],
    gone = 0,
    focus = null,
    dim = 0,
    cam = null,
    drag = null,
    over = null,
    ptr = [-999, -999],
    show = true;
  const spark = (x, y, vx, vy, col, life, r) => {
    if (parts.length < 300) parts.push({ x, y, vx, vy, col, life, max: life, r });
  };
  const MAX = 3;
  let loop = 0;

  // Layout. Rooms share their deck's width, so a fifth room or a fifth deck simply fits in.
  function layout() {
    p = H > W * 1.02;
    w = p ? 720 : 1440;
    const n = DECKS.length,
      dh = p ? 192 : 172,
      pitch = p ? 262 : 208;
    DECKS.forEach((d, l) => {
      d.l = l;
      d.y = (p ? 66 : 40) + l * pitch;
      d.x = p ? 26 : 214;
      d.w = p ? 668 : 1062;
      d.h = dh;
      d.rooms.forEach((r, k) => {
        r.l = l;
        r.w = d.w / d.rooms.length;
        r.x = d.x + k * r.w;
        r.y = d.y;
        r.h = dh;
        r.key = l + "-" + r.step;
      });
      d.dock = p ? [d.x + d.w - 96, d.y - 36] : [d.x + d.w + 86, d.y + dh / 2 - 12];
    });
    const last = DECKS[n - 1];
    h = last.y + last.h + (p ? 118 : 74);
    lock = p ? [84, last.y + last.h + 66, 36] : [116, last.y + last.h + 16, 40];
  }
  let lock = [0, 0, 40];
  const floor = (r) => r.y + r.h - 9,
    pipe = (l) => DECKS[l].y - 13;
  const rowOf = (l, step) => [...actors.values()].filter((a) => a.l === l && a.step === step);
  function seat(a) {
    const r = roomOf(a.l, a.step);
    if (!r) return { x: a.x, y: a.y, s: a.s, hide: 1 };
    const row = rowOf(a.l, a.step).sort((x, y) => (y === focusActor()) - (x === focusActor()) || x.n - y.n),
      x = row.indexOf(a),
      n = Math.min(row.length, MAX),
      i = Math.min(x, MAX - 1);
    a.hide = x >= MAX && !a.t0;
    a.many = n;
    if (r.ask)
      return {
        x: r.x + r.w * (0.4 + (0.58 * (i + 0.5)) / n),
        y: floor(r) - 68 - (calm ? 0 : Math.sin(t * 1.8 + i * 2) * 4),
        s: 21,
        z: 5,
      };
    return {
      x: r.x + r.w * (0.4 + (0.58 * (i + 0.5)) / n),
      y: floor(r) - 19 - (calm ? 0 : Math.abs(Math.sin(t * 2 + i)) * 2),
      s: 18,
      z: 3,
    };
  }
  const focusActor = () => (focus && focus.id ? actors.get(focus.id) : null);

  // Cards come from app.js as a list. Whatever moved since last time travels there.
  function sync(list, more) {
    pool = more.pool;
    gone = more.gone;
    ends = more.ends;
    const ids = new Set(list.map((i) => i.id)),
      fresh = !actors.size;
    list.forEach((i, n) => {
      let a = actors.get(i.id);
      if (!a || a.leave) {
        a = { id: i.id, x: w * 0.5, y: -80, s: 20, rot: 0, n };
        actors.set(i.id, a);
        Object.assign(a, { l: i.line, step: i.step });
        if (fresh) Object.assign(a, seat(a));
        else fly(a, null, null);
      } else if (a.l !== i.line || a.step !== i.step) {
        const l = a.l;
        a.l = i.line;
        a.step = i.step;
        fly(a, l, null);
      }
      Object.assign(a, { t: i.title, due: i.due, sub: i.sub, n });
    });
    for (const [id, a] of actors)
      if (!ids.has(id) && !a.leave) {
        const to = more.where(id);
        a.leave = to;
        if (to) fly(a, a.l, to);
        else actors.delete(id);
      }
  }
  function fly(a, l, to) {
    if (!show && !to) {
      a.t0 = 0;
      return;
    }
    if (!show) {
      actors.delete(a.id);
      return;
    }
    a.from = { x: a.x, y: a.y };
    a.fl = l;
    a.t0 = t || 1e-6;
    a.dur = calm ? 0.001 : 1.7;
  }
  const exit = (a) =>
    a.leave === "no"
      ? [lock[0], lock[1]]
      : a.leave === "pool"
        ? [DECKS[0].rooms[0].x + 60, floor(DECKS[0].rooms[0]) - 40]
        : DECKS[a.l].dock;
  function route(a, to) {
    const P = [[a.from.x, a.from.y]],
      end = (l) => DECKS[l].x + DECKS[l].w - 24,
      start = (l) => DECKS[l].x + 24;
    if (a.fl !== null) {
      P.push([a.from.x, pipe(a.fl)]);
      if (a.leave === "no") P.push([p ? start(a.fl) : start(a.fl), pipe(a.fl)]);
      else if (a.leave === "out") P.push([end(a.fl), pipe(a.fl)]);
      else {
        const l = a.leave ? 0 : a.l;
        if (l !== a.fl) P.push([end(a.fl), pipe(a.fl)], [end(l), pipe(l)]);
        P.push([to.x, pipe(l)]);
      }
    }
    P.push([to.x, to.y]);
    return P;
  }
  function move() {
    for (const a of [...actors.values()]) {
      if (drag && drag.a === a) {
        a.x = mix(a.x, drag.x, 0.35);
        a.y = mix(a.y, drag.y, 0.35);
        continue;
      }
      const e = a.leave && exit(a),
        to = e ? { x: e[0], y: e[1], s: 10, z: 9 } : seat(a);
      if (a.t0) {
        const u = (t - a.t0) / a.dur;
        if (u >= 1 || calm) {
          a.t0 = 0;
          a.rot = 0;
          if (a.leave) {
            actors.delete(a.id);
            continue;
          }
          for (let j = 0; j < 12; j++)
            spark(to.x, to.y, (Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220, DECKS[a.l].col, 0.7, 4);
          Object.assign(a, to);
          continue;
        }
        const P = route(a, to),
          L = P.slice(1).map((q, j) => Math.hypot(q[0] - P[j][0], q[1] - P[j][1]));
        let d = ease(u) * L.reduce((x, y) => x + y, 0),
          j = 0;
        while (j < L.length - 1 && d > L[j]) d -= L[j++];
        const v = clamp(d / (L[j] || 1), 0, 1);
        a.x = mix(P[j][0], P[j + 1][0], v);
        a.y = mix(P[j][1], P[j + 1][1], v);
        a.s = j && j < L.length - 1 ? 11 : 18;
        a.z = 9;
        if (!calm) spark(a.x, a.y, 0, 0, DECKS[a.l].col, 0.5, 5);
        continue;
      }
      if (a.leave) {
        actors.delete(a.id);
        continue;
      }
      Object.assign(a, to);
    }
  }

  function aim() {
    const hh = H - top,
      mid = top + hh / 2,
      a = focusActor(),
      r = a ? null : focus && focus.room;
    if (a && !a.hide && !a.t0) {
      const z = (p ? Math.min(W * 0.17, hh * 0.1) : Math.min(hh * 0.15, W * 0.09)) / 20;
      return {
        z,
        x: p ? a.x : a.x + (W * 0.22) / z,
        y: p ? a.y + (H / 2 - top - hh * 0.19) / z : a.y - (mid - H / 2) / z,
      };
    }
    if (r) {
      const z = p ? Math.min((W * 0.94) / r.w, (hh * 0.36) / r.h) : Math.min((W * 0.5) / r.w, (hh * 0.7) / r.h);
      return p
        ? { z, x: r.x + r.w / 2, y: r.y + r.h / 2 + (H / 2 - top - hh * 0.2) / z }
        : { z, x: r.x + r.w / 2 + (W * 0.22) / z, y: r.y + r.h / 2 - (mid - H / 2) / z };
    }
    const foot = p ? 30 : 20,
      z = Math.min(W / w, (hh - foot) / h);
    return { z, x: w / 2, y: h / 2 - (top - foot) / 2 / z };
  }
  // A name that fits its space, then an ellipsis, with its date or score under it. y is the bottom line.
  function name(s, x, y, max, size, tail, rows) {
    c.font = `500 ${size}px Newsreader, Georgia, serif`;
    if (rows === 1) {
      if (tail && tail.length < 5) text(c, tail, x, y, size, "#bdf1fb");
      return;
    }
    if (tail) {
      if (c.measureText(tail).width > max * 1.25 && rows > 2) tail = "";
    }
    if (tail) {
      text(c, tail, x, y, size - 1, "#bdf1fb");
      y -= size * 1.05;
    }
    c.font = `500 ${size}px Newsreader, Georgia, serif`;
    const out = [];
    let cur = "";
    for (const q of String(s).split(" ")) {
      const n = cur ? cur + " " + q : q;
      if (c.measureText(n).width <= max || !cur) cur = n;
      else {
        out.push(cur);
        cur = q;
      }
    }
    out.push(cur);
    let L = out.slice(0, rows);
    if (out.length > rows) L[rows - 1] += "…";
    L = L.map((q) => {
      let cut = q;
      while (cut.length > 2 && c.measureText(cut).width > max) cut = cut.replace(/…$/, "").slice(0, -1).trimEnd() + "…";
      return cut;
    });
    L.forEach((q, j) => text(c, q, x, y - (L.length - 1 - j) * size * 1.05, size, "#fff"));
  }
  const hotRoom = () => (drag && drag.a ? drag.hot : null);
  function hull() {
    const a = DECKS[0],
      b = DECKS[DECKS.length - 1],
      L = a.x - 16,
      R = a.x + a.w + 16,
      T = a.y - 32,
      B = b.y + b.h + 14;
    const g = c.createRadialGradient(w * 0.92, h * 1.32, 60, w * 0.92, h * 1.36, 600);
    g.addColorStop(0, "#9ff0ff");
    g.addColorStop(0.6, "#2f7fc4");
    g.addColorStop(0.97, "#1a3f86");
    g.addColorStop(1, "#1a3f8600");
    dot(c, w * 0.92, h * 1.36, 600, g);
    if (!p)
      for (let l = 0; l + 1 < DECKS.length; l += 2) {
        const y = DECKS[l].y + DECKS[l].h / 2 + 6;
        line(
          c,
          [
            [L, y + 58],
            [L - 70, y + 58],
          ],
          9,
          "#8a9cc2",
        );
        box(c, L - 184, y, 128, 116, 6, "#223a86");
        for (let j = 1; j < 4; j++)
          line(
            c,
            [
              [L - 184 + j * 32, y + 4],
              [L - 184 + j * 32, y + 112],
            ],
            2,
            "#6f93ef",
          );
        line(
          c,
          [
            [L - 182, y + 58],
            [L - 58, y + 58],
          ],
          2,
          "#6f93ef",
        );
      }
    box(c, L, T, R - L, B - T, 40, "#c9d6ee");
    box(c, L + 6, T + 6, R - L - 12, B - T - 12, 35, "#8496bd");
  }
  function room(d, r, k) {
    const wait = r.ask && rowOf(d.l, r.step).some((a) => !a.t0),
      hot = hotRoom() === r,
      aimed = drag && drag.a && !r.closed,
      f = floor(r);
    const q = c.createLinearGradient(0, r.y, 0, r.y + r.h);
    q.addColorStop(0, d.wall[0]);
    q.addColorStop(1, d.wall[1]);
    c.fillStyle = q;
    c.fillRect(r.x, r.y, r.w, r.h);
    for (const wx of r.w > 200 ? [0.34, 0.74] : [0.68]) {
      const x = r.x + r.w * wx;
      dot(c, x, r.y + 52, 19, "#c9d6ee44");
      dot(c, x, r.y + 52, 15, "#0b1030");
      dot(c, x - 5, r.y + 48, 1.6, "#fff");
      dot(c, x + 5, r.y + 57, 1.2, "#fff");
    }
    if (wait) {
      const u = calm ? 0.6 : 0.5 + 0.5 * Math.sin(t * 5),
        m = r.x + r.w / 2;
      c.fillStyle = `rgba(255,170,100,${0.3 + 0.2 * u})`;
      c.beginPath();
      c.moveTo(m - 12, r.y);
      c.lineTo(m + 12, r.y);
      c.lineTo(r.x + r.w * 0.96, f);
      c.lineTo(r.x + r.w * 0.04, f);
      c.fill();
      dot(c, m, r.y + 4, 11, ORANGE);
      glow(c, m, r.y + 4, 46, ORANGE, 0.55 + 0.4 * u);
    }
    if (hot || aimed || over === r) {
      c.fillStyle = hot ? "#ffffff55" : aimed ? "#8fe9fa2b" : "#ffffff12";
      c.fillRect(r.x, r.y, r.w, r.h);
    }
    if (r.closed) {
      c.fillStyle = "#0b103077";
      c.fillRect(r.x, r.y, r.w, r.h);
    }
    c.fillStyle = d.wall[2];
    c.fillRect(r.x, f, r.w, 9);
    c.globalAlpha = 0.75;
    prop(c, r.prop, r.x + r.w * (p ? 0.2 : 0.17), f, p ? 0.6 : 0.8, t + k);
    c.globalAlpha = 1;
    if (k) {
      c.fillStyle = "#8496bd";
      c.fillRect(r.x - 5, r.y, 10, r.h);
      box(c, r.x - 5, f - 80, 10, 78, 5, "#0b103066");
    }
    if (r.ask)
      for (const a of rowOf(d.l, r.step))
        if (!a.hide && !(drag && drag.a === a)) {
          const x = a.t0 ? null : a.x;
          if (x !== null) {
            box(c, x - 19, f - 9, 38, 9, 3, "#8a9cc2");
            box(c, x - 12, f - 27, 24, 20, 4, "#5b6a96");
            box(c, x - 17, f - 33, 34, 8, 4, "#ffcf9f");
          }
        }
  }
  // Robots beam in, carry something across, put it to use and beam out. Each pass is worked out from the clock, so nothing is stored.
  // A room with cards is busy. An empty one only gets swept now and then.
  function robots(d, r, k) {
    if (r.closed) return;
    const cards = rowOf(d.l, r.step).filter((a) => !a.t0).length,
      f = floor(r),
      many = r.pool ? 3 : cards > 1 && !r.ask && r.w > 300 ? 2 : 1,
      [a0, a1] = r.pool ? [0.34, 0.93] : [0.1, cards ? 0.36 : 0.9];
    for (let j = 0; j < many; j++) {
      const id = d.l * 31 + k * 7 + j * 3,
        T = 8 + rnd(id) * 3,
        q = calm ? 2.2 : t + 20 + rnd(id + 0.4) * T,
        lap = Math.floor(q / T),
        u = q - lap * T,
        idle = !cards && !r.pool;
      if (idle && (lap + id) % 4) continue;
      const lane = (a1 - a0) / many,
        lo = a0 + lane * j,
        go = rnd(lap + id * 0.7) < 0.5 || r.ask,
        from = go ? lo : lo + lane,
        to = go ? lo + lane * 0.9 : lo + lane * 0.1,
        walk = clamp((u - 0.6) / 2.6, 0, 1),
        x = r.x + r.w * mix(from, to, walk),
        on = Math.min(clamp(u / 0.4, 0, 1), clamp((6.6 - u) / 0.4, 0, 1)),
        s = p ? 54 : 58;
      if (on <= 0) continue;
      const moving = u > 0.6 && u < 3.2,
        item = idle ? "broom" : r.carry,
        held = u < 3.4 || r.ask || idle;
      if (on < 1) {
        c.globalAlpha = 1 - on;
        const g = c.createLinearGradient(0, f - 110, 0, f);
        g.addColorStop(0, "#67e8f900");
        g.addColorStop(1, "#a8f4ffcc");
        c.fillStyle = g;
        c.fillRect(x - 20, f - 110, 40, 110);
        c.globalAlpha = 1;
      }
      c.save();
      c.translate(x, f);
      c.scale(on, on);
      robot(c, 0, 0, s, t, {
        item: held && item,
        arm: r.pool ? "up" : ["hammer", "type"][id % 2],
        walk: moving,
        n: id,
        flip: !go,
      });
      c.restore();
      if (!held) {
        const w = x + (go ? 1 : -1) * 30;
        c.save();
        c.globalAlpha = Math.min(1, on, clamp((6.2 - u) * 2, 0, 1));
        c.translate(clamp(w, r.x + 20, r.x + r.w - 20), f);
        c.scale(s / 96, s / 96);
        ITEM[item](c, t);
        c.restore();
      }
    }
  }
  function labels() {
    const big = p ? 22 : 18;
    for (const d of DECKS) {
      if (p) text(c, d.name, d.x + 8, d.y - 36, 25, "#fff", "left");
      else {
        box(c, d.x - 206, d.y + 24, 182, 44, 22, "#070a18e8");
        text(c, d.name, d.x - 115, d.y + 47, 24);
      }
      for (const r of d.rooms) {
        const n = r.pool ? pool : rowOf(d.l, r.step).length;
        text(c, r.name, r.x + 13, r.y + 17, big, r.ask ? "#ffc494" : "#eef3ff", "left");
        if (r.pool) text(c, pool + " hidden", r.x + r.w - 12, r.y + (p ? 42 : 17), big, "#8fe9fa", "right");
        else if (r.closed) text(c, "Opens later", r.x + r.w * 0.66, floor(r) - 34, big, "#cdd9ff");
        else if (n >= MAX) text(c, n + " cards", r.x + r.w - 12, r.y + (p ? 42 : 17), big, "#8fe9fa", "right");
        else if (r.keep && n < r.keep && !p)
          text(c, "room for " + (r.keep - n), r.x + r.w - 12, r.y + 17, 16, "#d5def2", "right");
      }
      const e = ends[d.l] || [],
        m = e.reduce((a, b) => a + b.n, 0);
      if (m) {
        const [x, y] = d.dock;
        if (!p) {
          for (let j = 0; j < Math.min(m, 3); j++) {
            const a = t * 0.5 + (j * TAU) / Math.min(m, 3);
            planet(c, x + Math.cos(a) * 27, y - 26 + Math.sin(a) * 10, 12, { t: "done" + d.l + j, l: d.l });
          }
        }
        text(
          c,
          e
            .filter((q) => q.n)
            .map((q) => q.n + " " + q.say)
            .join(", "),
          p ? d.x + d.w - 8 : x + 6,
          p ? d.y - 36 : y + 12,
          p ? 21 : 18,
          over === d.dock ? "#8fe9fa" : "#eef3ff",
          p ? "right" : "center",
        );
      }
    }
    text(
      c,
      gone ? "Airlock, " + gone : "Airlock",
      p ? lock[0] + 52 : lock[0],
      p ? lock[1] : lock[1] + 54,
      p ? 22 : 18,
      "#d5def2",
      p ? "left" : "center",
    );
    for (const a of actors.values()) {
      if (a.hide || a.leave) continue;
      const r = roomOf(a.l, a.step),
        hov = over === a || (drag && drag.a === a);
      if (a.t0 && !hov) continue;
      const up = a.y - a.s - (a.l === 3 ? 20 : 11),
        full =
          a.t +
          (a.due ? ", " + a.due.toLowerCase().replace(/ (.)/, (m) => m.toUpperCase()) : a.sub ? ", " + a.sub : "");
      if (hov) {
        const z = 18 / cam.z;
        text(c, full, clamp(a.x, 150, w - 150), up - 4, Math.max(z, 18));
      } else if (!(over && over.id && over.l === a.l && over.step === a.step))
        name(
          a.t,
          a.x,
          up,
          (r.w * 0.58) / a.many - 4,
          p ? 19 : (a.many > 1 && r.w < 300) || a.many > 2 ? 15 : 17,
          a.due || a.sub,
          a.many > 2 ? 1 : a.many > 1 ? 3 : 2,
        );
    }
  }
  function frame(now) {
    loop = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - real) / 1000 || 0.016);
    real = now;
    if (!show || document.hidden) return;
    if (!calm) t += dt;
    move();
    dim = calm ? +!!focus : mix(dim, focus ? 1 : 0, 1 - Math.exp(-dt * 7));
    const a = aim(),
      q = calm || !cam ? 1 : 1 - Math.exp(-dt * 5);
    cam ||= { ...a };
    cam.z = Math.exp(mix(Math.log(cam.z), Math.log(a.z), q));
    cam.x = mix(cam.x, a.x, q);
    cam.y = mix(cam.y, a.y, q);
    const world = () =>
        c.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (H / 2 - cam.y * cam.z)),
      flat = () => c.setTransform(dpr, 0, 0, dpr, 0, 0);
    flat();
    sky(c, W, H, t, cam.x, cam.y);
    world();
    hull();
    for (const d of DECKS) {
      c.save();
      c.beginPath();
      c.roundRect(d.x, d.y, d.w, d.h, 18);
      c.clip();
      d.rooms.forEach((r, k) => room(d, r, k));
      d.rooms.forEach((r, k) => robots(d, r, k));
      c.restore();
      c.globalAlpha = 0.55;
      line(
        c,
        [
          [d.x + 20, d.y - 13],
          [d.x + d.w - 20, d.y - 13],
        ],
        15,
        "#bff3ff",
      );
      c.globalAlpha = 1;
      line(
        c,
        [
          [d.x + 20, d.y - 17],
          [d.x + d.w - 20, d.y - 17],
        ],
        2,
        "#ffffffaa",
      );
    }
    const [lx, ly, lr] = lock,
      lh = (drag && drag.hot === "no") || over === lock;
    dot(c, lx, ly, lr, lh ? ORANGE : "#8496bd");
    dot(c, lx, ly, lr * 0.78, "#0b1030");
    for (let j = 0; j < 8; j++) {
      const u = (j / 8) * TAU + t * 0.3;
      dot(c, lx + Math.cos(u) * lr * 0.89, ly + Math.sin(u) * lr * 0.89, 2.4, "#e7eefb");
    }
    parts = parts.filter((o) => (o.life -= dt) > 0);
    for (const o of parts) {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      c.globalAlpha = o.life / o.max;
      dot(c, o.x, o.y, (o.r * o.life) / o.max, o.col);
    }
    c.globalAlpha = 1;
    const all = [...actors.values()].filter((x) => !x.hide).sort((x, y) => x.z - y.z);
    for (const x of all) {
      const r = roomOf(x.l, x.step),
        wait = r && r.ask && !x.t0 && !x.leave,
        held = drag && drag.a === x;
      if (wait) glow(c, x.x, x.y, x.s * (2.2 + (calm ? 0 : 0.25 * Math.sin(t * 5))), ORANGE, 0.65);
      planet(c, x.x, x.y, x.s * (over === x || held ? 1.15 : 1), { t: x.id, l: x.l });
    }
    if (dim < 0.97 || (focus && focus.room)) {
      c.globalAlpha = focus && focus.room ? 1 : 1 - dim;
      if (c.globalAlpha > 0.3) labels();
      c.globalAlpha = 1;
    }
    if (dim > 0.02) {
      flat();
      const g = p
        ? c.createLinearGradient(0, top + (H - top) * 0.36, 0, top + (H - top) * 0.46)
        : c.createLinearGradient(W * 0.46, 0, W * 0.6, 0);
      g.addColorStop(0, "#0b102800");
      g.addColorStop(1, "#0b1028f5");
      c.globalAlpha = dim;
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
  }

  const inv = (x, y) => (cam ? [(x - W / 2) / cam.z + cam.x, (y - H / 2) / cam.z + cam.y] : [0, 0]);
  function hit(x, y) {
    const [a, b] = inv(x, y);
    let best = null,
      d = 1e9;
    for (const o of actors.values()) {
      if (o.t0 || o.leave || o.hide) continue;
      const q = Math.hypot(o.x - a, o.y - b);
      if (q < Math.max(o.s * 1.5, 22 / cam.z) && q < d) {
        best = o;
        d = q;
      }
    }
    if (best) return best;
    if (Math.hypot(a - lock[0], b - lock[1]) < lock[2] * 1.4) return lock;
    for (const e of DECKS) {
      const m = (ends[e.l] || []).some((q) => q.n);
      if (m && Math.abs(a - e.dock[0]) < (p ? 120 : 84) && Math.abs(b - e.dock[1] + (p ? 0 : 10)) < (p ? 22 : 48))
        return e.dock;
    }
    return at(a, b);
  }
  const at = (a, b) => {
    for (const d of DECKS) for (const r of d.rooms) if (a > r.x && a < r.x + r.w && b > r.y && b < r.y + r.h) return r;
    return null;
  };
  cv.onpointerdown = (e) => {
    cv.setPointerCapture(e.pointerId);
    ptr = [e.clientX, e.clientY];
    drag = { c: hit(...ptr), sx: ptr[0], sy: ptr[1] };
  };
  cv.onpointermove = (e) => {
    ptr = [e.clientX, e.clientY];
    const [x, y] = inv(...ptr);
    if (!drag) {
      over = hit(...ptr);
      cv.style.cursor = over ? "pointer" : "";
      return;
    }
    if (!drag.a && drag.c && drag.c.id && !focus && Math.hypot(ptr[0] - drag.sx, ptr[1] - drag.sy) > 7) {
      drag.a = drag.c;
      over = null;
    }
    if (drag.a) {
      drag.x = x;
      drag.y = y;
      drag.hot = Math.hypot(x - lock[0], y - lock[1]) < lock[2] * 1.6 ? "no" : at(x, y);
      cv.style.cursor = "grabbing";
    }
  };
  cv.onpointerup = cv.onpointercancel = (e) => {
    const d = drag;
    drag = null;
    cv.style.cursor = "";
    if (!d) return;
    if (e.pointerType !== "mouse") over = null;
    if (d.a) {
      d.a.fl = null;
      fly(d.a, null, null);
      d.a.dur = 0.45;
      if (d.hot && e.type === "pointerup") on.drop(d.a.id, d.hot === "no" ? "no" : d.hot);
      return;
    }
    if (e.type !== "pointerup") return;
    const o = d.c;
    if (!o) return on.none();
    if (o.id) return on.card(o.id);
    if (o === lock) return on.lock();
    const k = DECKS.find((q) => q.dock === o);
    if (k) return on.dock(k.l);
    if (focus && !focus.id && focus.room === o) return;
    if (focus) on.none();
    else on.room(o.l, o.step);
  };
  cv.onpointerleave = () => {
    if (!drag) over = null;
  };
  function size(y) {
    top = y;
    W = innerWidth;
    H = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = W * dpr;
    cv.height = H * dpr;
    layout();
    paintSky(W, H, ["#1d4f91", "#6a3a8e", "#1b6a72", "#8a4a3a"]);
    cam = null;
  }
  return {
    on,
    size,
    sync,
    start: () => {
      loop = requestAnimationFrame(frame);
    },
    stop: () => cancelAnimationFrame(loop),
    look: (f) => {
      focus = f && (f.id || f.room) ? f : null;
      over = null;
    },
    visible: (v) => {
      if (v && !show)
        for (const a of [...actors.values()]) {
          a.t0 = 0;
          if (a.leave) actors.delete(a.id);
        }
      show = v;
    },
    spot: (id) => {
      const a = actors.get(id);
      return a && cam ? [(a.x - cam.x) * cam.z + W / 2, (a.y - cam.y) * cam.z + H / 2, a.t0] : null;
    },
    roomSpot: (l, s) => {
      const r = roomOf(l, s);
      return [(r.x + r.w / 2 - cam.x) * cam.z + W / 2, (r.y + 40 - cam.y) * cam.z + H / 2];
    },
    lockSpot: () => [(lock[0] - cam.x) * cam.z + W / 2, (lock[1] - cam.y) * cam.z + H / 2],
  };
}
// A planet or a robot as a small picture, for lists and panels.
const shots = {};
const picture = (key, size, paint) =>
  (shots[key] ||= (() => {
    const k = document.createElement("canvas"),
      d = size * 2;
    k.width = k.height = d;
    const c = k.getContext("2d");
    c.scale(2, 2);
    paint(c, size);
    return k.toDataURL();
  })());
export const planetPic = (i, size) =>
  `<img alt="" width="${size}" height="${size}" src="${picture(i.id + i.line + size, size, (c, s) => planet(c, s / 2, s * (i.line === 3 ? 0.6 : 0.5), s * (i.line === 3 ? 0.31 : 0.3), { t: i.id, l: i.line }))}">`;
export const robotPic = (size, o = {}) =>
  `<img alt="" width="${size}" height="${size}" src="${picture("bot" + size + JSON.stringify(o), size, (c, s) => robot(c, s / 2, s * 0.98, s * 0.66, 1, o))}">`;
