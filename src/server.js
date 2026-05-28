require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./lib/swagger');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const postsRoutes = require('./routes/posts');
const meetupsRoutes = require('./routes/meetups');
const groupsRoutes = require('./routes/groups');
const chatsRoutes = require('./routes/chats');
const notificationsRoutes = require('./routes/notifications');
const { authenticate } = require('./middleware/auth');

const app = express();
const httpServer = http.createServer(app);

// --- Socket.IO setup ---
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);

const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins.length ? allowedOrigins : '*',
    methods: ['GET', 'POST'],
  },
});

app.set('io', io);

// Authenticate socket connections using Firebase token
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication required'));

  // Reuse the same auth logic
  const fakeReq = { headers: { authorization: `Bearer ${token}` } };
  const fakeRes = {
    status: () => ({ json: (err) => next(new Error(err.error)) }),
  };
  const { authenticate: auth } = require('./middleware/auth');

  // Simple inline verify to avoid response-object coupling
  const { auth: firebaseAuth } = require('./lib/firebaseAdmin');
  const prisma = require('./lib/prisma');
  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    const user = await prisma.user.findUnique({ where: { firebaseUid: decoded.uid } });
    if (!user) return next(new Error('User not found'));
    socket.user = user;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const userId = socket.user.id;
  console.log(`Socket connected: user=${userId}`);

  // Join user's own room to receive targeted notifications
  socket.join(`user:${userId}`);

  // Join a chat room
  socket.on('join_room', (roomId) => {
    socket.join(roomId);
  });

  // Leave a chat room
  socket.on('leave_room', (roomId) => {
    socket.leave(roomId);
  });

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: user=${userId}`);
  });
});

// --- Express middleware ---
app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));

// Rate limiting — 100 requests per minute per IP
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please slow down.' },
  })
);

// --- Swagger UI ---
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api/docs.json', (_, res) => res.json(swaggerSpec));

// --- Routes ---
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/meetups', meetupsRoutes);
app.use('/api/groups', groupsRoutes);
app.use('/api/chats', chatsRoutes);
app.use('/api/notifications', notificationsRoutes);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

// 404 catch-all
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// --- Start ---
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`NearBy API running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
});
