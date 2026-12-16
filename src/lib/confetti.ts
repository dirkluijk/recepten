const pieces = 70;
const duration = 1600;
const palette = [
  "--chapter-terracotta",
  "--chapter-saffron",
  "--chapter-herb",
  "--chapter-plum",
  "--chapter-teal",
  "--color-accent",
];

/** The theme colours as the browser resolves them, so light-dark() gives the right shade. */
function themeColours(): string[] {
  const probe = document.createElement("span");
  document.body.append(probe);
  const colours = palette.map((name) => {
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe).color;
  });
  probe.remove();
  return colours;
}

/** One short, quiet burst of paper confetti over the page; it removes itself when it is done. */
export function confetti() {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;
  canvas.className = "confetti";
  canvas.setAttribute("aria-hidden", "true");
  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  document.body.append(canvas);
  context.scale(ratio, ratio);

  const colours = themeColours();
  const bits = Array.from({ length: pieces }, (_, index) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
    const speed = 7 + Math.random() * 6;
    return {
      x: width / 2 + (Math.random() - 0.5) * 60,
      y: height * 0.55,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 5 + Math.random() * 4,
      spin: Math.random() * Math.PI,
      turn: (Math.random() - 0.5) * 0.3,
      colour: colours[index % colours.length] ?? "currentColor",
    };
  });

  const start = performance.now();
  const frame = (time: number) => {
    const elapsed = time - start;
    context.clearRect(0, 0, width, height);
    context.globalAlpha = Math.max(0, Math.min(1, (duration - elapsed) / 400));
    for (const bit of bits) {
      bit.vx *= 0.97;
      bit.vy = bit.vy * 0.97 + 0.35;
      bit.x += bit.vx;
      bit.y += bit.vy;
      bit.spin += bit.turn;
      context.save();
      context.translate(bit.x, bit.y);
      context.rotate(bit.spin);
      context.fillStyle = bit.colour;
      context.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
      context.restore();
    }
    if (elapsed < duration) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
