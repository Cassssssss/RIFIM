import React, { useState, useEffect, lazy, Suspense } from 'react';
import { createBrowserRouter, RouterProvider, Route, Routes, Navigate } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { DragDropContext } from 'react-beautiful-dnd';
import { DEFAULT_PALETTE, paletteOf, themeFor } from './theme';
import GlobalStyle from './GlobalStyle';
import Sidebar from './components/Sidebar';
import LoadingSpinner from './components/LoadingSpinner';
import DialogHost from './components/shared/Dialogs';
import Auth from './components/Auth';
import PrivateRoute from './components/PrivateRoute';
import PublicQuestionnairesPage from './pages/PublicQuestionnairesPage';
import PublicCasesPage from './pages/PublicCasesPage';

// Pages existantes
const Home = lazy(() => import('./pages/Home'));
const QuestionnaireListPage = lazy(() => import('./pages/QuestionnaireListPage'));
const QuestionnaireCreator = lazy(() => import('./components/QuestionnaireCreator'));
const QuestionnaireCRPage = lazy(() => import('./components/QuestionnaireCRPage'));
const QuestionnaireUsePage = lazy(() => import('./components/QuestionnaireUsePage'));
const RadiologyViewer = lazy(() => import('./components/RadiologyViewer'));
const CasesPage = lazy(() => import('./pages/CasesPage'));
const CasesListPage = lazy(() => import('./pages/CasesListPage'));
const SheetEditor = lazy(() => import('./components/SheetEditor'));
const SheetViewer = lazy(() => import('./components/SheetViewer'));
const LinkView = lazy(() => import('./components/LinkView'));

// NOUVELLES PAGES PROTOCOLES
const ProtocolsPage = lazy(() => import('./pages/ProtocolsPage'));
const ProtocolCreatorPage = lazy(() => import('./pages/ProtocolCreatorPage'));

// NOUVELLE PAGE STATISTIQUES
const StatisticsDashboardPage = lazy(() => import('./pages/StatisticsDashboardPage'));

// NOUVEAU : Composant wrapper pour gérer la navigation dans les routes protégées
function AppContent() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [palette, setPalette] = useState(DEFAULT_PALETTE);
  const [user, setUser] = useState(null);
  const theme = themeFor(palette, isDarkMode);

  // Gestion du thème - EXACTEMENT comme votre version originale
  useEffect(() => {
    const savedTheme = localStorage.getItem('darkMode');
    if (savedTheme) {
      setIsDarkMode(JSON.parse(savedTheme));
    }
    // Un ancien style qui n'existe plus retombe sur la palette de départ.
    setPalette(paletteOf(localStorage.getItem('siteStyle')).id);
  }, []);

  // Gestion de l'utilisateur - EXACTEMENT comme votre version originale
  useEffect(() => {
    const token = localStorage.getItem('token');
    const username = localStorage.getItem('username');
    
    console.log('App.js: Vérification auth au démarrage', { 
      hasToken: !!token, 
      hasUsername: !!username,
      username 
    });
    
    if (token && username) {
      setUser({ token, username });
    }
  }, []);

  // Applique le mode clair ou sombre et publie les couleurs lues par Tailwind
  // et par la feuille de style du viewer.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDarkMode);
    root.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    Object.entries(theme.tw).forEach(([name, value]) => root.style.setProperty(`--color-${name}`, value));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.nav);
    // Relu par index.html avant le premier affichage : pas d'éclair de couleur.
    localStorage.setItem('siteBackground', theme.nav);
  }, [isDarkMode, theme]);

  const changeMode = (dark) => {
    setIsDarkMode(dark);
    localStorage.setItem('darkMode', JSON.stringify(dark));
  };

  const changePalette = (id) => {
    setPalette(id);
    localStorage.setItem('siteStyle', id);
  };

  // Login handler - EXACTEMENT comme votre version originale
  const handleLogin = (token, username) => {
    console.log('App.js: handleLogin appelé', { token: !!token, username });
    localStorage.setItem('token', token);
    localStorage.setItem('username', username);
    setUser({ token, username });
  };

  // Logout handler - EXACTEMENT comme votre version originale  
  const handleLogout = () => {
    console.log('App.js: handleLogout appelé');
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    // PAS de navigate ici pour éviter les boucles
  };

  const onDragEnd = (result) => {
    // Logique de drag and drop si nécessaire
  };

  // Si pas d'utilisateur, afficher Auth
  if (!user) {
    return (
      <ThemeProvider theme={theme}>
        <DragDropContext onDragEnd={onDragEnd}>
          <GlobalStyle />
          <DialogHost />
          <div className={`app ${isDarkMode ? 'dark' : ''}`}>
            <Auth onLogin={handleLogin} />
          </div>
        </DragDropContext>
      </ThemeProvider>
    );
  }

  // Si utilisateur connecté, afficher l'app complète
  return (
    <ThemeProvider theme={theme}>
      <DragDropContext onDragEnd={onDragEnd}>
        <GlobalStyle />
        <DialogHost />
        <div className={`app app-shell ${isDarkMode ? 'dark' : ''}`}>
          <Sidebar
            isDarkMode={isDarkMode}
            onChangeMode={changeMode}
            palette={palette}
            onChangePalette={changePalette}
            userName={user?.username}
            onLogout={handleLogout}
          />
          <main>
            <Suspense fallback={<LoadingSpinner />}>
              <Routes>
                {/* Routes protégées */}
                <Route path="/" element={<PrivateRoute />}>
                  <Route index element={<Home />} />
                  
                  {/* Routes Questionnaires */}
                  <Route path="questionnaires" element={<QuestionnaireListPage />} />
                  <Route path="questionnaires-list" element={<Navigate to="/questionnaires" replace />} />
                  <Route path="create" element={<QuestionnaireCreator />} />
                  <Route path="edit/:id" element={<QuestionnaireCreator />} />
                  <Route path="cr/:id" element={<QuestionnaireCRPage />} />
                  <Route path="use/:id" element={<QuestionnaireUsePage />} />
                  
                  {/* Routes Cas */}
                  <Route path="radiology-viewer/:caseId" element={<RadiologyViewer />} />
                  <Route path="cases" element={<CasesPage />} />
                  <Route path="cases-list" element={<CasesListPage />} />
                  
                  {/* ROUTES FICHES - CORRIGÉES */}
                  <Route path="sheet/:caseId" element={<SheetViewer />} />
                  <Route path="sheet-editor/:caseId" element={<SheetEditor />} />
                  
                  {/* NOUVELLES ROUTES PROTOCOLES */}
                  <Route path="protocols/personal" element={<ProtocolsPage />} />
                  <Route path="protocols/create" element={<ProtocolCreatorPage />} />
                  <Route path="protocols/edit/:id" element={<ProtocolCreatorPage />} />
                  <Route path="protocols/view/:id" element={<ProtocolsPage />} />
                  
                  {/* NOUVELLE ROUTE STATISTIQUES */}
                  <Route path="statistics" element={<StatisticsDashboardPage />} />


                  <Route path="questionnaire/:questionnaireId/link/:elementId/:linkIndex" element={<LinkView />} />
                </Route>
                
                {/* Routes publiques accessibles même sans connexion */}
                <Route path="/public-questionnaires" element={<PublicQuestionnairesPage />} />
                <Route path="/public-cases" element={<PublicCasesPage />} />
                <Route path="/protocols/public" element={<ProtocolsPage />} />
                
                {/* Redirection par défaut */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </DragDropContext>
    </ThemeProvider>
  );
}

// Une page qui plante ne laisse pas un écran blanc.
// Les styles du site ont disparu avec la page en panne : celle-ci porte les siens.
const Crash = () => {
  const link = { color: '#1d4270', fontWeight: 600, textDecoration: 'underline' };
  return (
    <main style={{ maxWidth: '34rem', margin: '18vh auto 0', padding: '2rem', borderRadius: 16, background: '#fff', color: '#16202e', fontSize: '1.0625rem', lineHeight: 1.5 }}>
      <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.5rem', fontWeight: 650 }}>Cette page a rencontré une erreur</h1>
      <p style={{ margin: '0 0 1.25rem' }}>Recharge-la. Si cela recommence, reviens à l'accueil.</p>
      <p style={{ margin: 0, display: 'flex', gap: '1.5rem' }}>
        <a style={link} href={window.location.href}>Recharger la page</a>
        <a style={link} href="/">Revenir à l'accueil</a>
      </p>
    </main>
  );
};

// Ce routeur-là sait retenir une page qui contient des modifications non enregistrées.
const router = createBrowserRouter([{ path: '*', element: <AppContent />, errorElement: <Crash /> }]);

const App = () => <RouterProvider router={router} />;

export default App;
