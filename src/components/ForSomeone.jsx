
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import './ForSomeone.css';

function formatTime(date) {
  if (!date) return '';

  return new Date(date).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatConversationDate(date) {
  if (!date) return '';

  const messageDate = new Date(date);
  const today = new Date();

  if (messageDate.toDateString() === today.toDateString()) {
    return formatTime(date);
  }

  return messageDate.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
  });
}

function getInitial(name = '') {
  return name.charAt(0).toUpperCase() || '?';
}

function ForSomeone({
  user,
  onLogin,
  onViewProfile,
  initialRecipient,
  onInitialRecipientHandled,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [discoverUsers, setDiscoverUsers] = useState([]);
  const [loadingDiscoverUsers, setLoadingDiscoverUsers] = useState(true);

  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const handledRecipient = useRef(null);

  // LOAD PEOPLE ON UNWRITTEN

  useEffect(() => {
    if (!user?.id) return;

    let cancelled = false;

    async function loadPeople() {
      setLoadingDiscoverUsers(true);

      const { data, error: peopleError } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .neq('id', user.id)
        .order('username', { ascending: true })
        .limit(50);

      if (cancelled) return;

      if (peopleError) {
        console.error('Could not load people:', peopleError);
        setDiscoverUsers([]);
      } else {
        setDiscoverUsers(data || []);
      }

      setLoadingDiscoverUsers(false);
    }

    loadPeople();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // LOAD EXISTING CONVERSATIONS

  async function loadConversations() {
    if (!user?.id) return [];

    setLoadingConversations(true);

    try {
      const { data: conversationData, error: conversationError } =
        await supabase
          .from('conversations')
          .select('*')
          .or(`user_one_id.eq.${user.id},user_two_id.eq.${user.id}`)
          .order('created_at', { ascending: false });

      if (conversationError) throw conversationError;

      if (!conversationData?.length) {
        setConversations([]);
        return [];
      }

      const otherUserIds = conversationData.map((conversation) =>
        conversation.user_one_id === user.id
          ? conversation.user_two_id
          : conversation.user_one_id
      );

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .in('id', otherUserIds);

      if (profilesError) throw profilesError;

      const { data: recentMessages, error: messagesError } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, content, created_at')
        .in(
          'conversation_id',
          conversationData.map((conversation) => conversation.id)
        )
        .order('created_at', { ascending: false });

      if (messagesError) throw messagesError;

      const enrichedConversations = conversationData.map((conversation) => {
        const otherUserId =
          conversation.user_one_id === user.id
            ? conversation.user_two_id
            : conversation.user_one_id;

        const otherUser = profiles?.find(
          (item) => item.id === otherUserId
        );

        const lastMessage = recentMessages?.find(
          (message) => message.conversation_id === conversation.id
        );

        return {
          ...conversation,
          otherUser,
          lastMessage,
        };
      });

      setConversations(enrichedConversations);
      return enrichedConversations;
    } catch (err) {
      console.error('Could not load conversations:', err);
      setError('Could not load your conversations. Please try again.');
      return [];
    } finally {
      setLoadingConversations(false);
    }
  }

  useEffect(() => {
    if (user?.id) {
      loadConversations();
    }
  }, [user?.id]);

  // SEARCH USERS

  useEffect(() => {
    if (!user?.id || !searchQuery.trim()) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;

    const searchUsers = async () => {
      setSearching(true);

      const { data, error: searchError } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .ilike('username', `%${searchQuery.trim()}%`)
        .neq('id', user.id)
        .limit(10);

      if (cancelled) return;

      if (searchError) {
        console.error('User search failed:', searchError);
        setSearchResults([]);
      } else {
        setSearchResults(data || []);
      }

      setSearching(false);
    };

    const timer = setTimeout(searchUsers, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, user?.id]);

  // LOAD MESSAGES

  async function loadMessages(conversationId) {
    setLoadingMessages(true);
    setError('');

    try {
      const { data, error: messagesError } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });

      if (messagesError) throw messagesError;

      setMessages(data || []);
    } catch (err) {
      console.error('Could not load messages:', err);
      setError('Could not load messages. Please try again.');
    } finally {
      setLoadingMessages(false);
    }
  }

  // OPEN OR CREATE CONVERSATION

  async function openConversation(otherUser) {
    if (!user?.id || !otherUser?.id || otherUser.id === user.id) return;

    setError('');
    setSearchQuery('');
    setSearchResults([]);

    const [firstUserId, secondUserId] =
      user.id < otherUser.id
        ? [user.id, otherUser.id]
        : [otherUser.id, user.id];

    try {
      // Check existing conversations first.
      let conversation = conversations.find(
        (item) =>
          item.user_one_id === firstUserId &&
          item.user_two_id === secondUserId
      );

      // Fetch from Supabase if not found in local state.
      if (!conversation) {
        const { data: existingConversation, error: fetchError } =
          await supabase
            .from('conversations')
            .select('*')
            .eq('user_one_id', firstUserId)
            .eq('user_two_id', secondUserId)
            .maybeSingle();

        if (fetchError) throw fetchError;

        conversation = existingConversation;
      }

      // Create only if no conversation exists.
      if (!conversation) {
        const { data: newConversation, error: createError } = await supabase
          .from('conversations')
          .insert({
            user_one_id: firstUserId,
            user_two_id: secondUserId,
          })
          .select()
          .single();

        if (createError) throw createError;

        conversation = newConversation;
      }

      const enrichedConversation = {
        ...conversation,
        otherUser,
      };

      setSelectedConversation(enrichedConversation);
      setMessages([]);

      await loadMessages(conversation.id);
      await loadConversations();
    } catch (err) {
      console.error('Could not open conversation:', err);
      setError('Could not start this conversation. Please try again.');
    }
  }

  // OPEN CONVERSATION REQUESTED FROM A PROFILE

  useEffect(() => {
    if (!user?.id || !initialRecipient?.id || loadingConversations) return;

    if (handledRecipient.current === initialRecipient.id) return;

    handledRecipient.current = initialRecipient.id;

    if (initialRecipient.id !== user.id) {
      openConversation(initialRecipient);
    }

    onInitialRecipientHandled?.();
  }, [initialRecipient?.id, user?.id, loadingConversations]);

  // SELECT CONVERSATION

  async function selectConversation(conversation) {
    setSelectedConversation(conversation);
    setMessages([]);
    await loadMessages(conversation.id);
  }

  // SEND MESSAGE

  async function sendMessage(event) {
    event?.preventDefault();

    const content = messageText.trim();

    if (!content || !selectedConversation || sending) return;

    setSending(true);
    setError('');

    try {
      const { data, error: sendError } = await supabase
        .from('messages')
        .insert({
          conversation_id: selectedConversation.id,
          sender_id: user.id,
          content,
        })
        .select()
        .single();

      if (sendError) throw sendError;

      setMessages((previous) => [...previous, data]);
      setMessageText('');

      const updatedConversations = await loadConversations();

      const updatedSelected = updatedConversations.find(
        (conversation) => conversation.id === selectedConversation.id
      );

      if (updatedSelected) {
        setSelectedConversation(updatedSelected);
      }
    } catch (err) {
      console.error('Could not send message:', err);
      setError('Your message could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  }

  // PERSON ROW

  const renderPerson = (person) => (
    <div className="someone-person" key={person.id}>
      <button
        type="button"
        className="someone-person-profile"
        onClick={() => onViewProfile?.(person.id)}
      >
        {person.avatar_url ? (
          <img src={person.avatar_url} alt="" />
        ) : (
          <span className="someone-avatar">
            {getInitial(person.display_name || person.username)}
          </span>
        )}

        <span className="someone-person-info">
          <strong>{person.display_name || person.username}</strong>
          <small>@{person.username}</small>
        </span>
      </button>

      <button
        type="button"
        className="someone-person-message"
        onClick={() => openConversation(person)}
      >
        Message
      </button>
    </div>
  );

  // LOGIN SCREEN

  if (!user) {
    return (
      <div className="someone-login">
        <span className="someone-eyebrow">A LITTLE CONNECTION</span>
        <h2>Conversations begin with a hello.</h2>
        <p>
          Sign in to find someone on Unwritten and start a private
          conversation.
        </p>
        <button className="someone-primary-btn" onClick={onLogin}>
          Sign in to continue
        </button>
      </div>
    );
  }

  return (
    <div className="someone-container">
      <div className="someone-layout">

        {/* LEFT PANEL */}

        <aside
          className={`someone-sidebar ${
            selectedConversation ? 'mobile-hidden' : ''
          }`}
        >
          <div className="someone-sidebar-heading">
            <div>
              <span className="someone-eyebrow">YOUR CONNECTIONS</span>
              <h3>Conversations</h3>
            </div>

            <span className="conversation-count">
              {conversations.length}
            </span>
          </div>

          {/* SEARCH */}

          <div className="someone-search">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Find someone by username..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                ×
              </button>
            )}
          </div>

          {/* SEARCH RESULTS */}

          {searchQuery.trim() ? (
            <div className="someone-search-results">
              <p className="someone-section-label">SEARCH RESULTS</p>

              {searching ? (
                <p className="someone-muted">Looking for people...</p>
              ) : searchResults.length === 0 ? (
                <p className="someone-muted">
                  No users found. Try another username.
                </p>
              ) : (
                searchResults.map(renderPerson)
              )}
            </div>
          ) : (
            <div className="someone-search-results">
              <p className="someone-section-label">
                PEOPLE ON UNWRITTEN
              </p>

              {loadingDiscoverUsers ? (
                <p className="someone-muted">Finding people...</p>
              ) : discoverUsers.length === 0 ? (
                <div className="someone-empty-list">
                  <span>♡</span>
                  <p>No other members yet.</p>
                  <small>New people will appear here.</small>
                </div>
              ) : (
                discoverUsers.map(renderPerson)
              )}
            </div>
          )}

          {/* CONVERSATION LIST */}

          <div className="someone-conversation-list">
            <p className="someone-section-label">
              RECENT CONVERSATIONS
            </p>

            {loadingConversations ? (
              <p className="someone-muted">Loading conversations...</p>
            ) : conversations.length === 0 ? (
              <div className="someone-empty-list">
                <span>♡</span>
                <p>No conversations yet.</p>
                <small>Find someone to say hello.</small>
              </div>
            ) : (
              conversations.map((conversation) => {
                const person = conversation.otherUser;

                if (!person) return null;

                return (
                  <div
                    className={`someone-conversation ${
                      selectedConversation?.id === conversation.id
                        ? 'active'
                        : ''
                    }`}
                    key={conversation.id}
                  >
                    <button
                      type="button"
                      className="someone-conversation-profile"
                      onClick={() => onViewProfile?.(person.id)}
                    >
                      {person.avatar_url ? (
                        <img src={person.avatar_url} alt="" />
                      ) : (
                        <span className="someone-avatar">
                          {getInitial(person.display_name || person.username)}
                        </span>
                      )}

                      <span className="someone-conversation-info">
                        <strong>
                          {person.display_name || person.username}
                        </strong>
                        <small>
                          {conversation.lastMessage?.content ||
                            'Start a conversation'}
                        </small>
                      </span>
                    </button>

                    <button
                      type="button"
                      className="someone-conversation-open"
                      onClick={() => selectConversation(conversation)}
                      aria-label={`Open conversation with ${person.display_name || person.username}`}
                    >
                      {formatConversationDate(
                        conversation.lastMessage?.created_at ||
                        conversation.created_at
                      )}
                      <span>→</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANEL */}

        <main
          className={`someone-chat ${
            selectedConversation ? 'mobile-active' : ''
          }`}
        >
          {selectedConversation ? (
            <>
              <div className="someone-chat-header">
                <button
                  className="someone-back-btn"
                  onClick={() => setSelectedConversation(null)}
                >
                  ← <span>Conversations</span>
                </button>

                <button
                  type="button"
                  className="someone-chat-person someone-chat-profile-button"
                  onClick={() =>
                    onViewProfile?.(selectedConversation.otherUser?.id)
                  }
                >
                  {selectedConversation.otherUser?.avatar_url ? (
                    <img
                      src={selectedConversation.otherUser.avatar_url}
                      alt=""
                    />
                  ) : (
                    <span className="someone-avatar">
                      {getInitial(
                        selectedConversation.otherUser?.display_name ||
                        selectedConversation.otherUser?.username
                      )}
                    </span>
                  )}

                  <span>
                    <strong>
                      {selectedConversation.otherUser?.display_name ||
                        selectedConversation.otherUser?.username}
                    </strong>
                    <small>
                      @{selectedConversation.otherUser?.username}
                    </small>
                  </span>
                </button>
              </div>

              <div className="someone-messages">
                {loadingMessages ? (
                  <p className="someone-muted">
                    Opening conversation...
                  </p>
                ) : messages.length === 0 ? (
                  <div className="someone-first-message">
                    <span>♡</span>
                    <h3>A conversation starts here.</h3>
                    <p>Send the first message whenever you're ready.</p>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`someone-message ${
                        message.sender_id === user.id
                          ? 'sent'
                          : 'received'
                      }`}
                    >
                      <div className="someone-message-bubble">
                        <p>{message.content}</p>
                        <small>{formatTime(message.created_at)}</small>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {error && (
                <p className="someone-error">{error}</p>
              )}

              <form
                className="someone-message-form"
                onSubmit={sendMessage}
              >
                <textarea
                  placeholder="Write something..."
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage(event);
                    }
                  }}
                  rows={1}
                />

                <button
                  type="submit"
                  disabled={!messageText.trim() || sending}
                >
                  {sending ? 'Sending...' : 'Send ↑'}
                </button>
              </form>

              <p className="someone-message-note">
                A private conversation between you and the person you're messaging.
              </p>
            </>
          ) : (
            <div className="someone-welcome">
              <span className="someone-welcome-symbol">♡</span>
              <span className="someone-eyebrow">A SPACE TO CONNECT</span>
              <h2>Some words are better shared.</h2>
              <p>
                Discover people on Unwritten or choose an existing
                conversation to continue talking.
              </p>
              <span className="someone-welcome-hint">
                Your conversations will appear here.
              </span>
            </div>
          )}
        </main>
      </div>

      {error && !selectedConversation && (
        <p className="someone-error">{error}</p>
      )}
    </div>
  );
}

export default ForSomeone;
