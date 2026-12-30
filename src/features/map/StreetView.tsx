type Props = { place: { name: string; lat: number; lng: number }; onShown?: (on: boolean) => void };

/** Google's key works on our websites only, so phones have no Street View yet (ADR-094). */
export function StreetView(_: Props) {
  return null;
}
