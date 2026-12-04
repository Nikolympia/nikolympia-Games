/** Player name / note clean-up and a slur filter (names that fail become "Player"). */

// Matched anywhere inside the squashed name (letters only, leetspeak undone).
const BAD_ANYWHERE = ['nigg', 'nigga', 'niga', 'n1gg', 'faggot', 'fagot', 'retard', 'kike', 'chink', 'tranny', 'hitler', 'nazi', 'kkk', 'rapist', 'cunt', 'whore', 'porn', 'pedo', 'molest', 'heil', 'negro', 'beaner', 'wetback', 'gook', 'dyke'];
// Matched only as a whole word (avoids "spicy", "raccoon", "scunthorpe"-style false hits).
const BAD_WORDS = ['fag', 'fags', 'spic', 'coon', 'rape', 'slut', 'cum', 'sex', 'anal', 'nig'];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i' };
function squash(s) { return s.toLowerCase().replace(/[0-9@$!|]/g, (c) => LEET[c] || c); }

export function isBad(s) {
  const sq = squash(String(s || ''));
  const letters = sq.replace(/[^a-z]/g, '').replace(/(.)\1{2,}/g, '$1$1');
  if (BAD_ANYWHERE.some((w) => letters.includes(w))) return true;
  const words = sq.split(/[^a-z]+/).filter(Boolean);
  return words.some((w) => BAD_WORDS.includes(w));
}

export function cleanName(raw) {
  let s = String(raw == null ? '' : raw).normalize('NFKC').replace(/[^A-Za-z0-9 _.\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
  if (!s || isBad(s)) s = 'Player';
  return s;
}

export function cleanText(raw) {
  const s = String(raw == null ? '' : raw).normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return isBad(s) ? '' : s;
}
