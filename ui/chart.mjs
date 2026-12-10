const palette = {
  A: { line: "#65549e", band: "#e6def7", path: "#322061" },
  B: { line: "#0b776c", band: "#cfeae1", path: "#074c45" },
};

export function drawFan(canvas, { model, fan, selected, branch }) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 20 || height < 20) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const left = 23;
  const right = width - 9;
  const top = 8;
  const bottom = height - 19;
  const yMax = Math.max(1, model.branchA, model.branchB);
  const x = index => left + index * (right - left) / (fan.length - 1);
  const y = number => bottom - number * (bottom - top) / yMax;
  const colors = palette[branch];
  const goal = model.goalHour - model.openHour;

  ctx.strokeStyle = "#e0d9ec";
  ctx.fillStyle = "#635873";
  ctx.font = "10px system-ui";
  for (const value of [0, yMax]) {
    ctx.beginPath();
    ctx.moveTo(left, y(value));
    ctx.lineTo(right, y(value));
    ctx.stroke();
    ctx.fillText(String(value), 0, y(value) + 3);
  }
  ctx.beginPath();
  fan.forEach((slot, index) => index ? ctx.lineTo(x(index), y(slot[2])) : ctx.moveTo(x(index), y(slot[2])));
  for (let index = fan.length - 1; index >= 0; index--) ctx.lineTo(x(index), y(fan[index][0]));
  ctx.closePath();
  ctx.fillStyle = colors.band;
  ctx.fill();

  ctx.beginPath();
  ctx.strokeStyle = "#a096ad";
  ctx.setLineDash([2, 3]);
  ctx.moveTo(x(goal), top);
  ctx.lineTo(x(goal), bottom);
  ctx.stroke();

  function line(values, color, dash, thickness) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.setLineDash(dash);
    values.forEach((value, index) => index ? ctx.lineTo(x(index), y(value)) : ctx.moveTo(x(index), y(value)));
    ctx.stroke();
  }
  line(fan.map(slot => slot[1]), colors.line, [], 1.4);
  if (selected) {
    line(selected, colors.path, [4, 2.5], 1.7);
    ctx.fillStyle = colors.path;
    ctx.beginPath();
    ctx.arc(x(goal), y(selected[goal]), 2.8, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = "#635873";
  ctx.textAlign = "left";
  ctx.fillText(labelHour(model.openHour), left, height - 4);
  ctx.textAlign = "right";
  ctx.fillText(labelHour(model.closeHour), right, height - 4);
}

function labelHour(hour) {
  return `${hour % 12 || 12}${hour < 12 || hour === 24 ? "a" : "p"}`;
}
