const { Router } = require('express');
const prisma = require('../lib/prisma');
const { authenticate } = require('../middleware/auth');

const router = Router();

function timeAgo(date) {
  const seconds = Math.floor((Date.now() - new Date(date)) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function formatTime(date) {
  return new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// GET /api/chats — inbox list
router.get('/', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;

    const participations = await prisma.chatRoomParticipant.findMany({
      where: { userId },
      include: {
        room: {
          include: {
            participants: {
              where: { NOT: { userId } },
              include: { user: { select: { name: true, avatar: true } } },
            },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { sender: { select: { name: true } } },
            },
            _count: { select: { messages: true } },
          },
        },
      },
      orderBy: { room: { updatedAt: 'desc' } },
    });

    const inbox = await Promise.all(
      participations.map(async (p) => {
        const room = p.room;
        const lastMsg = room.messages[0];

        const unreadCount = await prisma.message.count({
          where: {
            roomId: room.id,
            createdAt: { gt: p.lastReadAt },
            NOT: { senderId: userId },
          },
        });

        let name = room.name;
        let avatar = room.avatar;

        if (!room.isGroup && room.participants.length > 0) {
          const other = room.participants[0].user;
          name = other.name;
          avatar = other.avatar;
        }

        return {
          roomId: room.id,
          name,
          avatar,
          lastMessage: lastMsg
            ? room.isGroup
              ? `${lastMsg.sender.name}: ${lastMsg.text}`
              : lastMsg.text
            : null,
          lastMessageTime: lastMsg ? timeAgo(lastMsg.createdAt) : null,
          unreadCount,
          isGroup: room.isGroup,
        };
      })
    );

    return res.json(inbox);
  } catch (err) {
    console.error('Get inbox error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/chats/dm — open or get a DM with another user
router.post('/dm', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;
    const { targetUserId } = req.body;

    if (!targetUserId) return res.status(400).json({ error: 'targetUserId is required' });
    if (targetUserId === userId) return res.status(400).json({ error: 'Cannot DM yourself' });

    // Check if a DM room already exists between the two users
    const existing = await prisma.chatRoom.findFirst({
      where: {
        isGroup: false,
        AND: [
          { participants: { some: { userId } } },
          { participants: { some: { userId: targetUserId } } },
        ],
      },
    });

    if (existing) return res.json({ roomId: existing.id });

    const room = await prisma.chatRoom.create({
      data: {
        isGroup: false,
        participants: {
          create: [{ userId }, { userId: targetUserId }],
        },
      },
    });

    return res.status(201).json({ roomId: room.id });
  } catch (err) {
    console.error('Create DM error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/chats/:roomId/messages?page=1&limit=20
router.get('/:roomId/messages', authenticate, async (req, res) => {
  try {
    const { roomId } = req.params;
    const { id: userId } = req.user;
    const { page = '1', limit = '20' } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const participant = await prisma.chatRoomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (!participant) return res.status(403).json({ error: 'Not a participant of this room' });

    const messages = await prisma.message.findMany({
      where: { roomId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit),
      include: {
        sender: { select: { name: true, avatar: true } },
      },
    });

    // Mark room as read
    await prisma.chatRoomParticipant.update({
      where: { roomId_userId: { roomId, userId } },
      data: { lastReadAt: new Date() },
    });

    return res.json(
      messages.reverse().map((m) => ({
        id: m.id,
        text: m.text,
        mine: m.senderId === userId,
        time: formatTime(m.createdAt),
        sender: m.senderId === userId ? null : { name: m.sender.name, avatar: m.sender.avatar },
      }))
    );
  } catch (err) {
    console.error('Get messages error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/chats/:roomId/messages
router.post('/:roomId/messages', authenticate, async (req, res) => {
  try {
    const { roomId } = req.params;
    const { id: senderId } = req.user;
    const { text } = req.body;

    if (!text) return res.status(400).json({ error: 'text is required' });

    const participant = await prisma.chatRoomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId: senderId } },
    });
    if (!participant) return res.status(403).json({ error: 'Not a participant of this room' });

    const message = await prisma.message.create({
      data: { roomId, senderId, text },
    });

    await prisma.chatRoom.update({
      where: { id: roomId },
      data: { updatedAt: new Date() },
    });

    // Emit real-time event via Socket.IO (attached to req.app)
    const io = req.app.get('io');
    if (io) {
      io.to(roomId).emit('new_message', {
        id: message.id,
        text: message.text,
        senderId,
        roomId,
        createdAt: message.createdAt,
      });
    }

    return res.status(201).json({
      success: true,
      message: { id: message.id, text: message.text, createdAt: message.createdAt },
    });
  } catch (err) {
    console.error('Send message error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
