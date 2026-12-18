import type { Score, ScoreEvent } from './score';

export interface Goal {
  id: string;
  title: string;
  description: string;
  /** How many times the thing must happen; 1 if omitted. */
  target?: number;
}

/** The rap sheet so far. */
export const GOALS: Goal[] = [
  { id: 'first-bite', title: 'First Bite', description: 'Eat a piece of trash' },
  { id: 'timber', title: 'Timber!', description: 'Knock over a bin' },
  { id: 'rip-and-tear', title: 'Rip and Tear', description: 'Tear open 3 trash bags', target: 3 },
  { id: 'roof-rat', title: 'Roof Rat', description: 'Get onto the shed roof' },
  { id: 'chain-reaction', title: 'Chain Reaction', description: 'Reach a ×5 combo' },
  { id: 'stuffed', title: 'Stuffed', description: 'Fill your belly' },
  { id: 'kitchen', title: 'Breaking and Entering', description: 'Get into the kitchen' },
  { id: 'dumpster', title: 'Dumpster Diver', description: 'Climb into the dumpster' },
  { id: 'swept', title: 'Swept Off Your Feet', description: 'Get swept by the broom' },
  { id: 'strike', title: 'Strike!', description: 'Bowl over the homeowner' },
  { id: 'street', title: 'Hit the Street', description: 'Get out of the yard' },
  { id: 'kerb-crawler', title: 'Kerb Crawler', description: 'Knock over 4 bins on the street', target: 4 },
  { id: 'roadkill', title: 'Did Not Look Both Ways', description: 'Get hit by the garbage truck' },
  { id: 'hitchhiker', title: 'Hitchhiker', description: 'Ride the garbage truck' },
  { id: 'night-shift', title: 'Clocked Out', description: 'See a Night Shift through to sunrise' },
  { id: 'cake', title: 'Many Happy Returns', description: 'Eat the birthday cake' },
  { id: 'fridge', title: 'Midnight Snack', description: 'Open the fridge' },
  { id: 'cord', title: 'Snap!', description: 'Bite through a bungee cord' },
  { id: 'shed', title: 'Shed Head', description: 'Break into the shed' },
  { id: 'dog-treat', title: 'Good Dog', description: 'Distract the dog with food' },
  { id: 'glutton', title: 'Bottomless', description: 'Eat 25 pieces of trash in one go', target: 25 },
  { id: 'roadworks', title: 'Roadworks', description: 'Knock about all 4 traffic cones', target: 4 },
  { id: 'menace', title: 'Menace', description: 'Score 5,000 in a Night Shift' },
  { id: 'nothing-left', title: 'Beat the Truck', description: 'Leave nothing standing for the truck' },
];

const GOAL_BONUS = 150;

/** Tracks the rap-sheet goals. Completed goals persist between sessions. */
export class RapSheet {
  private done: Set<string>;
  private progress = new Map<string, number>();
  private listeners: ((goal: Goal) => void)[] = [];

  constructor(
    private score: Score,
    completed: string[],
  ) {
    this.done = new Set(completed);
    score.onEvent((e) => this.onScore(e));
  }

  onComplete(listener: (goal: Goal) => void) {
    this.listeners.push(listener);
  }

  get completed(): string[] {
    return [...this.done];
  }

  isDone(id: string) {
    return this.done.has(id);
  }

  progressOf(goal: Goal) {
    return this.done.has(goal.id) ? (goal.target ?? 1) : (this.progress.get(goal.id) ?? 0);
  }

  /** Report that a goal's condition happened once. */
  advance(id: string) {
    if (this.done.has(id)) return;
    const goal = GOALS.find((g) => g.id === id);
    if (!goal) return;
    const n = (this.progress.get(id) ?? 0) + 1;
    this.progress.set(id, n);
    if (n < (goal.target ?? 1)) return;
    this.done.add(id);
    this.score.bonus('goal', `Rap sheet: ${goal.title}`, GOAL_BONUS);
    for (const l of this.listeners) l(goal);
  }

  private onScore(e: ScoreEvent) {
    if (e.kind === 'eat') {
      this.advance('first-bite');
      this.advance('glutton');
      if (e.label.includes('birthday cake')) this.advance('cake');
    }
    if (e.label === 'Opened the fridge') this.advance('fridge');
    if (e.label === 'Snapped bungee cord') this.advance('cord');
    if (e.label === 'Shoved traffic cone') this.advance('roadworks');
    if (e.kind === 'topple') this.advance('timber');
    if (e.kind === 'burst') this.advance('rip-and-tear');
    if (e.kind === 'stuffed') this.advance('stuffed');
    if (e.multiplier >= 5) this.advance('chain-reaction');
  }
}
