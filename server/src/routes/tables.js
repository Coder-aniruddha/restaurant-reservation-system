import { Router } from 'express';
import RestaurantTable from '../models/RestaurantTable.js';
import Reservation from '../models/Reservation.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function localDateString(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

router.get('/', async (req, res, next) => {
  try {
    const tables = await RestaurantTable.find().sort({ number: 1 });
    const todayReservations = await Reservation.find({
      date: localDateString(),
      table: { $ne: '' },
      status: { $in: ['pending', 'confirmed', 'seated'] },
    }).select('table status');
    const liveStatus = new Map();
    for (const reservation of todayReservations) {
      const status = reservation.status === 'seated' ? 'occupied' : 'reserved';
      if (status === 'occupied' || !liveStatus.has(reservation.table)) liveStatus.set(reservation.table, status);
    }
    return res.json({
      tables: tables.map((table) => ({
        ...table.toObject(),
        status: liveStatus.get(table.number) || table.status,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const { number, seats, section } = req.body ?? {};
    if (
      typeof number !== 'string' || !number.trim()
      || !Number.isInteger(seats) || seats < 1 || seats > 20
      || typeof section !== 'string' || !section.trim() || section.trim().length > 40
      || number.trim().length > 12
    ) {
      return res.status(400).json({ message: 'Enter a table number, 1 to 20 seats, and a section of up to 40 characters.' });
    }
    const table = await RestaurantTable.create({ number, seats, section });
    return res.status(201).json({ table });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That table number already exists.' });
    return next(error);
  }
});

router.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const updates = req.body ?? {};
    const allowedFields = ['status', 'number', 'seats', 'section'];
    if (Object.keys(updates).length === 0 || Object.keys(updates).some((field) => !allowedFields.includes(field))) {
      return res.status(400).json({ message: 'Provide valid table details or a table status.' });
    }
    if (
      (updates.status !== undefined && !['available', 'occupied', 'reserved'].includes(updates.status))
      || (updates.number !== undefined && (typeof updates.number !== 'string' || !updates.number.trim() || updates.number.trim().length > 12))
      || (updates.seats !== undefined && (!Number.isInteger(updates.seats) || updates.seats < 1 || updates.seats > 20))
      || (updates.section !== undefined && (typeof updates.section !== 'string' || !updates.section.trim() || updates.section.trim().length > 40))
    ) {
      return res.status(400).json({ message: 'Enter a valid table number, capacity, section, or status.' });
    }
    const table = await RestaurantTable.findById(req.params.id);
    if (!table) return res.status(404).json({ message: 'Table not found.' });
    const newNumber = updates.number?.trim() ?? table.number;
    const newSeats = updates.seats ?? table.seats;
    if (newNumber !== table.number || newSeats < table.seats) {
      const assignments = await Reservation.find({
        table: table.number,
        date: { $gte: localDateString() },
        status: { $in: ['pending', 'confirmed', 'seated'] },
      }).select('guests').lean();
      if (newNumber !== table.number && assignments.length > 0) {
        return res.status(409).json({ message: 'Reassign upcoming reservations before changing this table number.' });
      }
      if (newSeats < table.seats && assignments.some((reservation) => reservation.guests > newSeats)) {
        return res.status(409).json({ message: 'This table has upcoming reservations that need more seats.' });
      }
    }
    if (updates.status !== undefined) table.status = updates.status;
    if (updates.number !== undefined) table.number = newNumber;
    if (updates.seats !== undefined) table.seats = newSeats;
    if (updates.section !== undefined) table.section = updates.section.trim();
    try {
      await table.save();
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ message: 'That table number already exists.' });
      throw error;
    }
    return res.json({ table });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const table = await RestaurantTable.findById(req.params.id);
    if (!table) return res.status(404).json({ message: 'Table not found.' });
    const assignedReservations = await Reservation.countDocuments({
      table: table.number,
      date: { $gte: localDateString() },
      status: { $in: ['pending', 'confirmed', 'seated'] },
    });
    if (assignedReservations) {
      return res.status(409).json({ message: 'Reassign or cancel reservations at this table before removing it.' });
    }
    await table.deleteOne();
    return res.json({ message: 'Table deleted.' });
  } catch (error) {
    return next(error);
  }
});

export default router;
