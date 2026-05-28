const swaggerJsdoc = require('swagger-jsdoc');

const definition = {
  openapi: '3.0.0',
  info: {
    title: 'NearBy API',
    version: '1.0.0',
    description:
      'REST API for the NearBy local community app. All protected routes require a Firebase ID Token in the Authorization header.',
  },
  servers: [{ url: 'http://localhost:3000', description: 'Local dev server' }],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'Firebase ID Token',
        description: 'Paste your Firebase ID Token here (obtained after OTP verification)',
      },
    },
    schemas: {
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Kabir Rao' },
          handle: { type: 'string', example: '@kabir' },
          bio: { type: 'string', example: 'Coffee enthusiast' },
          avatar: { type: 'string', format: 'uri' },
          coverImage: { type: 'string', format: 'uri' },
          location: { type: 'string', example: 'Koramangala, Bengaluru' },
        },
      },
      Post: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          type: { type: 'string', enum: ['discussion', 'meetup', 'recommendation', 'help'] },
          text: { type: 'string' },
          image: { type: 'string', format: 'uri', nullable: true },
          likesCount: { type: 'integer' },
          commentsCount: { type: 'integer' },
          isLiked: { type: 'boolean' },
          isBookmarked: { type: 'boolean' },
          time: { type: 'string', example: '2h ago' },
          user: { $ref: '#/components/schemas/UserMini' },
        },
      },
      UserMini: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          handle: { type: 'string' },
          avatar: { type: 'string', format: 'uri' },
          location: { type: 'string' },
        },
      },
      Comment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          text: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          user: { $ref: '#/components/schemas/UserMini' },
        },
      },
      Meetup: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          category: { type: 'string', enum: ['Sports', 'Study', 'Gaming', 'Fitness', 'Food'] },
          description: { type: 'string' },
          image: { type: 'string', format: 'uri' },
          time: { type: 'string', example: '6:30 AM' },
          date: { type: 'string', example: 'Sun, 18 Feb' },
          location: { type: 'string' },
          attendeesCount: { type: 'integer' },
          maxAttendees: { type: 'integer' },
          isJoined: { type: 'boolean' },
          host: { $ref: '#/components/schemas/UserMini' },
        },
      },
      Group: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          cover: { type: 'string', format: 'uri' },
          description: { type: 'string' },
          location: { type: 'string' },
          membersCount: { type: 'integer' },
          isJoined: { type: 'boolean' },
        },
      },
      ChatRoom: {
        type: 'object',
        properties: {
          roomId: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          avatar: { type: 'string', format: 'uri' },
          lastMessage: { type: 'string', nullable: true },
          lastMessageTime: { type: 'string', nullable: true },
          unreadCount: { type: 'integer' },
          isGroup: { type: 'boolean' },
        },
      },
      Message: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          text: { type: 'string' },
          mine: { type: 'boolean' },
          time: { type: 'string', example: '10:15 AM' },
          sender: {
            nullable: true,
            allOf: [{ $ref: '#/components/schemas/UserMini' }],
          },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          type: { type: 'string', enum: ['like', 'comment', 'join', 'message', 'follow'] },
          text: { type: 'string' },
          time: { type: 'string', example: '5m ago' },
          read: { type: 'boolean' },
          referenceId: { type: 'string', nullable: true },
          triggerUser: { $ref: '#/components/schemas/UserMini' },
        },
      },
      Error: {
        type: 'object',
        properties: { error: { type: 'string' } },
      },
      Success: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
        },
      },
    },
  },
  security: [{ BearerAuth: [] }],
  paths: {
    // ── Auth ──────────────────────────────────────────────────
    '/api/auth/sync': {
      post: {
        tags: ['Auth'],
        summary: 'Sync Firebase user with database',
        description:
          'Called immediately after Firebase OTP verification. Creates the user if new, then returns the full profile.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', example: 'Kabir Rao' },
                  location: { type: 'string', example: 'Indiranagar, Bengaluru' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'User synced successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean' },
                    user: { $ref: '#/components/schemas/User' },
                  },
                },
              },
            },
          },
          401: { description: 'Missing or invalid Firebase token', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },

    // ── Profile ───────────────────────────────────────────────
    '/api/profile': {
      get: {
        tags: ['Profile'],
        summary: 'Get current user profile + stats',
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: 'Profile with post/meetup/connection counts',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    { $ref: '#/components/schemas/User' },
                    {
                      type: 'object',
                      properties: {
                        stats: {
                          type: 'object',
                          properties: {
                            postsCount: { type: 'integer' },
                            meetupsCount: { type: 'integer' },
                            connectionsCount: { type: 'integer' },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          401: { description: 'Unauthorized' },
        },
      },
      put: {
        tags: ['Profile'],
        summary: 'Update current user profile',
        security: [{ BearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  handle: { type: 'string', example: 'kabir_rao' },
                  bio: { type: 'string' },
                  location: { type: 'string' },
                  avatar: { type: 'string', format: 'uri' },
                  coverImage: { type: 'string', format: 'uri' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Profile updated', content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } } },
          409: { description: 'Handle already taken' },
        },
      },
    },
    '/api/profile/{userId}': {
      get: {
        tags: ['Profile'],
        summary: "Get any user's public profile",
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'userId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Public profile', content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } },
          404: { description: 'User not found' },
        },
      },
    },

    // ── Posts ─────────────────────────────────────────────────
    '/api/posts': {
      get: {
        tags: ['Posts'],
        summary: 'Get neighborhood feed (paginated)',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['all', 'discussion', 'meetup', 'recommendation', 'help'], default: 'all' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Array of posts', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Post' } } } } },
        },
      },
      post: {
        tags: ['Posts'],
        summary: 'Publish a new post',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['type', 'text'],
                properties: {
                  type: { type: 'string', enum: ['discussion', 'meetup', 'recommendation', 'help'] },
                  text: { type: 'string', maxLength: 500 },
                  image: { type: 'string', format: 'uri' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Post created', content: { 'application/json': { schema: { type: 'object', properties: { success: { type: 'boolean' }, postId: { type: 'string', format: 'uuid' } } } } } },
          400: { description: 'Validation error' },
        },
      },
    },
    '/api/posts/bookmarks/me': {
      get: {
        tags: ['Posts'],
        summary: "List current user's bookmarked posts",
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Bookmarked posts', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Post' } } } } },
        },
      },
    },
    '/api/posts/{id}/like': {
      post: {
        tags: ['Posts'],
        summary: 'Toggle like on a post',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Like toggled', content: { 'application/json': { schema: { type: 'object', properties: { liked: { type: 'boolean' }, likesCount: { type: 'integer' } } } } } },
        },
      },
    },
    '/api/posts/{id}/comments': {
      get: {
        tags: ['Posts'],
        summary: 'Get comments for a post',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Comments list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Comment' } } } } },
        },
      },
      post: {
        tags: ['Posts'],
        summary: 'Submit a comment on a post',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } } } },
        },
        responses: {
          201: { description: 'Comment created', content: { 'application/json': { schema: { type: 'object', properties: { success: { type: 'boolean' }, commentId: { type: 'string', format: 'uuid' } } } } } },
        },
      },
    },
    '/api/posts/{id}/bookmark': {
      post: {
        tags: ['Posts'],
        summary: 'Toggle bookmark on a post',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Bookmark toggled', content: { 'application/json': { schema: { type: 'object', properties: { bookmarked: { type: 'boolean' } } } } } },
        },
      },
    },

    // ── Meetups ───────────────────────────────────────────────
    '/api/meetups': {
      get: {
        tags: ['Meetups'],
        summary: 'List upcoming meetups',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string', enum: ['all', 'Sports', 'Study', 'Gaming', 'Fitness', 'Food'], default: 'all' } },
        ],
        responses: {
          200: { description: 'Meetups list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Meetup' } } } } },
        },
      },
      post: {
        tags: ['Meetups'],
        summary: 'Host a new meetup',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title', 'category', 'description', 'image', 'eventDate', 'location'],
                properties: {
                  title: { type: 'string' },
                  category: { type: 'string', enum: ['Sports', 'Study', 'Gaming', 'Fitness', 'Food'] },
                  description: { type: 'string' },
                  image: { type: 'string', format: 'uri' },
                  eventDate: { type: 'string', format: 'date-time' },
                  location: { type: 'string' },
                  maxAttendees: { type: 'integer', default: 10 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Meetup created', content: { 'application/json': { schema: { type: 'object', properties: { success: { type: 'boolean' }, meetupId: { type: 'string', format: 'uuid' } } } } } },
        },
      },
    },
    '/api/meetups/{id}': {
      get: {
        tags: ['Meetups'],
        summary: 'Get meetup details + attendees',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Meetup detail', content: { 'application/json': { schema: { $ref: '#/components/schemas/Meetup' } } } },
          404: { description: 'Not found' },
        },
      },
    },
    '/api/meetups/{id}/join': {
      post: {
        tags: ['Meetups'],
        summary: 'Toggle RSVP (join / leave) a meetup',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'RSVP toggled', content: { 'application/json': { schema: { type: 'object', properties: { joined: { type: 'boolean' }, attendeesCount: { type: 'integer' } } } } } },
          409: { description: 'Meetup is full' },
        },
      },
    },

    // ── Groups ────────────────────────────────────────────────
    '/api/groups': {
      get: {
        tags: ['Groups'],
        summary: 'List local community groups',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Groups list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Group' } } } } },
        },
      },
      post: {
        tags: ['Groups'],
        summary: 'Create a new group',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'cover', 'description', 'location'],
                properties: {
                  name: { type: 'string' },
                  cover: { type: 'string', format: 'uri' },
                  description: { type: 'string' },
                  location: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Group created', content: { 'application/json': { schema: { type: 'object', properties: { success: { type: 'boolean' }, groupId: { type: 'string', format: 'uuid' } } } } } },
        },
      },
    },
    '/api/groups/{id}': {
      get: {
        tags: ['Groups'],
        summary: 'Get group details with tab data',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'tab', in: 'query', schema: { type: 'string', enum: ['posts', 'members', 'events'], default: 'posts' } },
        ],
        responses: {
          200: { description: 'Group detail with tab content', content: { 'application/json': { schema: { $ref: '#/components/schemas/Group' } } } },
          404: { description: 'Not found' },
        },
      },
    },
    '/api/groups/{id}/join': {
      post: {
        tags: ['Groups'],
        summary: 'Toggle membership (join / leave) a group',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          200: { description: 'Membership toggled', content: { 'application/json': { schema: { type: 'object', properties: { joined: { type: 'boolean' }, membersCount: { type: 'integer' } } } } } },
          403: { description: 'Admin cannot leave' },
        },
      },
    },

    // ── Chats ─────────────────────────────────────────────────
    '/api/chats': {
      get: {
        tags: ['Chats'],
        summary: 'Get inbox (all active chat rooms)',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Inbox list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/ChatRoom' } } } } },
        },
      },
    },
    '/api/chats/dm': {
      post: {
        tags: ['Chats'],
        summary: 'Open or retrieve a DM with another user',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['targetUserId'], properties: { targetUserId: { type: 'string', format: 'uuid' } } } } },
        },
        responses: {
          200: { description: 'Existing DM room', content: { 'application/json': { schema: { type: 'object', properties: { roomId: { type: 'string', format: 'uuid' } } } } } },
          201: { description: 'New DM room created', content: { 'application/json': { schema: { type: 'object', properties: { roomId: { type: 'string', format: 'uuid' } } } } } },
        },
      },
    },
    '/api/chats/{roomId}/messages': {
      get: {
        tags: ['Chats'],
        summary: 'Get paginated messages in a room',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'roomId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: { description: 'Messages list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Message' } } } } },
          403: { description: 'Not a participant' },
        },
      },
      post: {
        tags: ['Chats'],
        summary: 'Send a message to a room',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } } } },
        },
        responses: {
          201: {
            description: 'Message sent',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean' },
                    message: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' }, createdAt: { type: 'string', format: 'date-time' } } },
                  },
                },
              },
            },
          },
        },
      },
    },

    // ── Notifications ─────────────────────────────────────────
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'Fetch activity notification log',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Notifications list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Notification' } } } } },
        },
      },
    },
    '/api/notifications/unread-count': {
      get: {
        tags: ['Notifications'],
        summary: 'Get unread notification count',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Count', content: { 'application/json': { schema: { type: 'object', properties: { count: { type: 'integer' } } } } } },
        },
      },
    },
    '/api/notifications/read': {
      put: {
        tags: ['Notifications'],
        summary: 'Mark notifications as read',
        description: 'Pass specific `notificationIds` to mark selectively, or omit to mark all as read.',
        security: [{ BearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { notificationIds: { type: 'array', items: { type: 'string', format: 'uuid' } } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Marked as read', content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } } },
        },
      },
    },

    // ── Health ────────────────────────────────────────────────
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check',
        security: [],
        responses: {
          200: { description: 'Server is up', content: { 'application/json': { schema: { type: 'object', properties: { status: { type: 'string' }, ts: { type: 'string', format: 'date-time' } } } } } },
        },
      },
    },
  },
};

const options = { definition, apis: [] };

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
