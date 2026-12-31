// Plan du site : une seule source pour le menu latéral et le menu mobile.
import { BarChart3, FileText, Images, ListChecks } from 'lucide-react';

export const SECTIONS = [
  {
    id: 'comptes-rendus',
    label: 'Comptes rendus',
    icon: FileText,
    counts: '/questionnaires/my',
    pages: [
      { to: '/questionnaires', label: 'Mes questionnaires' },
      { to: '/public-questionnaires', label: 'Questionnaires partagés' },
      { to: '/create', label: 'Nouveau questionnaire' },
    ],
    also: ['/edit/', '/cr/', '/use/', '/questionnaire/'],
  },
  {
    id: 'cas',
    label: 'Cas',
    icon: Images,
    counts: '/cases/my',
    pages: [
      { to: '/cases-list', label: 'Mes cas' },
      { to: '/public-cases', label: 'Cas partagés' },
      { to: '/cases', label: 'Importer et gérer' },
    ],
    also: ['/radiology-viewer/', '/sheet/', '/sheet-editor/'],
  },
  {
    id: 'protocoles',
    label: 'Protocoles',
    icon: ListChecks,
    counts: '/protocols/my',
    pages: [
      { to: '/protocols/personal', label: 'Mes protocoles' },
      { to: '/protocols/public', label: 'Protocoles partagés' },
      { to: '/protocols/create', label: 'Nouveau protocole' },
    ],
    also: ['/protocols/'],
  },
  {
    id: 'statistiques',
    label: 'Statistiques',
    icon: BarChart3,
    pages: [{ to: '/statistics', label: 'Statistiques' }],
    also: [],
  },
];

export function sectionFor(pathname) {
  return SECTIONS.find(
    (s) => s.pages.some((p) => p.to === pathname) || s.also.some((prefix) => pathname.startsWith(prefix))
  );
}
