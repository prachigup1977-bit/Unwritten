
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import './ProfilePage.css';

function getInitial(name) {
  return (name || 'W').charAt(0).toUpperCase();
}

function formatDate(date) {
  if (!date) return '';

  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function ProfilePage({
  profileId,
  user,
  profile,
  onBack,
  onProfileUpdated,
  onMessage,
}) {
  const [viewedProfile, setViewedProfile] = useState(null);
  const [publicPosts, setPublicPosts] = useState([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);

  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');

  const [error, setError] = useState('');

  const isOwnProfile = user?.id === profileId;

  const loadProfileData = async () => {
    if (!profileId) return;

    setLoading(true);
    setError('');

    const { data: profileData, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', profileId)
      .maybeSingle();

    if (profileError || !profileData) {
      console.error('Profile loading error:', profileError);
      setError('We could not find this profile.');
      setLoading(false);
      return;
    }

    setViewedProfile(profileData);
    setDisplayName(profileData.display_name || '');
    setUsername(profileData.username || '');
    setBio(profileData.bio || '');

    const [
      postsResult,
      followersResult,
      followingResult,
    ] = await Promise.all([
      supabase
        .from('posts')
        .select('id, user_id, title, content, mood, created_at')
        .eq('user_id', profileId)
        .eq('visibility', 'public')
        .eq('status', 'published')
        .order('created_at', { ascending: false }),

      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', profileId),

      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('follower_id', profileId),
    ]);

    if (postsResult.error) {
      console.error('Profile posts error:', postsResult.error);
    }

    setPublicPosts(postsResult.data || []);
    setFollowersCount(followersResult.count || 0);
    setFollowingCount(followingResult.count || 0);

    if (user && !isOwnProfile) {
      const { data: followRow, error: followError } = await supabase
        .from('follows')
        .select('follower_id')
        .eq('follower_id', user.id)
        .eq('following_id', profileId)
        .maybeSingle();

      if (followError) {
        console.error('Follow status error:', followError);
      }

      setIsFollowing(!!followRow);
    } else {
      setIsFollowing(false);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadProfileData();
  }, [profileId, user?.id]);

  const handleSaveProfile = async () => {
    if (!displayName.trim() || !username.trim()) {
      alert('Display name and username cannot be empty.');
      return;
    }

    const cleanUsername = username.trim().toLowerCase();

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      alert('Username must be 3–20 characters and contain only letters, numbers, and underscores.');
      return;
    }

    setSaving(true);

    const { data, error: updateError } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim(),
        username: cleanUsername,
        bio: bio.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
      .select()
      .single();

    if (updateError) {
      console.error('Profile update error:', updateError);

      if (updateError.code === '23505') {
        alert('That username is already taken. Please choose another.');
      } else {
        alert('Could not update your profile. Please try again.');
      }

      setSaving(false);
      return;
    }

    setViewedProfile(data);
    setIsEditing(false);
    setSaving(false);
    onProfileUpdated?.();
  };

  // UPDATED AVATAR UPLOAD FUNCTION
  const handleAvatarUpload = async (event) => {
    const input = event.target;
    const file = input.files?.[0];

    input.value = '';

    if (!file || !user || !isOwnProfile) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Please choose an image smaller than 5 MB.');
      return;
    }

    setUploading(true);

    try {
      const extension =
        file.name.split('.').pop()?.toLowerCase() || 'jpg';

      const filePath = `${user.id}/${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type,
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const avatarUrl = urlData?.publicUrl;

      if (!avatarUrl) {
        throw new Error('Could not generate the image URL.');
      }

      const { data: updatedProfile, error: updateError } =
        await supabase
          .from('profiles')
          .update({ avatar_url: avatarUrl })
          .eq('id', user.id)
          .select()
          .single();

      if (updateError) throw updateError;

      setViewedProfile(updatedProfile);
      onProfileUpdated?.();

      alert('Your profile picture has been updated!');

    } catch (error) {
      console.error('Avatar upload failed:', error);

      alert(
        `Could not update your profile picture: ${
          error.message || 'Please try again.'
        }`
      );

    } finally {
      setUploading(false);
    }
  };

  const handleFollow = async () => {
    if (!user) {
      alert('Please log in to follow people.');
      return;
    }

    if (user.id === profileId || followLoading) return;

    setFollowLoading(true);

    if (isFollowing) {
      const { error: deleteError } = await supabase
        .from('follows')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', profileId);

      if (deleteError) {
        console.error('Unfollow error:', deleteError);
        alert('Could not unfollow this user.');
      } else {
        setIsFollowing(false);
        setFollowersCount((count) => Math.max(0, count - 1));
      }
    } else {
      const { error: insertError } = await supabase
        .from('follows')
        .insert({
          follower_id: user.id,
          following_id: profileId,
        });

      if (insertError) {
        console.error('Follow error:', insertError);
        alert('Could not follow this user.');
      } else {
        setIsFollowing(true);
        setFollowersCount((count) => count + 1);
      }
    }

    setFollowLoading(false);
  };

  if (loading) {
    return (
      <div className="profile-loading">
        <p>Finding this writer...</p>
      </div>
    );
  }

  if (error || !viewedProfile) {
    return (
      <div className="profile-error">
        <p>{error || 'Profile unavailable.'}</p>
        <button onClick={onBack}>Go back</button>
      </div>
    );
  }

  return (
    <main className="profile-page">
      <button className="profile-back-btn" onClick={onBack}>
        ← Back
      </button>

      <section className="profile-card">
        <div className="profile-top">
          <div className="profile-avatar-wrapper">
            {viewedProfile.avatar_url ? (
              <img
                src={viewedProfile.avatar_url}
                alt="Profile"
                className="profile-avatar-large"
              />
            ) : (
              <div className="profile-avatar-large profile-avatar-fallback">
                {getInitial(viewedProfile.display_name || viewedProfile.username)}
              </div>
            )}

            {isOwnProfile && (
              <label className="avatar-upload-label">
                {uploading ? 'Uploading...' : 'Change photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  disabled={uploading}
                  hidden
                />
              </label>
            )}
          </div>

          <div className="profile-information">
            {!isEditing ? (
              <>
                <h1>{viewedProfile.display_name || viewedProfile.username}</h1>
                <p className="profile-username">
                  @{viewedProfile.username}
                </p>
                <p className="profile-bio">
                  {viewedProfile.bio || 'A little mystery, a lot of words.'}
                </p>
              </>
            ) : (
              <div className="profile-edit-fields">
                <label>
                  Display name
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    maxLength={40}
                  />
                </label>

                <label>
                  Username
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    maxLength={20}
                  />
                </label>

                <label>
                  Bio
                  <textarea
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    maxLength={160}
                    rows={3}
                    placeholder="A little about yourself..."
                  />
                </label>

                <span className="profile-character-count">
                  {bio.length}/160
                </span>
              </div>
            )}

            <div className="profile-statistics">
              <div>
                <strong>{publicPosts.length}</strong>
                <span>Posts</span>
              </div>
              <div>
                <strong>{followersCount}</strong>
                <span>Followers</span>
              </div>
              <div>
                <strong>{followingCount}</strong>
                <span>Following</span>
              </div>
            </div>

            <div className="profile-buttons">
              {isOwnProfile ? (
                isEditing ? (
                  <>
                    <button
                      className="profile-primary-btn"
                      onClick={handleSaveProfile}
                      disabled={saving}
                    >
                      {saving ? 'Saving...' : 'Save changes'}
                    </button>

                    <button
                      className="profile-secondary-btn"
                      onClick={() => {
                        setDisplayName(viewedProfile.display_name || '');
                        setUsername(viewedProfile.username || '');
                        setBio(viewedProfile.bio || '');
                        setIsEditing(false);
                      }}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    className="profile-primary-btn"
                    onClick={() => setIsEditing(true)}
                  >
                    Edit profile
                  </button>
                )
              ) : (
                <>
                  <button
                    className="profile-primary-btn"
                    onClick={handleFollow}
                    disabled={followLoading || !user}
                  >
                    {followLoading
                      ? 'Please wait...'
                      : isFollowing
                      ? 'Following'
                      : '+ Follow'}
                  </button>

                  {onMessage && (
                    <button
                      className="profile-secondary-btn"
                      onClick={() => onMessage(viewedProfile)}
                    >
                      Message
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="profile-posts-section">
        <div className="profile-posts-heading">
          <p className="editor-eyebrow">WORDS SHARED WITH THE WORLD</p>
          <h2>{isOwnProfile ? 'Your published writing' : 'Published writing'}</h2>
        </div>

        {publicPosts.length === 0 ? (
          <div className="profile-empty-posts">
            <h3>No published writing yet.</h3>
            <p>
              When this writer shares something with the world, it will appear here.
            </p>
          </div>
        ) : (
          <div className="profile-post-list">
            {publicPosts.map((post) => (
              <article className="profile-post-card" key={post.id}>
                <span className="profile-post-date">
                  {formatDate(post.created_at)}
                </span>

                <h3>{post.title || 'A thought shared with the world'}</h3>
                <p>{post.content}</p>

                {post.mood && (
                  <span className="profile-post-mood">{post.mood}</span>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default ProfilePage;
