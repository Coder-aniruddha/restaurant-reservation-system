import { Router } from 'express';
import MenuItem from '../models/MenuItem.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function menuItemInput(body) {
  const { name, description = '', category, priceCents, imageUrl = '', available = true } = body ?? {};
  let validImageUrl = imageUrl === '';
  if (typeof imageUrl === 'string' && imageUrl.trim()) {
    try {
      validImageUrl = new URL(imageUrl.trim()).protocol === 'https:';
    } catch {
      validImageUrl = false;
    }
  }
  if (
    typeof name !== 'string' || !name.trim() || name.trim().length > 80
    || typeof description !== 'string' || description.length > 500
    || typeof category !== 'string' || !category.trim() || category.trim().length > 40
    || !Number.isInteger(priceCents) || priceCents < 1 || priceCents > 500000
    || typeof imageUrl !== 'string' || imageUrl.trim().length > 500 || !validImageUrl
    || typeof available !== 'boolean'
  ) {
    return null;
  }
  return {
    name: name.trim(),
    description: description.trim(),
    category: category.trim(),
    priceCents,
    imageUrl: imageUrl.trim(),
    available,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { available: true };
    const items = await MenuItem.find(filter).sort({ category: 1, name: 1 });
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const input = menuItemInput(req.body);
    if (!input) return res.status(400).json({ message: 'Enter a name, category, description up to 500 characters, and a valid price.' });
    const item = await MenuItem.create(input);
    return res.status(201).json({ item });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const input = menuItemInput(req.body);
    if (!input) return res.status(400).json({ message: 'Enter a name, category, description up to 500 characters, and a valid price.' });
    const item = await MenuItem.findByIdAndUpdate(req.params.id, input, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: 'Menu item not found.' });
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const item = await MenuItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Menu item not found.' });
    return res.json({ message: 'Menu item deleted.' });
  } catch (error) {
    return next(error);
  }
});

export default router;
