export const crosshairBus = new EventTarget();

export type CrosshairMoveEvent = CustomEvent<number | string | null>;

export function emitHoveredTime(time: number | string | null) {
  crosshairBus.dispatchEvent(new CustomEvent("crosshair:move", { detail: time }));
}
