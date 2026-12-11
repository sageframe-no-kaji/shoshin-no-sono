/**
 * Browser-global declarations. The Indexer instance is exposed on window as the
 * console-verification surface (ho-01.5 Decision 9 / ho-02 done-means).
 */
interface Window {
  indexer?: ReturnType<typeof import('./indexer.js').createIndexer>;
  emergence?: {
    timeline: import('./emergence.js').EmergenceTimeline;
    plan: () => import('./emergence.js').EmergenceStep[];
  };
  /** The tester's debugging handle (ho-08.9) — console and the local inspection page only. */
  shoshin?: {
    replay: () => void;
    skip: () => void;
    render: () => void;
    phase: () => 'rise' | 'fill' | 'writing' | 'rest';
    inputs: () => {
      seed: number;
      themes: string[];
      media: string[];
      status: string[];
      catalog: string;
      members: number;
      vocabulary: { themes: string[]; media: string[]; status: string[] };
    };
    state: () => {
      seed: number;
      themes: string[];
      catalog: number;
      lake: { cells: number; level: number; x: number; y: number } | null;
      capital: { x: number; y: number } | null;
      rivers: { id: string; kind: 'river' | 'outlet'; peakId: string; mouth: string }[];
      bridges: {
        id: string;
        kind: 'river' | 'span';
        routeId: string;
        routeKind: 'road' | 'trail';
        water: 'river' | 'lake' | 'sea';
        a: { x: number; y: number };
        b: { x: number; y: number };
        length: number;
        deckLength: number;
        piers: { x: number; y: number }[];
      }[];
    };
  };
}
