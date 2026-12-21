import { routeMinutes, routeVia, type Stop } from './railway';

export const signalUnit = 5;
export const signalPieces = [5, 10, 15, 20] as const;
export type SignalPiece = (typeof signalPieces)[number];

export interface SignalPlan {
  stops: Stop[];
  sections: number[];
  minutes: number;
}
export function signalPlan(from: Stop, to: Stop): SignalPlan {
  const stops = from === to ? [from] : [from, ...routeVia(from, to), to];
  return {
    stops,
    sections: stops.slice(1).map((stop, i) => routeMinutes(stops[i]!, stop)),
    minutes: routeMinutes(from, to),
  };
}
export function wiredMinutes(pieces: readonly SignalPiece[]) {
  return pieces.reduce<number>((total, piece) => total + piece, 0);
}
/** Any combination of strips is valid if it fits the remaining line. */
export function fitSignal(plan: SignalPlan, current: readonly SignalPiece[], piece: SignalPiece) {
  if (!signalPieces.includes(piece) || wiredMinutes(current) + piece > plan.minutes) return current;
  return [...current, piece];
}
