
import { useState, useEffect } from 'react';
import './App.css';
import WritingPage from './WritingPage';
import AuthPage from './components/AuthPage';
import { supabase } from './lib/supabaseClient';

function App() {
  const [activeMode, setActiveMode] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Profile and messaging navigation
  const [initialProfileId, setInitialProfileId] = useState(null);
  const [initialRecipient, setInitialRecipient] = useState(null);

  // Password recovery states
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(
      window.location.hash.replace(/^#/, '')
    );

    return (
      params.get('reset-password') === 'true' ||
      params.get('type') === 'recovery' ||
      hashParams.get('type') === 'recovery'
    );
  });

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  const loadProfile = async (userId) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Profile loading error:', error.message);
      return;
    }

    setProfile(data);
  };

  // Authentication initialization and listener
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      const currentUser = session?.user ?? null;

      setUser(currentUser);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setShowAuth(false);
        setResetError('');
        setResetMessage('');
      }

      if (!currentUser) {
        setProfile(null);
      } else if (
        event === 'SIGNED_IN' ||
        event === 'USER_UPDATED' ||
        event === 'PASSWORD_RECOVERY'
      ) {
        Promise.resolve().then(() => {
          if (mounted) {
            loadProfile(currentUser.id);
          }
        });
      }

      if (event === 'SIGNED_OUT') {
        setShowAuth(false);
        setIsPasswordRecovery(false);
        setActiveMode(null);
        setInitialProfileId(null);
        setInitialRecipient(null);
      }

      setAuthLoading(false);
    });

    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error('Authentication initialization error:', error.message);
      }

      if (!mounted) return;

      const currentUser = data?.session?.user ?? null;

      setUser(currentUser);

      if (currentUser) {
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUser.id)
          .maybeSingle();

        if (profileError) {
          console.error('Profile loading error:', profileError.message);
        }

        if (mounted) {
          setProfile(profileData);
        }
      }

      if (mounted) {
        setAuthLoading(false);
      }
    };

    initializeAuth();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Update password after opening recovery email
  const handlePasswordReset = async (event) => {
    event.preventDefault();

    setResetError('');
    setResetMessage('');

    if (newPassword.length < 6) {
      setResetError(
        'Your password must contain at least 6 characters.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setResetError('Your passwords do not match.');
      return;
    }

    setResetLoading(true);

    try {
      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      if (!data?.user) {
        throw new Error(
          'Unable to verify your account. Please open the reset link again.'
        );
      }

      // Preserve the GitHub Pages project path
      window.history.replaceState(
        {},
        document.title,
        import.meta.env.BASE_URL
      );

      setNewPassword('');
      setConfirmPassword('');
      setResetMessage(
        'Your password has been updated successfully.'
      );

      setTimeout(() => {
        setIsPasswordRecovery(false);
        setResetMessage('');
        setActiveMode(null);
      }, 1800);
    } catch (error) {
      setResetError(
        error.message || 'Could not update your password.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  // Open a writing mode
  const openWritingPage = (mode) => {
    setInitialProfileId(null);
    setInitialRecipient(null);
    setActiveMode(mode);
    setMenuOpen(false);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Open your own profile from the navbar
  const openOwnProfile = () => {
    if (!user) {
      setShowAuth(true);
      return;
    }

    setInitialRecipient(null);
    setInitialProfileId(user.id);
    setActiveMode('public');
    setMenuOpen(false);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Open a person's conversation from their profile
  const handleMessageProfile = (person) => {
    if (!user) {
      setShowAuth(true);
      return;
    }

    if (!person?.id || person.id === user.id) return;

    setInitialProfileId(null);
    setInitialRecipient(person);
    setActiveMode('someone');
    setMenuOpen(false);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Return to homepage
  const goBackHome = () => {
    setActiveMode(null);
    setInitialProfileId(null);
    setInitialRecipient(null);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Logout
  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    setActiveMode(null);
    setInitialProfileId(null);
    setInitialRecipient(null);
  };

  if (authLoading) {
    return (
      <div className="homepage">
        <div className="auth-loading">Preparing your space...</div>
      </div>
    );
  }

  // Password recovery screen
  if (isPasswordRecovery) {
    return (
      <div className="password-reset-page">
        <section className="password-reset-card">
          <p className="auth-eyebrow">A PLACE FOR YOUR WORDS</p>

          <div className="auth-success-symbol">✧</div>

          <h1>Create a new password.</h1>

          <p className="auth-description">
            Choose a new password for your Unwritten account.
          </p>

          <form onSubmit={handlePasswordReset}>
            <label htmlFor="new-password">New password</label>

            <input
              id="new-password"
              type="password"
              placeholder="At least 6 characters"
              value={newPassword}
              onChange={(event) =>
                setNewPassword(event.target.value)
              }
              minLength={6}
              required
            />

            <label htmlFor="confirm-password">
              Confirm password
            </label>

            <input
              id="confirm-password"
              type="password"
              placeholder="Enter your password again"
              value={confirmPassword}
              onChange={(event) =>
                setConfirmPassword(event.target.value)
              }
              minLength={6}
              required
            />

            {resetError && (
              <p className="auth-error">{resetError}</p>
            )}

            {resetMessage && (
              <p className="auth-message">{resetMessage}</p>
            )}

            <button
              className="auth-submit"
              type="submit"
              disabled={resetLoading || Boolean(resetMessage)}
            >
              {resetLoading
                ? 'Updating...'
                : 'Update password'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  // Writing pages and profile pages
  if (activeMode) {
    return (
      <>
        <WritingPage
          writingMode={activeMode}
          onBack={goBackHome}
          user={user}
          profile={profile}
          onLogin={() => setShowAuth(true)}
          onProfileUpdated={() => user && loadProfile(user.id)}
          onMessageProfile={handleMessageProfile}
          initialProfileId={initialProfileId}
          onInitialProfileHandled={() => setInitialProfileId(null)}
          initialRecipient={initialRecipient}
          onInitialRecipientHandled={() => setInitialRecipient(null)}
        />

        {showAuth && (
          <AuthPage onClose={() => setShowAuth(false)} />
        )}
      </>
    );
  }

  return (
    <div className="homepage">
      <nav className="navbar" id="home">
        <a href="#home" className="brand">
          Unwritten.
        </a>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
        >
          {menuOpen ? '✕' : '☰'}
        </button>

        <div className={`nav-links ${menuOpen ? 'nav-open' : ''}`}>
          <a href="#home" onClick={() => setMenuOpen(false)}>
            Home
          </a>

          <a href="#discover" onClick={() => setMenuOpen(false)}>
            Your Space
          </a>

          <a href="#about" onClick={() => setMenuOpen(false)}>
            Our Story
          </a>
        </div>

        <div className="nav-account">
          {user ? (
            <>
              <button
                className="nav-avatar-button"
                onClick={openOwnProfile}
                title="View your profile"
              >
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="Your profile" />
                ) : (
                  <span>
                    {(profile?.display_name || user.email || 'W')
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
              </button>

              <span className="nav-user-name">
                {profile?.display_name || user.email}
              </span>

              <button
                className="nav-cta"
                onClick={handleLogout}
              >
                Log out
              </button>
            </>
          ) : (
            <button
              className="nav-cta"
              onClick={() => setShowAuth(true)}
            >
              Log in / Sign up
            </button>
          )}
        </div>
      </nav>

      <main>
        <section className="hero-section">
          <p className="hero-label">A PLACE FOR YOUR WORDS</p>

          <h1>
            Some words are too important
            <br />
            <span>to remain unwritten.</span>
          </h1>

          <p className="hero-description">
            A quiet corner of the internet for thoughts,
            stories and feelings that deserve to be shared.
          </p>

          <button
            className="hero-button"
            onClick={() => openWritingPage('public')}
          >
            Find your space →
          </button>

          <p className="hero-note">
            Write for yourself. Write for someone. Write for the world.
          </p>
        </section>

        <section className="sharing-section" id="discover">
          <p className="section-label">YOUR WORDS, YOUR CHOICE</p>

          <h2>
            Every thought deserves
            <br />
            its own space.
          </h2>

          <p className="sharing-description">
            Not everything we write is meant for the same audience.
            Choose where your words belong.
          </p>

          <div className="sharing-cards">
            <button
              className="sharing-card"
              onClick={() => openWritingPage('private')}
            >
              <span className="card-number">01</span>
              <span className="card-symbol">✧</span>
              <h3>Just for Me</h3>
              <p>
                A quiet space for thoughts you aren't ready to share.
              </p>
              <span className="card-action">
                Enter your journal →
              </span>
            </button>

            <button
              className="sharing-card"
              onClick={() => openWritingPage('someone')}
            >
              <span className="card-number">02</span>
              <span className="card-symbol">♡</span>
              <h3>For Someone</h3>
              <p>
                Letters, unsent words and feelings meant for someone special.
              </p>
              <span className="card-action">
                Write a letter →
              </span>
            </button>

            <button
              className="sharing-card"
              onClick={() => openWritingPage('public')}
            >
              <span className="card-number">03</span>
              <span className="card-symbol">✎</span>
              <h3>For the World</h3>
              <p>
                Share your writing and discover people through their words.
              </p>
              <span className="card-action">
                Explore the world →
              </span>
            </button>
          </div>
        </section>

        <section className="expression-section">
          <p className="section-label">
            THERE IS NO RIGHT WAY TO FEEL
          </p>

          <h2>
            Some days we write to understand.
            <br />
            Other days, just to let go.
          </h2>

          <div className="expression-grid">
            <div className="expression-card">
              <span>01 / REFLECT</span>
              <h3>For the thoughts that stay.</h3>
              <p>
                Sometimes writing is simply a way of understanding ourselves a little better.
              </p>
            </div>

            <div className="expression-card">
              <span>02 / EXPRESS</span>
              <h3>For the words left unsaid.</h3>
              <p>
                Write the letters you never sent and the feelings you never expressed.
              </p>
            </div>

            <div className="expression-card">
              <span>03 / CONNECT</span>
              <h3>For stories that bring us closer.</h3>
              <p>
                Discover writing that makes you feel understood.
              </p>
            </div>

            <div className="expression-card">
              <span>04 / DISCOVER</span>
              <h3>For people you haven't met.</h3>
              <p>
                Somewhere, someone might see the world just like you do.
              </p>
            </div>
          </div>
        </section>

        <section className="about-section" id="about">
          <p className="section-label">
            THE THOUGHT BEHIND UNWRITTEN
          </p>

          <h2>
            Maybe the right words
            <br />
            can help us find the right people.
          </h2>

          <p>
            Unwritten is a space where thoughts can find their words,
            where stories can find readers, and where people can discover
            one another through the things they write.
          </p>

          <button
            className="about-button"
            onClick={() => openWritingPage('public')}
          >
            Find your words →
          </button>
        </section>

        <footer className="footer">
          <div className="footer-content">
            <h2>Unwritten.</h2>

            <p>
              A place for the words you write, the stories you carry,
              and the people who might understand them.
            </p>

            <button
              className="footer-cta"
              onClick={() => openWritingPage('public')}
            >
              Start your story →
            </button>
          </div>

          <div className="footer-bottom">
            <p>© 2026 Unwritten. All words matter.</p>

            <div className="footer-links">
              <a href="#home">Home</a>
              <a href="#discover">Your Space</a>
              <a href="#about">Our Story</a>
            </div>
          </div>
        </footer>
      </main>

      {showAuth && (
        <AuthPage onClose={() => setShowAuth(false)} />
      )}
    </div>
  );
}

export default App;
