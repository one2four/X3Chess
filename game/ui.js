const DEFAULT_FONT = '"PingFang SC", "Microsoft YaHei", sans-serif';

function roundRectPath(ctx, x, y, width, height, radius) {
  const safeRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.arcTo(x + width, y, x + width, y + height, safeRadius);
  ctx.arcTo(x + width, y + height, x, y + height, safeRadius);
  ctx.arcTo(x, y + height, x, y, safeRadius);
  ctx.arcTo(x, y, x + width, y, safeRadius);
  ctx.closePath();
}

function fillRoundRect(ctx, rect, fillStyle, radius) {
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, rect.width, rect.height, radius);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function strokeRoundRect(ctx, rect, strokeStyle, lineWidth, radius) {
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, rect.width, rect.height, radius);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeStyle;
  ctx.stroke();
  ctx.restore();
}

function extractGradientColors(spec, fallback) {
  if (!spec || typeof spec !== 'string') {
    return fallback.slice();
  }

  const matches = spec.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/g);
  if (!matches || matches.length < 2) {
    return fallback.slice();
  }
  return matches.slice(0, 3);
}

function createBackgroundFill(ctx, rect, spec, fallbackColors) {
  if (typeof spec !== 'string' || spec.indexOf('gradient') === -1) {
    return spec || fallbackColors[0];
  }

  const colors = extractGradientColors(spec, fallbackColors);
  const diagonal = spec.indexOf('135deg') !== -1;
  const gradient = diagonal
    ? ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height)
    : ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.height);

  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.7, colors[1] || colors[0]);
  gradient.addColorStop(1, colors[2] || colors[1] || colors[0]);
  return gradient;
}

function drawPanel(ctx, rect, options) {
  const config = options || {};
  const radius = config.radius == null ? 26 : config.radius;
  ctx.save();
  if (config.shadow !== false) {
    ctx.shadowColor = config.shadowColor || 'rgba(52, 33, 11, 0.16)';
    ctx.shadowBlur = config.shadowBlur == null ? 18 : config.shadowBlur;
    ctx.shadowOffsetY = config.shadowOffsetY == null ? 10 : config.shadowOffsetY;
  }
  fillRoundRect(
    ctx,
    rect,
    createBackgroundFill(ctx, rect, config.fillStyle || 'rgba(255, 255, 255, 0.86)', ['#fffaf3', '#f5ebdc']),
    radius
  );
  ctx.restore();

  if (config.strokeStyle) {
    strokeRoundRect(ctx, rect, config.strokeStyle, config.lineWidth || 1.5, radius);
  }
}

function applyTextStyle(ctx, options) {
  const config = options || {};
  const fontSize = config.fontSize || 16;
  const fontWeight = config.fontWeight || '400';
  ctx.font = `${fontWeight} ${fontSize}px ${config.fontFamily || DEFAULT_FONT}`;
  ctx.textAlign = config.textAlign || 'left';
  ctx.textBaseline = config.textBaseline || 'top';
  ctx.fillStyle = config.fillStyle || '#2f2419';
}

function drawText(ctx, text, x, y, options) {
  ctx.save();
  applyTextStyle(ctx, options);
  ctx.fillText(String(text == null ? '' : text), x, y);
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const content = String(text == null ? '' : text);
  if (!content) {
    return [''];
  }

  const rows = [];
  let current = '';

  for (let i = 0; i < content.length; i += 1) {
    const char = content[i];
    const next = current + char;
    if (current && ctx.measureText(next).width > maxWidth) {
      rows.push(current);
      current = char;
    } else {
      current = next;
    }
  }

  if (current) {
    rows.push(current);
  }
  return rows;
}

function drawParagraph(ctx, text, rect, options) {
  const config = options || {};
  const fontSize = config.fontSize || 15;
  const lineHeight = config.lineHeight || Math.round(fontSize * 1.55);
  const maxLines = config.maxLines || 99;

  ctx.save();
  applyTextStyle(ctx, config);
  const rows = wrapText(ctx, text, rect.width);
  const visibleRows = rows.slice(0, maxLines);
  visibleRows.forEach((row, index) => {
    let output = row;
    if (index === visibleRows.length - 1 && rows.length > maxLines) {
      while (output.length && ctx.measureText(`${output}…`).width > rect.width) {
        output = output.slice(0, -1);
      }
      output = `${output}…`;
    }
    ctx.fillText(output, rect.x, rect.y + index * lineHeight);
  });
  ctx.restore();

  return visibleRows.length * lineHeight;
}

function fitText(ctx, text, maxWidth, options) {
  const content = String(text == null ? '' : text);
  ctx.save();
  applyTextStyle(ctx, options);
  if (ctx.measureText(content).width <= maxWidth) {
    ctx.restore();
    return content;
  }

  let output = content;
  while (output.length > 1 && ctx.measureText(`${output}…`).width > maxWidth) {
    output = output.slice(0, -1);
  }
  ctx.restore();
  return `${output}…`;
}

function drawButton(ctx, rect, options) {
  const config = options || {};
  const variant = config.variant || 'ghost';
  const isPressed = config.pressed || false;
  const scale = isPressed ? 0.94 : 1;
  const offsetY = isPressed ? 2 : 0;

  const fillMap = {
    primary: isPressed
      ? 'linear-gradient(135deg, #7a4f22 0%, #a8703a 100%)'
      : 'linear-gradient(135deg, #8f5d2b 0%, #c18744 100%)',
    secondary: isPressed
      ? 'linear-gradient(135deg, #1e3340 0%, #335050 100%)'
      : 'linear-gradient(135deg, #27424f 0%, #3e6272 100%)',
    ghost: isPressed ? 'rgba(240, 230, 215, 0.85)' : 'rgba(255, 255, 255, 0.82)',
    danger: isPressed
      ? 'linear-gradient(135deg, #762826 0%, #9e4039 100%)'
      : 'linear-gradient(135deg, #8c332f 0%, #b75047 100%)'
  };
  const textMap = {
    primary: '#fff9f1',
    secondary: '#f5fbfd',
    ghost: '#684b2d',
    danger: '#fff5f4'
  };
  const strokeMap = {
    primary: 'rgba(0, 0, 0, 0)',
    secondary: 'rgba(0, 0, 0, 0)',
    ghost: isPressed ? 'rgba(125, 87, 45, 0.25)' : 'rgba(125, 87, 45, 0.15)',
    danger: 'rgba(0, 0, 0, 0)'
  };

  const scaledRect = {
    x: rect.x + rect.width * (1 - scale) / 2,
    y: rect.y + offsetY,
    width: rect.width * scale,
    height: rect.height * scale
  };

  drawPanel(ctx, scaledRect, {
    radius: config.radius == null ? scaledRect.height / 2 : config.radius,
    fillStyle: fillMap[variant] || fillMap.ghost,
    strokeStyle: strokeMap[variant],
    lineWidth: 1.2,
    shadow: config.shadow !== false && !isPressed,
    shadowColor: 'rgba(53, 31, 9, 0.14)',
    shadowBlur: 12,
    shadowOffsetY: isPressed ? 2 : 6
  });

  drawText(
    ctx,
    fitText(ctx, config.label || '', scaledRect.width - 20, {
      fontSize: config.fontSize || 15,
      fontWeight: config.fontWeight || '700'
    }),
    scaledRect.x + scaledRect.width / 2,
    scaledRect.y + scaledRect.height / 2,
    {
      fontSize: config.fontSize || 15,
      fontWeight: config.fontWeight || '700',
      fillStyle: textMap[variant] || textMap.ghost,
      textAlign: 'center',
      textBaseline: 'middle'
    }
  );
}

function drawPill(ctx, rect, options) {
  const config = options || {};
  fillRoundRect(ctx, rect, config.fillStyle || 'rgba(255, 255, 255, 0.32)', rect.height / 2);
  drawText(ctx, config.label || '', rect.x + rect.width / 2, rect.y + rect.height / 2, {
    fontSize: config.fontSize || 12,
    fontWeight: config.fontWeight || '700',
    fillStyle: config.textColor || '#5d442d',
    textAlign: 'center',
    textBaseline: 'middle'
  });
}

function hitRect(point, rect) {
  return point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height;
}

function hitCircle(point, circle) {
  const dx = point.x - circle.x;
  const dy = point.y - circle.y;
  return dx * dx + dy * dy <= circle.radius * circle.radius;
}

function lerp(start, end, t) {
  return start + (end - start) * t;
}

function easeOutQuad(t) {
  return t * (2 - t);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function animate(ctx, duration, callback) {
  const startTime = Date.now();
  function frame() {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    callback(progress, easeOutQuad(progress));
    if (progress < 1) {
      requestAnimationFrame(frame);
    }
  }
  frame();
}

module.exports = {
  createBackgroundFill,
  DEFAULT_FONT,
  animate,
  drawButton,
  drawPanel,
  drawParagraph,
  drawPill,
  drawText,
  easeInOutQuad,
  easeOutQuad,
  fillRoundRect,
  fitText,
  hitCircle,
  hitRect,
  lerp,
  roundRectPath,
  strokeRoundRect
};
