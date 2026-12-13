import { Router } from 'express';
import Reservation from '../models/Reservation.js';
import RestaurantTable from '../models/RestaurantTable.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { sendEmail, sendSms } from '../notifications.js';

const router = Router();
router.use(requireAuth);

const reservationTimes = ['17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00'];
const phonePattern = /^(?=(?:.*\d){7,15}$)\+?[0-9\s().-]{7,40}$/;

function localDateString(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function localTimeString(date = new Date()) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

async function findAvailableTable(guests, date, time, excludeId) {
  const tables = await RestaurantTable.find({ seats: { $gte: guests }, status: 'available' })
    .sort({ seats: 1, number: 1 });
  if (tables.length === 0) return '';
  const query = {
    date,
    time,
    table: { $in: tables.map((table) => table.number) },
    status: { $nin: ['cancelled', 'completed'] },
  };
  if (excludeId) query._id = { $ne: excludeId };
  const assigned = await Reservation.distinct('table', query);
  return tables.find((table) => !assigned.includes(table.number))?.number || '';
}

function isValidDateAndTime(date, time) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !reservationTimes.includes(time)) return false;
  const parsedDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime()) || localDateString(parsedDate) !== date || date < localDateString()) return false;
  return date !== localDateString() || time > localTimeString();
}

router.get('/', async (req, res, next) => {
  try {
    const query = req.user.role === 'admin' ? {} : { user: req.user.id };
    const reservations = await Reservation.find(query).sort({ date: 1, time: 1 }).populate('user', 'name email');
    return res.json({ reservations });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/calendar', async (req, res, next) => {
  try {
    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    if (req.user.role !== 'admin' && reservation.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'You can only access your own reservation.' });
    }
    const start = new Date(`${reservation.date}T${reservation.time}:00`);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const stamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const escapeText = (value) => String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Terracotta Restaurant//Reservation//EN',
      'BEGIN:VEVENT',
      `UID:${reservation.id}@terracotta.local`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${escapeText(`Terracotta reservation for ${reservation.guests} guests`)}`,
      `DESCRIPTION:${escapeText(reservation.notes || 'Restaurant reservation')}`,
      `LOCATION:${escapeText('Terracotta Restaurant')}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="terracotta-reservation-${reservation.date}.ics"`);
    return res.send(ics);
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, email, phone, guests, date, time, notes } = req.body ?? {};
    if (
      typeof name !== 'string' || !name.trim()
      || name.trim().length > 80
      || typeof email !== 'string' || email.trim().length > 254
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      || typeof phone !== 'string' || !phonePattern.test(phone.trim())
      || !Number.isInteger(guests) || guests < 1 || guests > 20
      || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || typeof time !== 'string' || !reservationTimes.includes(time)
      || (notes !== undefined && (typeof notes !== 'string' || notes.length > 500))
    ) {
      return res.status(400).json({ message: 'Please complete all required reservation details.' });
    }
    if (!isValidDateAndTime(date, time)) {
      return res.status(400).json({ message: 'Choose a valid date and reservation time in the future.' });
    }
    const table = await findAvailableTable(guests, date, time);
    const reservation = await Reservation.create({
      name, email, phone, guests, date, time, notes, table, user: req.user.id,
    });
    const confirmation = `Reservation confirmed for ${guests} guests at ${date} ${time}${table ? ` at table ${table}` : ''}.`;
    void sendEmail({ to: email, subject: 'Terracotta reservation confirmation', text: confirmation }).catch(() => undefined);
    void sendSms({ to: phone, text: `Terracotta: ${confirmation}` }).catch(() => undefined);
    return res.status(201).json({ reservation, assigned: Boolean(table) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/status', requireAdmin, async (req, res, next) => {
  try {
    const allowed = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];
    if (!allowed.includes(req.body?.status)) {
      return res.status(400).json({ message: 'Choose a valid reservation status.' });
    }
    const reservation = await Reservation.findByIdAndUpdate(
      req.params.id, { status: req.body.status }, { new: true, runValidators: true }
    );
    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    return res.json({ reservation });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    const updates = req.body ?? {};
    const fields = ['name', 'email', 'phone', 'guests', 'date', 'time', 'notes'];
    if (Object.keys(updates).some((field) => !fields.includes(field))) {
      return res.status(400).json({ message: 'Only reservation details can be edited here.' });
    }
    const next = { ...reservation.toObject(), ...updates };
    if (
      typeof next.name !== 'string' || !next.name.trim() || next.name.trim().length > 80
      || typeof next.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email.trim()) || next.email.trim().length > 254
      || typeof next.phone !== 'string' || !phonePattern.test(next.phone.trim())
      || !Number.isInteger(next.guests) || next.guests < 1 || next.guests > 20
      || !isValidDateAndTime(next.date, next.time)
      || (next.notes !== undefined && (typeof next.notes !== 'string' || next.notes.length > 500))
    ) {
      return res.status(400).json({ message: 'Please enter valid reservation details and choose a future date and time.' });
    }
    const changedSlot = next.date !== reservation.date || next.time !== reservation.time || next.guests !== reservation.guests;
    if (changedSlot) {
      const availableTable = await findAvailableTable(next.guests, next.date, next.time, reservation._id);
      reservation.table = availableTable;
    } else if (reservation.table) {
      const table = await RestaurantTable.findOne({ number: reservation.table });
      if (!table || table.seats < next.guests) reservation.table = '';
    }
    for (const field of fields) {
      if (updates[field] !== undefined) reservation[field] = field === 'name' || field === 'email' || field === 'phone'
        ? updates[field].trim()
        : updates[field];
    }
    await reservation.save();
    return res.json({ reservation, assigned: Boolean(reservation.table) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/table', requireAdmin, async (req, res, next) => {
  try {
    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    if (typeof req.body?.table !== 'string') {
      return res.status(400).json({ message: 'Choose a valid table or leave the reservation unassigned.' });
    }
    const tableNumber = req.body.table.trim();
    if (tableNumber) {
      const table = await RestaurantTable.findOne({ number: tableNumber });
      if (!table) return res.status(404).json({ message: 'Table not found.' });
      if (table.seats < reservation.guests) {
        return res.status(409).json({ message: 'That table does not have enough seats for this reservation.' });
      }
      const conflict = await Reservation.exists({
        _id: { $ne: reservation._id },
        date: reservation.date,
        time: reservation.time,
        table: tableNumber,
        status: { $nin: ['cancelled', 'completed'] },
      });
      if (conflict) return res.status(409).json({ message: 'That table is already assigned for this date and time.' });
    }
    reservation.table = tableNumber;
    await reservation.save();
    return res.json({ reservation });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/cancel', async (req, res, next) => {
  try {
    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    if (req.user.role !== 'admin' && reservation.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'You can only cancel your own reservations.' });
    }
    const today = localDateString();
    if (reservation.date < today || (reservation.date === today && reservation.time <= localTimeString())) {
      return res.status(409).json({ message: 'Past reservations cannot be cancelled.' });
    }
    if (!['pending', 'confirmed'].includes(reservation.status)) {
      return res.status(409).json({ message: 'This reservation can no longer be cancelled.' });
    }
    reservation.status = 'cancelled';
    await reservation.save();
    return res.json({ reservation });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const reservation = await Reservation.findByIdAndDelete(req.params.id);
    if (!reservation) return res.status(404).json({ message: 'Reservation not found.' });
    return res.json({ message: 'Reservation deleted.' });
  } catch (error) {
    return next(error);
  }
});

export default router;
