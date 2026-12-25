import { useState, useEffect } from 'react';
import { supabase } from './lib/supabaseClient';
import ForSomeone from './components/ForSomeone';
import ProfilePage from './components/ProfilePage';
import './WritingPage.css';

const samplePosts = [
  {
    id: 'sample-1',
    author: 'A quiet observer',
    title: 'Some people feel like home',
    content: 'There are people you meet and somehow, without trying, they make the world feel a little less unfamiliar. You do not have to explain every silence. You do not have to find the perfect words. Their presence is enough. Maybe home was never a place after all.',
    mood: 'Reflective',
    createdAt: '2026-12-18T10:00:00.000Z',
    isSample: true,
  },
  {
    id: 'sample-2',
    author: 'letters to nowhere',
    title: 'To the person I used to be',
    content: 'I hope you know that you did your best with what you knew. I hope you stop apologising for the versions of yourself that were simply trying to survive. You have grown in ways you once prayed for. Please be kinder to yourself.',
    mood: 'Hopeful',
    createdAt: '2026-12-17T12:00:00.000Z',
    isSample: true,
  },
  {
    id: 'sample-3',
    author: 'the unfinished poet',
    title: 'A little bit of everything',
    content: 'Some days I am a collection of unfinished sentences. Some days I am a thousand thoughts trying to become one. And some days, I am simply okay with not knowing what comes next.',
    mood: 'Melancholic',
    createdAt: '2026-12-16T09:00:00.000Z',
    isSample: true,
  },
];

const moods = [
  'Reflective',
  'Hopeful',
  'Happy',
  'Melancholic',
  'Confused',
  'Grateful',
];

function readStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

function formatDate(date) {
  if (!date) return 'Recently written';

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return 'Recently written';

  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getInitial(name) {
  return (name || 'W').charAt(0).toUpperCase();
}

function WritingPage({
  writingMode = 'public',
  onBack,
  user,
  profile,
  onLogin,
  onProfileUpdated,
  onMessageProfile,
  initialProfileId,
  onInitialProfileHandled,
  initialRecipient,
  onInitialRecipientHandled,
}) {
  // PROFILE NAVIGATION

  const [viewingProfileId, setViewingProfileId] = useState(
    initialProfileId || null
  );

  const [openedFromHome, setOpenedFromHome] = useState(
    Boolean(initialProfileId)
  );

  useEffect(() => {
    if (initialProfileId) {
      setViewingProfileId(initialProfileId);
      setOpenedFromHome(true);
      onInitialProfileHandled?.();
    }
  }, [initialProfileId]);

  const openProfile = (profileId) => {
    if (!profileId) return;

    setOpenedFromHome(false);
    setViewingProfileId(profileId);
    setSelectedPost(null);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProfileMessage = (person) => {
    setViewingProfileId(null);
    setOpenedFromHome(false);
    onMessageProfile?.(person);
  };

  const handleProfileBack = () => {
    if (openedFromHome) {
      setOpenedFromHome(false);
      onBack?.();
    } else {
      setViewingProfileId(null);
    }
  };

  // LOCAL STORAGE

  const [posts, setPosts] = useState(() =>
    readStorage('unwritten_posts', readStorage('posts', []))
  );

  const [savedPosts, setSavedPosts] = useState(() =>
    readStorage('unwritten_saved_posts', [])
  );

  const [likes, setLikes] = useState(() =>
    readStorage('unwritten_likes', [])
  );

  const [comments] = useState(() =>
    readStorage('unwritten_comments', {})
  );

  useEffect(() => {
    localStorage.setItem('unwritten_posts', JSON.stringify(posts));
    localStorage.setItem('posts', JSON.stringify(posts));
  }, [posts]);

  useEffect(() => {
    localStorage.setItem('unwritten_saved_posts', JSON.stringify(savedPosts));
  }, [savedPosts]);

  useEffect(() => {
    localStorage.setItem('unwritten_likes', JSON.stringify(likes));
  }, [likes]);

  // SUPABASE FOLLOWING DATA

  const [following, setFollowing] = useState([]);
  const [followLoading, setFollowLoading] = useState(false);

  useEffect(() => {
    let active = true;

    const loadFollowing = async () => {
      if (!user) {
        setFollowing([]);
        return;
      }

      const { data, error } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id);

      if (!active) return;

      if (error) {
        console.error('Could not load following:', error);
        return;
      }

      setFollowing((data || []).map((item) => item.following_id));
    };

    loadFollowing();

    return () => {
      active = false;
    };
  }, [user?.id]);

  // SUPABASE COMMUNITY DATA

  const [publicPosts, setPublicPosts] = useState([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState('');

  const [commentsByPostId, setCommentsByPostId] = useState({});
  const [loadedComments, setLoadedComments] = useState([]);

  const loadPublicPosts = async () => {
    setCommunityLoading(true);
    setCommunityError('');

    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('visibility', 'public')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Could not load public posts:', error);
      setCommunityError('We could not load the community writing. Please try again.');
      setCommunityLoading(false);
      return;
    }

    const userIds = [...new Set((data || []).map((post) => post.user_id))];

    let profilesById = {};

    if (userIds.length > 0) {
      const { data: profilesData, error: profileError } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .in('id', userIds);

      if (profileError) {
        console.error('Could not load writer profiles:', profileError);
      } else {
        profilesById = Object.fromEntries(
          (profilesData || []).map((item) => [item.id, item])
        );
      }
    }

    const formattedPosts = (data || []).map((post) => {
      const authorProfile = profilesById[post.user_id];

      return {
        ...post,
        createdAt: post.created_at,
        author: authorProfile?.display_name ||
          authorProfile?.username ||
          'A writer',
        avatarUrl: authorProfile?.avatar_url || '',
        username: authorProfile?.username || '',
        isDatabase: true,
      };
    });

    setPublicPosts(formattedPosts);
    setCommunityLoading(false);
  };

  useEffect(() => {
    if (writingMode === 'public') {
      loadPublicPosts();
    }
  }, [writingMode]);

  // GENERAL EDITOR STATE

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('Reflective');
  const [editingPostId, setEditingPostId] = useState(null);
  const [editingPostSource, setEditingPostSource] = useState('local');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMood, setSelectedMood] = useState('All');

  // COMMUNITY STATE

  const [feedTab, setFeedTab] = useState('For You');
  const [selectedPost, setSelectedPost] = useState(null);
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState(null);
  const [commentInputs, setCommentInputs] = useState({});
  const [randomPost, setRandomPost] = useState(null);

  // MODE DATA

  const modePosts = posts.filter(
    (post) => (post.mode || 'public') === writingMode
  );

  const legacyPublicPosts = posts
    .filter((post) => (post.mode || 'public') === 'public')
    .map((post) => ({
      ...post,
      author: post.author || 'You',
      isLegacyLocal: true,
    }));

  const communityPosts = [
    ...samplePosts,
    ...legacyPublicPosts,
    ...publicPosts,
  ].sort(
    (a, b) =>
      new Date(b.createdAt || b.created_at) -
      new Date(a.createdAt || a.created_at)
  );

  const myPublicPosts = [
    ...legacyPublicPosts,
    ...publicPosts.filter((post) => post.user_id === user?.id),
  ];

  // POST EDITOR

  const resetPostEditor = () => {
    setTitle('');
    setContent('');
    setMood('Reflective');
    setEditingPostId(null);
    setEditingPostSource('local');
  };

  const handlePublish = async () => {
    if (!content.trim()) {
      alert('Write something before publishing.');
      return;
    }

    if (writingMode === 'private') {
      const existingPost = posts.find(
        (post) => post.id === editingPostId
      );

      const postData = {
        id: editingPostId || Date.now(),
        title: title.trim(),
        content: content.trim(),
        mood,
        mode: 'private',
        createdAt: existingPost?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (editingPostId) {
        setPosts((previous) =>
          previous.map((post) =>
            post.id === editingPostId
              ? { ...post, ...postData }
              : post
          )
        );
      } else {
        setPosts((previous) => [postData, ...previous]);
      }

      resetPostEditor();
      return;
    }

    if (!user) {
      alert('Please log in or create an account before publishing.');
      onLogin?.();
      return;
    }

    if (editingPostId && editingPostSource === 'local') {
      setPosts((previous) =>
        previous.map((post) =>
          post.id === editingPostId
            ? {
                ...post,
                title: title.trim(),
                content: content.trim(),
                mood,
                updatedAt: new Date().toISOString(),
              }
            : post
        )
      );

      resetPostEditor();
      return;
    }

    if (editingPostId && editingPostSource === 'database') {
      const { error } = await supabase
        .from('posts')
        .update({
          title: title.trim(),
          content: content.trim(),
          mood,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingPostId)
        .eq('user_id', user.id);

      if (error) {
        console.error(error);
        alert('Could not update your writing. Please try again.');
        return;
      }

      await loadPublicPosts();
      resetPostEditor();
      return;
    }

    const { error } = await supabase
      .from('posts')
      .insert({
        user_id: user.id,
        title: title.trim(),
        content: content.trim(),
        mood,
        visibility: 'public',
        status: 'published',
      });

    if (error) {
      console.error('Publishing error:', error);
      alert('Your writing could not be published. Please try again.');
      return;
    }

    resetPostEditor();
    setFeedTab('For You');
    await loadPublicPosts();

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditPost = (post) => {
    setTitle(post.title || '');
    setContent(post.content || '');
    setMood(post.mood || 'Reflective');
    setEditingPostId(post.id);
    setEditingPostSource(post.isDatabase ? 'database' : 'local');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeletePost = async (post) => {
    if (!window.confirm('Are you sure you want to delete this writing?')) {
      return;
    }

    if (post.isDatabase) {
      if (!user || post.user_id !== user.id) {
        alert('You can only delete your own writing.');
        return;
      }

      const { error } = await supabase
        .from('posts')
        .delete()
        .eq('id', post.id)
        .eq('user_id', user.id);

      if (error) {
        console.error(error);
        alert('Could not delete this writing.');
        return;
      }

      setPublicPosts((previous) =>
        previous.filter((item) => item.id !== post.id)
      );
    } else {
      setPosts((previous) =>
        previous.filter((item) => item.id !== post.id)
      );
    }

    setSavedPosts((previous) =>
      previous.filter((postId) => postId !== post.id)
    );

    if (selectedPost?.id === post.id) {
      setSelectedPost(null);
    }
  };

  // FOLLOW, APPRECIATE AND SAVE

  const toggleFollow = async (profileId) => {
    if (!user) {
      onLogin?.();
      return;
    }

    if (!profileId || profileId === user.id || followLoading) return;

    setFollowLoading(true);

    const alreadyFollowing = following.includes(profileId);

    if (alreadyFollowing) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', profileId);

      if (error) {
        console.error('Unfollow error:', error);
        alert('Could not unfollow this writer.');
      } else {
        setFollowing((previous) =>
          previous.filter((id) => id !== profileId)
        );
      }
    } else {
      const { error } = await supabase
        .from('follows')
        .insert({
          follower_id: user.id,
          following_id: profileId,
        });

      if (error) {
        console.error('Follow error:', error);
        alert('Could not follow this writer.');
      } else {
        setFollowing((previous) =>
          previous.includes(profileId)
            ? previous
            : [...previous, profileId]
        );
      }
    }

    setFollowLoading(false);
  };

  const toggleLike = (id) => {
    setLikes((previous) =>
      previous.includes(id)
        ? previous.filter((postId) => postId !== id)
        : [...previous, id]
    );
  };

  const toggleSave = (id) => {
    setSavedPosts((previous) =>
      previous.includes(id)
        ? previous.filter((postId) => postId !== id)
        : [...previous, id]
    );
  };

  // SUPABASE COMMENTS

  const loadComments = async (postId) => {
    const { data, error } = await supabase
      .from('comments')
      .select('id, post_id, user_id, content, created_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Could not load comments:', error);
      alert('Could not load comments. Please try again.');
      return;
    }

    const userIds = [...new Set((data || []).map((item) => item.user_id))];

    let profilesById = {};

    if (userIds.length > 0) {
      const { data: profilesData, error: profileError } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .in('id', userIds);

      if (profileError) {
        console.error('Could not load commenter profiles:', profileError);
      } else {
        profilesById = Object.fromEntries(
          (profilesData || []).map((item) => [item.id, item])
        );
      }
    }

    const formattedComments = (data || []).map((comment) => {
      const commenter = profilesById[comment.user_id];

      return {
        ...comment,
        author: commenter?.display_name ||
          commenter?.username ||
          'A writer',
        avatarUrl: commenter?.avatar_url || '',
        createdAt: comment.created_at,
      };
    });

    setCommentsByPostId((previous) => ({
      ...previous,
      [postId]: formattedComments,
    }));

    setLoadedComments((previous) =>
      previous.includes(postId) ? previous : [...previous, postId]
    );
  };

  const toggleComments = async (post) => {
    if (!post.isDatabase) {
      setExpandedCommentsPostId(
        expandedCommentsPostId === post.id ? null : post.id
      );
      return;
    }

    if (expandedCommentsPostId === post.id) {
      setExpandedCommentsPostId(null);
      return;
    }

    setExpandedCommentsPostId(post.id);

    if (!loadedComments.includes(post.id)) {
      await loadComments(post.id);
    }
  };

  const addComment = async (postId) => {
    const text = (commentInputs[postId] || '').trim();

    if (!text) return;

    if (!user) {
      alert('Please log in to join the conversation.');
      onLogin?.();
      return;
    }

    const { error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        user_id: user.id,
        content: text,
      });

    if (error) {
      console.error('Comment error:', error);
      alert('Your comment could not be added. Please try again.');
      return;
    }

    setCommentInputs((previous) => ({
      ...previous,
      [postId]: '',
    }));

    await loadComments(postId);
  };

  const deleteComment = async (comment) => {
    if (!user || comment.user_id !== user.id) {
      alert('You can only delete your own comment.');
      return;
    }

    if (!window.confirm('Delete this comment?')) return;

    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', comment.id)
      .eq('user_id', user.id);

    if (error) {
      console.error(error);
      alert('Could not delete your comment.');
      return;
    }

    setCommentsByPostId((previous) => ({
      ...previous,
      [comment.post_id]: (previous[comment.post_id] || []).filter(
        (item) => item.id !== comment.id
      ),
    }));
  };

  // RANDOM DISCOVERY

  const discoverRandomPost = () => {
    const available = communityPosts.filter(
      (post) => post.id !== randomPost?.id
    );

    if (!available.length) return;

    const randomIndex = Math.floor(Math.random() * available.length);

    setRandomPost(available[randomIndex]);
    setFeedTab('Random');
  };

  // FEED FILTERING

  let visiblePosts = communityPosts;

  if (feedTab === 'Following') {
    visiblePosts = communityPosts.filter(
      (post) => post.user_id && following.includes(post.user_id)
    );
  }

  if (feedTab === 'Saved') {
    visiblePosts = communityPosts.filter(
      (post) => savedPosts.includes(post.id)
    );
  }

  if (feedTab === 'Random') {
    visiblePosts = randomPost ? [randomPost] : [];
  }

  // COMMENT DISPLAY

  const renderComments = (post) => {
    if (!post.isDatabase) {
      return (
        <div className="comment-section">
          <p className="no-comments">
            Comments are available on published community stories.
          </p>
        </div>
      );
    }

    const postComments = commentsByPostId[post.id] || [];

    return (
      <div className="comment-section">
        <h4>Words in response</h4>

        {postComments.length === 0 ? (
          <p className="no-comments">
            No responses yet. You could be the first.
          </p>
        ) : (
          postComments.map((comment) => (
            <div className="comment-item" key={comment.id}>
              <div className="comment-author-row">
                {comment.avatarUrl ? (
                  <img
                    src={comment.avatarUrl}
                    alt=""
                    className="comment-avatar"
                  />
                ) : (
                  <div className="comment-avatar comment-avatar-fallback">
                    {getInitial(comment.author)}
                  </div>
                )}

                <button
                  className="comment-profile-link"
                  onClick={() => openProfile(comment.user_id)}
                  disabled={!comment.user_id}
                >
                  {comment.author}
                </button>
              </div>

              <p>{comment.content}</p>
              <span>{formatDate(comment.createdAt)}</span>

              {user?.id === comment.user_id && (
                <button
                  className="delete-comment-btn"
                  onClick={() => deleteComment(comment)}
                >
                  Delete
                </button>
              )}
            </div>
          ))
        )}

        <div className="comment-input-row">
          <input
            type="text"
            placeholder="What did this writing make you feel?"
            value={commentInputs[post.id] || ''}
            onChange={(event) =>
              setCommentInputs((previous) => ({
                ...previous,
                [post.id]: event.target.value,
              }))
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') addComment(post.id);
            }}
          />

          <button onClick={() => addComment(post.id)}>
            Comment
          </button>
        </div>
      </div>
    );
  };

  // COMMUNITY POST CARD

  const renderPostCard = (post) => {
    const postComments = commentsByPostId[post.id] || [];
    const isLiked = likes.includes(post.id);
    const isSaved = savedPosts.includes(post.id);
    const isFollowing = following.includes(post.user_id);

    const isMine = post.isDatabase
      ? user?.id === post.user_id
      : !post.isSample && posts.some((item) => item.id === post.id);

    return (
      <article className="community-card" key={post.id}>
        <div className="community-card-top">
          <div className="writer-details">
            <button
              className="writer-profile-button"
              onClick={() => openProfile(post.user_id)}
              disabled={!post.user_id}
              aria-label={`View ${post.author}'s profile`}
            >
              {post.avatarUrl ? (
                <img
                  src={post.avatarUrl}
                  alt=""
                  className="writer-avatar"
                />
              ) : (
                <div className="writer-avatar">
                  {getInitial(post.author)}
                </div>
              )}
            </button>

            <div>
              <button
                className="writer-name profile-link"
                onClick={() => openProfile(post.user_id)}
                disabled={!post.user_id}
              >
                {post.author}
              </button>

              <p className="post-date">
                {formatDate(post.createdAt || post.created_at)}
              </p>
            </div>
          </div>

          {!isMine && post.user_id && (
            <button
              className={`follow-btn ${isFollowing ? 'following' : ''}`}
              onClick={() => toggleFollow(post.user_id)}
              disabled={followLoading}
            >
              {isFollowing ? 'Following' : '+ Follow'}
            </button>
          )}
        </div>

        <button
          className="community-post-content"
          onClick={() => setSelectedPost(post)}
        >
          {post.title && <h3>{post.title}</h3>}
          <p>{post.content}</p>
          <span className="read-more">Read full writing →</span>
        </button>

        <div className="community-post-meta">
          <span>{post.mood || 'Reflective'}</span>
        </div>

        <div className="community-actions">
          <button
            className={isLiked ? 'active-action' : ''}
            onClick={() => toggleLike(post.id)}
          >
            {isLiked ? '♥' : '♡'} Appreciate
          </button>

          <button
            className={expandedCommentsPostId === post.id ? 'active-action' : ''}
            onClick={() => toggleComments(post)}
          >
            ♧ {post.isDatabase ? postComments.length : 0} Comments
          </button>

          <button
            className={isSaved ? 'active-action' : ''}
            onClick={() => toggleSave(post.id)}
          >
            {isSaved ? '★ Saved' : '☆ Save'}
          </button>
        </div>

        {expandedCommentsPostId === post.id && renderComments(post)}

        {isMine && (
          <div className="my-post-actions">
            <button onClick={() => handleEditPost(post)}>Edit</button>
            <button onClick={() => handleDeletePost(post)}>Delete</button>
          </div>
        )}
      </article>
    );
  };

  // MODE HEADINGS

  const heading =
    writingMode === 'private'
      ? 'A little space for yourself.'
      : writingMode === 'someone'
      ? 'Find someone to talk to.'
      : 'Let your thoughts find words.';

  const subtitle =
    writingMode === 'private'
      ? 'Some thoughts are meant to stay with you.'
      : writingMode === 'someone'
      ? 'Connect with people on Unwritten through private conversations.'
      : 'Some words are too important to remain unwritten.';

  // PROFILE PAGE

  if (viewingProfileId) {
    return (
      <div className="writing-page">
        <header className="writing-header">
          <button
            className="back-home-btn"
            onClick={handleProfileBack}
          >
            ← Back
          </button>

          <span className="writing-brand">Unwritten.</span>
          <span className="writing-header-note">
            A place for your words
          </span>
        </header>

        <ProfilePage
          profileId={viewingProfileId}
          user={user}
          profile={profile}
          onBack={handleProfileBack}
          onProfileUpdated={onProfileUpdated}
          onMessage={handleProfileMessage}
        />
      </div>
    );
  }

  // MAIN PAGE

  return (
    <div className={`writing-page ${writingMode}-mode`}>
      <header className="writing-header">
        <button className="back-home-btn" onClick={onBack}>
          ← Back to Home
        </button>

        <span className="writing-brand">Unwritten.</span>
        <span className="writing-header-note">A place for your words</span>
      </header>

      <main className="writing-main">
        <section className="writing-intro">
          <p className="editor-eyebrow">
            {writingMode === 'private'
              ? 'YOUR PRIVATE SPACE'
              : writingMode === 'someone'
              ? 'CONNECT THROUGH WORDS'
              : 'A COMMUNITY OF WORDS'}
          </p>

          <h1>{heading}</h1>
          <p>{subtitle}</p>
        </section>

        {/* FOR SOMEONE */}

        {writingMode === 'someone' && (
          <ForSomeone
            user={user}
            profile={profile}
            onLogin={onLogin}
            onViewProfile={openProfile}
            initialRecipient={initialRecipient}
            onInitialRecipientHandled={onInitialRecipientHandled}
          />
        )}

        {/* PRIVATE JOURNAL */}

        {writingMode === 'private' && (
          <>
            <section className="writing-editor">
              <p className="editor-eyebrow">A PAGE OF YOUR OWN</p>

              <input
                className="writing-title-input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Give this thought a title..."
              />

              <textarea
                className="writing-content-input"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="Start wherever your thoughts take you..."
                rows="9"
              />

              <div className="mood-section">
                <span>How are you feeling?</span>
                <div className="mood-options">
                  {moods.map((item) => (
                    <button
                      key={item}
                      className={mood === item ? 'selected-mood' : ''}
                      onClick={() => setMood(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="writing-actions">
                <button onClick={resetPostEditor}>Clear</button>
                <button className="primary-writing-btn" onClick={handlePublish}>
                  {editingPostId ? 'Update Entry' : 'Save to Journal'}
                </button>
              </div>
            </section>

            <section className="published-posts">
              <div className="collection-heading">
                <h2>Your journal</h2>
                <span>{modePosts.length} entries</span>
              </div>

              <div className="journal-filters">
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search your writing..."
                />

                <select
                  value={selectedMood}
                  onChange={(event) => setSelectedMood(event.target.value)}
                >
                  <option value="All">All moods</option>
                  {moods.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>

              {modePosts.filter((post) => {
                const matchesSearch =
                  `${post.title || ''} ${post.content || ''}`
                    .toLowerCase()
                    .includes(searchQuery.toLowerCase());

                const matchesMood =
                  selectedMood === 'All' || post.mood === selectedMood;

                return matchesSearch && matchesMood;
              }).length === 0 ? (
                <div className="empty-writing">
                  <h3>Your pages are waiting.</h3>
                  <p>Every journal begins with a first thought.</p>
                </div>
              ) : (
                <div className="journal-list">
                  {modePosts
                    .filter((post) => {
                      const matchesSearch =
                        `${post.title || ''} ${post.content || ''}`
                          .toLowerCase()
                          .includes(searchQuery.toLowerCase());

                      const matchesMood =
                        selectedMood === 'All' || post.mood === selectedMood;

                      return matchesSearch && matchesMood;
                    })
                    .map((post) => (
                      <article className="post-card" key={post.id}>
                        <span className="post-date">{formatDate(post.createdAt)}</span>
                        <h3>{post.title || 'Untitled thought'}</h3>
                        <p>{post.content}</p>
                        <span className="post-mood">{post.mood}</span>

                        <div className="post-card-actions">
                          <button onClick={() => handleEditPost(post)}>Edit</button>
                          <button onClick={() => handleDeletePost(post)}>Delete</button>
                        </div>
                      </article>
                    ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* FOR THE WORLD */}

        {writingMode === 'public' && (
          <section className="world-section">
            <section className="writing-editor public-editor">
              <p className="editor-eyebrow">SOMETHING ON YOUR MIND?</p>

              <input
                className="writing-title-input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Give your writing a title..."
              />

              <textarea
                className="writing-content-input"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="Your words might mean something to someone..."
                rows="7"
              />

              <div className="mood-section">
                <span>Choose the feeling behind your words</span>
                <div className="mood-options">
                  {moods.map((item) => (
                    <button
                      key={item}
                      className={mood === item ? 'selected-mood' : ''}
                      onClick={() => setMood(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="writing-actions">
                <button onClick={resetPostEditor}>Clear</button>
                <button className="primary-writing-btn" onClick={handlePublish}>
                  {editingPostId ? 'Update Writing' : 'Publish to the World'}
                </button>
              </div>
            </section>

            <section className="discovery-section">
              <div className="discovery-heading">
                <div>
                  <p className="editor-eyebrow">WORDS BRING US TOGETHER</p>
                  <h2>Explore the world of words.</h2>
                  <p>Somewhere, someone might be feeling the same thing.</p>
                </div>

                <button
                  className="random-discover-btn"
                  onClick={discoverRandomPost}
                >
                  ✧ Surprise me
                </button>
              </div>

              <div className="discovery-options">
                {['For You', 'Following', 'Saved', 'Random'].map((tab) => (
                  <button
                    key={tab}
                    className={feedTab === tab ? 'active-discovery-tab' : ''}
                    onClick={() => {
                      if (tab === 'Random') {
                        discoverRandomPost();
                      } else {
                        setFeedTab(tab);
                      }
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="community-feed">
                {communityLoading ? (
                  <div className="empty-writing">
                    <p>Finding words from the community...</p>
                  </div>
                ) : communityError ? (
                  <div className="empty-writing">
                    <p>{communityError}</p>
                    <button onClick={loadPublicPosts}>Try again</button>
                  </div>
                ) : visiblePosts.length === 0 ? (
                  <div className="empty-writing community-empty">
                    {feedTab === 'Following' ? (
                      <>
                        <h3>Your reading circle starts here.</h3>
                        <p>Follow writers whose words speak to you. Their writing will appear here.</p>
                      </>
                    ) : feedTab === 'Saved' ? (
                      <>
                        <h3>Keep the words that stay with you.</h3>
                        <p>Save writing you would like to return to.</p>
                      </>
                    ) : (
                      <>
                        <h3>There is always another story.</h3>
                        <p>Explore the feed or discover something random.</p>
                      </>
                    )}
                  </div>
                ) : (
                  visiblePosts.map(renderPostCard)
                )}
              </div>

              <div className="community-note">
                <p>Every writer starts somewhere. Every story deserves to be read.</p>
              </div>
            </section>

            <section className="my-public-writing">
              <div className="collection-heading">
                <h2>Your published writing</h2>
                <span>{myPublicPosts.length} posts</span>
              </div>

              {myPublicPosts.length === 0 ? (
                <p className="empty-writing">
                  Your published stories will appear here.
                </p>
              ) : (
                <div className="journal-list">
                  {myPublicPosts.map((post) => (
                    <article className="post-card" key={post.id}>
                      <span className="post-date">
                        {formatDate(post.createdAt || post.created_at)}
                      </span>
                      <h3>{post.title || 'Untitled writing'}</h3>
                      <p>{post.content}</p>
                      <span className="post-mood">{post.mood}</span>

                      <div className="post-card-actions">
                        <button onClick={() => handleEditPost(post)}>Edit</button>
                        <button onClick={() => handleDeletePost(post)}>Delete</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </section>
        )}
      </main>

      {/* FULL STORY READER */}

      {selectedPost && (
        <div
          className="post-reader-overlay"
          onClick={() => setSelectedPost(null)}
        >
          <article
            className="post-reader"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="close-reader-btn"
              onClick={() => setSelectedPost(null)}
            >
              ✕
            </button>

            <p className="editor-eyebrow">A STORY FROM THE COMMUNITY</p>

            <div className="reader-author">
              {selectedPost.avatarUrl ? (
                <img
                  src={selectedPost.avatarUrl}
                  alt=""
                  className="comment-avatar"
                />
              ) : null}

              Written by{' '}
              <button
                className="comment-profile-link"
                onClick={() => openProfile(selectedPost.user_id)}
                disabled={!selectedPost.user_id}
              >
                {selectedPost.author}
              </button>
            </div>

            <h2>{selectedPost.title || 'A thought shared with the world'}</h2>

            <p className="reader-date">
              {formatDate(selectedPost.createdAt || selectedPost.created_at)}
            </p>

            <div className="reader-content">{selectedPost.content}</div>

            <button
              className="reader-follow-btn"
              onClick={() => toggleFollow(selectedPost.user_id)}
              disabled={
                !selectedPost.user_id ||
                selectedPost.user_id === user?.id ||
                followLoading
              }
            >
              {user && selectedPost.user_id === user.id
                ? 'Your writing'
                : following.includes(selectedPost.user_id)
                ? 'Following'
                : '+ Follow writer'}
            </button>

            <div className="reader-actions">
              <button onClick={() => toggleLike(selectedPost.id)}>
                {likes.includes(selectedPost.id) ? '♥ Appreciated' : '♡ Appreciate'}
              </button>

              <button onClick={() => toggleSave(selectedPost.id)}>
                {savedPosts.includes(selectedPost.id) ? '★ Saved' : '☆ Save'}
              </button>
            </div>

            {selectedPost.isDatabase ? (
              <>
                {!loadedComments.includes(selectedPost.id) && (
                  <button onClick={() => loadComments(selectedPost.id)}>
                    Load responses
                  </button>
                )}
                {renderComments(selectedPost)}
              </>
            ) : (
              renderComments(selectedPost)
            )}
          </article>
        </div>
      )}
    </div>
  );
}

export default WritingPage;