import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { ClimbProvider } from '../climb/ClimbContext.jsx';
import { LayoutProvider, SideLists, useSideHidden } from '../layout/LayoutContext.jsx';
import { ClimbHabits } from './ClimbHabits.jsx';
import { Climber } from './Climber.jsx';
import { EmergencyButton } from './Emergency.jsx';
import { ProgressList } from './ProgressList.jsx';
import { WalkLayer } from './Walker.jsx';
import { Loading } from './ui.jsx';

const LEFT_LISTS = {
  challenges: <ClimbHabits />,
  climb: <Climber />,
  progress: <ProgressList />,
};

function Shell() {
  const noSide = useSideHidden('left');
  return (
    <div className={`app-shell${noSide ? ' app-shell--no-side' : ''}`}>
      <aside className="app-shell__side" aria-label="Your climbs">
        <SideLists side="left" lists={LEFT_LISTS} />
      </aside>
      <main id="main" className="page" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [signingOut, setSigningOut] = useState(false);

  if (user === undefined) {
    return (
      <main className="page page--center">
        <Loading label="Checking your session…" />
      </main>
    );
  }
  if (!user) {
    // After an explicit sign-out start fresh; after an expired session, return to the same page.
    return (
      <Navigate to="/login" replace state={signingOut ? undefined : { from: location.pathname }} />
    );
  }

  const handleLogout = async () => {
    setSigningOut(true);
    await logout();
  };

  return (
    <ClimbProvider>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar__inner">
          <Link to="/" className="brand" aria-label="move, go to Today">
            <img src="/move-mark.png" alt="" width="48" height="23" />
            <span className="brand__word">move</span>
          </Link>
          <nav aria-label="Main" className="nav">
            <NavLink to="/" end>
              Today
            </NavLink>
            <NavLink to="/habits">Habits</NavLink>
            <NavLink to="/progress">Progress</NavLink>
          </nav>
          <div className="topbar__account">
            <span className="topbar__email" title={user.email}>
              {user.email}
            </span>
            <EmergencyButton />
            <NavLink to="/appearance" className="button button--on-dark">
              Appearance
            </NavLink>
            <button
              type="button"
              className="button button--on-dark"
              onClick={handleLogout}
              disabled={signingOut}
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      </header>
      <LayoutProvider key={user.id} userId={user.id}>
        <Shell />
      </LayoutProvider>
      <WalkLayer />
    </ClimbProvider>
  );
}

/** Wraps sign-in and registration; signed-in users go straight to Today. */
export function AuthLayout() {
  const { user } = useAuth();
  const location = useLocation();
  if (user === undefined) {
    return (
      <main className="page page--center">
        <Loading label="Checking your session…" />
      </main>
    );
  }
  if (user) return <Navigate to={location.state?.from || '/'} replace />;
  return (
    <main className="auth">
      <div className="auth__panel">
        <img
          className="auth__logo"
          src="/move-logo.png"
          alt="move: Small steps. Big changes."
          width="240"
          height="193"
        />
        <Outlet />
      </div>
    </main>
  );
}
