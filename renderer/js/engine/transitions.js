const JOIN_EPSILON = 0.04;

export function transitionPair(track, incoming) {
  const transition = incoming && incoming.transitionIn;
  if (!track || !transition || incoming.type !== 'video' || !incoming.mediaId) return null;
  const outgoing = track.clips.find((clip) => clip.id === transition.fromClipId);
  if (!outgoing || outgoing.type !== 'video' || !outgoing.mediaId) return null;
  if (outgoing.enabled === false || incoming.enabled === false) return null;
  const cut = outgoing.start + outgoing.duration;
  if (Math.abs(cut - incoming.start) > JOIN_EPSILON) return null;
  const duration = Math.max(0.08, Number(transition.duration) || 1.2);
  return { track, outgoing, incoming, transition, cut, duration, start: cut - duration / 2, end: cut + duration / 2 };
}

export function transitionAtTime(track, time) {
  for (const clip of track && track.clips || []) {
    const pair = transitionPair(track, clip);
    if (pair && time >= pair.start && time < pair.end) return pair;
  }
  return null;
}

export function nearestConnectedCut(track, time, tolerance) {
  if (!track || track.type !== 'video' || track.locked) return null;
  const clips = track.clips
    .filter((clip) => clip.type === 'video' && clip.mediaId && clip.enabled !== false)
    .sort((a, b) => a.start - b.start);
  let best = null;
  for (let i = 1; i < clips.length; i++) {
    const outgoing = clips[i - 1];
    const incoming = clips[i];
    const cut = outgoing.start + outgoing.duration;
    if (Math.abs(cut - incoming.start) > JOIN_EPSILON) continue;
    const distance = Math.abs(time - cut);
    if (distance > tolerance || (best && distance >= best.distance)) continue;
    best = { track, outgoing, incoming, cut, distance };
  }
  return best;
}

export function transitionWindowAt(state, time) {
  for (const track of state.project.tracks || []) {
    if (track.type !== 'video' || track.hidden) continue;
    const pair = transitionAtTime(track, time);
    if (pair) return pair;
  }
  return null;
}
