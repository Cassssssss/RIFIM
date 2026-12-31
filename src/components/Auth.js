// Connexion et inscription : une colonne, un formulaire.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import RifimLogo from './shared/Logo';
import { field, pageTitle } from './shared/designSystem';
import { PrimaryButton, TextButton } from './shared/Page';

// La même feuille que dans le reste du site, sans le menu.
const Sheet = styled.main`
  display: grid;
  place-content: center;
  grid-template-columns: minmax(0, 23rem);
  min-height: calc(100dvh - 2 * var(--frame));
  margin: var(--frame);
  padding: 2rem 1.25rem;
  border-radius: ${({ theme }) => theme.radii.sheet};
  background: ${({ theme }) => theme.background};
  @media (max-width: 900px) { place-content: start center; padding-top: 12vh; border-radius: 0; }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 2.25rem;
  color: ${({ theme }) => (theme.name === 'dark' ? theme.text : theme.navActive)};
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.01em;
`;

const Title = styled.h1`
  ${pageTitle}
  margin-bottom: 0.4rem;
`;

const Intro = styled.p`
  margin: 0 0 1.75rem;
  color: ${({ theme }) => theme.textSecondary};
`;

const Form = styled.form`
  display: grid;
  gap: 1rem;
  label { display: grid; gap: 0.35rem; font-weight: 550; }
  small { font-size: 0.9375rem; font-weight: 400; color: ${({ theme }) => theme.textSecondary}; }
  input { ${field} min-height: 48px; }
  > button { min-height: 48px; margin-top: 0.35rem; }
`;

const Message = styled.p`
  margin: 0 0 1.1rem;
  padding: 0.7rem 0.9rem;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme, $error }) => ($error ? theme.errorLight : theme.successLight)};
  color: ${({ theme, $error }) => ($error ? theme.error : theme.success)};
`;

const Switch = styled.p`
  margin: 1.5rem 0 0;
  color: ${({ theme }) => theme.textSecondary};
`;

const Auth = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
  
    try {
      let response;
      if (isLogin) {
        response = await axios.post('/auth/login', { username, password });
        localStorage.setItem('token', response.data.token);
        localStorage.setItem('username', response.data.username);
        onLogin(response.data.token, response.data.username);
        setSuccess('Connexion réussie ! Redirection...');
        setTimeout(() => navigate('/'), 1000);
      } else {
        response = await axios.post('/auth/register', { username, password });
        setSuccess('Inscription réussie ! Connexion automatique...');
      
        // Connexion automatique après inscription
        const loginResponse = await axios.post('/auth/login', { username, password });
        localStorage.setItem('token', loginResponse.data.token);
        localStorage.setItem('username', loginResponse.data.username);
        onLogin(loginResponse.data.token, loginResponse.data.username);
        setTimeout(() => navigate('/'), 1500);
      }
    } catch (error) {
      setError(
        !error.response
          ? 'Le serveur de connexion est injoignable. Réessaie lorsque la connexion au serveur est rétablie.'
          : error.response.data?.message || 'Une erreur est survenue. Réessaie.'
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    setError('');
    setSuccess('');
    setUsername('');
    setPassword('');
  };

  return (
    <Sheet>
      <Brand><RifimLogo size={48} /> RIFIM</Brand>
      <Title>{isLogin ? 'Connexion' : 'Créer un compte'}</Title>
      <Intro>Questionnaires de compte rendu, cas et protocoles d’imagerie.</Intro>

      {error && <Message $error role="alert">{error}</Message>}
      {success && <Message role="status">{success}</Message>}

      <Form onSubmit={handleSubmit}>
        <label htmlFor="auth-username">
          Nom d’utilisateur
          <input id="auth-username" type="text" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required disabled={loading} />
        </label>
        <label htmlFor="auth-password">
          Mot de passe
          <input id="auth-password" type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={isLogin ? undefined : 8} required disabled={loading} />
          {!isLogin && <small>Au moins 8 caractères. Note-le : un mot de passe oublié ne peut pas être retrouvé.</small>}
        </label>
        <PrimaryButton type="submit" disabled={loading}>
          {loading ? 'Un instant…' : isLogin ? 'Se connecter' : 'Créer le compte'}
        </PrimaryButton>
      </Form>

      <Switch>
        {isLogin ? 'Pas encore de compte ?' : 'Déjà un compte ?'}
        <TextButton onClick={toggleMode} disabled={loading}>{isLogin ? 'Créer un compte' : 'Se connecter'}</TextButton>
      </Switch>
    </Sheet>
  );
};

export default Auth;
