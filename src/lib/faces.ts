export type Face = { key: string; name: string; stack: string; song: number; artist: number }

export const faces: Face[] = [
  { key: 'system', name: 'SYSTEM', stack: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif', song: 600, artist: 400 },
  { key: 'strich', name: 'STRICHPUNKT', stack: "'Strichpunkt Sans', system-ui, sans-serif", song: 500, artist: 400 },
]

export const pick = (key: string) => faces.find((face) => face.key === key) ?? faces[0]
