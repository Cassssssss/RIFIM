// Durées et versions d'un protocole.

// Lit « 3min 30s », « 3 min 30 », « 45 s » ou « 1h10 » et renvoie des minutes.
export function parseMinutes(text) {
  const value = String(text || '').toLowerCase();
  const hours = value.match(/(\d+)\s*h/);
  const minutes = value.match(/(\d+)\s*min/) || value.match(/h\s*(\d+)/) || value.match(/^\s*(\d+)\s*$/);
  const seconds = value.match(/min\s*(\d+)/) || value.match(/(\d+)\s*s/);
  return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0) + (seconds ? Number(seconds[1]) / 60 : 0);
}

// 3.5 → « 3 min 30 » ; 70 → « 1 h 10 »
export function formatMinutes(total) {
  const seconds = Math.round(total * 60);
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
  if (!m) return `${s} s`;
  return `${m} min${s ? ` ${String(s).padStart(2, '0')}` : ''}`;
}

export const sequencesOf = (protocol, versionId) => {
  const all = protocol?.sequences || [];
  return versionId ? all.filter((s) => (s.versions || []).includes(versionId)) : all;
};

// Une séquence « seulement si… » ne concerne pas tout le monde : sa durée est comptée à part.
export const totalOf = (sequences) => sequences.reduce((sum, s) => sum + (s.onlyIf ? 0 : parseMinutes(s.duration)), 0);
export const optionalOf = (sequences) => sequences.reduce((sum, s) => sum + (s.onlyIf ? parseMinutes(s.duration) : 0), 0);

// Une ligne par version, avec sa durée. Sans version : le total, seul.
export function versionSummaries(protocol) {
  const versions = protocol?.versions || [];
  return versions.map((version) => {
    const sequences = sequencesOf(protocol, version.id);
    return { ...version, count: sequences.length, minutes: totalOf(sequences) };
  });
}

/** La version que l'auteur recommande, s'il en a désigné une et qu'il y a un choix à faire. */
export function recommendedVersion(protocol) {
  const versions = protocol?.versions || [];
  return (versions.length > 1 && versions.find((v) => v.id === protocol.defaultVersion)) || null;
}

/**
 * La version montrée à l'ouverture : celle que l'auteur recommande, sinon celle de routine.
 * À défaut, celle du milieu quand il y en a au moins trois ; avec deux, la plus complète, pour ne rien cacher.
 */
export function firstVersion(protocol) {
  const versions = versionSummaries(protocol);
  const chosen = versions.find((v) => v.id === protocol?.defaultVersion) || versions.find((v) => /\broutine\b/i.test(v.useWhen || ''));
  if (chosen) return chosen;
  const byLength = [...versions].sort((a, b) => a.minutes - b.minutes);
  return byLength[versions.length > 2 ? Math.floor((versions.length - 1) / 2) : versions.length - 1] || null;
}

// De la tête aux pieds ; ce qui n'a pas de région vient en dernier.
export const REGIONS = ['Céphalée', 'Cervical', 'Rachis', 'Thorax', 'Sein', 'Cœur', 'Vaisseaux', 'Abdomen', 'Pelvis', 'Membre Supérieur', 'Membre Inférieur'];
const rankOf = (region) => (REGIONS.includes(region) ? REGIONS.indexOf(region) : REGIONS.length);

/** [{ region, protocols }], chaque groupe dans l'ordre alphabétique. */
export function byRegion(protocols) {
  const groups = new Map();
  [...protocols]
    .sort((a, b) => rankOf(a.anatomicalRegion) - rankOf(b.anatomicalRegion) || (a.title || '').localeCompare(b.title || '', 'fr'))
    .forEach((protocol) => {
      const known = REGIONS.includes(protocol.anatomicalRegion);
      const region = known ? protocol.anatomicalRegion.charAt(0) + protocol.anatomicalRegion.slice(1).toLowerCase() : 'Autres';
      groups.set(region, [...(groups.get(region) || []), protocol]);
    });
  return [...groups].map(([region, list]) => ({ region, protocols: list }));
}

// « En révision » : son auteur doit encore le vérifier.
export const needsReview = (protocol) => protocol?.status === 'En révision';

/** Comme byRegion, avec ceux qui restent à vérifier dans un groupe à part, en tête. */
export function reviewFirst(protocols) {
  const waiting = byRegion(protocols.filter(needsReview)).flatMap((group) => group.protocols);
  const rest = byRegion(protocols.filter((p) => !needsReview(p)));
  return waiting.length ? [{ region: 'À vérifier', review: true, protocols: waiting }, ...rest] : rest;
}

// « Rapide 9 min, idéale 24 min », ou la durée simple d'un protocole sans version.
export function durationText(protocol) {
  const summaries = versionSummaries(protocol);
  if (summaries.length) {
    return summaries.map((v) => `${v.name} ${formatMinutes(Math.round(v.minutes)) || 'sans durée'}`).join(', ');
  }
  return formatMinutes(Math.round(totalOf(protocol?.sequences || [])));
}

// « IRM, membre inférieur ». La région « Autre » n'apprend rien, on la tait.
export const placeText = (protocol) => [
  protocol?.imagingType,
  protocol?.anatomicalRegion !== 'Autre' && protocol?.anatomicalRegion?.toLowerCase(),
].filter(Boolean).join(', ');

export const firstImage = (protocol) => {
  for (const sequence of protocol?.sequences || []) {
    const image = (sequence.images || []).find((i) => i.url);
    if (image) return image;
  }
  return null;
};

// N'accepte que des adresses ordinaires, jamais « javascript: ».
export const safeUrl = (url) => (/^(https?:\/\/|\/(?!\/))/i.test(String(url || '').trim()) ? url.trim() : '');
