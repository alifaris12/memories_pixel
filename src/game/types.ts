export type MemoryObject = {
  id: string;
  label: string;
  category: string;
  description: string;
  x: number;
  y: number;
  w: number;
  d: number;
};

export type MemoryEntry = {
  id: string;
  objectId?: string;
  objectLabel?: string;
  title: string;
  date: string;
  category: string;
  body: string;
  photo?: string;
};

export type NearbyCallback = (object: MemoryObject | null) => void;
export type InteractCallback = (object: MemoryObject) => void;
export type SleepCallback = (sleeping: boolean) => void;
export type SitCallback = (sitting: boolean) => void;