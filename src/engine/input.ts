const BLOCK_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * Keyboard and mouse-button state, with per-physics-step "just pressed" edges.
 * Mouse buttons appear as the codes Mouse0 (left) and Mouse2 (right), and only
 * count while the pointer is locked, so the click that starts play is ignored.
 */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('mousedown', (e) => {
      if (!document.pointerLockElement) return;
      this.down.add(`Mouse${e.button}`);
      this.pressed.add(`Mouse${e.button}`);
    });
    window.addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Hold a key down from an on-screen control. */
  press(code: string) {
    if (this.down.has(code)) return;
    this.down.add(code);
    this.pressed.add(code);
  }

  release(code: string) {
    this.down.delete(code);
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  wasPressed(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  /** Clear edges once a physics step has had the chance to see them. */
  endStep() {
    this.pressed.clear();
  }
}
