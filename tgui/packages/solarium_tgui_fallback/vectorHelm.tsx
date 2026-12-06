// SOLARIUM EDIT: fallback exports let the same helm render tile movement without Astramilitarum.
export type FlightFrame = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bow: number;
  turnDirection: number;
  revision: number;
  frameMs: number;
};


export type VectorHelmAction = {
  action: 'vector_turn' | 'vector_thrust' | 'vector_strafe';
  direction: number;
};

export type VectorHelmControl = VectorHelmAction & { label: string };
export type FlightPoint = readonly [number, number];
export type FlightTile = { x: number; y: number; ms: number };

export const VECTOR_HELM_CONTROLS: Partial<Record<number, VectorHelmControl>> = {};
export const BOW_TURN_KEYS: Record<string, number> = {};

export const vectorHelmControl = (
  _direction: number,
  _lateralThrust: boolean,
): VectorHelmAction | undefined => undefined;

export const TurnArrow = (_props: { direction: number }) => null;

export const traceFlightTiles = (
  _from: FlightPoint,
  _tile: FlightPoint,
  _velocity: FlightPoint,
  _size: number,
  _limit: number,
  _horizonMs: number,
): FlightTile[] => [];

export const vectorFlightEndpoint = (
  _flight: FlightFrame,
  _timeMs: number,
): [number, number] | undefined => undefined;

export const vectorTravelTimeMs = (
  _flight: FlightFrame,
  _tileX: number,
  _tileY: number,
  _span: number,
): number | null => null;
