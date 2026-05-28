const { Router } = require('express');
const prisma = require('../lib/prisma');
const { authenticate } = require('../middleware/auth');

const router = Router();

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatTime(date) {
  return new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// GET /api/meetups?category=Sports
router.get('/', authenticate, async (req, res) => {
  try {
    const { category = 'all' } = req.query;
    const { id: userId } = req.user;

    const meetups = await prisma.meetup.findMany({
      where: {
        ...(category !== 'all' && { category }),
        eventDate: { gte: new Date() },
      },
      orderBy: { eventDate: 'asc' },
      include: {
        host: { select: { name: true, avatar: true } },
        _count: { select: { attendees: true } },
        attendees: { where: { userId }, select: { id: true } },
      },
    });

    return res.json(
      meetups.map((m) => ({
        id: m.id,
        title: m.title,
        category: m.category,
        description: m.description,
        image: m.image,
        time: formatTime(m.eventDate),
        date: formatDate(m.eventDate),
        location: m.location,
        attendeesCount: m._count.attendees,
        maxAttendees: m.maxAttendees,
        isJoined: m.attendees.length > 0,
        host: { name: m.host.name, avatar: m.host.avatar },
      }))
    );
  } catch (err) {
    console.error('Get meetups error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/meetups — create new meetup
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, category, description, image, eventDate, location, maxAttendees } = req.body;
    const { id: hostId } = req.user;

    if (!title || !category || !description || !image || !eventDate || !location) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    const meetup = await prisma.meetup.create({
      data: {
        title,
        category,
        description,
        image,
        eventDate: new Date(eventDate),
        location,
        hostId,
        maxAttendees: maxAttendees || 10,
      },
    });

    // Auto-join the host
    await prisma.meetupAttendee.create({ data: { meetupId: meetup.id, userId: hostId } });

    return res.status(201).json({ success: true, meetupId: meetup.id });
  } catch (err) {
    console.error('Create meetup error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/meetups/:id — meetup detail
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId } = req.user;

    const meetup = await prisma.meetup.findUnique({
      where: { id },
      include: {
        host: { select: { id: true, name: true, avatar: true, handle: true } },
        attendees: {
          include: { user: { select: { id: true, name: true, avatar: true } } },
        },
        _count: { select: { attendees: true } },
      },
    });

    if (!meetup) return res.status(404).json({ error: 'Meetup not found' });

    const isJoined = meetup.attendees.some((a) => a.userId === userId);

    return res.json({
      id: meetup.id,
      title: meetup.title,
      category: meetup.category,
      description: meetup.description,
      image: meetup.image,
      time: formatTime(meetup.eventDate),
      date: formatDate(meetup.eventDate),
      eventDate: meetup.eventDate,
      location: meetup.location,
      attendeesCount: meetup._count.attendees,
      maxAttendees: meetup.maxAttendees,
      isJoined,
      host: meetup.host,
      attendees: meetup.attendees.map((a) => ({
        id: a.user.id,
        name: a.user.name,
        avatar: a.user.avatar,
      })),
    });
  } catch (err) {
    console.error('Get meetup error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/meetups/:id/join — toggle RSVP
router.post('/:id/join', authenticate, async (req, res) => {
  try {
    const { id: meetupId } = req.params;
    const { id: userId } = req.user;

    const meetup = await prisma.meetup.findUnique({
      where: { id: meetupId },
      include: { _count: { select: { attendees: true } } },
    });

    if (!meetup) return res.status(404).json({ error: 'Meetup not found' });

    const existing = await prisma.meetupAttendee.findUnique({
      where: { meetupId_userId: { meetupId, userId } },
    });

    if (existing) {
      await prisma.meetupAttendee.delete({ where: { id: existing.id } });
    } else {
      if (meetup._count.attendees >= meetup.maxAttendees) {
        return res.status(409).json({ error: 'Meetup is full' });
      }
      await prisma.meetupAttendee.create({ data: { meetupId, userId } });

      if (meetup.hostId !== userId) {
        await prisma.notification.create({
          data: {
            userId: meetup.hostId,
            type: 'join',
            triggerUserId: userId,
            text: `joined your meetup "${meetup.title}"`,
            referenceId: meetupId,
          },
        });
      }
    }

    const attendeesCount = await prisma.meetupAttendee.count({ where: { meetupId } });
    return res.json({ joined: !existing, attendeesCount });
  } catch (err) {
    console.error('Toggle meetup join error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
