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

// GET /api/posts?type=all&page=1&limit=10
router.get('/', authenticate, async (req, res) => {
  try {
    const { type = 'all', page = '1', limit = '10' } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const userId = req.user.id;
    const userLocation = req.user.location;

    const where = {
      ...(type !== 'all' && { type }),
      ...(userLocation && { location: userLocation }),
    };

    const posts = await prisma.post.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit),
      include: {
        user: { select: { name: true, handle: true, avatar: true, location: true } },
        _count: { select: { likes: true, comments: true } },
        likes: { where: { userId }, select: { id: true } },
        bookmarks: { where: { userId }, select: { id: true } },
      },
    });

    const result = posts.map((p) => ({
      id: p.id,
      type: p.type,
      text: p.text,
      image: p.image,
      likesCount: p._count.likes,
      commentsCount: p._count.comments,
      isLiked: p.likes.length > 0,
      isBookmarked: p.bookmarks.length > 0,
      time: timeAgo(p.createdAt),
      user: {
        name: p.user.name,
        handle: p.user.handle ? `@${p.user.handle}` : null,
        avatar: p.user.avatar,
        location: p.user.location,
      },
    }));

    return res.json(result);
  } catch (err) {
    console.error('Get posts error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/posts
router.post('/', authenticate, async (req, res) => {
  try {
    const { type, text, image } = req.body;
    const { id: userId, location } = req.user;

    if (!type || !text) return res.status(400).json({ error: 'type and text are required' });
    if (!location) return res.status(400).json({ error: 'Update your profile location before posting' });

    const post = await prisma.post.create({
      data: { userId, type, text, image, location },
    });

    return res.status(201).json({ success: true, postId: post.id });
  } catch (err) {
    console.error('Create post error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/posts/:id/like — toggle like
router.post('/:id/like', authenticate, async (req, res) => {
  try {
    const { id: postId } = req.params;
    const { id: userId } = req.user;

    const existing = await prisma.postLike.findUnique({
      where: { postId_userId: { postId, userId } },
    });

    if (existing) {
      await prisma.postLike.delete({ where: { id: existing.id } });
    } else {
      await prisma.postLike.create({ data: { postId, userId } });

      const post = await prisma.post.findUnique({ where: { id: postId } });
      if (post && post.userId !== userId) {
        const triggerUser = req.user;
        await prisma.notification.create({
          data: {
            userId: post.userId,
            type: 'like',
            triggerUserId: userId,
            text: `liked your post`,
            referenceId: postId,
          },
        });
      }
    }

    const likesCount = await prisma.postLike.count({ where: { postId } });
    return res.json({ liked: !existing, likesCount });
  } catch (err) {
    console.error('Toggle like error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/:id/comments
router.get('/:id/comments', authenticate, async (req, res) => {
  try {
    const { id: postId } = req.params;

    const comments = await prisma.postComment.findMany({
      where: { postId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { name: true, avatar: true } },
      },
    });

    return res.json(
      comments.map((c) => ({
        id: c.id,
        text: c.text,
        createdAt: c.createdAt,
        user: { name: c.user.name, avatar: c.user.avatar },
      }))
    );
  } catch (err) {
    console.error('Get comments error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/posts/:id/comments
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { id: postId } = req.params;
    const { id: userId } = req.user;
    const { text } = req.body;

    if (!text) return res.status(400).json({ error: 'text is required' });

    const comment = await prisma.postComment.create({ data: { postId, userId, text } });

    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (post && post.userId !== userId) {
      await prisma.notification.create({
        data: {
          userId: post.userId,
          type: 'comment',
          triggerUserId: userId,
          text: `commented on your post`,
          referenceId: postId,
        },
      });
    }

    return res.status(201).json({ success: true, commentId: comment.id });
  } catch (err) {
    console.error('Create comment error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/posts/:id/bookmark — toggle bookmark
router.post('/:id/bookmark', authenticate, async (req, res) => {
  try {
    const { id: postId } = req.params;
    const { id: userId } = req.user;

    const existing = await prisma.postBookmark.findUnique({
      where: { postId_userId: { postId, userId } },
    });

    if (existing) {
      await prisma.postBookmark.delete({ where: { id: existing.id } });
    } else {
      await prisma.postBookmark.create({ data: { postId, userId } });
    }

    return res.json({ bookmarked: !existing });
  } catch (err) {
    console.error('Toggle bookmark error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/bookmarks — list user's saved posts
router.get('/bookmarks/me', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;

    const bookmarks = await prisma.postBookmark.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        post: {
          include: {
            user: { select: { name: true, handle: true, avatar: true } },
            _count: { select: { likes: true, comments: true } },
          },
        },
      },
    });

    return res.json(
      bookmarks.map((b) => ({
        id: b.post.id,
        type: b.post.type,
        text: b.post.text,
        image: b.post.image,
        likesCount: b.post._count.likes,
        commentsCount: b.post._count.comments,
        time: timeAgo(b.post.createdAt),
        user: {
          name: b.post.user.name,
          handle: b.post.user.handle ? `@${b.post.user.handle}` : null,
          avatar: b.post.user.avatar,
        },
      }))
    );
  } catch (err) {
    console.error('Get bookmarks error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
