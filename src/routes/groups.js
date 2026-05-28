const { Router } = require('express');
const prisma = require('../lib/prisma');
const { authenticate } = require('../middleware/auth');

const router = Router();

// GET /api/groups
router.get('/', authenticate, async (req, res) => {
  try {
    const { id: userId } = req.user;
    const userLocation = req.user.location;

    const groups = await prisma.group.findMany({
      where: userLocation ? { location: userLocation } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { members: true } },
        members: { where: { userId }, select: { id: true } },
      },
    });

    return res.json(
      groups.map((g) => ({
        id: g.id,
        name: g.name,
        cover: g.cover,
        membersCount: g._count.members,
        description: g.description,
        location: g.location,
        isJoined: g.members.length > 0,
      }))
    );
  } catch (err) {
    console.error('Get groups error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/groups — create a group (admin action)
router.post('/', authenticate, async (req, res) => {
  try {
    const { name, cover, description, location } = req.body;
    const { id: userId } = req.user;

    if (!name || !cover || !description || !location) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    const group = await prisma.group.create({ data: { name, cover, description, location } });

    await prisma.groupMember.create({
      data: { groupId: group.id, userId, role: 'ADMIN' },
    });

    return res.status(201).json({ success: true, groupId: group.id });
  } catch (err) {
    console.error('Create group error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/groups/:id?tab=posts|members|events
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { tab = 'posts' } = req.query;
    const { id: userId } = req.user;

    const group = await prisma.group.findUnique({
      where: { id },
      include: {
        _count: { select: { members: true } },
        members: { where: { userId }, select: { id: true } },
      },
    });

    if (!group) return res.status(404).json({ error: 'Group not found' });

    const base = {
      id: group.id,
      name: group.name,
      description: group.description,
      cover: group.cover,
      location: group.location,
      membersCount: group._count.members,
      isJoined: group.members.length > 0,
    };

    if (tab === 'members') {
      const members = await prisma.groupMember.findMany({
        where: { groupId: id },
        include: { user: { select: { id: true, name: true, avatar: true, handle: true } } },
      });
      return res.json({ ...base, members: members.map((m) => ({ ...m.user, role: m.role })) });
    }

    if (tab === 'events') {
      const chatRoom = await prisma.chatRoom.findFirst({ where: { groupId: id } });
      const events = await prisma.meetup.findMany({
        where: { location: { contains: group.location } },
        orderBy: { eventDate: 'asc' },
        take: 10,
      });
      return res.json({ ...base, events });
    }

    // Default: posts tab — fetch posts from the group's chat room or from members
    const memberIds = await prisma.groupMember
      .findMany({ where: { groupId: id }, select: { userId: true } })
      .then((ms) => ms.map((m) => m.userId));

    const posts = await prisma.post.findMany({
      where: { userId: { in: memberIds }, location: group.location },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { user: { select: { name: true, avatar: true } } },
    });

    return res.json({
      ...base,
      posts: posts.map((p) => ({
        id: p.id,
        text: p.text,
        createdAt: p.createdAt,
        user: { name: p.user.name, avatar: p.user.avatar },
      })),
    });
  } catch (err) {
    console.error('Get group detail error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/groups/:id/join — toggle membership
router.post('/:id/join', authenticate, async (req, res) => {
  try {
    const { id: groupId } = req.params;
    const { id: userId } = req.user;

    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    if (existing) {
      if (existing.role === 'ADMIN') {
        return res.status(403).json({ error: 'Admin cannot leave the group' });
      }
      await prisma.groupMember.delete({ where: { id: existing.id } });
    } else {
      await prisma.groupMember.create({ data: { groupId, userId, role: 'MEMBER' } });
    }

    const membersCount = await prisma.groupMember.count({ where: { groupId } });
    return res.json({ joined: !existing, membersCount });
  } catch (err) {
    console.error('Toggle group join error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
