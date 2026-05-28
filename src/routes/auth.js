const { Router } = require('express');
const prisma = require('../lib/prisma');
const { authenticate } = require('../middleware/auth');

const router = Router();

// POST /api/auth/sync
// Called after Firebase OTP verification to sync user into the DB and return the profile
router.post('/sync', authenticate, async (req, res) => {
  try {
    const { name, location } = req.body;
    const { id } = req.user;

    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(location && { location }),
      },
    });

    return res.json({ success: true, user });
  } catch (err) {
    console.error('Auth sync error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
