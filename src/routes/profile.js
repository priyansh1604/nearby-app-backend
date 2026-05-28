const { Router } = require('express');
const prisma = require('../lib/prisma');
const { authenticate } = require('../middleware/auth');

const router = Router();

// GET /api/profile — fetch current user's profile with stats
router.get('/', authenticate, async (req, res) => {
  try {
    const { id } = req.user;

    const [user, postsCount, meetupsCount, connectionsCount] = await Promise.all([
      prisma.user.findUnique({ where: { id } }),
      prisma.post.count({ where: { userId: id } }),
      prisma.meetupAttendee.count({ where: { userId: id } }),
      prisma.chatRoomParticipant.count({ where: { userId: id } }),
    ]);

    if (!user) return res.status(404).json({ error: 'User not found' });

    return res.json({
      id: user.id,
      name: user.name,
      handle: user.handle ? `@${user.handle}` : null,
      bio: user.bio,
      avatar: user.avatar,
      coverImage: user.coverImage,
      location: user.location,
      stats: { postsCount, meetupsCount, connectionsCount },
    });
  } catch (err) {
    console.error('Get profile error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/profile — update profile fields
router.put('/', authenticate, async (req, res) => {
  try {
    const { id } = req.user;
    const { name, handle, bio, location, avatar, coverImage } = req.body;

    if (handle) {
      const taken = await prisma.user.findFirst({
        where: { handle, NOT: { id } },
      });
      if (taken) return res.status(409).json({ error: 'Handle already taken' });
    }

    await prisma.user.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(handle !== undefined && { handle }),
        ...(bio !== undefined && { bio }),
        ...(location !== undefined && { location }),
        ...(avatar !== undefined && { avatar }),
        ...(coverImage !== undefined && { coverImage }),
      },
    });

    return res.json({ success: true, message: 'Profile updated successfully' });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/profile/:userId — view any user's public profile
router.get('/:userId', authenticate, async (req, res) => {
  try {
    const { userId } = req.params;

    const [user, postsCount, meetupsCount] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.post.count({ where: { userId } }),
      prisma.meetupAttendee.count({ where: { userId } }),
    ]);

    if (!user) return res.status(404).json({ error: 'User not found' });

    return res.json({
      id: user.id,
      name: user.name,
      handle: user.handle ? `@${user.handle}` : null,
      bio: user.bio,
      avatar: user.avatar,
      coverImage: user.coverImage,
      location: user.location,
      stats: { postsCount, meetupsCount },
    });
  } catch (err) {
    console.error('Get user profile error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
