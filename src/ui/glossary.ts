/** Plain-language answers for the few terms the app cannot avoid. */
export const GLOSSARY = {
  phases: {
    title: 'Phases',
    body: [
      'Losing fat and building muscle need different amounts of food, so the plan does them in turns.',
      'Lose fat: eat a little less than you burn. Build muscle: eat a little more. Reshape: eat about what you burn and swap fat for muscle slowly. Maintain: hold the result.',
      'A diet break is one week of normal eating in the middle of a long fat-loss phase. It is planned, and it helps.',
    ],
  },
  sets: {
    title: 'Sets, reps and rest',
    body: [
      'A rep is one full movement, such as one push-up. A set is a group of reps done without stopping. “3 × 8–12” means three sets of 8 to 12 reps.',
      '“Stop with 2 left” means: end the set when you feel you could do only 2 more good reps. Hard enough to work, easy enough to recover from.',
      'Rest is the pause before the next set. FORMA times it for you.',
    ],
  },
  easyWeek: {
    title: 'Easy week',
    body: ['Every few weeks you do fewer sets with lighter weights. Your joints and energy catch up, and you come back stronger.', 'You keep the same exercises. It should feel easy, and it is part of the plan.'],
  },
  body: {
    title: 'Body numbers',
    body: [
      'Lean mass is everything in you that is not fat: muscle, bone, organs and water. Fat mass is the rest.',
      'BMI compares your weight with your height. It cannot tell muscle from fat, so it reads high for muscular people.',
      'Muscle index (FFMI) compares your lean mass with your height. It goes up when you add muscle, not when you add fat.',
      'All of these are estimates. How they change over months matters more than any single value.',
    ],
  },
} as const;
export type Term = keyof typeof GLOSSARY;
