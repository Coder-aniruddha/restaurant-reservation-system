import { Router } from 'express';
import mongoose from 'mongoose';
import MenuItem from '../models/MenuItem.js';
import Order from '../models/Order.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import Stripe from 'stripe';

const router = Router();
router.use(requireAuth);

const orderStatuses = ['pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'];

router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { user: req.user.id };
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .populate('user', 'name email');
    return res.json({ orders });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { items, notes = '' } = req.body ?? {};
    if (
      !Array.isArray(items) || items.length < 1 || items.length > 30
      || typeof notes !== 'string' || notes.length > 500
    ) {
      return res.status(400).json({ message: 'Add items to your order and keep notes under 500 characters.' });
    }

    const quantities = new Map();
    for (const entry of items) {
      if (
        !entry || typeof entry.menuItem !== 'string'
        || !mongoose.isValidObjectId(entry.menuItem)
        || !Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 20
      ) {
        return res.status(400).json({ message: 'Choose valid menu items and quantities.' });
      }
      const id = entry.menuItem.toLowerCase();
      const quantity = (quantities.get(id) ?? 0) + entry.quantity;
      if (quantity > 20) return res.status(400).json({ message: 'Each item is limited to 20 per order.' });
      quantities.set(id, quantity);
    }

    const menuItems = await MenuItem.find({ _id: { $in: [...quantities.keys()] }, available: true });
    if (menuItems.length !== quantities.size) {
      return res.status(409).json({ message: 'One or more selected dishes are no longer available. Refresh the menu and try again.' });
    }

    const orderItems = menuItems.map((item) => ({
      menuItem: item._id,
      name: item.name,
      priceCents: item.priceCents,
      quantity: quantities.get(item.id),
    }));
    const totalCents = orderItems.reduce((total, item) => total + item.priceCents * item.quantity, 0);
    if (!Number.isSafeInteger(totalCents) || totalCents > 10000000) {
      return res.status(400).json({ message: 'The order total is too large.' });
    }

    const order = await Order.create({ user: req.user.id, items: orderItems, totalCents, notes: notes.trim() });
    return res.status(201).json({ order });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/status', requireAdmin, async (req, res, next) => {
  try {
    if (!orderStatuses.includes(req.body?.status)) {
      return res.status(400).json({ message: 'Choose a valid order status.' });
    }
    const order = await Order.findByIdAndUpdate(
      req.params.id, { status: req.body.status }, { new: true, runValidators: true }
    ).populate('user', 'name email');
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    return res.json({ order });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/cancel', async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (req.user.role !== 'admin' && order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'You can only cancel your own orders.' });
    }
    if (req.user.role !== 'admin' && order.status !== 'pending') {
      return res.status(409).json({ message: 'Only pending orders can be cancelled.' });
    }
    if (['completed', 'cancelled'].includes(order.status)) {
      return res.status(409).json({ message: 'This order can no longer be cancelled.' });
    }
    order.status = 'cancelled';
    await order.save();
    return res.json({ order });
  } catch (error) {
    return next(error);
  }
});

export default router;
