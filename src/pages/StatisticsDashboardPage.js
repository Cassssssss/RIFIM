// Statistiques : ce qu'on a créé, quand, et de quel type d'imagerie il s'agit.
// Tous les chiffres viennent des documents de l'utilisateur ; rien n'est estimé.
import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import LoadingSpinner from '../components/LoadingSpinner';
import UnifiedFilterSystem from '../components/shared/UnifiedFilterSystem';
import { Button, Notice, Page, PageHead, plural } from '../components/shared/Page';
import { section } from '../components/shared/designSystem';
import { MODALITIES, normalize } from '../utils/tagFilters';

const SOURCES = [
  { key: 'questionnaires', url: '/questionnaires/my', label: 'Questionnaires' },
  { key: 'cases', url: '/cases/my?light=1', label: 'Cas' },
  { key: 'protocols', url: '/protocols/my', label: 'Protocoles' },
];
const PERIODS = { '12 derniers mois': 12, '3 dernières années': 36, 'Depuis le début': null };
const MODALITY_NAMES = { Rx: 'Radiographie', TDM: 'Scanner', IRM: 'IRM', Echo: 'Échographie' };
const PROTOCOL_MODALITY = { Radiographie: 'Rx', Scanner: 'TDM', IRM: 'IRM', 'Échographie': 'Echo' };

const Block = styled.section`
  ${section}
  > p { margin: 0.75rem 0 0; color: ${({ theme }) => theme.textSecondary}; max-width: 62ch; }
`;

const Table = styled.table`
  width: min(100%, 44rem);
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
  th, td { padding: 0.6rem 1.5rem 0.6rem 0; text-align: left; border-bottom: 1px solid ${({ theme }) => theme.border}; }
  thead th { padding-top: 0; color: ${({ theme }) => theme.textSecondary}; font-size: 0.90625rem; font-weight: 500; }
  tbody th { font-weight: 450; }
  tfoot th, tfoot td { font-weight: 600; border-bottom: 0; }
  td.bar { width: 55%; padding-right: 0; }
  @media (max-width: 480px) { th, td { padding-right: 0.8rem; } }
`;

const Bar = styled.span`
  display: block;
  height: 16px;
  min-width: 4px;
  border-radius: 5px;
  background: ${({ theme }) => theme.primary};
`;

// Un trait par mois ; le tableau caché dit la même chose aux lecteurs d'écran.
const Months = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 210px;
  margin-top: 0.75rem;
  border-bottom: 1px solid ${({ theme }) => theme.borderControl};
  > div { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; text-align: center; }
  span { font-size: 0.9375rem; line-height: 1.3; color: ${({ theme }) => theme.text}; }
  i { display: block; width: 100%; max-width: 56px; margin: 0 auto; border-radius: 6px 6px 0 0; background: ${({ theme }) => theme.primary}; }
`;

const MonthNames = styled.div`
  display: flex;
  gap: 4px;
  padding-top: 0.35rem;
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.9375rem;
  span { flex: 1; min-width: 0; text-align: center; white-space: nowrap; overflow: hidden; }
  /* Sur téléphone, un mois sur trois : tous se chevaucheraient. */
  @media (max-width: 700px) {
    span { display: flex; justify-content: center; overflow: visible; }
    &[data-dense='false'] span:not(:nth-last-child(3n + 1)) { visibility: hidden; }
  }
`;

const loadAll = async ({ url, key }) => {
  const first = (await axios.get(url, { params: { page: 1, limit: 100 } })).data;
  if (Array.isArray(first)) return first;
  const list = [...(first?.[key] || [])];
  for (let page = 2; page <= Math.min(first?.totalPages || 1, 50); page += 1) {
    list.push(...((await axios.get(url, { params: { page, limit: 100 } })).data?.[key] || []));
  }
  return list;
};

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

function buildMonths(items, limit) {
  const dates = items.map((item) => new Date(item.createdAt || item.updatedAt || NaN)).filter((d) => !Number.isNaN(d.getTime()));
  if (!dates.length) return [];
  const now = new Date();
  const oldest = new Date(Math.min(...dates));
  const span = (now.getFullYear() - oldest.getFullYear()) * 12 + now.getMonth() - oldest.getMonth() + 1;
  const length = limit || Math.max(span, 1);
  const counts = {};
  dates.forEach((d) => { counts[monthKey(d)] = (counts[monthKey(d)] || 0) + 1; });
  return Array.from({ length }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (length - 1 - i), 1);
    return { date, count: counts[monthKey(date)] || 0 };
  });
}

function modalityOf(item) {
  if (item.imagingType) return PROTOCOL_MODALITY[item.imagingType] || null;
  const tags = (item.tags || []).map(normalize);
  return MODALITIES.find((m) => tags.includes(normalize(m))) || null;
}

function StatisticsDashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState('12 derniers mois');

  useEffect(() => {
    let current = true;
    Promise.all(SOURCES.map(loadAll))
      .then((lists) => { if (current) setData(Object.fromEntries(SOURCES.map((s, i) => [s.key, lists[i]]))); })
      .catch((err) => {
        console.error('Erreur lors du chargement des statistiques:', err);
        if (current) setError(true);
      });
    return () => { current = false; };
  }, []);

  const all = useMemo(() => (data ? SOURCES.flatMap((s) => data[s.key]) : []), [data]);
  const months = useMemo(() => buildMonths(all, PERIODS[period]), [all, period]);
  const modalities = useMemo(() => {
    const counts = {};
    all.forEach((item) => { const m = modalityOf(item); if (m) counts[m] = (counts[m] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [all]);

  if (error) return <Page><PageHead title="Statistiques" /><Notice error>Impossible de charger tes statistiques. Recharge la page pour réessayer.</Notice></Page>;
  if (!data) return <LoadingSpinner />;

  const rows = SOURCES.map((s) => ({ ...s, total: data[s.key].length, shared: data[s.key].filter((item) => item.public).length }));
  const total = all.length;
  const tallest = Math.max(1, ...months.map((m) => m.count));
  const created = months.reduce((sum, m) => sum + m.count, 0);
  const untagged = total - modalities.reduce((sum, [, n]) => sum + n, 0);
  const dense = months.length > 14;

  const download = () => {
    const lines = [['Type', 'Total', 'Partagés'], ...rows.map((r) => [r.label, r.total, r.shared]), [], ['Mois', 'Documents créés'], ...months.map((m) => [monthKey(m.date), m.count])];
    const url = URL.createObjectURL(new Blob([`\ufeff${lines.map((l) => l.join(';')).join('\n')}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'statistiques-rifim.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Page>
      <PageHead title="Statistiques" lede={total ? `Tu as créé ${plural(total, 'document')} sur RIFIM.` : "Tu n'as encore rien créé sur RIFIM."}>
        {total > 0 && <Button onClick={download}>Télécharger pour Excel</Button>}
      </PageHead>

      <Table>
        <thead><tr><th scope="col">Type</th><th scope="col">Total</th><th scope="col">Partagés</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.label}</th><td>{r.total}</td><td>{r.shared}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Ensemble</th><td>{total}</td><td>{rows.reduce((sum, r) => sum + r.shared, 0)}</td></tr></tfoot>
      </Table>

      {months.length > 0 && (
        <Block>
          <h2>Documents créés par mois</h2>
          <UnifiedFilterSystem filters={[{ key: 'period', title: 'Période', single: true, options: Object.keys(PERIODS), selectedValues: [period], onChange: ([v]) => setPeriod(v || '12 derniers mois') }]} />
          <Months role="img" aria-label={`${plural(created, 'document créé', 'documents créés')} sur la période`}>
            {months.map((m) => (
              <div key={monthKey(m.date)} title={`${m.date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })} : ${m.count}`}>
                {m.count > 0 && !dense && <span>{m.count}</span>}
                <i style={{ height: `${(m.count / tallest) * 82}%` }} />
              </div>
            ))}
          </Months>
          <MonthNames aria-hidden="true" data-dense={dense}>
            {months.map((m, i) => (
              <span key={monthKey(m.date)}>
                {dense ? (m.date.getMonth() === 0 || (i === 0 && m.date.getMonth() < 9) ? m.date.getFullYear() : '') : m.date.toLocaleDateString('fr-FR', { month: 'short' })}
              </span>
            ))}
          </MonthNames>
          <p>{plural(created, 'document créé', 'documents créés')} sur la période.{dense && ` Le mois le plus chargé en compte ${tallest}.`}</p>
        </Block>
      )}

      {modalities.length > 0 && (
        <Block>
          <h2>Par type d'imagerie</h2>
          <Table>
            <tbody>
              {modalities.map(([key, count]) => (
                <tr key={key}>
                  <th scope="row">{MODALITY_NAMES[key]}</th>
                  <td>{count}</td>
                  <td className="bar"><Bar style={{ width: `${(count / modalities[0][1]) * 100}%` }} /></td>
                </tr>
              ))}
            </tbody>
          </Table>
          {untagged > 0 && <p>{plural(untagged, 'document')} sans étiquette Rx, TDM, IRM ou Echo : non compté{untagged > 1 ? 's' : ''} ici.</p>}
        </Block>
      )}
    </Page>
  );
}

export default StatisticsDashboardPage;
