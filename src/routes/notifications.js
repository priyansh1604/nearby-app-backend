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

// GET /api/notifications
router.get('/', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;

    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        triggerUser: { select: { name: true, avatar: true } },
      },
    });

    return res.json(
      notifications.map((n) => ({
        id: n.id,
        type: n.type,
        text: n.text,
        time: timeAgo(n.createdAt),
        read: n.read,
        triggerUser: { name: n.triggerUser.name, avatar: n.triggerUser.avatar },
        referenceId: n.referenceId,
      }))
    );
  } catch (err) {
    console.error('Get notifications error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/notifications/unread-count
router.get('/unread-count', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;
    const count = await prisma.notification.count({ where: { userId, read: false } });
    return res.json({ count });
  } catch (err) {
    console.error('Get unread count error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/notifications/read
router.put('/read', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;
    const { notificationIds } = req.body;

    if (!Array.isArray(notificationIds) || notificationIds.length === 0) {
      // Mark all as read
      await prisma.notification.updateMany({
        where: { userId, read: false },
        data: { read: true },
      });
    } else {
      await prisma.notification.updateMany({
        where: { id: { in: notificationIds }, userId },
        data: { read: true },
      });
    }

    return res.json({ success: true, message: 'Notifications marked as read' });
  } catch (err) {
    console.error('Mark read error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
