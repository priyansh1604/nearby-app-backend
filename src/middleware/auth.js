const { auth } = require('../lib/firebaseAdmin');
const prisma = require('../lib/prisma');

async function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization token' });
  }

  const token = authHeader.split('Bearer ')[1];

  try {
    const decoded = await auth.verifyIdToken(token);
    const { uid, phone_number } = decoded;

    if (!phone_number) {
      return res.status(400).json({ error: 'Phone number not verified in Firebase account' });
    }

    let user = await prisma.user.findUnique({ where: { firebaseUid: uid } });

    if (!user) {
      user = await prisma.user.create({
        data: { firebaseUid: uid, phoneNumber: phone_number },
      });
    }

    req.user = user;
    next();
  } catch (err) {
    console.error('Auth error:', err.message);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { authenticate };
