export type ScenarioId =
  | 'unique'
  | 'shared'
  | 'cache'
  | 'canvas'
  | 'churn'
  | 'in-flight'

export interface ScenarioDefinition {
  id: ScenarioId
  index: string
  /** The technical name. It is written into every report and download. */
  title: string
  /** The everyday question, and what the test does about it. Only the tests the
      page offers one at a time have these; the full set runs all six. */
  plain?: { question: string; about: string }
}

/** How many times a test on the page repeats its steps. */
export const PAGE_CYCLES = 50

export const scenarios: readonly ScenarioDefinition[] = [
  {
    id: 'unique',
    index: '01',
    title: 'Unique resources',
    plain: {
      question: 'Does memory fill up if nobody cleans up?',
      about: `Opens and closes a small 3D scene ${PAGE_CYCLES} times with each approach, then counts what is still in graphics memory.`,
    },
  },
  {
    id: 'shared',
    index: '02',
    title: 'Two live users',
    plain: {
      question: 'Is a shared image deleted too early?',
      about: `Two objects use one image. Removes them one at a time and checks whether the image is still there. Repeats ${PAGE_CYCLES} times.`,
    },
  },
  {
    id: 'cache',
    index: '03',
    title: 'Loader cache reuse',
    plain: {
      question: 'Can a model be put away and used again?',
      about: `The app keeps a model ready while no object is using it, brings one object back, then lets the model go. Repeats ${PAGE_CYCLES} times.`,
    },
  },
  { id: 'canvas', index: '04', title: 'Canvas remount' },
  { id: 'churn', index: '05', title: 'Shared churn' },
  {
    id: 'in-flight',
    index: '06',
    title: 'In-flight eviction',
    plain: {
      question: 'What if a model arrives after it was cancelled?',
      about: `Starts loading a model, cancels it, then lets the load finish late. Repeats ${PAGE_CYCLES} times.`,
    },
  },
]

export const pageScenarios = scenarios.filter(
  (scenario): scenario is ScenarioDefinition & Required<Pick<ScenarioDefinition, 'plain'>> =>
    scenario.plain !== undefined,
)
