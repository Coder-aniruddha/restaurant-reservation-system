import { Router } from 'express';
import Reservation from '../models/Reservation.js';
import User from '../models/User.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireAdmin);
const phonePattern = /^(?=(?:.*\d){7,15}$)\+?[0-9\s().-]{7,40}$/;

router.get('/', async (_req, res, next) => {
  try {
    const [users, reservationDetails] = await Promise.all([
      User.find({ role: 'user' }).select('name email phone createdAt').sort({ name: 1 }),
      Reservation.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$user',
            reservationCount: { $sum: 1 },
            phone: { $first: '$phone' },
            lastReservationAt: { $first: '$createdAt' },
          },
        },
      ]),
    ]);
    const detailsByUser = new Map(reservationDetails.map((details) => [details._id.toString(), details]));
    const customers = users.map((user) => {
      const details = detailsByUser.get(user.id);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        joinedAt: user.createdAt,
        phone: user.phone || details?.phone || '',
        reservationCount: details?.reservationCount || 0,
        lastReservationAt: details?.lastReservationAt || null,
      };
    });
    return res.json({ customers });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const { name, email, phone } = req.body ?? {};
    if (
      typeof name !== 'string' || !name.trim() || name.trim().length > 80
      || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 254
      || typeof phone !== 'string' || (phone.trim() && !phonePattern.test(phone.trim()))
    ) {
      return res.status(400).json({ message: 'Enter a valid name, email address, and phone number.' });
    }
    const customer = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'user' },
      { name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim() },
      { new: true, runValidators: true },
    );
    if (!customer) return res.status(404).json({ message: 'Customer not found.' });
    return res.json({
      customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone },
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That email address belongs to another account.' });
    return next(error);
  }
});

export default router;
