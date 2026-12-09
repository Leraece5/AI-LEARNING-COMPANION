import type {
  BilingualSegment,
  BilingualTranscript,
} from '@/core/domain/transcript'

interface RawSegment {
  t: number
  en: string
  fr: string
}

const RAW_SEGMENTS: RawSegment[] = [
  {
    t: 0,
    en: 'Hello everyone, and welcome to this React training.',
    fr: 'Bonjour à tous, et bienvenue dans cette formation React.',
  },
  {
    t: 24,
    en: 'In this first module, we will cover the core principles of component-based development.',
    fr: 'Dans ce premier module, nous allons voir les principes fondamentaux du développement par composants.',
  },
  {
    t: 51,
    en: 'A component is a reusable piece of interface with its own logic and appearance.',
    fr: "Un composant est une portion d'interface réutilisable, avec sa propre logique et son apparence.",
  },
  {
    t: 72,
    en: 'We will start with props, which let you pass data from a parent to a child.',
    fr: 'Nous commencerons par les props, qui permettent de transmettre des données d’un parent vers un enfant.',
  },
  {
    t: 98,
    en: 'State, on the other hand, is data that belongs to the component itself.',
    fr: "L’état, quant à lui, désigne les données qui appartiennent au composant lui-même.",
  },
  {
    t: 124,
    en: 'When state changes, React re-renders only the parts of the page that need it.',
    fr: 'Lorsque l’état change, React ne réaffiche que les parties de la page qui en ont besoin.',
  },
  {
    t: 149,
    en: 'Hooks give function components access to state and lifecycle features.',
    fr: 'Les hooks donnent aux composants fonctionnels accès à l’état et au cycle de vie.',
  },
  {
    t: 171,
    en: 'The useState hook is the most common way to add local state.',
    fr: 'Le hook useState est la méthode la plus courante pour ajouter un état local.',
  },
  {
    t: 194,
    en: 'Custom hooks let you extract and reuse logic across several components.',
    fr: 'Les hooks personnalisés permettent d’extraire et de réutiliser de la logique entre plusieurs composants.',
  },
  {
    t: 220,
    en: 'This keeps your code cleaner, easier to test and more maintainable.',
    fr: 'Cela rend votre code plus propre, plus facile à tester et plus maintenable.',
  },
  {
    t: 245,
    en: 'In the next module, we will build a complete project step by step.',
    fr: 'Dans le prochain module, nous construirons un projet complet étape par étape.',
  },
  {
    t: 271,
    en: 'Feel free to pause the video and experiment with the examples.',
    fr: 'N’hésitez pas à mettre la vidéo en pause et à expérimenter avec les exemples.',
  },
]

const SEGMENTS: BilingualSegment[] = RAW_SEGMENTS.map((segment, index) => ({
  index,
  startMs: segment.t * 1000,
  endMs: (RAW_SEGMENTS[index + 1]?.t ?? segment.t + 20) * 1000,
  original: segment.en,
  translation: segment.fr,
}))

export const DEMO_TRANSCRIPT: BilingualTranscript = {
  sessionId: 'demo',
  title: 'Développement Web — React',
  sourceUrl: 'https://www.youtube.com/watch?v=react',
  createdAt: new Date('2026-12-08T10:00:00').getTime(),
  originalLanguage: 'Anglais',
  targetLanguage: 'Français',
  segments: SEGMENTS,
}
