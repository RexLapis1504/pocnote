// pocnote shared types. Plain TypeScript: used by the app on every platform.

export type CellType = 'code' | 'text';
export type Target = 'phone' | 'pc' | 'kaggle' | 'colab';

export interface Cell { id: string; type: CellType; src: string; target: Target | null }
export interface Notebook { id: string; name: string; runtime: Target; updated: number; cells: Cell[]; gpu?: boolean }
export interface Project { id: string; name: string; updated: number; notebooks: Notebook[] }
export interface Data { projects: Project[] }

export type Theme = 'system' | 'light' | 'black';
export interface Prefs {
  ui: Theme; accent: string; code: number; wrap: boolean; lineNumbers: boolean; complete: boolean; closeBrackets: boolean;
  keys: string[]; haptics: boolean; ai: boolean; aiVia: 'pc' | 'direct'; aiUrl: string; aiModel: string; aiKey: string;
  pcCode: string; kaggleToken: string; kaggleUser: string; logging: boolean;
}

/** One piece of a cell's output. */
export type Out =
  | { kind: 'stream'; name: 'stdout' | 'stderr'; text: string }
  | { kind: 'result'; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'image'; png: string }
  | { kind: 'note'; text: string };

export interface RunState { items: Out[]; meta: string; n: number; ok?: boolean; running: boolean }

/** Key-value storage: AsyncStorage on phones, localStorage on the web and desktop. */
export interface KV { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void> }
