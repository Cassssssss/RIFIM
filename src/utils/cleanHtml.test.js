import cleanHtml from './cleanHtml';

test('la mise en forme d’une fiche est gardée', () => {
  const sheet = '<h2>À retenir</h2><p style="text-align: center;"><strong>Fissure</strong> &lt; 5 mm</p>'
    + '<table><tbody><tr><td colspan="2">T1</td></tr></tbody></table>'
    + '<img alt="IRM" width="300" src="https://exemple.fr/irm.jpg">';
  expect(cleanHtml(sheet)).toBe(sheet);
});

test('les phrases du compte rendu ne changent pas', () => {
  const report = 'Ligne 1\n\n<strong>Conclusion :</strong>\n<u>Rupture</u> <em>complète</em>';
  expect(cleanHtml(report)).toBe(report);
});

test.each([
  ['<img src="x" onerror="alert(1)">'],
  ['<script>alert(1)</script>'],
  ['<svg onload="alert(1)"><script>alert(1)</script></svg>'],
  ['<a href="javascript:alert(1)">lien</a>'],
  ['<a href=" java\nscript:alert(1)">lien</a>'],
  ['<iframe src="javascript:alert(1)"></iframe>'],
  ['<iframe srcdoc="<script>alert(1)</script>"></iframe>'],
  ['<iframe src="/questionnaires"></iframe>'],
  ['<img src="data:image/svg+xml,<svg onload=alert(1)>">'],
  ['<math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math>'],
  ['<form action="https://evil.example"><button onclick="alert(1)">ok</button></form>'],
  ['<p style="background-image: url(https://evil.example/x)">texte</p>'],
  ['<p style="position: fixed; inset: 0">texte</p>'],
  ['<style>body{display:none}</style>'],
  ['<object data="javascript:alert(1)"></object>'],
])('rien de dangereux ne passe : %s', (html) => {
  expect(cleanHtml(html)).not.toMatch(/alert|script|evil|onerror|onload|onclick|position|<form|<style|<svg|<math|<iframe|<object/i);
});

test('un lien s’ouvre ailleurs, une vidéo d’un autre site reste', () => {
  expect(cleanHtml('<a href="https://radiopaedia.org/x">source</a>')).toContain('rel="noopener noreferrer"');
  expect(cleanHtml('<iframe src="https://www.youtube.com/embed/abc" width="560"></iframe>')).toMatch(/youtube\.com\/embed\/abc.*sandbox/);
});

test('une fiche vide ou absente ne casse rien', () => {
  expect(cleanHtml(undefined)).toBe('');
  expect(cleanHtml('')).toBe('');
});
