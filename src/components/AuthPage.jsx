
import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import './AuthPage.css';

function AuthPage({ onClose }) {
  const [isSignup, setIsSignup] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [signupComplete, setSignupComplete] = useState(false);

  // Always redirect authentication emails to the live website
  const SITE_URL =
    'https://prachigup1977-bit.github.io/Unwritten/';

  const handleSubmit = async (event) => {
    event.preventDefault();

    setLoading(true);
    setError('');
    setMessage('');

    try {
      // FORGOT PASSWORD
      if (isForgotPassword) {
        if (!email.trim()) {
          throw new Error(
            'Please enter your registered email address.'
          );
        }

        const { error: resetError } =
          await supabase.auth.resetPasswordForEmail(
            email.trim(),
            {
              redirectTo: `${SITE_URL}?reset-password=true`,
            }
          );

        if (resetError) throw resetError;

        setMessage(
          'If an account exists with this email, a password reset link has been sent. Please check your inbox.'
        );

        return;
      }

      // SIGN UP
      if (isSignup) {
        if (!displayName.trim() || !username.trim()) {
          throw new Error(
            'Please enter your name and username.'
          );
        }

        const cleanUsername = username.trim().toLowerCase();

        if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
          throw new Error(
            'Username must be 3–20 characters using letters, numbers or underscores.'
          );
        }

        if (password.length < 6) {
          throw new Error(
            'Password must be at least 6 characters long.'
          );
        }

        const { data, error: signupError } =
          await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: SITE_URL,
              data: {
                username: cleanUsername,
                display_name: displayName.trim(),
              },
            },
          });

        if (signupError) throw signupError;

        if (data.session) {
          setSignupComplete(true);
          setPassword('');
        } else {
          setMessage(
            'Your account has been created! Please check your email and click the confirmation link. After confirming, return here and log in.'
          );

          setIsSignup(false);
          setPassword('');
        }
      }

      // LOGIN
      else {
        const { error: loginError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

        if (loginError) throw loginError;

        onClose?.();
      }
    } catch (err) {
      setError(
        err.message || 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (mode) => {
    setIsSignup(mode === 'signup');
    setIsForgotPassword(mode === 'forgot');
    setError('');
    setMessage('');
    setPassword('');
  };

  return (
    <div className="auth-overlay" onClick={onClose}>
      <section
        className="auth-card"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="auth-close"
          onClick={onClose}
          aria-label="Close authentication"
        >
          ×
        </button>

        <p className="auth-eyebrow">A PLACE FOR YOUR WORDS</p>

        {signupComplete ? (
          <div className="auth-success">
            <div className="auth-success-symbol">✧</div>

            <h1>Your space is ready.</h1>

            <p className="auth-description">
              Your account has been created successfully.
              You're now signed in to Unwritten.
            </p>

            <p className="auth-message">
              Your words have found a place to belong.
            </p>

            <button className="auth-submit" onClick={onClose}>
              Continue to Unwritten →
            </button>
          </div>
        ) : (
          <>
            <h1>
              {isForgotPassword
                ? 'A fresh start.'
                : isSignup
                ? 'Find your space.'
                : 'Welcome back.'}
            </h1>

            <p className="auth-description">
              {isForgotPassword
                ? 'Enter your registered email and we’ll send you a link to reset your password.'
                : isSignup
                ? 'Create an account and give your words a place to belong.'
                : 'Your words are always welcome here.'}
            </p>

            <form onSubmit={handleSubmit}>
              {isSignup && !isForgotPassword && (
                <>
                  <label htmlFor="auth-display-name">
                    Display name
                  </label>

                  <input
                    id="auth-display-name"
                    value={displayName}
                    onChange={(event) =>
                      setDisplayName(event.target.value)
                    }
                    placeholder="How should we call you?"
                    maxLength={50}
                    required
                  />

                  <label htmlFor="auth-username">
                    Username
                  </label>

                  <input
                    id="auth-username"
                    value={username}
                    onChange={(event) =>
                      setUsername(event.target.value)
                    }
                    placeholder="Choose a username"
                    maxLength={20}
                    required
                  />

                  <small>
                    3–20 characters. Letters, numbers and underscores.
                  </small>
                </>
              )}

              <label htmlFor="auth-email">
                Email address
              </label>

              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />

              {!isForgotPassword && (
                <>
                  <label htmlFor="auth-password">
                    Password
                  </label>

                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="At least 6 characters"
                    minLength={6}
                    required
                  />
                </>
              )}

              {error && (
                <p className="auth-error">{error}</p>
              )}

              {message && (
                <p className="auth-message">{message}</p>
              )}

              <button
                className="auth-submit"
                type="submit"
                disabled={loading}
              >
                {loading
                  ? 'Please wait...'
                  : isForgotPassword
                  ? 'Send reset link'
                  : isSignup
                  ? 'Create account'
                  : 'Log in'}
              </button>
            </form>

            {isForgotPassword ? (
              <p className="auth-switch">
                Remembered your password?
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                >
                  {' '}Back to login
                </button>
              </p>
            ) : (
              <>
                {!isSignup && (
                  <p className="auth-switch">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                    >
                      Forgot password?
                    </button>
                  </p>
                )}

                <p className="auth-switch">
                  {isSignup
                    ? 'Already have an account?'
                    : 'New to Unwritten?'}

                  <button
                    type="button"
                    onClick={() =>
                      switchMode(isSignup ? 'login' : 'signup')
                    }
                  >
                    {isSignup ? ' Log in' : ' Sign up'}
                  </button>
                </p>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default AuthPage;
