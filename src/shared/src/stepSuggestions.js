// "Suggest steps": breaks a habit into a few small steps based on keywords in
// its name. Fixed rules built into the app, with no AI service or network.

const PLAYBOOKS = [
  {
    match: /(run|jog|5k|10k|marathon)/i,
    steps: ['Put on running clothes', 'Warm up for 5 minutes', 'Run', 'Stretch and drink water'],
  },
  {
    match: /(gym|workout|exercise|train|lift|fitness|push.?up|yoga|sport)/i,
    steps: ['Pack my gym bag', 'Warm up', 'Main workout', 'Cool down and stretch'],
  },
  {
    match: /(walk|steps|hike)/i,
    steps: ['Put on comfortable shoes', 'Walk', 'Drink a glass of water'],
  },
  {
    match: /(read|book|pages)/i,
    steps: ['Put my phone in another room', 'Read', 'Note one idea I liked'],
  },
  {
    match: /(meditat|mindful|breath)/i,
    steps: ['Find a quiet spot', 'Set a timer', 'Meditate'],
  },
  {
    match: /(water|hydrat|drink)/i,
    steps: [
      'Fill my bottle in the morning',
      'Drink a glass with each meal',
      'Refill in the afternoon',
    ],
  },
  {
    match: /(sleep|bed|night)/i,
    steps: ['Screens off 30 minutes before bed', 'Prepare tomorrow’s things', 'Lights out on time'],
  },
  {
    match: /(phone|screen|social|scroll)/i,
    steps: ['Turn on focus mode', 'Put the phone out of reach', 'Do something offline instead'],
  },
  {
    match: /(journal|diary|write|writing)/i,
    steps: ['Open my notebook', 'Write three lines', 'Note one thing I’m grateful for'],
  },
  {
    match: /(study|learn|language|course|practice|practise)/i,
    steps: ['Clear my desk', 'Study for 25 minutes', 'Review what I learned'],
  },
  {
    match: /(cook|meal|eat|healthy|veg|fruit)/i,
    steps: ['Plan the meal', 'Prepare the ingredients', 'Cook and enjoy'],
  },
  {
    match: /(clean|tidy|declutter)/i,
    steps: ['Set a 10-minute timer', 'Tidy one area', 'Put things back where they belong'],
  },
];

const GENERIC = ['Get ready', 'Do it', 'Tick it off and celebrate'];

/**
 * Suggested steps for a habit name, without the ones the user already has
 * (compared case-insensitively). Falls back to a generic outline.
 */
export function suggestSteps(name, existing = []) {
  const have = new Set(existing.map((t) => t.trim().toLowerCase()));
  const playbook = PLAYBOOKS.find((p) => p.match.test(name ?? ''));
  const steps = playbook ? playbook.steps : GENERIC;
  return steps.filter((s) => !have.has(s.toLowerCase()));
}
