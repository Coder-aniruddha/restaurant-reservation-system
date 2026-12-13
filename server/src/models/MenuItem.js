import mongoose from 'mongoose';

const menuItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    category: { type: String, required: true, trim: true, maxlength: 40 },
    priceCents: { type: Number, required: true, min: 1, max: 500000 },
    imageUrl: { type: String, trim: true, maxlength: 500, default: '' },
    available: { type: Boolean, default: true },
  },
  { timestamps: true }
);

menuItemSchema.index({ category: 1, name: 1 });

export default mongoose.model('MenuItem', menuItemSchema);
