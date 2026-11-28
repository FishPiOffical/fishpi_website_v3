// A future or missing tier must keep the familiar stone until its artwork is defined.
export function formationArtLevel(level: number) {
  return Number.isInteger(level) && level >= 1 && level <= 9 ? level : 0
}
