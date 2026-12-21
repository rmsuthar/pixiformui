/**
 * pixiformui/signature: canvas signature pad control (`{ type: 'signature' }`).
 *
 * Separate subpath export so forms without signatures stay lean. Importing this module
 * registers the `'signature'` field type for declarative configs and `<pixi-form>`.
 *
 *   import { mountPixiForm } from 'pixiformui';
 *   import { signatureField } from 'pixiformui/signature';
 *
 *   mountPixiForm(host, {
 *     fields: [
 *       { type: 'text', name: 'name', label: 'Full name', required: true },
 *       signatureField({ name: 'signature', label: 'Signature', required: true }),
 *     ],
 *     onSubmit: async (values) => ({ ok: true }),
 *   });
 */
import {
  Container,
  Control,
  Graphics,
  Rectangle,
  Text,
  registerFieldType,
  type ControlOptions,
  type FederatedPointerEvent,
  type FieldConfig,
  type FormUI,
} from './index';

export interface SignaturePoint {
  x: number;
  y: number;
  /** Milliseconds since stroke start. */
  t: number;
}

export type SignatureStroke = readonly SignaturePoint[];
export type SignatureFormat = 'svg' | 'png' | 'json';

export interface SignaturePadOptions extends ControlOptions<string> {
  /** Height of the signature box in CSS pixels. Default 140. */
  height?: number;
  /** Stroke thickness in CSS pixels. Default 2.2. */
  penWidth?: number;
  /** Ink colour as 24-bit RGB (e.g. `0x111827`). Default follows the theme's text colour. */
  penColor?: number;
  /** Format returned by `getValue()` and `form.serialize()`. Default `'svg'`. */
  format?: SignatureFormat;
  /** Initial signature (`''`, SVG from `toSvg()`, or JSON stroke data). */
  value?: string;
  /** Hint shown while empty. Default `'Sign here'`. */
  placeholder?: string;
  /** Canvas CSS background colour used by `toDataURL()` / `format: 'png'`. Transparent by default. */
  backgroundColor?: string;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const hexColor = (c: number): string => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;

/** Renders smooth quadratic SVG path data (`d` attribute) for one stroke. */
function strokeToPath(stroke: SignatureStroke): string {
  const n = stroke.length;
  if (n === 0) return '';
  if (n === 1) return `M${r2(stroke[0].x)} ${r2(stroke[0].y)}l0.01 0`;
  if (n === 2) return `M${r2(stroke[0].x)} ${r2(stroke[0].y)}L${r2(stroke[1].x)} ${r2(stroke[1].y)}`;
  let d = `M${r2(stroke[0].x)} ${r2(stroke[0].y)}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = r2((stroke[i].x + stroke[i + 1].x) / 2);
    const my = r2((stroke[i].y + stroke[i + 1].y) / 2);
    d += `Q${r2(stroke[i].x)} ${r2(stroke[i].y)} ${mx} ${my}`;
  }
  const last = stroke[n - 1];
  return `${d}L${r2(last.x)} ${r2(last.y)}`;
}

/** Converts signature strokes into a compact, self-contained `<svg>` string (empty string if unsigned). */
export function strokesToSvg(
  strokes: readonly SignatureStroke[],
  width: number,
  height: number,
  options: { penColor?: string | number; penWidth?: number } = {},
): string {
  const nonEmpty = strokes.filter((s) => s.length > 0);
  if (!nonEmpty.length) return '';
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const rawColor = options.penColor ?? '#111827';
  const stroke = typeof rawColor === 'number' ? hexColor(rawColor) : String(rawColor);
  const strokeWidth = r2(Math.max(0.5, options.penWidth ?? 2.2));
  const paths = nonEmpty
    .map((s) => `<path d="${strokeToPath(s)}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

/** Parses strokes back from SVG created by `strokesToSvg()` or JSON created by `toJSON()`. */
export function parseSignatureValue(value: string): { strokes: SignaturePoint[][]; width?: number; height?: number } | null {
  const trimmed = value.trim();
  if (!trimmed) return { strokes: [] };
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { width?: unknown; height?: unknown; strokes?: unknown };
      if (!Array.isArray(parsed.strokes)) return null;
      const strokes = parsed.strokes
        .filter((s): s is SignaturePoint[] => Array.isArray(s) && s.length > 0)
        .map((s) =>
          s
            .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
            .map((p) => ({ x: Number(p.x), y: Number(p.y), t: Number.isFinite(Number(p.t)) ? Number(p.t) : 0 })),
        )
        .filter((s) => s.length > 0);
      return {
        strokes,
        width: Number.isFinite(Number(parsed.width)) ? Number(parsed.width) : undefined,
        height: Number.isFinite(Number(parsed.height)) ? Number(parsed.height) : undefined,
      };
    } catch {
      return null;
    }
  }
  if (!trimmed.startsWith('<svg')) return null;
  const vb = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(trimmed);
  const strokes: SignaturePoint[][] = [];
  for (const m of trimmed.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)) {
    const d = m[1];
    const pts: SignaturePoint[] = [];
    for (const cmd of d.matchAll(/([MQL])\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)(?:\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?))?/g)) {
      const x = Number(cmd[2]);
      const y = Number(cmd[3]);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y, t: pts.length * 16 });
      if (cmd[4] !== undefined && cmd[5] !== undefined) {
        const x2 = Number(cmd[4]);
        const y2 = Number(cmd[5]);
        if (Number.isFinite(x2) && Number.isFinite(y2)) pts.push({ x: x2, y: y2, t: pts.length * 16 });
      }
    }
    if (pts.length) strokes.push(pts);
  }
  if (!strokes.length) return null;
  return {
    strokes,
    width: vb ? Number(vb[1]) : undefined,
    height: vb ? Number(vb[2]) : undefined,
  };
}

/**
 * Interactive handwritten signature pad rendered directly on the PixiFormUI canvas.
 *
 * - Draws smooth quadratic Bézier ink strokes with mouse, touch, or stylus.
 * - Captures pointer drag so mobile touch signing never scrolls the host page.
 * - Supports Undo (`Ctrl+Z`/`Cmd+Z`) and Clear (`Backspace`/`Delete`) buttons and shortcuts.
 * - Returns `''` when unsigned, or SVG / PNG data URL / stroke JSON based on `format`.
 */
export class SignaturePad extends Control<string> {
  private readonly padHeight: number;
  private readonly penWidth: number;
  private readonly customPenColor?: number;
  private readonly format: SignatureFormat;
  private readonly placeholder: string;
  private readonly backgroundColor?: string;

  private strokes: SignaturePoint[][] = [];
  private activeStroke: SignaturePoint[] | null = null;
  private activePointerId: number | null = null;
  private strokeStartMs = 0;
  private padWidth: number;

  private readonly releaseTouch: () => void;
  private readonly bg = new Graphics();
  private readonly guide = new Graphics();
  private readonly ink = new Graphics();
  private readonly placeholderText: Text;
  private readonly undoBtn = new Container();
  private readonly undoText: Text;
  private readonly clearBtn = new Container();
  private readonly clearText: Text;

  constructor(ui: FormUI, opts: SignaturePadOptions) {
    super(ui, opts);
    this.padHeight = Math.max(88, Math.round(opts.height ?? 140));
    this.penWidth = Math.max(0.5, opts.penWidth ?? 2.2);
    this.customPenColor = opts.penColor;
    this.format = opts.format ?? 'svg';
    this.placeholder = opts.placeholder ?? 'Sign here';
    this.backgroundColor = opts.backgroundColor;
    this.padWidth = this._width;

    this.placeholderText = new Text({ text: this.placeholder, style: this.textStyle('helper') });
    this.undoText = new Text({ text: 'Undo', style: this.textStyle('helper') });
    this.clearText = new Text({ text: 'Clear', style: this.textStyle('helper') });

    this.undoBtn.addChild(this.undoText);
    this.undoBtn.eventMode = 'static';
    this.undoBtn.cursor = 'pointer';
    this.clearBtn.addChild(this.clearText);
    this.clearBtn.eventMode = 'static';
    this.clearBtn.cursor = 'pointer';

    this.bindActionButton(this.undoBtn, () => {
      if (this.undo()) this.ui.announcer.announce('Last stroke undone.');
    });
    this.bindActionButton(this.clearBtn, () => {
      if (!this.isEmpty()) {
        this.clear();
        this.ui.announcer.announce('Signature cleared.');
      }
    });

    this.body.addChild(this.bg, this.guide, this.placeholderText, this.ink, this.undoBtn, this.clearBtn);
    // Signing is a drag, not a scroll: claim touches that start on the pad for its whole
    // lifetime, so the browser never takes the gesture over to scroll the page (which
    // would cancel the pointer mid-stroke). Released in destroy().
    this.releaseTouch = ui.ownTouch(this.body);
    this.body.eventMode = 'static';
    this.body.cursor = this._enabled ? 'crosshair' : 'not-allowed';

    this.body.on('pointerdown', this.onDown, this);
    this.body.on('globalpointermove', this.onMove, this);
    this.body.on('pointerup', this.onUp, this);
    this.body.on('pointerupoutside', this.onUp, this);
    this.body.on('pointerover', () => ((this._hovered = true), this.drawFrame()));
    this.body.on('pointerout', () => ((this._hovered = false), this.drawFrame()));
    ui.on('gesturecancel', this.onCancel, this);

    if (opts.value) {
      const parsed = parseSignatureValue(opts.value);
      if (parsed?.strokes.length) this.strokes = parsed.strokes;
    }

    this.redraw();
  }

  private bindActionButton(btn: Container, onTap: () => void): void {
    btn.on('pointerdown', (e: FederatedPointerEvent) => {
      e.stopPropagation();
      this.claimFocus();
    });
    btn.on('pointertap', (e: FederatedPointerEvent) => {
      e.stopPropagation();
      if (this.ui.focus.gestureMoved || !this._enabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      onTap();
    });
  }

  getValue(): string {
    if (this.isEmpty()) return '';
    if (this.format === 'json') return this.toJSON();
    if (this.format === 'png') return this.toDataURL('image/png') || this.toSvg();
    return this.toSvg();
  }

  setValue(value: string, emit = true): void {
    const str = typeof value === 'string' ? value : '';
    if (!str.trim()) {
      if (this.strokes.length === 0) return;
      this.strokes = [];
      this.activeStroke = null;
      this.drawInk();
      this.drawFrame();
      this.ui.focus.sync(this);
      this.commitChange(emit);
      return;
    }
    const parsed = parseSignatureValue(str);
    if (!parsed) return;
    const sx = parsed.width && parsed.width > 0 ? this._width / parsed.width : 1;
    const sy = parsed.height && parsed.height > 0 ? this.padHeight / parsed.height : 1;
    this.strokes = parsed.strokes.map((s) =>
      s.map((p) => ({
        x: Math.min(this._width - 4, Math.max(4, p.x * sx)),
        y: Math.min(this.padHeight - 4, Math.max(4, p.y * sy)),
        t: p.t,
      })),
    );
    this.padWidth = this._width;
    this.activeStroke = null;
    this.drawInk();
    this.drawFrame();
    this.ui.focus.sync(this);
    this.commitChange(emit);
  }

  isEmpty(): boolean {
    return this.strokes.length === 0 && !this.activeStroke?.length;
  }

  reset(): void {
    this.strokes = [];
    this.activeStroke = null;
    this.activePointerId = null;
    this.touched = false;
    this.setError(null);
    this.redraw();
  }

  /** Clears all signature strokes and emits a change if non-empty. */
  clear(): void {
    if (this.isEmpty()) return;
    this.strokes = [];
    this.activeStroke = null;
    this.touched = true;
    this.drawInk();
    this.drawFrame();
    this.ui.focus.sync(this);
    this.commitChange(true);
  }

  /** Removes the most recent stroke. Returns `true` if a stroke was removed. */
  undo(): boolean {
    if (!this.strokes.length || !this._enabled) return false;
    this.strokes.pop();
    this.touched = true;
    this.drawInk();
    this.drawFrame();
    this.ui.focus.sync(this);
    this.commitChange(true);
    return true;
  }

  /** Returns copies of all committed strokes in pad pixels. */
  getStrokes(): SignatureStroke[] {
    return this.strokes.map((s) => s.map((p) => ({ ...p })));
  }

  /** Replaces the signature with explicit vector strokes. */
  setStrokes(strokes: readonly SignatureStroke[], emit = true): void {
    this.strokes = strokes
      .filter((s) => s.length > 0)
      .map((s) => s.map((p) => ({ x: Number(p.x), y: Number(p.y), t: Number(p.t || 0) })));
    this.padWidth = this._width;
    this.activeStroke = null;
    this.drawInk();
    this.drawFrame();
    this.ui.focus.sync(this);
    this.commitChange(emit);
  }

  /** Serializes strokes as an `<svg>` string (`''` when empty). */
  toSvg(): string {
    const color = this.customPenColor ?? this.theme.colors.text;
    return strokesToSvg(this.strokes, this._width, this.padHeight, { penColor: color, penWidth: this.penWidth });
  }

  /** Serializes strokes as JSON (`''` when empty). */
  toJSON(): string {
    if (!this.strokes.length) return '';
    return JSON.stringify({
      width: Math.round(this._width),
      height: this.padHeight,
      strokes: this.strokes.map((s) => s.map((p) => ({ x: r2(p.x), y: r2(p.y), t: Math.round(p.t) }))),
    });
  }

  /** Renders the signature onto an offscreen 2× canvas and returns a data URL (`''` if empty or headless). */
  toDataURL(type: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png', quality?: number): string {
    if (!this.strokes.length || typeof document === 'undefined') return '';
    const canvas = document.createElement('canvas');
    const scale = 2;
    canvas.width = Math.max(1, Math.round(this._width * scale));
    canvas.height = Math.max(1, Math.round(this.padHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.scale(scale, scale);
    if (this.backgroundColor) {
      ctx.fillStyle = this.backgroundColor;
      ctx.fillRect(0, 0, this._width, this.padHeight);
    }
    ctx.strokeStyle = hexColor(this.customPenColor ?? this.theme.colors.text);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = this.penWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of this.strokes) {
      if (stroke.length === 1) {
        ctx.beginPath();
        ctx.arc(stroke[0].x, stroke[0].y, this.penWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      if (stroke.length === 2) {
        ctx.lineTo(stroke[1].x, stroke[1].y);
      } else {
        for (let i = 1; i < stroke.length - 1; i++) {
          const mx = (stroke[i].x + stroke[i + 1].x) / 2;
          const my = (stroke[i].y + stroke[i + 1].y) / 2;
          ctx.quadraticCurveTo(stroke[i].x, stroke[i].y, mx, my);
        }
        const last = stroke[stroke.length - 1];
        ctx.lineTo(last.x, last.y);
      }
      ctx.stroke();
    }
    return canvas.toDataURL(type, quality);
  }

  override wipe(): void {
    this.strokes = [];
    this.activeStroke = null;
    this.activePointerId = null;
  }

  protected override enabledCursor(): string {
    return 'crosshair';
  }

  override ariaRole(): string {
    return 'application';
  }

  override ariaState(): Record<string, string | null> {
    return {
      ...super.ariaState(),
      'aria-roledescription': 'signature pad',
    };
  }

  override activate(): void {
    this.ui.announcer.announce('Draw your signature with pointer or touch. Press Delete to clear or Control+Z to undo.');
  }

  override handleKeyDown(e: KeyboardEvent): boolean {
    if (!this._enabled) return false;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!this.isEmpty()) {
        this.clear();
        this.ui.announcer.announce('Signature cleared.');
      }
      return true;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (this.undo()) this.ui.announcer.announce('Last stroke undone.');
      return true;
    }
    return false;
  }

  private clampPoint(e: FederatedPointerEvent): SignaturePoint {
    const p = e.getLocalPosition(this.body);
    return {
      x: Math.min(this._width - 4, Math.max(4, p.x)),
      y: Math.min(this.padHeight - 4, Math.max(4, p.y)),
      t: Math.max(0, Date.now() - this.strokeStartMs),
    };
  }

  private onDown(e: FederatedPointerEvent): void {
    this.claimFocus();
    if (!this._enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.activePointerId = e.pointerId;
    this.ui.focus.pointerCaptured = true;
    this.strokeStartMs = Date.now();
    this.activeStroke = [this.clampPoint(e)];
    this.drawInk();
    this.drawFrame();
  }

  private onMove(e: FederatedPointerEvent): void {
    if (!this.activeStroke || e.pointerId !== this.activePointerId) return;
    const pt = this.clampPoint(e);
    const prev = this.activeStroke[this.activeStroke.length - 1];
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    if (dx * dx + dy * dy < 2.25) return;
    this.activeStroke.push(pt);
    this.drawInk();
  }

  private onUp(e: FederatedPointerEvent): void {
    if (!this.activeStroke || (e.pointerId !== undefined && e.pointerId !== this.activePointerId)) return;
    this.strokes.push(this.activeStroke);
    this.activeStroke = null;
    this.activePointerId = null;
    this.ui.focus.pointerCaptured = false;
    this.touched = true;
    this.drawInk();
    this.drawFrame();
    this.ui.focus.sync(this);
    this.commitChange(true);
  }

  private onCancel(): void {
    if (!this.activeStroke) return;
    this.activeStroke = null;
    this.activePointerId = null;
    this.ui.focus.pointerCaptured = false;
    this.drawInk();
    this.drawFrame();
  }

  protected bodyHeight(): number {
    return this.padHeight;
  }

  protected drawBody(): void {
    if (!this.bg) return;
    if (this.padWidth > 20 && this._width > 20 && Math.abs(this._width - this.padWidth) > 1 && this.strokes.length) {
      const scale = this._width / this.padWidth;
      for (const stroke of this.strokes) {
        for (const p of stroke) p.x = Math.min(this._width - 4, Math.max(4, p.x * scale));
      }
    }
    this.padWidth = this._width;
    this.drawFrame();
    this.drawInk();
  }

  private drawFrame(): void {
    const t = this.theme;
    const c = t.colors;
    const w = this._width;
    const h = this.padHeight;
    const r = t.radius;
    const bw = this._focused || this.hasErrorState ? Math.max(1.5, t.borderWidth) : t.borderWidth;
    const borderColor = !this._enabled
      ? c.border
      : this.hasErrorState
        ? c.error
        : this._focused
          ? c.borderFocus
          : this._hovered
            ? c.borderHover
            : c.border;

    this.bg
      .clear()
      .roundRect(0, 0, w, h, r)
      .fill(this._enabled ? c.surface : c.surfaceDisabled)
      .stroke({ width: bw, color: borderColor, alignment: 1 });

    const rtl = this.ui.rtl;
    const baseY = h - 28;
    const x0 = 16;
    const x1 = Math.max(x0 + 20, w - 16);
    this.guide
      .clear()
      .moveTo(x0, baseY)
      .lineTo(x1, baseY)
      .stroke({ width: 1, color: c.border, alpha: 0.7 });

    // Small "×" baseline anchor mark
    const mx = rtl ? x1 - 7 : x0;
    this.guide
      .moveTo(mx, baseY - 12)
      .lineTo(mx + 7, baseY - 5)
      .moveTo(mx + 7, baseY - 12)
      .lineTo(mx, baseY - 5)
      .stroke({ width: 1.3, color: c.textMuted, alpha: 0.75, cap: 'round' });

    const empty = this.isEmpty();
    this.placeholderText.visible = empty;
    this.placeholderText.text = this.placeholder;
    this.placeholderText.style = this.textStyle('helper', c.textMuted);
    this.placeholderText.position.set(
      rtl ? Math.max(x0, x1 - 14 - this.placeholderText.width) : x0 + 14,
      Math.round(baseY - this.placeholderText.height - 2),
    );

    const showActions = !empty && this._enabled;
    this.undoBtn.visible = showActions && this.strokes.length > 0;
    this.clearBtn.visible = showActions;
    if (showActions) {
      this.clearText.style = this.textStyle('helper', c.primary);
      this.undoText.style = this.textStyle('helper', c.textMuted);
      const padX = 12;
      const topY = 8;
      if (rtl) {
        this.clearBtn.position.set(padX, topY);
        this.undoBtn.position.set(Math.round(padX + this.clearText.width + 14), topY);
      } else {
        this.clearBtn.position.set(Math.round(w - padX - this.clearText.width), topY);
        this.undoBtn.position.set(Math.round(this.clearBtn.x - 14 - this.undoText.width), topY);
      }
      this.clearBtn.hitArea = new Rectangle(-6, -4, this.clearText.width + 12, this.clearText.height + 8);
      this.undoBtn.hitArea = new Rectangle(-6, -4, this.undoText.width + 12, this.undoText.height + 8);
    }

    this.drawFocus(0, 0, w, h, r);
    this.body.hitArea = new Rectangle(0, 0, w, h);
  }

  private drawInk(): void {
    const c = this.theme.colors;
    const color = !this._enabled ? c.textDisabled : (this.customPenColor ?? c.text);
    const g = this.ink.clear();
    const all = this.activeStroke ? [...this.strokes, this.activeStroke] : this.strokes;
    for (const s of all) {
      if (s.length === 0) continue;
      if (s.length === 1) {
        g.circle(s[0].x, s[0].y, this.penWidth / 2).fill(color);
        continue;
      }
      g.moveTo(s[0].x, s[0].y);
      if (s.length === 2) {
        g.lineTo(s[1].x, s[1].y);
      } else {
        for (let i = 1; i < s.length - 1; i++) {
          const mx = (s[i].x + s[i + 1].x) / 2;
          const my = (s[i].y + s[i + 1].y) / 2;
          g.quadraticCurveTo(s[i].x, s[i].y, mx, my);
        }
        const last = s[s.length - 1];
        g.lineTo(last.x, last.y);
      }
      g.stroke({ width: this.penWidth, color, cap: 'round', join: 'round' });
    }
  }

  override destroy(options?: Parameters<Control<string>['destroy']>[0]): void {
    this.releaseTouch();
    this.ui.off('gesturecancel', this.onCancel, this);
    super.destroy(options);
  }
}

// Register `{ type: 'signature', … }` for declarative configs & <pixi-form>.
registerFieldType('signature', (ui, opts) => new SignaturePad(ui, opts as unknown as SignaturePadOptions));

/** Declarative field helper for `mountPixiForm` (supports `row` and `showIf`). */
export function signatureField(
  opts: SignaturePadOptions & { row?: string; showIf?: Extract<FieldConfig, { type: 'text' }>['showIf'] },
): FieldConfig {
  const { row, showIf, ...options } = opts;
  return {
    type: 'custom',
    create: (ui: FormUI) => new SignaturePad(ui, options),
    ...(row ? { row } : {}),
    ...(showIf ? { showIf } : {}),
  } as FieldConfig;
}
