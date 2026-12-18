import type { Goal } from '../systems/rapsheet';
import { COMBO_WINDOW } from '../systems/score';

const el = (id: string) => document.getElementById(id)!;

/** Everything drawn over the game. Each setter only touches the DOM on change. */
export class Hud {
  private score = el('score');
  private best = el('best');
  private combo = el('combo');
  private comboText = el('combo-text');
  private comboBar = el('combo-bar');
  private bellyFill = el('belly-fill');
  private bellyLabel = el('belly-label');
  private noiseFill = el('noise-fill');
  private noiseLabel = el('noise-label');
  private clockTime = el('clock-time');
  private clockNote = el('clock-note');
  private feedBox = el('feed');
  private goals = el('goals');
  private goalsTitle = el('goals-title');
  private goalsMore = el('goals-more');
  private toastBox = el('toast');
  private prompt = el('prompt');
  private hint = el('hint');
  private shown: Record<string, string | number> = {};

  private changed(key: string, value: string | number) {
    if (this.shown[key] === value) return false;
    this.shown[key] = value;
    return true;
  }

  setScore(total: number, best: number) {
    if (this.changed('score', total)) this.score.textContent = total.toLocaleString();
    if (this.changed('best', best)) this.best.textContent = best > 0 ? `Best ${best.toLocaleString()}` : '';
  }

  setCombo(multiplier: number, secondsLeft: number) {
    const active = multiplier > 1 && secondsLeft > 0;
    if (this.changed('comboOn', active ? 1 : 0)) this.combo.hidden = !active;
    if (!active) return;
    if (this.changed('comboText', multiplier)) {
      this.comboText.textContent = `×${multiplier} combo`;
      // Restart the pop animation.
      this.comboText.classList.remove('pop');
      void this.comboText.offsetWidth;
      this.comboText.classList.add('pop');
    }
    const pct = Math.round((secondsLeft / COMBO_WINDOW) * 100);
    if (this.changed('comboBar', pct)) this.comboBar.style.width = `${pct}%`;
  }

  setBelly(level: number) {
    const pct = Math.round(level * 100);
    if (!this.changed('belly', pct)) return;
    this.bellyFill.style.width = `${pct}%`;
    // Digestion starts at once, so "stuffed" covers the top of the bar.
    const stuffed = pct >= 90;
    this.bellyFill.classList.toggle('full', stuffed);
    this.bellyLabel.textContent = stuffed ? 'Belly — stuffed!' : 'Belly';
  }

  setNoise(level: number, status: string) {
    const pct = Math.round(level * 100);
    if (this.changed('noise', pct)) {
      this.noiseFill.style.width = `${pct}%`;
      this.noiseFill.classList.toggle('loud', pct >= 50);
      this.noiseFill.classList.toggle('full', pct >= 90);
    }
    if (this.changed('noiseStatus', status)) this.noiseLabel.textContent = `Noise — ${status.toLowerCase()}`;
  }

  setClock(time: string, note: string, urgent: boolean) {
    if (this.changed('clock', time)) this.clockTime.textContent = time;
    if (this.changed('clockNote', note)) this.clockNote.textContent = note;
    if (this.changed('clockUrgent', urgent ? 1 : 0)) this.clockTime.classList.toggle('urgent', urgent);
  }

  /** A line in the scrolling score feed. */
  feed(text: string, points: number, big = false) {
    const line = document.createElement('div');
    line.className = big ? 'feed-line big' : 'feed-line';
    line.textContent = `+${points}  ${text}`;
    this.feedBox.prepend(line);
    while (this.feedBox.children.length > 6) this.feedBox.lastChild!.remove();
    line.addEventListener('animationend', () => line.remove());
  }

  /** A banner for big moments. */
  toast(title: string, subtitle: string) {
    this.toastBox.innerHTML = '';
    const t = document.createElement('div');
    t.className = 'toast-title';
    t.textContent = title;
    const s = document.createElement('div');
    s.className = 'toast-sub';
    s.textContent = subtitle;
    this.toastBox.append(t, s);
    this.toastBox.classList.remove('show');
    void this.toastBox.offsetWidth;
    this.toastBox.classList.add('show');
  }

  /** Show every goal, or just the next few still to do. */
  goalsExpanded = false;

  toggleGoals() {
    this.goalsExpanded = !this.goalsExpanded;
  }

  setGoals(goals: { goal: Goal; done: boolean; progress: number }[]) {
    const key = `${this.goalsExpanded}|` + goals.map((g) => `${g.goal.id}:${g.done ? 'x' : g.progress}`).join(',');
    if (!this.changed('goals', key)) return;
    const done = goals.filter((g) => g.done).length;
    this.goalsTitle.textContent = `Rap sheet ${done}/${goals.length}`;
    this.goals.innerHTML = '';
    const shown = this.goalsExpanded ? goals : goals.filter((g) => !g.done).slice(0, 5);
    for (const { goal, done, progress } of shown) {
      const li = document.createElement('li');
      if (done) li.className = 'done';
      const target = goal.target ?? 1;
      const count = target > 1 && !done ? ` (${progress}/${target})` : '';
      li.textContent = `${goal.description}${count}`;
      li.title = goal.title;
      this.goals.append(li);
    }
    this.goalsMore.textContent = this.goalsExpanded ? 'Show less' : 'Show all';
  }

  setPrompt(text: string) {
    if (this.changed('prompt', text)) this.prompt.textContent = text;
  }

  setHint(text: string) {
    if (this.changed('hint', text)) this.hint.textContent = text;
  }
}
