/* Remote layouts (irhub-remote v1): validate a layout and draw it as an interactive SVG.
 *
 * Shared by the hub UI (app.js) and remote-layout/v1/preview.html. The checks mirror
 * hub/irhub/remote_layout.py rule for rule; both run remote-layout/tests/cases.json. The drawing
 * is built with DOM calls only: text goes in through textContent, colours are used only after
 * matching #RRGGBB, and icons only by name from the table below. Exposes `IRRemote`.
 */
(function (root) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const FORMAT = 'irhub-remote';
  const MAX_BYTES = 12 * 1024;
  const WIDTH = 400;
  const MIN_HEIGHT = 200;
  const MAX_HEIGHT = 2400;
  const MAX_KEYS = 128;
  const MAX_LABELS = 64;
  const MAX_FRAMES = 16;
  const MAX_NOTES = 16;
  const MAX_ERRORS = 50;
  const TOLERANCE = 3;
  const ID_RE = /^[a-z][a-z0-9_]{0,31}$/;
  const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
  const CONTROL_CHARS = /[\x00-\x09\x0b-\x1f\x7f]/;
  const COMPASS = ['up', 'right', 'down', 'left', 'center'];
  const CORNERS = ['top_left', 'top_right', 'bottom_right', 'bottom_left'];
  const KEY_FIELDS = ['id', 'icon', 'text', 'fill', 'ink', 'font'];
  const STYLE_FIELDS = ['fill', 'ink', 'font'];
  const ROOT_FIELDS = ['format', 'version', 'name', 'category', 'brand', 'model', 'size', 'theme', 'body', 'controls', 'labels', 'frames', 'notes'];
  const CONTROL_FIELDS = {
    key: ['type', 'x', 'y', 'w', 'h', 'shape', 'radius', ...KEY_FIELDS],
    grid: ['type', 'x', 'y', 'dx', 'dy', 'w', 'h', 'columns', 'shape', 'radius', 'keys', ...STYLE_FIELDS],
    strip: ['type', 'x', 'y', 'w', 'h', 'keys', ...STYLE_FIELDS],
    rocker: ['type', 'x', 'y', 'w', 'h', 'top', 'bottom', ...STYLE_FIELDS],
    dpad: ['type', 'x', 'y', 'outer', 'inner', ...COMPASS, ...STYLE_FIELDS],
    wheel: ['type', 'x', 'y', 'outer', 'inner', ...COMPASS, ...STYLE_FIELDS],
    diamond: ['type', 'x', 'y', 'w', 'h', 'center_w', 'center_h', ...COMPASS, ...CORNERS, ...STYLE_FIELDS],
  };

  /* Glyphs on a 24-unit grid, stroked; "fillc" parts are filled. Names match the registry's icons. */
  const ICONS = {
    power: [["path",{"d":"M12 3.5V11"}],["path",{"d":"M7.1 6.4a7.6 7.6 0 1 0 9.8 0"}]],
    plus: [["path",{"d":"M12 5v14M5 12h14"}]],
    minus: [["path",{"d":"M5 12h14"}]],
    up: [["path",{"d":"m6.5 14.5 5.5-5.5 5.5 5.5"}]],
    down: [["path",{"d":"m6.5 9.5 5.5 5.5 5.5-5.5"}]],
    left: [["path",{"d":"m14.5 6.5-5.5 5.5 5.5 5.5"}]],
    right: [["path",{"d":"m9.5 6.5 5.5 5.5-5.5 5.5"}]],
    ok: [["circle",{"cx":"12","cy":"12","r":"8"}],["circle",{"cx":"12","cy":"12","r":"3","class":"fillc"}]],
    home: [["path",{"d":"M4 11.2 12 4.5l8 6.7"}],["path",{"d":"M6.5 9.5v10h11v-10"}],["path",{"d":"M10 19.5v-5h4v5"}]],
    back: [["path",{"d":"M9 14 4.5 9.5 9 5"}],["path",{"d":"M4.5 9.5H15a4.5 4.5 0 0 1 0 9h-3"}]],
    settings: [["path",{"d":"M4 7h9M17 7h3M4 17h3M11 17h9"}],["circle",{"cx":"15","cy":"7","r":"2"}],["circle",{"cx":"9","cy":"17","r":"2"}]],
    mute: [["path",{"d":"M3.8 9.5h3.4L11.5 6v12l-4.3-3.5H3.8z"}],["path",{"d":"m15.2 9.4 5.2 5.2M20.4 9.4l-5.2 5.2"}]],
    volume: [["path",{"d":"M3.8 9.5h3.4L11.5 6v12l-4.3-3.5H3.8z"}],["path",{"d":"M15 9a4 4 0 0 1 0 6M17.6 6.6a7.5 7.5 0 0 1 0 10.8"}]],
    play: [["path",{"d":"M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.2 5.1A.8.8 0 0 0 8 5.8z"}]],
    pause: [["path",{"d":"M9 5.5v13M15 5.5v13"}]],
    play_pause: [["path",{"d":"M4 6.5v11l7.5-5.5z"}],["path",{"d":"M15.5 6.5v11M19.5 6.5v11"}]],
    stop: [["rect",{"x":"6.5","y":"6.5","width":"11","height":"11","rx":"1.8"}]],
    prev: [["path",{"d":"M6 6v12"}],["path",{"d":"M18 6.5 9.5 12l8.5 5.5z"}]],
    next: [["path",{"d":"M18 6v12"}],["path",{"d":"M6 6.5l8.5 5.5L6 17.5z"}]],
    rewind: [["path",{"d":"M11.5 6.5 4 12l7.5 5.5zM20 6.5 12.5 12l7.5 5.5z"}]],
    ffwd: [["path",{"d":"M4 6.5l7.5 5.5L4 17.5zM12.5 6.5 20 12l-7.5 5.5z"}]],
    record: [["circle",{"cx":"12","cy":"12","r":"6","class":"fillc"}]],
    eject: [["path",{"d":"M5 14.5h14L12 6z"}],["path",{"d":"M5 18.5h14"}]],
    mic: [["path",{"d":"M12 3.5a2.8 2.8 0 0 0-2.8 2.8v5.4a2.8 2.8 0 0 0 5.6 0V6.3A2.8 2.8 0 0 0 12 3.5z"}],["path",{"d":"M6.5 11a5.5 5.5 0 0 0 11 0M12 16.5v4"}]],
    input: [["rect",{"x":"3.5","y":"5","width":"17","height":"14","rx":"2"}],["path",{"d":"M8.5 12h7.5M13 9l3 3-3 3"}]],
    list: [["path",{"d":"M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01"}]],
    more: [["circle",{"cx":"5.5","cy":"12","r":"1.7","class":"fillc"}],["circle",{"cx":"12","cy":"12","r":"1.7","class":"fillc"}],["circle",{"cx":"18.5","cy":"12","r":"1.7","class":"fillc"}]],
    menu: [["path",{"d":"M4.5 7h15M4.5 12h15M4.5 17h15"}]],
    info: [["circle",{"cx":"12","cy":"12","r":"8.5"}],["path",{"d":"M12 11v5.2M12 7.8v.1"}]],
    guide: [["rect",{"x":"4","y":"4","width":"7","height":"7","rx":"1.6"}],["rect",{"x":"13","y":"4","width":"7","height":"7","rx":"1.6"}],["rect",{"x":"4","y":"13","width":"7","height":"7","rx":"1.6"}],["rect",{"x":"13","y":"13","width":"7","height":"7","rx":"1.6"}]],
    exit: [["path",{"d":"M6.5 6.5l11 11M17.5 6.5l-11 11"}]],
    subtitles: [["rect",{"x":"3.5","y":"5.5","width":"17","height":"13","rx":"2"}],["path",{"d":"M7 13h4M13 13h4M7 16h7"}]],
    snow: [["path",{"d":"M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"}],["path",{"d":"m9.4 4.4 2.6 2 2.6-2M9.4 19.6l2.6-2 2.6 2"}]],
    sun: [["circle",{"cx":"12","cy":"12","r":"4"}],["path",{"d":"M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"}]],
    drop: [["path",{"d":"M12 3.5s-6 6.6-6 10.5a6 6 0 0 0 12 0c0-3.9-6-10.5-6-10.5z"}]],
    fan: [["circle",{"cx":"12","cy":"12","r":"1.7"}],["path",{"d":"M12 10.3C11 6 12.6 3.4 15.1 4.5c2 .9.9 4-3.1 5.8zM13.7 12c4.3-1 6.9.6 5.8 3.1-.9 2-4 .9-5.8-3.1zM12 13.7c1 4.3-.6 6.9-3.1 5.8-2-.9-.9-4 3.1-5.8zM10.3 12C6 13 3.4 11.4 4.5 8.9c.9-2 4-.9 5.8 3.1z"}]],
    clock: [["circle",{"cx":"12","cy":"12","r":"8.5"}],["path",{"d":"M12 7.6V12l3 2.2"}]],
    moon: [["path",{"d":"M19 14.6A7.6 7.6 0 1 1 9.4 5a6.1 6.1 0 0 0 9.6 9.6z"}]],
    bluetooth: [["path",{"d":"M7 7.5l10 9-5 4.5V3l5 4.5-10 9"}]],
    tv: [["rect",{"x":"3.5","y":"5","width":"17","height":"11.5","rx":"2"}],["path",{"d":"M8.5 20h7M12 16.5V20"}]],
    light: [["path",{"d":"M9.3 17.5h5.4M10.2 20.5h3.6"}],["path",{"d":"M12 3.5a5.5 5.5 0 0 0-3.4 9.8c.6.5 1 1.2 1 2v.7h4.8v-.7c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 3.5z"}]],
    star: [["path",{"d":"m12 4 2.4 5 5.4.7-4 3.7 1.1 5.3L12 16l-4.9 2.7 1.1-5.3-4-3.7 5.4-.7z"}]],
  };

  let REG = { categories: {}, shapes: ['circle', 'ellipse', 'rect', 'rounded', 'pill'], icons: {}, functions: {} };
  let ALIASES = {};

  function setRegistry(reg) {
    REG = reg;
    ALIASES = {};
    for (const [fid, info] of Object.entries(reg.functions || {})) {
      for (const alias of info.aliases || []) ALIASES[alias] = fid;
    }
  }

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isInt = (v) => typeof v === 'number' && Number.isInteger(v);
  const len = (str) => [...str].length;

  function keyLabel(id, text) {
    if (text) return text.split(/\s+/).filter(Boolean).join(' ');
    const info = REG.functions[id];
    if (info) return info.label;
    const words = id.replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  const box = (cx, cy, w, h) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];

  function overlap(a, b) {
    if (a.circle && b.circle) {
      return Math.hypot(a.circle[0] - b.circle[0], a.circle[1] - b.circle[1]) < a.circle[2] + b.circle[2] - TOLERANCE;
    }
    if (a.circle || b.circle) {
      const [circ, rect] = a.circle ? [a, b] : [b, a];
      const [cx, cy, r] = circ.circle;
      const [x0, y0, x1, y1] = rect.box;
      const dx = Math.max(x0 - cx, 0, cx - x1);
      const dy = Math.max(y0 - cy, 0, cy - y1);
      return Math.hypot(dx, dy) < r - TOLERANCE;
    }
    const [ax0, ay0, ax1, ay1] = a.box;
    const [bx0, by0, bx1, by1] = b.box;
    return Math.min(ax1, bx1) - Math.max(ax0, bx0) > TOLERANCE && Math.min(ay1, by1) - Math.max(ay0, by0) > TOLERANCE;
  }

  class Checker {
    constructor() {
      this.errors = [];
      this.warnings = [];
      this.keys = [];
      this.units = [];
      this.ids = new Map();
      this.height = MAX_HEIGHT;
    }

    err(path, message) { if (this.errors.length < MAX_ERRORS) this.errors.push({ path, message }); }
    warn(path, message) { if (this.warnings.length < MAX_ERRORS) this.warnings.push({ path, message }); }

    fields(obj, allowed, path) {
      for (const name of Object.keys(obj)) {
        if (!allowed.includes(name)) this.err(path ? `${path}.${name}` : name, `unknown field '${name}'`);
      }
    }

    integer(obj, name, path, lo, hi, required = true) {
      const where = path ? `${path}.${name}` : name;
      if (!has(obj, name)) {
        if (required) this.err(where, `'${name}' is required`);
        return null;
      }
      const v = obj[name];
      if (!isInt(v)) { this.err(where, `'${name}' must be a whole number`); return null; }
      if (v < lo || v > hi) { this.err(where, `'${name}' must be between ${lo} and ${hi}`); return null; }
      return v;
    }

    string(obj, name, path, maxLen, required = false, lines = 1) {
      const where = path ? `${path}.${name}` : name;
      if (!has(obj, name)) {
        if (required) this.err(where, `'${name}' is required`);
        return null;
      }
      const v = obj[name];
      if (typeof v !== 'string' || (required && !v.trim())) {
        this.err(where, required ? `'${name}' must be a non-empty string` : `'${name}' must be a string`);
        return null;
      }
      if (len(v) > maxLen) { this.err(where, `'${name}' must be at most ${maxLen} characters`); return null; }
      if (CONTROL_CHARS.test(v) || v.split('\n').length - 1 >= lines) {
        this.err(where, lines > 1 ? `'${name}' has more than ${lines} line(s) or control characters` : `'${name}' must be one line of text`);
        return null;
      }
      return v;
    }

    color(obj, name, path, required = false) {
      const where = path ? `${path}.${name}` : name;
      if (!has(obj, name)) { if (required) this.err(where, `'${name}' is required`); return; }
      if (typeof obj[name] !== 'string' || !COLOR_RE.test(obj[name])) this.err(where, `'${name}' must be a colour like #1A2B3C`);
    }

    key(k, path, labelledByShape = false) {
      if (!isObj(k)) { this.err(path, 'a key must be an object'); return null; }
      let kid = k.id;
      if (typeof kid !== 'string' || !ID_RE.test(kid)) {
        this.err(`${path}.id`, "'id' must be lowercase letters, digits and _, starting with a letter (at most 32)");
        kid = null;
      } else if (has(ALIASES, kid)) {
        this.err(`${path}.id`, `use the function id '${ALIASES[kid]}' instead of '${kid}'`);
      } else if (this.ids.has(kid)) {
        this.err(`${path}.id`, `id '${kid}' is already used at ${this.ids.get(kid)}`);
      } else {
        this.ids.set(kid, path);
      }
      let icon = has(k, 'icon') ? k.icon : null;
      if (icon !== null && (typeof icon !== 'string' || !has(REG.icons, icon))) {
        this.err(`${path}.icon`, `unknown icon ${JSON.stringify(icon)}: use a name from the registry's icons, or 'text'`);
        icon = null;
      }
      const text = this.string(k, 'text', path, 24, false, 2);
      this.color(k, 'fill', path);
      this.color(k, 'ink', path);
      this.integer(k, 'font', path, 6, 60, false);
      if (kid === null) return null;
      if (kid.startsWith('unknown_')) this.warn(`${path}.id`, `'${kid}': the AI could not tell what this key does; check it against the remote`);
      if (!icon && !text && !labelledByShape && !has(k, 'fill')) this.warn(path, `key '${kid}' has no icon or text, so it will be drawn blank`);
      return { id: kid, text: text || '' };
    }

    addKey(info, cx, cy) {
      if (info) this.keys.push({ id: info.id, label: keyLabel(info.id, info.text), x: Math.round(cx), y: Math.round(cy) });
    }

    unit(path, name, b, circle) {
      const [x0, y0, x1, y1] = b;
      if (x0 < -TOLERANCE || y0 < -TOLERANCE || x1 > WIDTH + TOLERANCE || y1 > this.height + TOLERANCE) {
        this.err(path, `${name} sticks out of the remote's body (0..${WIDTH} × 0..${this.height})`);
      }
      this.units.push({ path, name, box: b, circle: circle || null });
    }

    control(c, path) {
      if (!isObj(c)) { this.err(path, 'a control must be an object'); return; }
      const type = has(c, 'type') ? c.type : 'key';
      if (!has(CONTROL_FIELDS, type)) {
        this.err(`${path}.type`, `unknown control type ${JSON.stringify(type)}; use one of: ${Object.keys(CONTROL_FIELDS).join(', ')}`);
        return;
      }
      this.fields(c, CONTROL_FIELDS[type], path);
      this.color(c, 'fill', path);
      this.color(c, 'ink', path);
      const x = this.integer(c, 'x', path, 0, WIDTH);
      const y = this.integer(c, 'y', path, 0, MAX_HEIGHT);
      if (type === 'key' || type === 'grid') {
        const shape = has(c, 'shape') ? c.shape : 'rounded';
        if (!REG.shapes.includes(shape)) this.err(`${path}.shape`, `'shape' must be one of: ${REG.shapes.join(', ')}`);
        this.integer(c, 'radius', path, 0, 200, false);
      }
      if (type === 'dpad' || type === 'wheel') {
        const outer = this.integer(c, 'outer', path, 40, WIDTH);
        const inner = this.integer(c, 'inner', path, 16, WIDTH);
        if (outer !== null && inner !== null && inner >= outer - 20) this.err(`${path}.inner`, "'inner' must be at least 20 smaller than 'outer'");
        for (const slot of COMPASS) {
          if (!has(c, slot)) continue;
          const info = this.key(c[slot], `${path}.${slot}`, true);
          if (x !== null && y !== null && outer && inner) {
            const mid = (outer + inner) / 4;
            const [dx, dy] = { up: [0, -mid], right: [mid, 0], down: [0, mid], left: [-mid, 0], center: [0, 0] }[slot];
            this.addKey(info, x + dx, y + dy);
          }
        }
        if (!COMPASS.some((slot) => has(c, slot))) this.err(path, `a ${type} needs at least one of: ${COMPASS.join(', ')}`);
        if (x !== null && y !== null && outer) this.unit(path, `the ${type}`, box(x, y, outer, outer), [x, y, outer / 2]);
        return;
      }
      const w = this.integer(c, 'w', path, 4, WIDTH);
      const h = this.integer(c, 'h', path, 4, MAX_HEIGHT);
      const geo = x !== null && y !== null && w !== null && h !== null;
      if (type === 'key') {
        const info = this.key(c, path);
        if (geo) {
          this.addKey(info, x, y);
          this.unit(path, info ? `key '${info.id}'` : 'this key', box(x, y, w, h), c.shape === 'circle' ? [x, y, Math.min(w, h) / 2] : null);
        }
        return;
      }
      if (type === 'grid') {
        const dx = this.integer(c, 'dx', path, 0, WIDTH);
        const dy = this.integer(c, 'dy', path, 0, MAX_HEIGHT);
        const columns = this.integer(c, 'columns', path, 1, 12);
        const keys = c.keys;
        if (!Array.isArray(keys) || keys.length < 1 || keys.length > 64) { this.err(`${path}.keys`, "'keys' must be a list of 1 to 64 keys"); return; }
        keys.forEach((k, i) => {
          const kpath = `${path}.keys[${i}]`;
          const info = this.key(k, kpath);
          if (!geo || dx === null || dy === null || columns === null) return;
          const cx = x + (i % columns) * dx;
          const cy = y + Math.floor(i / columns) * dy;
          this.addKey(info, cx, cy);
          this.unit(kpath, info ? `key '${info.id}'` : 'this key', box(cx, cy, w, h), c.shape === 'circle' ? [cx, cy, Math.min(w, h) / 2] : null);
        });
        return;
      }
      if (type === 'strip') {
        const keys = c.keys;
        if (!Array.isArray(keys) || keys.length < 1 || keys.length > 8) { this.err(`${path}.keys`, "'keys' must be a list of 1 to 8 keys"); return; }
        keys.forEach((k, i) => {
          const info = this.key(k, `${path}.keys[${i}]`);
          if (geo) this.addKey(info, x - w / 2 + (i + 0.5) * w / keys.length, y);
        });
      } else if (type === 'rocker') {
        for (const [slot, sign] of [['top', -1], ['bottom', 1]]) {
          if (!has(c, slot)) { this.err(`${path}.${slot}`, `a rocker needs '${slot}'`); continue; }
          const info = this.key(c[slot], `${path}.${slot}`);
          if (x !== null && y !== null && h !== null) this.addKey(info, x, y + sign * h / 4);
        }
      } else if (type === 'diamond') {
        const cw = this.integer(c, 'center_w', path, 8, WIDTH);
        const ch = this.integer(c, 'center_h', path, 8, MAX_HEIGHT);
        if (w !== null && h !== null && cw !== null && ch !== null && (cw >= w / 2 || ch >= h / 2)) {
          this.err(path, "'center_w' and 'center_h' must be less than half of 'w' and 'h'");
        }
        if (![...COMPASS, ...CORNERS].some((slot) => has(c, slot))) this.err(path, 'a diamond needs at least one key');
        const at = { up: [0, -0.3], right: [0.3, 0], down: [0, 0.3], left: [-0.3, 0], center: [0, 0], top_left: [-0.35, -0.35], top_right: [0.35, -0.35], bottom_right: [0.35, 0.35], bottom_left: [-0.35, 0.35] };
        for (const slot of [...COMPASS, ...CORNERS]) {
          if (!has(c, slot)) continue;
          const info = this.key(c[slot], `${path}.${slot}`, COMPASS.includes(slot));
          if (geo) this.addKey(info, x + at[slot][0] * w, y + at[slot][1] * h);
        }
      }
      if (geo) this.unit(path, `the ${type}`, box(x, y, w, h));
    }

    layout(doc) {
      if (!isObj(doc)) { this.err('', 'a layout must be a JSON object'); return; }
      this.fields(doc, ROOT_FIELDS, '');
      if (doc.format !== FORMAT) this.err('format', `'format' must be "${FORMAT}"`);
      if (doc.version !== 1) this.err('version', "'version' must be 1");
      this.string(doc, 'name', '', 48, true);
      this.string(doc, 'brand', '', 48);
      this.string(doc, 'model', '', 48);
      if (typeof doc.category !== 'string' || !has(REG.categories, doc.category)) {
        this.err('category', `'category' must be one of: ${Object.keys(REG.categories).join(', ')}`);
      }
      if (has(doc, 'theme') && doc.theme !== 'light' && doc.theme !== 'dark') this.err('theme', '\'theme\' must be "light" or "dark"');
      const size = doc.size;
      if (!Array.isArray(size) || size.length !== 2 || !size.every(isInt) || size[0] !== WIDTH || size[1] < MIN_HEIGHT || size[1] > MAX_HEIGHT) {
        this.err('size', `'size' must be [${WIDTH}, height] with a whole-number height from ${MIN_HEIGHT} to ${MAX_HEIGHT}`);
      } else {
        this.height = size[1];
      }
      const body = doc.body;
      if (!isObj(body)) {
        this.err('body', '\'body\' is required: {"radius": …, "fill": "#RRGGBB"}');
      } else {
        this.fields(body, ['radius', 'fill'], 'body');
        this.integer(body, 'radius', 'body', 0, 200);
        this.color(body, 'fill', 'body', true);
      }
      const controls = doc.controls;
      if (!Array.isArray(controls) || !controls.length) this.err('controls', "'controls' must be a non-empty list");
      else controls.forEach((c, i) => this.control(c, `controls[${i}]`));
      if (this.keys.length > MAX_KEYS) this.err('controls', `a layout holds at most ${MAX_KEYS} keys (this one has ${this.keys.length})`);
      this.decorations(doc);
      for (let i = 0; i < this.units.length; i++) {
        for (let j = i + 1; j < this.units.length; j++) {
          const a = this.units[i];
          const b = this.units[j];
          if (overlap(a, b)) this.err(b.path, `${b.name} overlaps ${a.name} (${a.path})`);
        }
      }
      if (this.keys.length && !this.errors.length) {
        const lowest = Math.max(...this.units.map((u) => u.box[3]));
        if (lowest < this.height * 0.6) this.warn('size', 'the lowest key is well above the bottom of the body: is the height right, or was the photo cropped?');
      }
    }

    decorations(doc) {
      const labels = has(doc, 'labels') ? doc.labels : [];
      if (!Array.isArray(labels) || labels.length > MAX_LABELS) {
        this.err('labels', `'labels' must be a list of at most ${MAX_LABELS} labels`);
      } else {
        labels.forEach((lab, i) => {
          const path = `labels[${i}]`;
          if (!isObj(lab)) { this.err(path, 'a label must be an object'); return; }
          this.fields(lab, ['x', 'y', 'text', 'size', 'color'], path);
          this.integer(lab, 'x', path, 0, WIDTH);
          this.integer(lab, 'y', path, 0, this.height);
          this.string(lab, 'text', path, 40, true);
          this.integer(lab, 'size', path, 6, 80, false);
          this.color(lab, 'color', path);
        });
      }
      const frames = has(doc, 'frames') ? doc.frames : [];
      if (!Array.isArray(frames) || frames.length > MAX_FRAMES) {
        this.err('frames', `'frames' must be a list of at most ${MAX_FRAMES} frames`);
      } else {
        frames.forEach((f, i) => {
          const path = `frames[${i}]`;
          if (!isObj(f)) { this.err(path, 'a frame must be an object'); return; }
          this.fields(f, ['x', 'y', 'w', 'h', 'radius', 'color'], path);
          for (const [name, hi] of [['x', WIDTH], ['y', this.height], ['w', WIDTH], ['h', this.height]]) this.integer(f, name, path, 0, hi);
          this.integer(f, 'radius', path, 0, 200, false);
          this.color(f, 'color', path);
        });
      }
      const notes = has(doc, 'notes') ? doc.notes : [];
      if (!Array.isArray(notes) || notes.length > MAX_NOTES || !notes.every((n) => typeof n === 'string' && len(n) <= 300)) {
        this.err('notes', `'notes' must be a list of at most ${MAX_NOTES} strings of up to 300 characters`);
      }
    }
  }

  /** Check a parsed layout: {errors, warnings, keys: [{id, label, x, y}]}. */
  function validate(doc) {
    const c = new Checker();
    c.layout(doc);
    return { errors: c.errors, warnings: c.warnings, keys: c.keys };
  }

  /** Parse layout text: {doc, errors}. Accepts a reply wrapped in a ```json fence. */
  function parse(text) {
    let t = String(text || '').trim();
    const fence = t.match(/^```[a-zA-Z]*\s*\n([\s\S]*?)\n```\s*$/);
    if (fence) t = fence[1];
    const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(t).length : t.length;
    if (bytes > MAX_BYTES) return { doc: null, errors: [{ path: '', message: `a layout must be at most ${MAX_BYTES} bytes (this one is ${bytes})` }] };
    try {
      return { doc: JSON.parse(t), errors: [] };
    } catch (e) {
      return { doc: null, errors: [{ path: '', message: `not valid JSON: ${e.message}` }] };
    }
  }

  /** Keys in reading order: rows top to bottom (keys within 24 units share a row), left to right. */
  function readingOrder(keys) {
    const sorted = [...keys].sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const k of sorted) {
      const row = rows[rows.length - 1];
      if (row && k.y - row[0].y <= 24) row.push(k); else rows.push([k]);
    }
    return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
  }

  /** The message a user pastes back to their AI when a layout fails the checks. */
  function fixupMessage(result) {
    const lines = result.errors.map((e) => `- ${e.path || '(whole file)'}: ${e.message}`);
    return 'The remote layout you made does not pass the IR Hub checks in remote-layout.md:\n'
      + lines.join('\n')
      + '\n\nPlease fix these problems and reply with the whole corrected JSON file only.';
  }

  /* ================================================================== drawing */

  const HUB = { body: '#12161d', bodyStroke: '#252c38', key: '#1d232e', keyStroke: '#2c3442', ink: '#e7ecf3', label: '#8a94a6' };
  const r1 = (n) => Math.round(n * 10) / 10;
  const okColor = (c) => (typeof c === 'string' && COLOR_RE.test(c) ? c : null);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function mix(a, b, t) {
    const A = rgb(a);
    const B = rgb(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  /** A colour key's own fill (red, green…) survives the hub look; greys and near-blacks don't. */
  function colourful(hex) {
    const [r, g, b] = rgb(hex);
    return Math.max(r, g, b) - Math.min(r, g, b) > 70;
  }

  function lum(hex) {
    const [r, g, b] = rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (!r) return `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}z`;
    return `M${r1(x + r)} ${r1(y)}H${r1(x + w - r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + w)} ${r1(y + r)}V${r1(y + h - r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + w - r)} ${r1(y + h)}H${r1(x + r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x)} ${r1(y + h - r)}V${r1(y + r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + r)} ${r1(y)}z`;
  }
  function ellipse(cx, cy, rx, ry) {
    return `M${r1(cx - rx)} ${r1(cy)}a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(2 * rx)} 0a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(-2 * rx)} 0z`;
  }
  function shapePath(shape, cx, cy, w, h, radius) {
    const x = cx - w / 2;
    const y = cy - h / 2;
    switch (shape) {
      case 'circle': { const r = Math.min(w, h) / 2; return ellipse(cx, cy, r, r); }
      case 'ellipse': return ellipse(cx, cy, w / 2, h / 2);
      case 'pill': return roundRect(x, y, w, h, Math.min(w, h) / 2);
      case 'rect': return roundRect(x, y, w, h, radius != null ? radius : 3);
      default: return roundRect(x, y, w, h, radius != null ? radius : Math.min(w, h) * 0.2);
    }
  }
  const P = (cx, cy, rad, deg) => [cx + rad * Math.cos(deg * Math.PI / 180), cy + rad * Math.sin(deg * Math.PI / 180)];
  function sector(cx, cy, R, r, a0, a1) {
    const [ox0, oy0] = P(cx, cy, R, a0);
    const [ox1, oy1] = P(cx, cy, R, a1);
    const [ix1, iy1] = P(cx, cy, r, a1);
    const [ix0, iy0] = P(cx, cy, r, a0);
    return `M${r1(ox0)} ${r1(oy0)}A${r1(R)} ${r1(R)} 0 0 1 ${r1(ox1)} ${r1(oy1)}L${r1(ix1)} ${r1(iy1)}A${r1(r)} ${r1(r)} 0 0 0 ${r1(ix0)} ${r1(iy0)}z`;
  }
  const poly = (pts) => 'M' + pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'z';

  /** Expand a valid layout's controls into drawable keys. */
  function expand(layout) {
    const keys = [];
    const push = (base, k, extra) => {
      if (!k) return;
      keys.push(Object.assign({
        id: k.id, icon: k.icon, text: k.text, fill: okColor(k.fill) || okColor(base.fill), ink: okColor(k.ink) || okColor(base.ink), font: k.font || base.font,
      }, extra));
    };
    for (const c of layout.controls) {
      const t = c.type || 'key';
      if (t === 'key') {
        push(c, c, { d: shapePath(c.shape, c.x, c.y, c.w, c.h, c.radius), cx: c.x, cy: c.y, w: c.w, h: c.h });
      } else if (t === 'grid') {
        c.keys.forEach((k, i) => {
          const cx = c.x + (i % c.columns) * c.dx;
          const cy = c.y + Math.floor(i / c.columns) * c.dy;
          push(c, k, { d: shapePath(c.shape, cx, cy, c.w, c.h, c.radius), cx, cy, w: c.w, h: c.h });
        });
      } else if (t === 'strip') {
        const n = c.keys.length;
        const x0 = c.x - c.w / 2;
        const y0 = c.y - c.h / 2;
        const y1 = y0 + c.h;
        const r = c.h / 2;
        const sw = c.w / n;
        c.keys.forEach((k, i) => {
          const a = x0 + i * sw;
          const b = a + sw;
          let d;
          if (n === 1) d = roundRect(x0, y0, c.w, c.h, r);
          else if (i === 0) d = `M${r1(a + r)} ${r1(y0)}H${r1(b)}V${r1(y1)}H${r1(a + r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(a + r)} ${r1(y0)}z`;
          else if (i === n - 1) d = `M${r1(a)} ${r1(y0)}H${r1(b - r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(b - r)} ${r1(y1)}H${r1(a)}z`;
          else d = roundRect(a, y0, sw, c.h, 0);
          push(c, k, { d, cx: a + sw / 2 + (i === 0 ? r * 0.15 : i === n - 1 ? -r * 0.15 : 0), cy: c.y, w: sw * 0.9, h: c.h, split: true });
        });
      } else if (t === 'rocker') {
        const x0 = c.x - c.w / 2;
        const x1 = x0 + c.w;
        const y0 = c.y - c.h / 2;
        const y1 = y0 + c.h;
        const r = c.w / 2;
        push(c, c.top, { d: `M${r1(x0)} ${r1(c.y)}V${r1(y0 + r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x1)} ${r1(y0 + r)}V${r1(c.y)}z`, cx: c.x, cy: (y0 + c.y) / 2, w: c.w, h: c.h / 2, split: true });
        push(c, c.bottom, { d: `M${r1(x0)} ${r1(c.y)}H${r1(x1)}V${r1(y1 - r)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(x0)} ${r1(y1 - r)}z`, cx: c.x, cy: (c.y + y1) / 2, w: c.w, h: c.h / 2, split: true });
      } else if (t === 'dpad' || t === 'wheel') {
        const R = c.outer / 2;
        const r = c.inner / 2;
        const mid = (R + r) / 2;
        const band = R - r;
        for (const [slot, ang] of [['right', 0], ['down', 90], ['left', 180], ['up', 270]]) {
          const [lx, ly] = P(c.x, c.y, mid, ang);
          push(c, c[slot], { d: sector(c.x, c.y, R, r, ang - 45, ang + 45), cx: lx, cy: ly, w: band * 0.95, h: band * 0.8, split: t === 'dpad', ring: t === 'wheel', chevron: slot });
        }
        const cr = r - (t === 'wheel' ? 6 : 3);
        push(c, c.center, { d: ellipse(c.x, c.y, cr, cr), cx: c.x, cy: c.y, w: cr * 2, h: cr * 2 });
      } else if (t === 'diamond') {
        const x0 = c.x - c.w / 2;
        const x1 = x0 + c.w;
        const y0 = c.y - c.h / 2;
        const y1 = y0 + c.h;
        const qx = c.w / 4;
        const qy = c.h / 4;
        const corner = (slot, pts, lx, ly, anchor) => push(c, c[slot], { d: poly(pts), cx: lx, cy: ly, w: c.w * 0.3, h: c.h * 0.17, split: true, anchor });
        corner('top_left', [[x0, y0], [c.x, y0], [x0, c.y]], x0 + 12, y0 + c.h * 0.08, 'start');
        corner('top_right', [[c.x, y0], [x1, y0], [x1, c.y]], x1 - 12, y0 + c.h * 0.08, 'end');
        corner('bottom_right', [[x1, c.y], [x1, y1], [c.x, y1]], x1 - 12, y1 - c.h * 0.08, 'end');
        corner('bottom_left', [[x0, c.y], [c.x, y1], [x0, y1]], x0 + 12, y1 - c.h * 0.08, 'start');
        const arm = (slot, pts, lx, ly) => push(c, c[slot], { d: poly(pts), cx: lx, cy: ly, w: c.w * 0.2, h: c.h * 0.2, split: true, chevron: slot });
        arm('up', [[c.x, c.y], [c.x - qx, c.y - qy], [c.x, y0], [c.x + qx, c.y - qy]], c.x, (y0 + c.y - c.center_h / 2) / 2);
        arm('right', [[c.x, c.y], [c.x + qx, c.y - qy], [x1, c.y], [c.x + qx, c.y + qy]], (x1 + c.x + c.center_w / 2) / 2, c.y);
        arm('down', [[c.x, c.y], [c.x + qx, c.y + qy], [c.x, y1], [c.x - qx, c.y + qy]], c.x, (y1 + c.y + c.center_h / 2) / 2);
        arm('left', [[c.x, c.y], [c.x - qx, c.y + qy], [x0, c.y], [c.x - qx, c.y - qy]], (x0 + c.x - c.center_w / 2) / 2, c.y);
        push(c, c.center, { d: roundRect(c.x - c.center_w / 2, c.y - c.center_h / 2, c.center_w, c.center_h, 4), cx: c.x, cy: c.y, w: c.center_w, h: c.center_h });
      }
    }
    return keys;
  }

  function el(tag, attrs, style) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, String(v));
    if (style) for (const [k, v] of Object.entries(style)) node.style.setProperty(k, String(v));
    return node;
  }

  function textBlock(text, cx, cy, w, h, ink, font, anchor) {
    const lines = String(text).split('\n');
    const longest = Math.max(...lines.map((l) => len(l)));
    let fs = font || Math.min(20, h * 0.34);
    fs = Math.max(7, Math.min(fs, (w * 0.86) / (Math.max(1, longest) * 0.6), (h * 0.84) / (lines.length * 1.12)));
    const lh = fs * 1.12;
    const top = cy - ((lines.length - 1) * lh) / 2;
    const t = el('text', { class: 'rk-text' }, Object.assign({ 'font-size': `${r1(fs)}px`, fill: ink }, anchor ? { 'text-anchor': anchor } : {}));
    lines.forEach((line, i) => {
      const span = el('tspan', { x: r1(cx), y: r1(top + i * lh) });
      span.textContent = line;
      t.append(span);
    });
    return t;
  }

  function iconAt(name, cx, cy, size, ink) {
    const g = el('g', { class: 'rk-icon', transform: `translate(${r1(cx - size / 2)} ${r1(cy - size / 2)}) scale(${r1(size / 24 * 100) / 100})` }, { stroke: ink, color: ink });
    for (const [tag, attrs] of ICONS[name] || []) g.append(el(tag, attrs));
    return g;
  }

  /**
   * Draw a layout that passed validate(). opts: {look: 'photo'|'hub', title, interactive, labels}.
   * Each key is a <g class="rk" data-key="id">; set its state with setKeyState().
   */
  function render(layout, opts) {
    const o = opts || {};
    const look = o.look === 'hub' ? 'hub' : 'photo';
    const [W, H] = layout.size;
    const bodyFill = look === 'hub' ? HUB.body : okColor(layout.body.fill) || '#2b2b2b';
    const dark = look === 'hub' ? true : layout.theme === 'dark' || lum(bodyFill) < 0.25;
    const keyFill = look === 'hub' ? HUB.key : dark ? mix(bodyFill, '#ffffff', 0.1) : mix(bodyFill, '#000000', 0.07);
    const keyStroke = look === 'hub' ? HUB.keyStroke : dark ? mix(bodyFill, '#ffffff', 0.2) : mix(bodyFill, '#000000', 0.16);
    const ink = look === 'hub' ? HUB.ink : dark ? '#eceef1' : '#2b2c2e';
    const pad = 8;
    const svg = el('svg', { class: `remote-svg is-${look}`, viewBox: `${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`, role: o.interactive ? 'group' : 'img', 'aria-label': o.title || layout.name });
    svg.append(el('path', { class: 'rk-body', d: roundRect(0, 0, W, H, layout.body.radius) }, { fill: bodyFill, stroke: look === 'hub' ? HUB.bodyStroke : mix(bodyFill, dark ? '#ffffff' : '#000000', 0.14) }));
    for (const f of layout.frames || []) {
      svg.append(el('path', { class: 'rk-frame', d: roundRect(f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, f.radius != null ? f.radius : 6) }, { stroke: look === 'hub' ? HUB.keyStroke : okColor(f.color) || keyStroke }));
    }
    const ticks = el('g', { class: 'rk-ticks' });
    for (const k of expand(layout)) {
      let fill = look === 'hub' ? (k.fill && !k.text && !k.icon && colourful(k.fill) ? k.fill : keyFill) : (k.fill || keyFill);
      if (k.ring && !k.fill) fill = look === 'hub' ? keyFill : mix(keyFill, bodyFill, 0.35);
      const kink = look === 'hub' ? HUB.ink : (k.ink || (k.fill ? (lum(k.fill) > 0.35 ? '#2b2c2e' : '#f3f4f6') : ink));
      const label = keyLabel(k.id, k.text || '');
      const g = el('g', { class: 'rk', 'data-key': k.id });
      if (o.interactive) {
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.setAttribute('aria-label', label);
      }
      g.append(el('path', { class: 'rk-halo', d: k.d }));
      g.append(el('path', { class: 'rk-shape', d: k.d }, { fill, stroke: k.split ? bodyFill : keyStroke, 'stroke-width': k.split ? 3 : 1.5 }));
      if (o.labels !== false) {
        const m = Math.min(k.w, k.h);
        if (k.icon && k.text) {
          g.append(iconAt(k.icon, k.cx, k.cy - m * 0.16, Math.min(30, m * 0.34), kink));
          g.append(textBlock(k.text, k.cx, k.cy + m * 0.24, k.w, k.h * 0.32, kink, k.font ? k.font * 0.8 : null));
        } else if (k.icon) {
          g.append(iconAt(k.icon, k.cx, k.cy, Math.min(34, m * 0.48), kink));
        } else if (k.text) {
          g.append(textBlock(k.text, k.cx, k.cy, k.w, k.h, kink, k.font, k.anchor));
        } else if (k.chevron && k.chevron !== 'center') {
          const chev = iconAt(k.chevron, k.cx, k.cy, Math.min(26, m * 0.42), kink);
          chev.style.setProperty('opacity', '0.55');
          g.append(chev);
        }
      }
      g.append(el('path', { class: 'rk-ring', d: k.d }));
      svg.append(g);
      const bx = k.anchor === 'start' ? k.cx - 4 : k.anchor === 'end' ? k.cx + 4 : k.cx + Math.min(k.w / 2 - 7, 34);
      const by = k.cy - Math.min(k.h / 2 - 7, 30);
      const tick = el('g', { class: 'rk-tick', 'data-key': k.id });
      tick.append(el('circle', { cx: r1(bx), cy: r1(by), r: 9 }, { stroke: bodyFill }));
      tick.append(el('path', { d: `M${r1(bx - 4)} ${r1(by)}l2.8 2.8 5-5.4` }));
      ticks.append(tick);
    }
    if (o.labels !== false) {
      for (const l of layout.labels || []) {
        const t = el('text', { class: 'rk-text rk-label', x: l.x, y: l.y }, { 'font-size': `${l.size || 16}px`, fill: look === 'hub' ? HUB.label : okColor(l.color) || ink, stroke: bodyFill });
        t.textContent = l.text;
        svg.append(t);
      }
    }
    svg.append(ticks);
    return svg;
  }

  /** States: '' (bound), off, todo, done, target, caught, dup, sending, ok, failed, broken. */
  function setKeyState(svg, id, state) {
    for (const node of svg.querySelectorAll(`[data-key="${id}"]`)) {
      if (state) node.setAttribute('data-state', state); else node.removeAttribute('data-state');
    }
  }

  const api = { FORMAT, MAX_BYTES, ICONS, setRegistry, registry: () => REG, validate, parse, render, setKeyState, keyLabel, readingOrder, fixupMessage, expand };
  root.IRRemote = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
