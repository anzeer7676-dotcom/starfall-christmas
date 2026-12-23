export interface Track {
  title: string;
  artist: string;
  src: string;
}

export const TRACKS: readonly Track[] = [
  {
    title: 'Jingle Bells',
    artist: 'Ulli Bögershausen',
    src: 'audio/jingle-bells.mp3',
  },
  {
    title: 'We Wish You a Merry Christmas',
    artist: 'Ulli Bögershausen',
    src: 'audio/we-wish-you-a-merry-christmas.mp3',
  },
];

export function wrapTrackIndex(index: number, delta = 0): number {
  const length = TRACKS.length;
  return ((index + delta) % length + length) % length;
}
