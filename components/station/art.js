// Runs only in the browser.
// Everything that gets drawn: planets, robots, the things robots carry, rooms and sky. All of it is made from the item's name or the step.
const TAU = Math.PI * 2,
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
};
const rnd = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const mix = (a, b, u) => a + (b - a) * u,
  clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const ORANGE = "#ffb070",
  CYAN = "#67e8f9";
const PAL = [
  ["#58d0e6", "#b8f3fb", "#1c6f8f"],
  ["#7f9cf5", "#cdd9ff", "#3a4fa8"],
  ["#b394f0", "#e5d6ff", "#62469f"],
  ["#f2a765", "#ffe0b8", "#a85d2b"],
  ["#f288a4", "#ffd3dd", "#a5405f"],
  ["#6fd6a3", "#c9f7dd", "#2f8560"],
  ["#ffd166", "#fff1c2", "#b07f1f"],
];
const dot = (c, x, y, r, f) => {
  c.fillStyle = f;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fill();
};
const box = (c, x, y, w, h, r, f) => {
  c.fillStyle = f;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
const line = (c, pts, w, col) => {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
  c.stroke();
};
const glow = (c, x, y, r, col, a = 1) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(
    0,
    col +
      Math.round(a * 255)
        .toString(16)
        .padStart(2, "0"),
  );
  g.addColorStop(1, col + "00");
  dot(c, x, y, r, g);
};
const text = (c, s, x, y, size, col = "#eef3ff", align = "center", weight = 500) => {
  c.font = `${weight} ${size}px Newsreader, Georgia, serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.lineWidth = size / 4;
  c.lineJoin = "round";
  c.strokeStyle = "#070a18cc";
  c.strokeText(s, x, y);
  c.fillStyle = col;
  c.fillText(s, x, y);
};

// A planet, made from the card's id. Video stories are an Earth with a pin.
function planet(c, x, y, r, i, rot = 0) {
  const h = hash(i.t),
    p = PAL[h % 7],
    story = i.l === 3,
    kind = (h >>> 5) % 4;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  const ring = kind === 0 && !story,
    ringPath = (a, b) => {
      c.save();
      c.rotate(-0.35);
      c.strokeStyle = p[1];
      c.lineWidth = r * 0.16;
      c.beginPath();
      c.ellipse(0, 0, r * 1.62, r * 0.42, 0, a, b);
      c.stroke();
      c.strokeStyle = p[0];
      c.lineWidth = r * 0.05;
      c.beginPath();
      c.ellipse(0, 0, r * 1.4, r * 0.34, 0, a, b);
      c.stroke();
      c.restore();
    };
  if (ring) ringPath(Math.PI, TAU);
  const g = c.createRadialGradient(-r * 0.4, -r * 0.5, r * 0.1, 0, 0, r * 1.15);
  const q = story ? ["#4aa3e8", "#a9dcff", "#1d5796"] : p;
  g.addColorStop(0, q[1]);
  g.addColorStop(0.42, q[0]);
  g.addColorStop(1, q[2]);
  dot(c, 0, 0, r, g);
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  if (story) {
    c.fillStyle = "#7fdca0";
    for (const [a, b, d] of [
      [-0.75, -0.35, 0.42],
      [0.7, -0.55, 0.34],
      [0.72, 0.55, 0.4],
      [-0.55, 0.8, 0.36],
    ]) {
      c.beginPath();
      c.ellipse(a * r, b * r, d * r, d * r * 0.72, a, 0, TAU);
      c.fill();
    }
  } else if (kind === 1)
    for (const [a, b, d] of [
      [-0.62, -0.42, 0.17],
      [0.6, -0.6, 0.12],
      [0.68, 0.42, 0.19],
      [-0.5, 0.68, 0.14],
      [0.05, -0.78, 0.1],
    ]) {
      dot(c, a * r, b * r, d * r, p[2] + "88");
      dot(c, a * r + r * 0.03, b * r + r * 0.04, d * r * 0.8, p[0]);
    }
  else
    for (const [b, w] of [
      [-0.62, 0.17],
      [0.5, 0.22],
      [0.82, 0.12],
    ]) {
      c.fillStyle = p[1] + "90";
      c.beginPath();
      c.ellipse(0, b * r, r * 1.1, r * w, -0.12, 0, TAU);
      c.fill();
    }
  c.fillStyle = "#0b1030";
  c.globalAlpha = 0.26;
  c.beginPath();
  c.arc(0, 0, r * 1.01, 0, TAU);
  c.arc(-r * 0.28, -r * 0.24, r * 1.06, 0, TAU, true);
  c.fill("evenodd");
  c.restore();
  c.strokeStyle = "#ffffff66";
  c.lineWidth = r * 0.05;
  c.beginPath();
  c.arc(0, 0, r * 0.93, 3.5, 4.7);
  c.stroke();
  if (ring) ringPath(0, Math.PI);
  if (story) {
    c.save();
    c.translate(r * 0.45, -r * 0.82);
    c.rotate(0.3);
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-r * 0.5, -r * 0.5, -r * 0.3, -r * 0.95, 0, -r * 0.95);
    c.bezierCurveTo(r * 0.3, -r * 0.95, r * 0.5, -r * 0.5, 0, 0);
    c.fill();
    dot(c, 0, -r * 0.6, r * 0.14, "#ff6f61");
    c.restore();
  }
  c.restore();
}

// A robot, feet at 0,0. s is its height. arm: wave, up, hammer, type or none
function robot(c, x, y, s, t, o = {}) {
  const k = s / 96,
    col = o.col || CYAN;
  c.save();
  c.translate(x, y);
  c.rotate(o.rot || 0);
  c.scale(k * (o.flip ? -1 : 1), k);
  const b = Math.sin(t * 4 + (o.n || 0)) * 2;
  c.translate(0, b);
  if (o.jet) {
    const j = c.createLinearGradient(0, -18, 0, 22);
    j.addColorStop(0, "#dffaff");
    j.addColorStop(1, "#22d3ee00");
    c.fillStyle = j;
    c.beginPath();
    c.moveTo(-10, -18);
    c.lineTo(10, -18);
    c.lineTo(0, 12 + Math.sin(t * 30) * 7);
    c.fill();
  } else {
    const w = o.walk ? Math.sin(t * 9 + (o.n || 0)) * 7 : 0;
    line(
      c,
      [
        [-9, -20],
        [-9 + w, -2 - b],
      ],
      8,
      "#8fa3c2",
    );
    line(
      c,
      [
        [9, -20],
        [9 - w, -2 - b],
      ],
      8,
      "#a9bad4",
    );
  }
  const arm = (sx, a) => {
    const dx = Math.cos(a) * 24 * sx,
      dy = Math.sin(a) * 24;
    line(
      c,
      [
        [sx * 19, -40],
        [sx * 19 + dx, -40 + dy],
      ],
      7,
      "#c7d5ec",
    );
    dot(c, sx * 19 + dx, -40 + dy, 5.5, "#f4f8ff");
    return [sx * 19 + dx, -40 + dy];
  };
  const A = o.arm;
  if (o.item) {
    arm(-1, -1.25);
    arm(1, -1.25);
  } else if (A === "up") {
    arm(-1, -1.2);
    arm(1, -1.2);
  } else if (A === "wave") {
    arm(-1, 0.8);
    arm(1, -0.9 + Math.sin(t * 9) * 0.45);
  } else if (A === "hammer") {
    arm(-1, 0.7);
    const a = -0.7 + Math.abs(Math.sin(t * 5 + (o.n || 0))) * 1.3,
      [hx, hy] = arm(1, a);
    c.save();
    c.translate(hx, hy);
    c.rotate(a + 0.9);
    line(
      c,
      [
        [0, 4],
        [0, -20],
      ],
      4,
      "#c9976a",
    );
    box(c, -9, -29, 18, 11, 3, "#e7eefb");
    c.restore();
  } else if (A === "type") {
    arm(-1, 0.2 + Math.sin(t * 16) * 0.15);
    arm(1, 0.2 + Math.sin(t * 16 + 2) * 0.15);
  } else {
    arm(-1, 1);
    arm(1, 1);
  }
  const g = c.createLinearGradient(-20, -50, 20, -15);
  g.addColorStop(0, "#f6f9ff");
  g.addColorStop(1, "#93a7c8");
  box(c, -19, -48, 38, 32, 11, g);
  dot(c, 0, -32, 5, col);
  if (o.item) {
    c.save();
    c.translate(0, -90 - Math.abs(b));
    c.scale(o.flip ? -1 : 1, 1);
    ITEM[o.item](c, t);
    c.restore();
  } else {
    line(
      c,
      [
        [0, -84],
        [0, -94],
      ],
      3,
      "#93a7c8",
    );
    dot(
      c,
      0,
      -96,
      4.5 + (A === "wave" || A === "up" ? Math.sin(t * 8) * 1.3 : 0),
      A === "wave" || A === "up" ? ORANGE : col,
    );
  }
  const g2 = c.createLinearGradient(-26, -86, 26, -46);
  g2.addColorStop(0, "#ffffff");
  g2.addColorStop(1, "#9db0cf");
  box(c, -27, -86, 54, 42, 20, g2);
  box(c, -20, -77, 40, 25, 12, "#0d1330");
  const bl = (t + (o.n || 0) * 1.7) % 3.7 < 0.12 ? 0.15 : 1;
  for (const e of [-8, 8]) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(e, -65, 3.6, 5.2 * bl, 0, 0, TAU);
    c.fill();
  }
  c.restore();
}

// What robots carry, one for each kind of work. Each stands on 0,0 and is about 46 wide and 42 high.
const ITEM = {
  spark(c) {
    glow(c, 0, -22, 32, "#ffd166", 0.6);
    c.fillStyle = "#ffe9a8";
    c.beginPath();
    for (let j = 0; j < 10; j++) {
      const a = (j / 10) * TAU - Math.PI / 2,
        r = j % 2 ? 9 : 21;
      c.lineTo(Math.cos(a) * r, -22 + Math.sin(a) * r);
    }
    c.fill();
  },
  gavel(c) {
    c.save();
    c.translate(0, -18);
    c.rotate(-0.5);
    line(
      c,
      [
        [-22, 0],
        [14, 0],
      ],
      6,
      "#c9976a",
    );
    box(c, 8, -17, 17, 34, 4, "#8a5f3e");
    c.restore();
  },
  lens(c) {
    line(
      c,
      [
        [8, -14],
        [22, -1],
      ],
      7,
      "#c9976a",
    );
    dot(c, -4, -26, 18, "#e7eefb");
    dot(c, -4, -26, 13, "#4f86c9");
    dot(c, -9, -31, 4, "#ffffffcc");
  },
  brief(c) {
    box(c, -18, -44, 36, 44, 4, "#a8774e");
    box(c, -14, -38, 28, 35, 2, "#fff");
    box(c, -8, -48, 16, 9, 3, "#8a9cc2");
    for (const y of [-31, -23, -15])
      line(
        c,
        [
          [-9, y],
          [9, y],
        ],
        3,
        "#9aa9cc",
      );
  },
  gear(c, t) {
    c.save();
    c.translate(0, -23);
    c.rotate(t * 0.8);
    c.fillStyle = "#ffb070";
    for (let j = 0; j < 8; j++) {
      c.rotate(TAU / 8);
      c.fillRect(-5, -23, 10, 12);
    }
    dot(c, 0, 0, 17, "#ffb070");
    dot(c, 0, 0, 7, "#5a3a20");
    c.restore();
  },
  screen(c) {
    box(c, -25, -38, 50, 34, 5, "#e7eefb");
    box(c, -21, -34, 42, 26, 3, "#1b2c66");
    c.fillStyle = ORANGE;
    c.beginPath();
    c.moveTo(-6, -29);
    c.lineTo(9, -21);
    c.lineTo(-6, -13);
    c.fill();
  },
  parcel(c) {
    box(c, -23, -38, 46, 38, 4, "#d9ab7f");
    c.fillStyle = "#ff6f61";
    c.fillRect(-4, -38, 8, 38);
    c.fillRect(-23, -23, 46, 7);
  },
  letter(c) {
    box(c, -25, -34, 50, 33, 4, "#fff");
    line(
      c,
      [
        [-22, -31],
        [0, -14],
        [22, -31],
      ],
      3.5,
      "#7f9cf5",
    );
    dot(c, 0, -13, 5, "#ff6f61");
  },
  bulb(c) {
    glow(c, 0, -28, 32, "#ffd88a", 0.7);
    dot(c, 0, -28, 16, "#fff1c2");
    box(c, -7, -13, 14, 12, 3, "#8a9cc2");
    line(
      c,
      [
        [-6, -28],
        [0, -21],
        [6, -28],
      ],
      2.5,
      "#b07f1f",
    );
  },
  pages(c) {
    c.save();
    c.rotate(-0.1);
    box(c, -20, -42, 32, 41, 2, "#c5d2ee");
    c.restore();
    box(c, -12, -42, 32, 41, 2, "#fff");
    for (const [y, w] of [
      [-34, 20],
      [-26, 14],
      [-18, 20],
      [-10, 11],
    ])
      line(
        c,
        [
          [-6, y],
          [-6 + w, y],
        ],
        3,
        "#7f9cf5",
      );
  },
  pen(c) {
    c.save();
    c.translate(0, -20);
    c.rotate(-0.5);
    box(c, -25, -6, 38, 12, 3, "#f288a4");
    box(c, -29, -6, 8, 12, 3, "#fff");
    c.fillStyle = "#fff1c2";
    c.beginPath();
    c.moveTo(13, -6);
    c.lineTo(28, 0);
    c.lineTo(13, 6);
    c.fill();
    c.restore();
  },
  pin(c) {
    c.fillStyle = "#ff6f61";
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-24, -22, -18, -46, 0, -46);
    c.bezierCurveTo(18, -46, 24, -22, 0, 0);
    c.fill();
    dot(c, 0, -29, 7, "#fff");
  },
  folder(c) {
    box(c, -25, -38, 24, 14, 4, "#e0a93c");
    box(c, -17, -40, 36, 24, 2, "#fff");
    box(c, -25, -31, 50, 31, 4, "#ffd166");
  },
  ticket(c) {
    box(c, -26, -34, 52, 30, 4, "#101a3a");
    for (let j = 0; j < 5; j++) for (const y of [-32, -10]) box(c, -22 + j * 10, y, 5, 4, 1, "#fff");
    box(c, -20, -25, 40, 12, 2, "#6fd6a3");
  },
  reel(c, t) {
    c.save();
    c.translate(0, -22);
    c.rotate(t);
    dot(c, 0, 0, 22, "#cdd9ff");
    for (let j = 0; j < 5; j++) dot(c, Math.cos((j / 5) * TAU) * 13, Math.sin((j / 5) * TAU) * 13, 5.5, "#2b3a70");
    dot(c, 0, 0, 3.5, "#2b3a70");
    c.restore();
  },
  broom(c) {
    line(
      c,
      [
        [-24, -30],
        [10, -14],
      ],
      5,
      "#c9976a",
    );
    c.fillStyle = "#ffd166";
    c.beginPath();
    c.moveTo(8, -21);
    c.lineTo(28, -18);
    c.lineTo(20, 2);
    c.lineTo(4, -8);
    c.fill();
  },
};

// One small building or machine for each kind of step, standing on 0,0, about 100 high.
const PROP = {
  pods(c, t) {
    for (const k of [-1, 0, 1]) {
      const x = k * 38;
      box(c, x - 15, -12, 30, 12, 4, "#5b6a96");
      c.fillStyle = "#7fe9ff30";
      c.beginPath();
      c.roundRect(x - 13, -70, 26, 58, 13);
      c.fill();
      dot(c, x, -34 + Math.sin(t * 2 + k) * 4, 8, PAL[k + 3][0]);
      dot(c, x - 5, -58, 3, "#ffffffaa");
    }
  },
  scale(c, t) {
    const a = Math.sin(t * 1.3) * 0.16;
    box(c, -24, -8, 48, 8, 4, "#8a78c9");
    line(
      c,
      [
        [0, -8],
        [0, -78],
      ],
      7,
      "#b7a6ee",
    );
    c.save();
    c.translate(0, -78);
    c.rotate(a);
    line(
      c,
      [
        [-42, 0],
        [42, 0],
      ],
      6,
      "#e5dcff",
    );
    c.restore();
    for (const s of [-1, 1]) {
      const x = s * 42 * Math.cos(a),
        y = -78 + s * 42 * Math.sin(a);
      line(
        c,
        [
          [x, y],
          [x - 14, y + 28],
          [x + 14, y + 28],
          [x, y],
        ],
        2,
        "#cfc2fa",
      );
      c.fillStyle = "#ffd88a";
      c.beginPath();
      c.arc(x, y + 28, 15, 0, Math.PI);
      c.fill();
    }
    dot(c, 0, -80, 7, "#ffd88a");
  },
  moon(c) {
    box(c, -44, -34, 88, 8, 4, "#a8774e");
    line(
      c,
      [
        [-34, -28],
        [-34, 0],
      ],
      7,
      "#8a5f3e",
    );
    line(
      c,
      [
        [34, -28],
        [34, 0],
      ],
      7,
      "#8a5f3e",
    );
    line(
      c,
      [
        [20, -34],
        [20, -58],
        [4, -72],
      ],
      4,
      "#d9e4fa",
    );
    c.fillStyle = "#ffe9a8";
    c.beginPath();
    c.moveTo(-6, -78);
    c.lineTo(12, -66);
    c.lineTo(-2, -56);
    c.fill();
    glow(c, -6, -58, 34, "#ffe9a8", 0.45);
    box(c, -30, -46, 24, 12, 3, "#7fd6ee");
  },
  gate(c, t) {
    c.fillStyle = "#7a4a2d";
    c.beginPath();
    c.roundRect(-46, -98, 92, 98, [46, 46, 4, 4]);
    c.fill();
    c.fillStyle = "#ffb070";
    c.beginPath();
    c.roundRect(-36, -88, 72, 88, [36, 36, 2, 2]);
    c.fill();
    c.fillStyle = "#fff0dc";
    c.beginPath();
    c.roundRect(-26, -76, 52, 76, [26, 26, 0, 0]);
    c.fill();
    glow(c, 0, -40, 50, "#fff0dc", 0.35 + 0.15 * Math.sin(t * 3));
  },
  forge(c, t) {
    box(c, -46, -62, 44, 62, 6, "#8d5a52");
    box(c, -38, -98, 14, 40, 3, "#74453f");
    for (let j = 0; j < 3; j++) {
      const u = (t * 0.4 + j / 3) % 1;
      dot(c, -31 + Math.sin(u * 6) * 5, -100 - u * 34, 5 + u * 8, `rgba(210,222,245,${0.45 * (1 - u)})`);
    }
    dot(c, -24, -26, 14, "#2c1722");
    glow(c, -24, -24, 20, "#ff9a4d", 0.9);
    box(c, 10, -24, 36, 10, 4, "#b9c8e2");
    box(c, 20, -16, 16, 16, 2, "#7d8fb2");
  },
  play(c) {
    box(c, -44, -80, 88, 58, 10, "#39477c");
    box(c, -36, -73, 72, 44, 6, "#10193a");
    c.fillStyle = ORANGE;
    c.beginPath();
    c.moveTo(-9, -63);
    c.lineTo(13, -51);
    c.lineTo(-9, -39);
    c.fill();
    box(c, -26, -14, 52, 14, 7, "#55659f");
    dot(c, -12, -7, 4, "#ff7d9a");
    dot(c, 0, -7, 4, "#7fdca0");
    dot(c, 12, -7, 4, "#8fe9fa");
  },
  rocket(c) {
    box(c, -34, -8, 68, 8, 3, "#7383ad");
    line(
      c,
      [
        [30, -8],
        [30, -92],
      ],
      5,
      "#7383ad",
    );
    line(
      c,
      [
        [30, -60],
        [14, -60],
      ],
      4,
      "#7383ad",
    );
    c.fillStyle = "#ff6f61";
    c.beginPath();
    c.moveTo(-26, -12);
    c.lineTo(-14, -42);
    c.lineTo(6, -42);
    c.lineTo(18, -12);
    c.fill();
    c.fillStyle = "#f4f8ff";
    c.beginPath();
    c.moveTo(-4, -104);
    c.bezierCurveTo(16, -80, 14, -40, 8, -14);
    c.lineTo(-16, -14);
    c.bezierCurveTo(-22, -40, -24, -80, -4, -104);
    c.fill();
    dot(c, -4, -62, 9, "#39477c");
    dot(c, -4, -62, 6, "#8fe9fa");
  },
  mail(c, t) {
    line(
      c,
      [
        [0, 0],
        [0, -44],
      ],
      7,
      "#8a5f3e",
    );
    c.fillStyle = "#5a8fe6";
    c.beginPath();
    c.roundRect(-34, -84, 68, 42, [21, 21, 4, 4]);
    c.fill();
    dot(c, -14, -64, 14, "#3a62b0");
    box(c, -24, -70, 20, 13, 2, "#fff");
    line(
      c,
      [
        [34, -60],
        [34, -84],
        [46, -84],
      ],
      4,
      "#ff7d9a",
    );
    for (let j = 0; j < 2; j++) {
      const u = (t * 0.25 + j / 2) % 1;
      c.globalAlpha = Math.sin(u * Math.PI);
      box(c, 50 - u * 50, -110 + u * 40, 16, 11, 2, "#fff");
      c.globalAlpha = 1;
    }
  },
  lamp(c, t) {
    line(
      c,
      [
        [0, 0],
        [0, -56],
      ],
      6,
      "#c9976a",
    );
    dot(c, 0, -72, 21, "#fff1c2");
    glow(c, 0, -72, 46, "#ffd88a", 0.5 + 0.2 * Math.sin(t * 3));
    line(
      c,
      [
        [-7, -70],
        [0, -62],
        [7, -70],
      ],
      3,
      "#b07f1f",
    );
    box(c, -9, -56, 18, 9, 3, "#8a9cc2");
  },
  board(c) {
    line(
      c,
      [
        [-30, 0],
        [-22, -84],
      ],
      5,
      "#a8774e",
    );
    line(
      c,
      [
        [30, 0],
        [22, -84],
      ],
      5,
      "#a8774e",
    );
    box(c, -42, -92, 84, 58, 5, "#f4f8ff");
    for (const [a, b, w] of [
      [-34, -82, 42],
      [-26, -70, 50],
      [-26, -58, 36],
      [-34, -46, 54],
    ])
      box(c, a, b, w, 5, 2, "#7f9cf5");
  },
  quill(c, t) {
    box(c, -46, -32, 92, 8, 4, "#a8774e");
    line(
      c,
      [
        [-36, -28],
        [-36, 0],
      ],
      7,
      "#8a5f3e",
    );
    line(
      c,
      [
        [36, -28],
        [36, 0],
      ],
      7,
      "#8a5f3e",
    );
    box(c, -32, -44, 40, 12, 2, "#fffaf0");
    c.save();
    c.translate(14 + Math.sin(t * 2) * 3, -36);
    c.rotate(0.45);
    c.fillStyle = "#ff9db4";
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-16, -40, 2, -62);
    c.quadraticCurveTo(16, -34, 0, 0);
    c.fill();
    line(
      c,
      [
        [0, 6],
        [1, -52],
      ],
      2,
      "#a5405f",
    );
    c.restore();
  },
  dish(c, t) {
    line(
      c,
      [
        [-16, 0],
        [0, -40],
        [16, 0],
      ],
      6,
      "#8a9cc2",
    );
    c.save();
    c.translate(0, -52);
    c.rotate(-0.6 + Math.sin(t * 0.7) * 0.35);
    c.fillStyle = "#e7eefb";
    c.beginPath();
    c.arc(0, 0, 32, 0, Math.PI);
    c.fill();
    c.fillStyle = "#9db0cf";
    c.beginPath();
    c.ellipse(0, 0, 32, 8, 0, 0, TAU);
    c.fill();
    line(
      c,
      [
        [0, 0],
        [0, -24],
      ],
      3,
      "#e7eefb",
    );
    dot(c, 0, -26, 5, "#ff7d9a");
    c.restore();
  },
  crate(c) {
    box(c, -40, -34, 38, 34, 4, "#c9976a");
    box(c, 2, -34, 38, 34, 4, "#b5835a");
    box(c, -20, -68, 38, 34, 4, "#d9ab7f");
    for (const [a, b] of [
      [-32, -24],
      [10, -24],
      [-12, -58],
    ]) {
      box(c, a, b, 22, 14, 2, "#fff6e6");
      line(
        c,
        [
          [a + 5, b + 5],
          [a + 17, b + 5],
        ],
        2,
        "#8a5f3e",
      );
    }
  },
  camera(c, t) {
    line(
      c,
      [
        [-20, 0],
        [0, -42],
        [20, 0],
      ],
      5,
      "#8a9cc2",
    );
    box(c, -28, -76, 50, 36, 8, "#39477c");
    c.fillStyle = "#55659f";
    c.beginPath();
    c.moveTo(22, -62);
    c.lineTo(42, -74);
    c.lineTo(42, -42);
    c.lineTo(22, -54);
    c.fill();
    for (const x of [-16, 8]) {
      dot(c, x, -86, 12, "#55659f");
      c.save();
      c.translate(x, -86);
      c.rotate(t * 2);
      line(
        c,
        [
          [-7, 0],
          [7, 0],
        ],
        3,
        "#cdd9ff",
      );
      line(
        c,
        [
          [0, -7],
          [0, 7],
        ],
        3,
        "#cdd9ff",
      );
      c.restore();
    }
    dot(c, -18, -66, 3.5, Math.sin(t * 5) > 0 ? "#ff5b5b" : "#6b2a3a");
  },
};
const prop = (c, n, x, y, s, t, rot = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  PROP[n](c, t);
  c.restore();
};

// The sky: a still layer painted once for each window size, and stars that twinkle over it.
let still = null,
  twinkle = [];
function paintSky(w, h, tint) {
  still = document.createElement("canvas");
  still.width = w;
  still.height = h;
  const c = still.getContext("2d");
  const g = c.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, "#0a0d24");
  g.addColorStop(0.55, "#10143a");
  g.addColorStop(1, "#0a1030");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const m = Math.max(w, h);
  tint.forEach((col, j) => {
    glow(c, w * (0.15 + 0.7 * rnd(j + 3)), h * (0.1 + 0.8 * rnd(j + 9)), m * (0.28 + 0.2 * rnd(j)), col, 0.32);
  });
  for (let j = 0; j < (w * h) / 2600; j++)
    dot(
      c,
      rnd(j) * w,
      rnd(j + 0.5) * h,
      0.4 + rnd(j + 0.2) ** 4 * 1.6,
      `rgba(225,235,255,${0.25 + 0.5 * rnd(j + 0.7)})`,
    );
  twinkle = Array.from({ length: 46 }, (_, j) => [rnd(j + 50), rnd(j + 80), 1 + rnd(j + 20) * 1.8, rnd(j) * 6]);
}
function sky(c, w, h, t, px, py) {
  c.drawImage(still, 0, 0, w, h);
  for (const [a, b, r, p] of twinkle) {
    const x = (((a * w - px * r * 0.05) % w) + w) % w,
      y = (((b * h - py * r * 0.05) % h) + h) % h,
      k = 0.45 + 0.55 * Math.sin(t * 1.6 + p);
    c.globalAlpha = k;
    c.fillStyle = "#eaf6ff";
    c.beginPath();
    c.moveTo(x, y - r * 3);
    c.quadraticCurveTo(x, y, x + r * 3, y);
    c.quadraticCurveTo(x, y, x, y + r * 3);
    c.quadraticCurveTo(x, y, x - r * 3, y);
    c.quadraticCurveTo(x, y, x, y - r * 3);
    c.fill();
  }
  c.globalAlpha = 1;
}

export {
  CYAN,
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
};
